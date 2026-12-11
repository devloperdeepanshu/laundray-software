const ShopSettings = require('../models/ShopSettings');
const { sendWhatsAppWebMessage, getWhatsAppClientStatus } = require('./whatsappClient');

function normalizeWhatsAppPhone(phone, defaultCountryCode = '91') {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  const cc = String(defaultCountryCode || '91').replace(/\D/g, '') || '91';
  if (digits.length === 10) {
    return `${cc}${digits}`;
  }
  if (digits.startsWith('0') && digits.length === 11) {
    return `${cc}${digits.slice(1)}`;
  }
  return digits;
}

function buildOrderStatusMessage(order, { settings, itemChanged = null, trackingBaseUrl = '' } = {}) {
  const shopName = settings?.shopName || 'Xpress Laundry & Drycleaners (Hisar)';
  const totalItems = (order.items || []).length;
  const readyItems = (order.items || []).filter(
    (i) => i.status === 'Ready' || i.status === 'Delivered'
  ).length;

  const baseUrl = (
    trackingBaseUrl ||
    process.env.CLIENT_URL ||
    'https://laundray-software-1.onrender.com'
  ).replace(/\/+$/, '');
  const trackUrl = `${baseUrl}/track/${order.orderId}`;

  const lines = [
    `*${shopName}*`,
    `Hello ${order.customerName},`,
  ];

  if (itemChanged) {
    lines.push(
      `Your garment *${itemChanged.quantity}x ${itemChanged.name}* (${itemChanged.serviceType}) in Order *${order.orderId}* is now *${itemChanged.status}*.`
    );
    lines.push(`Overall Order Status: *${order.status}* (${readyItems}/${totalItems} items ready).`);
  } else {
    lines.push(`Your laundry order *${order.orderId}* status is now: *${order.status}*.`);
    lines.push(`Garments Ready: *${readyItems} of ${totalItems}*`);
  }

  if (order.status === 'Ready for Pickup') {
    lines.push('Your clothes are fresh, pressed, and ready for pickup/delivery!');
  }

  if (Number(order.remainingPayment) > 0) {
    lines.push(`Total Bill: ₹${order.totalBill} | Balance Due: *₹${order.remainingPayment}*`);
  } else {
    lines.push(`Total Bill: ₹${order.totalBill} (Paid in full)`);
  }

  lines.push(`Track live status: ${trackUrl}`);
  if (settings?.adminWhatsappNumber) {
    lines.push(`Contact Shop: ${settings.adminWhatsappNumber}`);
  }

  return lines.join('\n');
}

function buildWaMeUrl(customerPhone, message) {
  if (!customerPhone) return '';
  return `https://wa.me/${customerPhone}?text=${encodeURIComponent(message)}`;
}

async function sendViaMetaCloudApi({ settings, customerPhone, message, order }) {
  const phoneNumberId = settings.metaPhoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = settings.metaAccessToken || process.env.WHATSAPP_ACCESS_TOKEN;

  if (!phoneNumberId || !accessToken) {
    throw new Error('Meta WhatsApp Cloud API Phone Number ID and Access Token are required.');
  }

  const endpoint = `https://graph.facebook.com/v20.0/${phoneNumberId}/messages`;
  const templateName = (settings.metaTemplateName || '').trim();

  const body = templateName
    ? {
        messaging_product: 'whatsapp',
        to: customerPhone,
        type: 'template',
        template: {
          name: templateName,
          language: { code: 'en' },
          components: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: order.customerName || 'Customer' },
                { type: 'text', text: order.orderId },
                { type: 'text', text: order.status },
              ],
            },
          ],
        },
      }
    : {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: customerPhone,
        type: 'text',
        text: { preview_url: false, body: message },
      };

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error?.message || `Meta API error (${response.status})`);
  }

  return { messageId: data.messages?.[0]?.id || null };
}

