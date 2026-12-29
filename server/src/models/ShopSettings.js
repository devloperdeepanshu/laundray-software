const mongoose = require('mongoose');

const ShopSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'default',
      unique: true,
    },
    shopName: {
      type: String,
      default: 'Xpress Laundry & Drycleaners',
      trim: true,
    },
    adminWhatsappNumber: {
      type: String,
      default: '',
      trim: true,
    },
    defaultCountryCode: {
      type: String,
      default: '91',
      trim: true,
    },
    priceListVersion: { type: Number, default: 0 },
    garmentsSeeded: { type: Boolean, default: false },
    tagCountsSeeded: { type: Boolean, default: false },
    whatsappEnabled: {
      type: Boolean,
      default: true,
    },
    notifyOnOrderCreated: {
      type: Boolean,
      default: true,
    },
    notifyOnItemStatusChange: {
      type: Boolean,
      default: true,
    },
    notifyOnOrderStatusChange: {
      type: Boolean,
      default: true,
    },
    whatsappProvider: {
      type: String,
      enum: ['whatsapp_web', 'direct', 'meta_cloud', 'webhook'],
      default: 'whatsapp_web',
    },
    metaPhoneNumberId: {
      type: String,
      default: '',
      trim: true,
    },
    metaAccessToken: {
      type: String,
      default: '',
      trim: true,
      select: false,
    },
    metaTemplateName: {
      type: String,
      default: '',
      trim: true,
    },
    webhookUrl: {
      type: String,
      default: '',
      trim: true,
    },
    webhookSecret: {
      type: String,
      default: '',
      trim: true,
      select: false,
    },
    aiProvider: {
      type: String,
      enum: ['inhouse', 'groq', 'gemini', 'openrouter', 'ollama', 'openai_compatible'],
      default: 'inhouse',
    },
    aiModel: {
      type: String,
      default: '',
      trim: true,
    },
    aiApiKey: {
      type: String,
      default: '',
      trim: true,
      select: false,
    },
    aiBaseUrl: {
      type: String,
      default: '',
      trim: true,
    },
  },
  { timestamps: true }
);

ShopSettingsSchema.statics.getSettings = async function getSettings({ includeSecrets = false } = {}) {
  const query = this.findOne({ key: 'default' });
  if (includeSecrets) {
    query.select('+metaAccessToken +webhookSecret +aiApiKey');
  }
  let doc = await query;
  if (!doc) {
    doc = await this.create({
      key: 'default',
      adminWhatsappNumber: process.env.ADMIN_WHATSAPP_NUMBER || '',
      whatsappProvider: process.env.WHATSAPP_PROVIDER || 'whatsapp_web',
      metaPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
      metaAccessToken: process.env.WHATSAPP_ACCESS_TOKEN || '',
      webhookUrl: process.env.WHATSAPP_WEBHOOK_URL || '',
      webhookSecret: process.env.WHATSAPP_WEBHOOK_SECRET || '',
    });
    if (!includeSecrets) {
      doc = await this.findOne({ key: 'default' });
    }
  }
  return doc;
};

module.exports = mongoose.model('ShopSettings', ShopSettingsSchema);
