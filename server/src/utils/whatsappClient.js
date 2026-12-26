const crypto = require('crypto');
const QRCode = require('qrcode');
const WhatsAppSession = require('../models/WhatsAppSession');
const ShopSettings = require('../models/ShopSettings');
const { getIO } = require('./realtime');

const INSTANCE_ID = crypto.randomUUID();

let sock = null;
let connectionState = 'disconnected'; // 'disconnected' | 'connecting' | 'qr' | 'connected'
let latestQrDataUrl = null;
let linkedPhone = '';
let linkedName = '';
let lastError = '';
// 8-character code for "Link with phone number"; pairingNumber is set while it is wanted
let pairingCode = '';
let pairingNumber = '';
let connectingPromise = null;
let reconnectTimer = null;
let baileysModulePromise = null;

function getBaileys() {
  if (!baileysModulePromise) {
    baileysModulePromise = import('@whiskeysockets/baileys');
  }
  return baileysModulePromise;
}

function emitWhatsAppStatus() {
  const io = getIO();
  if (!io) return;
  io.to('admin').emit('whatsapp:status', getWhatsAppClientStatus());
}

function getWhatsAppClientStatus() {
  return {
    state: connectionState,
    connected: connectionState === 'connected' && Boolean(sock),
    qrDataUrl: connectionState === 'qr' ? latestQrDataUrl : null,
    pairingCode: connectionState === 'qr' ? pairingCode : '',
    linkedPhone,
    linkedName,
    lastError,
  };
}

function clearReconnectTimer() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

async function useMongoAuthState(BufferJSON, initAuthCreds) {
  const writeData = async (id, data) => {
    const serialized = JSON.stringify(data, BufferJSON.replacer);
    await WhatsAppSession.findByIdAndUpdate(
      id,
      { _id: id, data: serialized },
      { upsert: true, new: true }
    );
  };

  const readData = async (id) => {
    const doc = await WhatsAppSession.findById(id).lean();
    if (!doc) return null;
    return JSON.parse(doc.data, BufferJSON.reviver);
  };

  const removeData = async (id) => {
    await WhatsAppSession.findByIdAndDelete(id);
  };

  const creds = (await readData('creds')) || initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const data = {};
          const keysToFetch = ids.map((id) => `${type}-${id}`);
          const docs = await WhatsAppSession.find({ _id: { $in: keysToFetch } }).lean();
          const map = new Map(docs.map((d) => [d._id, JSON.parse(d.data, BufferJSON.reviver)]));
          for (const id of ids) {
            const val = map.get(`${type}-${id}`);
            if (val) {
              data[id] = val;
            }
          }
          return data;
        },
        set: async (data) => {
          const tasks = [];
          for (const category of Object.keys(data)) {
            for (const id of Object.keys(data[category])) {
              const value = data[category][id];
              const keyId = `${category}-${id}`;
              if (value) {
                tasks.push(writeData(keyId, value));
              } else {
                tasks.push(removeData(keyId));
              }
            }
          }
          await Promise.all(tasks);
        },
      },
    },
    saveCreds: () => writeData('creds', creds),
  };
}

async function hasSavedSession() {
  const count = await WhatsAppSession.countDocuments({ _id: 'creds' });
  return count > 0;
}

const silentLogger = {
  level: 'silent',
  fatal: () => {},
  error: () => {},
  warn: () => {},
  info: () => {},
  debug: () => {},
  trace: () => {},
  child: () => silentLogger,
};

