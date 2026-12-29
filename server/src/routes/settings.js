const express = require('express');
const ShopSettings = require('../models/ShopSettings');
const { requireAuth } = require('../middleware/auth');
const {
  getWhatsAppClientStatus,
  startWhatsAppClient,
  disconnectWhatsAppClient,
} = require('../utils/whatsappClient');

const router = express.Router();

function sanitizeSettingsResponse(doc) {
  return {
    shopName: doc.shopName,
    adminWhatsappNumber: doc.adminWhatsappNumber || '',
    defaultCountryCode: doc.defaultCountryCode || '91',
    whatsappEnabled: Boolean(doc.whatsappEnabled),
    notifyOnOrderCreated: doc.notifyOnOrderCreated !== false,
    notifyOnItemStatusChange: Boolean(doc.notifyOnItemStatusChange),
    notifyOnOrderStatusChange: Boolean(doc.notifyOnOrderStatusChange),
    whatsappProvider: doc.whatsappProvider || 'whatsapp_web',
    metaPhoneNumberId: doc.metaPhoneNumberId || '',
    metaTemplateName: doc.metaTemplateName || '',
    webhookUrl: doc.webhookUrl || '',
    hasMetaAccessToken: Boolean(doc.metaAccessToken),
    hasWebhookSecret: Boolean(doc.webhookSecret),
    aiProvider: doc.aiProvider || 'inhouse',
    aiModel: doc.aiModel || '',
    aiBaseUrl: doc.aiBaseUrl || '',
    hasAiApiKey: Boolean(doc.aiApiKey),
    updatedAt: doc.updatedAt,
  };
}

// GET /api/settings
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const settings = await ShopSettings.getSettings({ includeSecrets: true });
    res.json({ settings: sanitizeSettingsResponse(settings) });
  } catch (err) {
    next(err);
  }
});

// PUT /api/settings
router.put('/', requireAuth, async (req, res, next) => {
  try {
    const settings = await ShopSettings.getSettings({ includeSecrets: true });
    const {
      shopName,
      adminWhatsappNumber,
      defaultCountryCode,
      whatsappEnabled,
      notifyOnOrderCreated,
      notifyOnItemStatusChange,
      notifyOnOrderStatusChange,
      whatsappProvider,
      metaPhoneNumberId,
      metaAccessToken,
      metaTemplateName,
      webhookUrl,
      webhookSecret,
      aiProvider,
      aiModel,
      aiApiKey,
      aiBaseUrl,
    } = req.body || {};

    if (shopName !== undefined) settings.shopName = String(shopName).trim();
    if (adminWhatsappNumber !== undefined) {
      settings.adminWhatsappNumber = String(adminWhatsappNumber).trim();
    }
    if (defaultCountryCode !== undefined) {
      settings.defaultCountryCode = String(defaultCountryCode).replace(/\D/g, '') || '91';
    }
    if (whatsappEnabled !== undefined) settings.whatsappEnabled = Boolean(whatsappEnabled);
    if (notifyOnOrderCreated !== undefined) {
      settings.notifyOnOrderCreated = Boolean(notifyOnOrderCreated);
    }
    if (notifyOnItemStatusChange !== undefined) {
      settings.notifyOnItemStatusChange = Boolean(notifyOnItemStatusChange);
    }
    if (notifyOnOrderStatusChange !== undefined) {
      settings.notifyOnOrderStatusChange = Boolean(notifyOnOrderStatusChange);
    }
    if (['whatsapp_web', 'direct', 'meta_cloud', 'webhook'].includes(whatsappProvider)) {
      settings.whatsappProvider = whatsappProvider;
    }
    if (metaPhoneNumberId !== undefined) {
      settings.metaPhoneNumberId = String(metaPhoneNumberId).trim();
    }
    if (metaAccessToken !== undefined && String(metaAccessToken).trim()) {
      settings.metaAccessToken = String(metaAccessToken).trim();
    }
    if (metaTemplateName !== undefined) {
      settings.metaTemplateName = String(metaTemplateName).trim();
    }
    if (webhookUrl !== undefined) {
      settings.webhookUrl = String(webhookUrl).trim();
    }
    if (webhookSecret !== undefined && String(webhookSecret).trim()) {
      settings.webhookSecret = String(webhookSecret).trim();
    }
    if (['inhouse', 'groq', 'gemini', 'openrouter', 'ollama', 'openai_compatible'].includes(aiProvider)) {
      settings.aiProvider = aiProvider;
    }
    if (aiModel !== undefined) {
      settings.aiModel = String(aiModel).trim();
    }
    if (aiBaseUrl !== undefined) {
      settings.aiBaseUrl = String(aiBaseUrl).trim();
    }
    if (aiApiKey !== undefined && String(aiApiKey).trim()) {
      settings.aiApiKey = String(aiApiKey).trim();
    }

    await settings.save();
    res.json({
      message: 'WhatsApp & shop settings saved.',
      settings: sanitizeSettingsResponse(settings),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/settings/whatsapp/status
router.get('/whatsapp/status', requireAuth, (req, res) => {
  res.json({ whatsapp: getWhatsAppClientStatus() });
});

// POST /api/settings/whatsapp/connect
router.post('/whatsapp/connect', requireAuth, async (req, res, next) => {
  try {
    let forceNew = Boolean(req.body?.forceNew);
    let phoneNumber = String(req.body?.phoneNumber || '').replace(/\D/g, '');
    if (phoneNumber.length === 10) phoneNumber = `91${phoneNumber}`;
    if (req.body?.phoneNumber && (phoneNumber.length < 11 || phoneNumber.length > 15)) {
      return res.status(400).json({ message: 'Enter a valid WhatsApp number.' });
    }
    if (phoneNumber && !getWhatsAppClientStatus().connected) {
      // A code needs a fresh session, not one left over from an earlier QR
      await disconnectWhatsAppClient({ clearSession: true });
      forceNew = true;
    }
    await startWhatsAppClient({ forceNew, phoneNumber });
    // Wait briefly (up to 3s) for QR code or immediate session restore
    for (let i = 0; i < 32; i++) {
      const st = getWhatsAppClientStatus();
      if ((st.state === 'qr' && (!phoneNumber || st.pairingCode)) || st.state === 'connected') {
        return res.json({ whatsapp: st });
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    res.json({ whatsapp: getWhatsAppClientStatus() });
  } catch (err) {
    next(err);
  }
});

// POST /api/settings/whatsapp/disconnect
router.post('/whatsapp/disconnect', requireAuth, async (req, res, next) => {
  try {
    const status = await disconnectWhatsAppClient({ clearSession: true });
    res.json({ message: 'Admin WhatsApp unlinked.', whatsapp: status });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
