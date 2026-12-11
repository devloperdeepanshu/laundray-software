const QRCode = require('qrcode');
const WhatsAppSession = require('../models/WhatsAppSession');
const ShopSettings = require('../models/ShopSettings');
const { getIO } = require('./realtime');

let sock = null;
let connectionState = 'disconnected'; // 'disconnected' | 'connecting' | 'qr' | 'connected'
let latestQrDataUrl = null;
let linkedPhone = '';
let linkedName = '';
let lastError = '';
let connectingPromise = null;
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
    linkedPhone,
    linkedName,
    lastError,
  };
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

async function startWhatsAppClient({ forceNew = false } = {}) {
  if (connectingPromise && !forceNew) {
    return connectingPromise;
  }

  if (connectionState === 'connected' && sock && !forceNew) {
    return getWhatsAppClientStatus();
  }

  connectingPromise = (async () => {
    try {
      if (forceNew && sock) {
        try {
          sock.end();
        } catch (e) {
          // Ignore close errors
        }
        sock = null;
      }

      connectionState = 'connecting';
      latestQrDataUrl = null;
      lastError = '';
      emitWhatsAppStatus();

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
        // Use Baileys built-in fallback version if version fetch fails
      }

      const socket = makeWASocket({
        ...(version ? { version } : {}),
        auth: {
          creds: state.creds,
          keys: makeCacheableSignalKeyStore(state.keys, silentLogger),
        },
        logger: silentLogger,
        browser: Browsers.ubuntu('Xpress Laundry'),
        printQRInTerminal: false,
        markOnlineOnConnect: false,
        syncFullHistory: false,
      });

      sock = socket;

      socket.ev.on('creds.update', saveCreds);

      socket.ev.on('connection.update', async (update) => {
        // Ignore stale events from a superseded socket instance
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
            emitWhatsAppStatus();
          } catch (err) {
            lastError = 'Failed to generate QR code.';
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
          console.log(`[WhatsApp] Connected as +${linkedPhone} (${linkedName})`);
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

          if (sock === socket) {
            sock = null;
          }
          latestQrDataUrl = null;

          if (loggedOut) {
            connectionState = 'disconnected';
            linkedPhone = '';
            linkedName = '';
            lastError = 'WhatsApp session was logged out from phone. Please scan QR again.';
            await WhatsAppSession.deleteMany({});
            emitWhatsAppStatus();
          } else {
            connectionState = 'disconnected';
            lastError = lastDisconnect?.error?.message || 'Connection closed.';
            emitWhatsAppStatus();
            // Auto-reconnect if credentials still exist
            const saved = await hasSavedSession();
            if (saved) {
              setTimeout(() => {
                startWhatsAppClient().catch(() => {});
              }, 3000);
            }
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
  try {
    if (sock) {
      if (clearSession) {
        await sock.logout().catch(() => {});
      }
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
  if (clearSession) {
    await WhatsAppSession.deleteMany({});
  }
  emitWhatsAppStatus();
  return getWhatsAppClientStatus();
}

async function sendWhatsAppWebMessage(customerPhone, message) {
  if (!sock || connectionState !== 'connected') {
    throw new Error('Admin WhatsApp is not linked yet. Scan the QR code in Settings first.');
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
      console.log('[WhatsApp] Restoring saved Admin WhatsApp Web session...');
      await startWhatsAppClient();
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