async function sendViaWebhook({ settings, customerPhone, adminPhone, message, order, itemChanged }) {
  const webhookUrl = settings.webhookUrl || process.env.WHATSAPP_WEBHOOK_URL;
  if (!webhookUrl) {
    throw new Error('WhatsApp Webhook URL is not configured.');
  }

  const headers = { 'Content-Type': 'application/json' };
  const secret = settings.webhookSecret || process.env.WHATSAPP_WEBHOOK_SECRET;
  if (secret) {
    headers['x-webhook-secret'] = secret;
    headers.Authorization = `Bearer ${secret}`;
  }

  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      event: 'order.status_changed',
      from: adminPhone,
      to: customerPhone,
      message,
      orderId: order.orderId,
      orderStatus: order.status,
      customerName: order.customerName,
      customerMobile: order.customerMobile,
      remainingPayment: order.remainingPayment,
      itemChanged: itemChanged
        ? { name: itemChanged.name, status: itemChanged.status, quantity: itemChanged.quantity }
        : null,
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(errText || `Webhook responded with HTTP ${response.status}`);
  }

  return { delivered: true };
}

async function dispatchOrderWhatsAppNotification(
  order,
  { itemChanged = null, orderStatusChanged = false, trackingBaseUrl = '', force = false, customMessage = '' } = {}
) {
  const settings = await ShopSettings.getSettings({ includeSecrets: true });
  const countryCode = settings.defaultCountryCode || '91';
  const customerPhone = normalizeWhatsAppPhone(order.customerMobile, countryCode);
  const waStatus = getWhatsAppClientStatus();
  const effectiveAdminNumber =
    settings.adminWhatsappNumber || (waStatus.linkedPhone ? `+${waStatus.linkedPhone}` : '');
  const adminPhone = normalizeWhatsAppPhone(effectiveAdminNumber, countryCode);

  if (!settings.whatsappEnabled && !force) {
    return {
      enabled: false,
      autoSent: false,
      provider: settings.whatsappProvider,
      customerPhone,
      adminWhatsappNumber: effectiveAdminNumber,
      message: '',
      waUrl: '',
    };
  }

  const shouldNotify =
    force ||
    (!itemChanged && settings.notifyOnOrderStatusChange) ||
    (itemChanged && (settings.notifyOnItemStatusChange || (orderStatusChanged && settings.notifyOnOrderStatusChange)));

  if (!shouldNotify) {
    const message = buildOrderStatusMessage(order, {
      settings: { ...settings.toObject(), adminWhatsappNumber: effectiveAdminNumber },
      itemChanged,
      trackingBaseUrl,
    });
    return {
      enabled: true,
      promptRecommended: false,
      autoSent: false,
      provider: settings.whatsappProvider,
      customerPhone,
      adminWhatsappNumber: effectiveAdminNumber,
      message,
      waUrl: buildWaMeUrl(customerPhone, message),
    };
  }

  const message =
    customMessage && customMessage.trim()
      ? customMessage.trim()
      : buildOrderStatusMessage(order, {
          settings: { ...settings.toObject(), adminWhatsappNumber: effectiveAdminNumber },
          itemChanged,
          trackingBaseUrl,
        });
  const waUrl = buildWaMeUrl(customerPhone, message);

  const result = {
    enabled: true,
    promptRecommended: true,
    provider: settings.whatsappProvider,
    autoSent: false,
    needsQrLink: false,
    customerPhone,
    adminWhatsappNumber: effectiveAdminNumber,
    message,
    waUrl,
    error: null,
  };

  if (!customerPhone) {
    result.error = 'Customer mobile number is missing or invalid for WhatsApp.';
    return result;
  }

  if (settings.whatsappProvider === 'whatsapp_web') {
    if (!waStatus.connected) {
      result.needsQrLink = true;
      result.error = 'Admin WhatsApp QR is not linked yet. Link in Settings for auto-send, or use 1-Tap below.';
      return result;
    }
    try {
      const sent = await sendWhatsAppWebMessage(customerPhone, message);
      result.autoSent = true;
      result.providerMessageId = sent.messageId;
      result.fromPhone = sent.fromPhone;
    } catch (err) {
      result.error = err.message;
    }
  } else if (settings.whatsappProvider === 'meta_cloud') {
    try {
      const metaRes = await sendViaMetaCloudApi({ settings, customerPhone, message, order });
      result.autoSent = true;
      result.providerMessageId = metaRes.messageId;
    } catch (err) {
      result.error = err.message;
    }
  } else if (settings.whatsappProvider === 'webhook') {
    try {
      await sendViaWebhook({ settings, customerPhone, adminPhone, message, order, itemChanged });
      result.autoSent = true;
    } catch (err) {
      result.error = err.message;
    }
  }

  return result;
}

module.exports = {
  normalizeWhatsAppPhone,
  buildOrderStatusMessage,
  buildWaMeUrl,
  dispatchOrderWhatsAppNotification,
};