async function startWhatsAppClient({ forceNew = false, phoneNumber } = {}) {
  clearReconnectTimer();
  // undefined means an automatic reconnect: keep whatever was asked for last
  if (phoneNumber !== undefined) pairingNumber = phoneNumber;

  if (connectingPromise && !forceNew) {
    return connectingPromise;
  }

  if (connectionState === 'connected' && sock && !forceNew) {
    return getWhatsAppClientStatus();
  }

  connectingPromise = (async () => {
    try {
      // Always close any prior socket cleanly before creating a new one
      if (sock) {
        const previousSocket = sock;
        sock = null;
        try {
          previousSocket.ev.removeAllListeners('connection.update');
          previousSocket.ev.removeAllListeners('creds.update');
          previousSocket.end();
        } catch (e) {
          // Ignore close errors
        }
      }

      connectionState = 'connecting';
      latestQrDataUrl = null;
      pairingCode = '';
      lastError = '';
      emitWhatsAppStatus();

      // Claim active instance ownership in DB
      await WhatsAppSession.findByIdAndUpdate(
        'active_instance',
        { _id: 'active_instance', data: JSON.stringify({ instanceId: INSTANCE_ID, at: Date.now() }) },
        { upsert: true }
      ).catch(() => {});

      const baileys = await getBaileys();
      const makeWASocket = baileys.makeWASocket || baileys.default;
      const {
        DisconnectReason,
        fetchLatestBaileysVersion,
        BufferJSON,
        initAuthCreds,
        makeCacheableSignalKeyStore,
        Browsers,
      } = baileys;

      const { state, saveCreds } = await useMongoAuthState(BufferJSON, initAuthCreds);

      let version;
      try {
        const versionInfo = await fetchLatestBaileysVersion();
        version = versionInfo.version;
      } catch (e) {
        // Use Baileys built-in fallback version
      }

      const socket = makeWASocket({
        ...(version ? { version } : {}),
        auth: {
          creds: state.creds,
          keys: makeCacheableSignalKeyStore(state.keys, silentLogger),
        },
        logger: silentLogger,
        browser: Browsers.ubuntu('Chrome'),
        printQRInTerminal: false,
        markOnlineOnConnect: false,
        syncFullHistory: false,
      });

      sock = socket;
      let pairingRequested = false;

      socket.ev.on('creds.update', saveCreds);

      socket.ev.on('connection.update', async (update) => {
        // Ignore stale events from any superseded socket instance
        if (sock && sock !== socket) return;

        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          try {
            latestQrDataUrl = await QRCode.toDataURL(qr, {
              width: 280,
              margin: 2,
              color: { dark: '#0F2557', light: '#FFFFFF' },
            });
            connectionState = 'qr';
            lastError = '';
            if (pairingNumber && !pairingRequested && !state.creds.registered) {
              pairingRequested = true;
              pairingCode = await socket.requestPairingCode(pairingNumber);
            }
            emitWhatsAppStatus();
          } catch (err) {
            lastError = 'Failed to generate the linking code.';
            console.warn('[WhatsApp] Linking code failed:', err.message);
            emitWhatsAppStatus();
          }
        }

        if (connection === 'open') {
          connectionState = 'connected';
          latestQrDataUrl = null;
          lastError = '';
          const rawJid = socket.user?.id || '';
          linkedPhone = rawJid.split(':')[0].split('@')[0];
          linkedName = socket.user?.name || 'Admin WhatsApp';
          pairingCode = '';
          pairingNumber = '';
          console.log(`[WhatsApp] Connected as +${linkedPhone} (${linkedName}) [${INSTANCE_ID.slice(0, 6)}]`);
          if (linkedPhone) {
            ShopSettings.findOneAndUpdate(
              { key: 'default', $or: [{ adminWhatsappNumber: '' }, { adminWhatsappNumber: { $exists: false } }] },
              { adminWhatsappNumber: `+${linkedPhone}` }
            ).catch(() => {});
          }
          emitWhatsAppStatus();
        }

        if (connection === 'close') {
          const statusCode = lastDisconnect?.error?.output?.statusCode;
          const loggedOut = statusCode === DisconnectReason.loggedOut;
          console.warn(
            `[WhatsApp] Connection closed (code ${statusCode}): ${lastDisconnect?.error?.message || ''}`
          );
          const isConflict =
            statusCode === DisconnectReason.connectionReplaced ||
            String(lastDisconnect?.error?.message || '').toLowerCase().includes('conflict');

          if (sock === socket) {
            sock = null;
          }
          latestQrDataUrl = null;

          if (loggedOut) {
            connectionState = 'disconnected';
            linkedPhone = '';
            linkedName = '';
            pairingNumber = '';
            lastError = `WhatsApp refused or ended the link (code ${statusCode}). Please try again.`;
            await WhatsAppSession.deleteMany({});
            emitWhatsAppStatus();
            return;
          }

          if (isConflict) {
            // Do NOT auto-reconnect on 440 conflict to prevent infinite ping-pong with another server!
            connectionState = 'disconnected';
            lastError =
              'Conflict: Another server (e.g. local PC or old deploy) is using this WhatsApp session. Stop the other server and click Reconnect.';
            emitWhatsAppStatus();
            return;
          }

          connectionState = 'disconnected';
          lastError = lastDisconnect?.error?.message || 'Connection closed.';
          emitWhatsAppStatus();

          // Auto-reconnect on normal network drops or 515 restartRequired if this instance still owns the lease
          const saved = await hasSavedSession();
          if (saved) {
            clearReconnectTimer();
            const delayMs = statusCode === DisconnectReason.restartRequired ? 1000 : 4000;
            reconnectTimer = setTimeout(async () => {
              const lease = await WhatsAppSession.findById('active_instance').lean().catch(() => null);
              if (lease) {
                try {
                  const parsed = JSON.parse(lease.data);
                  if (parsed.instanceId && parsed.instanceId !== INSTANCE_ID) {
                    return; // Another server took over
                  }
                } catch (e) {
                  // Ignore parse errors
                }
              }
              startWhatsAppClient().catch(() => {});
            }, delayMs);
          }
        }
      });

      return getWhatsAppClientStatus();
    } catch (err) {
      connectionState = 'disconnected';
      lastError = err.message || 'Unable to start WhatsApp client.';
      emitWhatsAppStatus();
      throw err;
    } finally {
      connectingPromise = null;
    }
  })();

  return connectingPromise;
}

