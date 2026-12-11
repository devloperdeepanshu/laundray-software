const express = require('express');
const ShopSettings = require('../models/ShopSettings');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function sanitizeSettingsResponse(doc) {
  return {
    shopName: doc.shopName,
    adminWhatsappNumber: doc.adminWhatsappNumber || '',
    defaultCountryCode: doc.defaultCountryCode || '91',
    whatsappEnabled: Boolean(doc.whatsappEnabled),
    notifyOnItemStatusChange: Boolean(doc.notifyOnItemStatusChange),
    notifyOnOrderStatusChange: Boolean(doc.notifyOnOrderStatusChange),
    whatsappProvider: doc.whatsappProvider || 'direct',
    metaPhoneNumberId: doc.metaPhoneNumberId || '',
    metaTemplateName: doc.metaTemplateName || '',
    webhookUrl: doc.webhookUrl || '',
    hasMetaAccessToken: Boolean(doc.metaAccessToken),
    hasWebhookSecret: Boolean(doc.webhookSecret),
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
      notifyOnItemStatusChange,
      notifyOnOrderStatusChange,
      whatsappProvider,
      metaPhoneNumberId,
      metaAccessToken,
      metaTemplateName,
      webhookUrl,
      webhookSecret,
    } = req.body || {};

    if (shopName !== undefined) settings.shopName = String(shopName).trim();
    if (adminWhatsappNumber !== undefined) {
      settings.adminWhatsappNumber = String(adminWhatsappNumber).trim();
    }
    if (defaultCountryCode !== undefined) {
      settings.defaultCountryCode = String(defaultCountryCode).replace(/\D/g, '') || '91';
    }
    if (whatsappEnabled !== undefined) settings.whatsappEnabled = Boolean(whatsappEnabled);
    if (notifyOnItemStatusChange !== undefined) {
      settings.notifyOnItemStatusChange = Boolean(notifyOnItemStatusChange);
    }
    if (notifyOnOrderStatusChange !== undefined) {
      settings.notifyOnOrderStatusChange = Boolean(notifyOnOrderStatusChange);
    }
    if (['direct', 'meta_cloud', 'webhook'].includes(whatsappProvider)) {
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

    await settings.save();
    res.json({
      message: 'WhatsApp & shop settings saved.',
      settings: sanitizeSettingsResponse(settings),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
