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

function formatShortDate(dateVal) {
  if (!dateVal) return '—';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getItemStatusEmoji(status) {
  switch (status) {
    case 'Delivered':
      return '💚';
    case 'Ready':
      return '✅';
    case 'Quality Check':
      return '🔍';
    case 'Ironing':
      return '♨️';
    case 'Drying':
      return '💨';
    case 'Washing':
      return '🧼';
    default:
      return '📦';
  }
}

function getHeadlineBanner({ eventType, orderStatus, itemChanged }) {
  if (eventType === 'order_created') {
    return '🧾 *ORDER CONFIRMED & RECEIVED!*';
  }
  if (itemChanged) {
    const map = {
      Received: '📦 *GARMENT RECEIVED*',
      Washing: '🧼 *WASHING STARTED*',
      Drying: '💨 *DRYING IN PROGRESS*',
      Ironing: '♨️ *STEAM IRONING IN PROGRESS*',
      'Quality Check': '🔍 *QUALITY CHECK UNDERWAY*',
      Ready: '✅ *GARMENT READY!*',
      Delivered: '💚 *GARMENT DELIVERED!*',
    };
    return map[itemChanged.status] || '🔄 *GARMENT STATUS UPDATE*';
  }
  const orderMap = {
    Received: '📦 *ORDER RECEIVED*',
    'In Progress': '🧼 *LAUNDRY IN PROGRESS*',
    'Partially Ready': '⏳ *PARTIAL ORDER READY!*',
    'Ready for Pickup': '🎉 *READY FOR PICKUP / DELIVERY!*',
    Delivered: '💚 *ORDER DELIVERED — THANK YOU!*',
    Cancelled: '❌ *ORDER CANCELLED*',
  };
  return orderMap[orderStatus] || '📦 *ORDER STATUS UPDATE*';
}

function buildOrderStatusMessage(
  order,
  { settings, itemChanged = null, eventType = 'status_update', trackingBaseUrl = '' } = {}
) {
  const shopName = (settings?.shopName || 'Express Laundry & Drycleaners').toUpperCase();
  const items = order.items || [];
  const totalItems = items.length;
  const readyItems = items.filter(
    (i) => i.status === 'Ready' || i.status === 'Delivered'
  ).length;

  const baseUrl = (
    trackingBaseUrl ||
    process.env.CLIENT_URL ||
    'https://laundray-software-1.onrender.com'
  ).replace(/\/+$/, '');
  const trackUrl = `${baseUrl}/track/${order.orderId}`;

  const banner = getHeadlineBanner({
    eventType,
    orderStatus: order.status,
    itemChanged,
  });

  const lines = [
    `✨ *${shopName}* ✨`,
    `_Hisar • Drycleaning | Wet Cleaning | Steam Iron_`,
    `━━━━━━━━━━━━━━━━━━━━`,
    banner,
    ``,
    `Hello *${order.customerName || 'Valued Customer'}* 👋`,
  ];

  if (eventType === 'order_created') {
    lines.push(
      `Thank you for trusting us with your garments! Your order has been logged and care processing has begun.`
    );
  } else if (itemChanged) {
    lines.push(
      `Update on your garment: *${itemChanged.quantity}${itemChanged.unit === 'kg' ? ' kg' : 'x'} ${itemChanged.name}* (${itemChanged.serviceType}) is now *${itemChanged.status}*.`
    );
  } else if (order.status === 'Ready for Pickup') {
    lines.push(
      `Great news! All *${totalItems} garment(s)* in your order are fresh, hygienically cleaned, steam-finished, and ready for pickup or delivery.`
    );
  } else if (order.status === 'Delivered') {
    lines.push(
      `Your order *${order.orderId}* has been delivered. We hope your clothes feel fresh and crisp!`
    );
  } else {
    lines.push(
      `Your laundry order *${order.orderId}* has been updated to *${order.status}*.`
    );
  }

  lines.push(
    ``,
    `🆔 *Order ID:* ${order.orderId}`,
    `📌 *Order Status:* ${order.status}`,
    `👕 *Garments Ready:* ${readyItems} of ${totalItems}`,
    `📅 *Expected Delivery:* ${formatShortDate(order.expectedDeliveryDate)}`
  );

  // Itemized summary (up to 8 items to keep WhatsApp message clean)
  if (items.length > 0) {
    lines.push(``, `📋 *Garment Breakdown:*`);
    const previewItems = items.slice(0, 8);
    for (const item of previewItems) {
      const icon = getItemStatusEmoji(item.status);
      lines.push(
        `${icon} ${item.quantity}${item.unit === 'kg' ? ' kg' : 'x'} ${item.name} (${item.serviceType}) — *${item.status}*`
      );
    }
    if (items.length > 8) {
      lines.push(`   _+ ${items.length - 8} more item(s)_`);
    }
  }

  // Billing box
  lines.push(``);
  if (Number(order.remainingPayment) > 0) {
    lines.push(
      `💳 *Total Bill:* ₹${order.totalBill}  |  *Paid:* ₹${order.advancePayment || 0}`,
      `💰 *Balance Due:* *₹${order.remainingPayment}*`
    );
  } else {
    lines.push(`💳 *Total Bill:* ₹${order.totalBill}  |  ✅ *Payment: PAID*`);
  }

  lines.push(
    ``,
    `🔗 *Track Live Order Progress:*`,
    trackUrl,
    ``,
    `🚚 _Free Pickup & Delivery within 5 KM • 24H Express Available_`
  );

  if (settings?.adminWhatsappNumber) {
    lines.push(`📞 *Shop Support:* ${settings.adminWhatsappNumber}`);
  }

  if (order.status === 'Delivered') {
    lines.push(`⭐ _Loved our service? Rate us 5★ on Google!_`);
  } else {
    lines.push(`🙏 _Thank you for choosing Express Laundry, Hisar!_`);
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
  {
    itemChanged = null,
    orderStatusChanged = false,
    eventType = 'status_update',
    trackingBaseUrl = '',
    force = false,
    customMessage = '',
  } = {}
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
    (eventType === 'order_created' && settings.notifyOnOrderCreated !== false) ||
    (eventType !== 'order_created' && !itemChanged && settings.notifyOnOrderStatusChange) ||
    (itemChanged &&
      (settings.notifyOnItemStatusChange ||
        (orderStatusChanged && settings.notifyOnOrderStatusChange)));

  const settingsSnapshot = { ...settings.toObject(), adminWhatsappNumber: effectiveAdminNumber };
  const message =
    customMessage && customMessage.trim()
      ? customMessage.trim()
      : buildOrderStatusMessage(order, {
          settings: settingsSnapshot,
          itemChanged,
          eventType,
          trackingBaseUrl,
        });
  const waUrl = buildWaMeUrl(customerPhone, message);

  if (!shouldNotify) {
    return {
      enabled: true,
      promptRecommended: false,
      autoSent: false,
      provider: settings.whatsappProvider,
      customerPhone,
      adminWhatsappNumber: effectiveAdminNumber,
      message,
      waUrl,
    };
  }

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
      result.error =
        'Admin WhatsApp QR is not linked yet. Link in Settings for auto-send, or use 1-Tap below.';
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