async function disconnectWhatsAppClient({ clearSession = true } = {}) {
  clearReconnectTimer();
  try {
    if (sock) {
      if (clearSession) {
        await sock.logout().catch(() => {});
      }
      sock.ev.removeAllListeners('connection.update');
      sock.ev.removeAllListeners('creds.update');
      sock.end();
    }
  } catch (e) {
    // Ignore errors during disconnect
  }
  sock = null;
  connectionState = 'disconnected';
  latestQrDataUrl = null;
  linkedPhone = '';
  linkedName = '';
  lastError = '';
  pairingCode = '';
  pairingNumber = '';
  if (clearSession) {
    await WhatsAppSession.deleteMany({});
  }
  emitWhatsAppStatus();
  return getWhatsAppClientStatus();
}

async function sendWhatsAppWebMessage(customerPhone, message) {
  if (!sock || connectionState !== 'connected') {
    throw new Error('Admin WhatsApp is not connected right now. Check Settings.');
  }
  const cleanDigits = String(customerPhone || '').replace(/\D/g, '');
  if (!cleanDigits) {
    throw new Error('Customer phone number is invalid.');
  }
  const jid = `${cleanDigits}@s.whatsapp.net`;

  const [lookup] = await sock.onWhatsApp(jid).catch(() => [null]);
  const targetJid = lookup?.jid || jid;

  const sent = await sock.sendMessage(targetJid, { text: message });
  return {
    messageId: sent?.key?.id || null,
    fromPhone: linkedPhone,
    toJid: targetJid,
  };
}

async function autoRestoreWhatsAppIfLinked() {
  try {
    const saved = await hasSavedSession();
    if (saved) {
      console.log('[WhatsApp] Saved Admin WhatsApp session found. Restoring in 4s...');
      clearReconnectTimer();
      reconnectTimer = setTimeout(() => {
        startWhatsAppClient().catch((err) => {
          console.warn('[WhatsApp] Auto-restore failed:', err.message);
        });
      }, 4000);
    }
  } catch (err) {
    console.warn('[WhatsApp] Auto-restore skipped:', err.message);
  }
}

module.exports = {
  getWhatsAppClientStatus,
  startWhatsAppClient,
  disconnectWhatsAppClient,
  sendWhatsAppWebMessage,
  autoRestoreWhatsAppIfLinked,
};
