const Customer = require('../models/Customer');
const Order = require('../models/Order');
const ActivityLog = require('../models/ActivityLog');
const { getNextSequence } = require('../models/Counter');
const { syncCustomerStats, normalizeMobile } = require('../utils/customerStats');
const { emitOrderUpdate } = require('../utils/realtime');
const { dispatchOrderWhatsAppNotification } = require('../utils/whatsapp');
const {
  CLOTHING_CATEGORIES,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  getSuggestedPrice,
} = require('../config/constants');

const GARMENT_SYNONYMS = [
  { pattern: /\b(leather\s*jacket)s?\b/i, category: 'Leather Jacket', label: 'Leather Jacket', defaultService: 'Dry Cleaning' },
  { pattern: /\b(indowestern|indo[\s-]*western)(?:\s*suit)?s?\b/i, category: 'Indowestern Suit', label: 'Indowestern Suit', defaultService: 'Dry Cleaning' },
  { pattern: /\b(kurta\s*pajama|kurta\s*pyjama|kurta)s?\b/i, category: 'Kurta Pajama', label: 'Kurta Pajama', defaultService: 'Dry Cleaning' },
  { pattern: /\b(ladies\s*suit|salwar\s*suit|punjabi\s*suit)s?\b/i, category: 'Ladies Suit', label: 'Ladies Suit', defaultService: 'Dry Cleaning' },
  { pattern: /\b(t[\s-]*shirt|tshirt|polo|tee)s?\b/i, category: 'T-Shirt', label: 'T-Shirt', defaultService: 'Dry Cleaning' },
  { pattern: /\b(shirt|kameez|formal\s*shirt)s?\b/i, category: 'Shirt', label: 'Shirt', defaultService: 'Dry Cleaning' },
  { pattern: /\b(trouser|pant|chino|slack)s?\b/i, category: 'Trouser', label: 'Trouser', defaultService: 'Dry Cleaning' },
  { pattern: /\b(jeans|denim)s?\b/i, category: 'Jeans', label: 'Jeans', defaultService: 'Dry Cleaning' },
  { pattern: /\b(blazer|coat)s?\b/i, category: 'Blazer', label: 'Blazer', defaultService: 'Dry Cleaning' },
  { pattern: /\b(suit|2[\s-]*pcs?\s*suit|3[\s-]*pcs?\s*suit)s?\b/i, category: 'Suit', label: "Men's Suit", defaultService: 'Dry Cleaning' },
  { pattern: /\b(sherwani)s?\b/i, category: 'Sherwani', label: 'Sherwani', defaultService: 'Dry Cleaning' },
  { pattern: /\b(jacket|sweatshirt|hoodie|sweater)s?\b/i, category: 'Jacket / Sweatshirt', label: 'Jacket / Sweatshirt', defaultService: 'Dry Cleaning' },
  { pattern: /\b(lehenga|lehnga|lahenga)s?\b/i, category: 'Lehenga', label: 'Lehenga', defaultService: 'Dry Cleaning' },
  { pattern: /\b(saree|sari|saari)s?\b/i, category: 'Saree', label: 'Saree', defaultService: 'Dry Cleaning' },
  { pattern: /\b(blouse)s?\b/i, category: 'Blouse', label: 'Blouse', defaultService: 'Dry Cleaning' },
  { pattern: /\b(dupatta|chunni|stole)s?\b/i, category: 'Dupatta', label: 'Dupatta', defaultService: 'Dry Cleaning' },
  { pattern: /\b(dress|gown|frock)s?\b/i, category: 'Dress / Gown', label: 'Dress / Gown', defaultService: 'Dry Cleaning' },
  { pattern: /\b(long\s*coat|overcoat)s?\b/i, category: 'Long Coat', label: 'Long Coat', defaultService: 'Dry Cleaning' },
  { pattern: /\b(bedsheet|bed\s*sheet|chadar)s?\b/i, category: 'Bedsheet', label: 'Bedsheet', defaultService: 'Wash & Iron' },
  { pattern: /\b(blanket|kambal)s?\b/i, category: 'Blanket', label: 'Blanket', defaultService: 'Dry Cleaning' },
  { pattern: /\b(quilt|razai|comforter)s?\b/i, category: 'Quilt', label: 'Quilt', defaultService: 'Dry Cleaning' },
  { pattern: /\b(curtain|parda)s?\b/i, category: 'Curtain', label: 'Curtain', defaultService: 'Dry Cleaning' },
  { pattern: /\b(shoe|shoes|sneaker|sneakers|boot|boots|footwear)s?\b/i, category: 'Shoes / Footwear', label: 'Shoes / Footwear', defaultService: 'Shoe / Bag Care' },
  { pattern: /\b(bag|handbag|backpack|suitcase|luggage)s?\b/i, category: 'Bag / Suitcase', label: 'Bag / Suitcase', defaultService: 'Shoe / Bag Care' },
  { pattern: /\b(kg|kilo|laundry\s*kg|cloth(?:es)?\s*kg)\b/i, category: 'Laundry (Per Kg)', label: 'Laundry (Per Kg)', defaultService: 'Wash & Fold' },
];

const SERVICE_SYNONYMS = [
  { pattern: /\b(wash\s*(?:&|and)?\s*steam\s*(?:iron|press)?)\b/i, service: 'Wash & Steam Iron' },
  { pattern: /\b(wash\s*(?:&|and)?\s*iron)\b/i, service: 'Wash & Iron' },
  { pattern: /\b(wash\s*(?:&|and)?\s*fold)\b/i, service: 'Wash & Fold' },
  { pattern: /\b(dry\s*clean(?:ing)?|dryclean|dc)\b/i, service: 'Dry Cleaning' },
  { pattern: /\b(wet\s*clean(?:ing)?)\b/i, service: 'Wet Cleaning' },
  { pattern: /\b(steam\s*(?:iron|press)|ironing|iron|press)\b/i, service: 'Steam Iron' },
  { pattern: /\b(stiffner|stiffener|chark|starch)\b/i, service: 'Stiffner (Chark)' },
  { pattern: /\b(shoe\s*care|bag\s*care)\b/i, service: 'Shoe / Bag Care' },
  { pattern: /\b(express\s*24h?|urgent|24\s*h(?:our)?s?)\b/i, service: 'Express 24h' },
];

function extractOrderId(text) {
  const match = String(text || '').match(/\b((?:XP|FP)-\d+)\b/i);
  return match ? match[1].toUpperCase() : null;
}

function extractCustomerCode(text) {
  const match = String(text || '').match(/\b(CUST-\d+)\b/i);
  return match ? match[1].toUpperCase() : null;
}

function extractMobile(text) {
  const match = String(text || '').match(/(?:\+?91[\s-]?)?([6-9]\d{9})\b/);
  return match ? normalizeMobile(match[1]) : null;
}

function extractPaymentMethod(text) {
  if (/\bupi|gpay|phonepe|paytm\b/i.test(text)) return 'UPI';
  if (/\bcard|debit|credit\b/i.test(text)) return 'Card';
  if (/\bonline|netbanking\b/i.test(text)) return 'Online';
  return 'Cash';
}

function extractAmount(text, keywords) {
  for (const kw of keywords) {
    const regex = new RegExp(`(?:${kw})\\s*(?:of|:|=|rs\\.?|₹)?\\s*(\\d+(?:\\.\\d+)?)`, 'i');
    const m = text.match(regex);
    if (m) return Number(m[1]);
  }
  return null;
}

function extractDeliveryDays(text) {
  if (/\b(today|aaj|same\s*day)\b/i.test(text)) return 0;
  if (/\b(tomorrow|kal|express|24\s*h(?:our)?s?|urgent)\b/i.test(text)) return 1;
  const daysMatch = text.match(/\bin\s*(\d+)\s*days?\b/i);
  if (daysMatch) return Math.min(30, Math.max(1, Number(daysMatch[1])));
  return 2;
}

function detectService(segment, fallbackService) {
  for (const entry of SERVICE_SYNONYMS) {
    if (entry.pattern.test(segment)) {
      return entry.service;
    }
  }
  return fallbackService;
}

function parseGarmentItemsFromPrompt(text) {
  // Split into potential item clauses by comma, "and", "aur", "+", "&" (but preserve "wash & iron" etc.)
  const protectedText = String(text || '')
    .replace(/wash\s*&\s*steam\s*iron/gi, 'wash_and_steam_iron')
    .replace(/wash\s*&\s*iron/gi, 'wash_and_iron')
    .replace(/wash\s*&\s*fold/gi, 'wash_and_fold');

  const segments = protectedText
    .split(/,|\+|\band\b|\baur\b/i)
    .map((s) =>
      s
        .replace(/wash_and_steam_iron/g, 'wash & steam iron')
        .replace(/wash_and_iron/g, 'wash & iron')
        .replace(/wash_and_fold/g, 'wash & fold')
        .trim()
    )
    .filter(Boolean);

  const items = [];
  const globalService = detectService(text, null);

  for (const seg of segments) {
    for (const g of GARMENT_SYNONYMS) {
      if (g.pattern.test(seg)) {
        // Look for quantity right before the garment name or at start of segment
        const qtyBeforeMatch = seg.match(
          new RegExp(`(\\d+)\\s*(?:x|pcs?|pieces?|pair|kg)?\\s*${g.pattern.source}`, 'i')
        );
        const leadingQty = seg.match(/^(\d+)\s*(?:x|pcs?|pieces?)?\b/i);
        const quantity = Math.max(
          1,
          Number(qtyBeforeMatch?.[1] || leadingQty?.[1] || 1)
        );

        const serviceType = detectService(seg, globalService || g.defaultService);

        // Optional explicit unit price e.g. "@ 120" or "rs 120" or "₹120"
        const priceMatch = seg.match(/(?:@|rs\.?|₹|rate|price)\s*(\d+(?:\.\d+)?)/i);
        const pricePerItem = priceMatch
          ? Number(priceMatch[1])
          : getSuggestedPrice(g.category, serviceType);

        items.push({
          category: g.category,
          name: g.label,
          quantity,
          serviceType,
          pricePerItem,
          status: 'Received',
        });
        break; // One garment match per segment
      }
    }
  }

  return items;
}

function extractCustomerNameFromPrompt(text, mobile) {
  let cleaned = String(text || '');
  if (mobile) {
    cleaned = cleaned.replace(new RegExp(`(?:\\+?91[\\s-]?)?${mobile}`, 'g'), ' ');
  }
  const patterns = [
    /(?:for|ke\s*liye|customer|name(?:\s*is)?)\s+([A-Za-z][A-Za-z\s]{1,30}?)(?=\s+(?:with|having|mobile|phone|ka|ki|ke|order|1|2|3|4|5|6|7|8|9|\d|shirt|t-?shirt|trouser|jean|suit|blazer|kurta|saree|lehenga|blanket|bedsheet|shoe|bag|advance|discount|$))/i,
    /^([A-Za-z][A-Za-z\s]{1,25}?)\s+(?:ka|ki|ke)\s+order/i,
  ];

  for (const p of patterns) {
    const m = cleaned.match(p);
    if (m && m[1]) {
      const candidate = m[1].trim().replace(/\s+/g, ' ');
      if (
        candidate.length >= 2 &&
        !/^(new|create|make|add|order|bnao|bana|please|for|customer)$/i.test(candidate)
      ) {
        return candidate
          .split(' ')
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
          .join(' ');
      }
    }
  }
  return null;
}

function detectTargetOrderStatus(text) {
  const lower = String(text || '').toLowerCase();
  if (/\b(deliver(?:ed)?|handover|handed)\b/.test(lower)) return 'Delivered';
  if (/\b(ready(?:\s*for\s*pickup)?|taiyar|complete(?:d)?|done)\b/.test(lower)) return 'Ready for Pickup';
  if (/\b(partial(?:ly)?\s*ready)\b/.test(lower)) return 'Partially Ready';
  if (/\b(cancel(?:led)?)\b/.test(lower)) return 'Cancelled';
  if (/\b(in\s*progress|processing|start(?:ed)?)\b/.test(lower)) return 'In Progress';
  if (/\b(received|booked)\b/.test(lower)) return 'Received';
  return null;
}

function detectTargetItemStatus(text) {
  const lower = String(text || '').toLowerCase();
  if (/\b(washing|wash)\b/.test(lower)) return 'Washing';
  if (/\b(drying|dry)\b/.test(lower)) return 'Drying';
  if (/\b(ironing|iron|press)\b/.test(lower)) return 'Ironing';
  if (/\b(quality\s*check|qc)\b/.test(lower)) return 'Quality Check';
  return null;
}

function classifyIntent(text, context) {
  const lower = String(text || '').toLowerCase().trim();

  // If continuing a pending multi-turn create order draft
  if (context?.pendingAction === 'CREATE_ORDER' && !/\b(cancel|stop|nevermind|chodo|help)\b/i.test(lower)) {
    return 'CONTINUE_CREATE_ORDER';
  }

  if (/^(hi|hello|hey|namaste|help|what can you do|kya kar sakte|commands)/i.test(lower)) {
    return 'HELP';
  }

  // Rate / Price inquiry
  if (/\b(price|rate|cost|charge|kitna|kitne|how\s*much)\b/i.test(lower) && !/\b(create|make|bnao|order|collect|pay)\b/i.test(lower)) {
    const hasGarment = GARMENT_SYNONYMS.some((g) => g.pattern.test(lower));
    if (hasGarment) return 'RATE_LOOKUP';
  }

  // Dashboard / Revenue / Stats
  if (
    /\b(revenue|kamai|earning|income|sales|stats|dashboard|summary|overview|how\s*many\s*orders|kitne\s*order)\b/i.test(
      lower
    ) &&
    !extractOrderId(text)
  ) {
    return 'DASHBOARD_STATS';
  }

  // Record payment
  if (
    /\b(collect|pay|paid|payment|settle|jama)\b/i.test(lower) &&
    extractOrderId(text) &&
    !/\b(create|new|make|bnao|pending\s*payment)\b/i.test(lower)
  ) {
    return 'RECORD_PAYMENT';
  }

  // Update order or item status
  if (
    extractOrderId(text) &&
    /\b(mark|set|update|change|move|deliver|ready|wash|washing|drying|iron|ironing|quality|cancel|krdo|karo|bhej)\b/i.test(
      lower
    ) &&
    !/\b(find|search|show|get|details|dikhao|batao|read)\b/i.test(lower)
  ) {
    return 'UPDATE_STATUS';
  }

  // Create customer explicitly
  if (/\b(add|create|new)\s+(customer|cust|grahak)\b/i.test(lower)) {
    return 'CREATE_CUSTOMER';
  }

  // Create order
  if (
    /\b(create|make|new|add|book|bna|bnao|bana|banado|place)\b/i.test(lower) &&
    (/\b(order|ord)\b/i.test(lower) || parseGarmentItemsFromPrompt(text).length > 0)
  ) {
    return 'CREATE_ORDER';
  }

  // Find specific order by ID
  if (extractOrderId(text)) {
    return 'FIND_ORDER';
  }

  // Customer search / list
  if (/\b(customer|customers|cust|client|grahak)\b/i.test(lower) || extractCustomerCode(text)) {
    if (/\b(all|list|top|show|dikhao|sab|pending)\b/i.test(lower) && !extractMobile(text) && !extractCustomerCode(text)) {
      return 'LIST_CUSTOMERS';
    }
    return 'FIND_CUSTOMER';
  }

  // List / read / filter orders
  if (
    /\b(order|orders|list|read|show|find|search|dikhao|batao|padho|pending|ready|today|aaj|delivered|progress|unpaid|paid|due)\b/i.test(
      lower
    ) ||
    extractMobile(text)
  ) {
    if (extractMobile(text) && !/\b(list|all|read)\b/i.test(lower)) {
      return 'FIND_ORDER';
    }
    return 'LIST_ORDERS';
  }

  return 'HELP';
}

async function handleCreateOrder({ prompt, admin, context, trackingBaseUrl }) {
  const draft = context?.draft || {};
  const mobile = extractMobile(prompt) || draft.mobile || null;
  let customerName = extractCustomerNameFromPrompt(prompt, mobile) || draft.customerName || null;
  const parsedItems = parseGarmentItemsFromPrompt(prompt);
  const items = parsedItems.length > 0 ? parsedItems : draft.items || [];

  const discount = extractAmount(prompt, ['discount', 'off', 'chhoot']) ?? draft.discount ?? 0;
  const advanceFromPrompt = extractAmount(prompt, ['advance', 'paid', 'pay']);
  const advancePayment = advanceFromPrompt ?? draft.advancePayment ?? 0;
  const paymentMethod = extractPaymentMethod(prompt);
  const deliveryDays = extractDeliveryDays(prompt);

  // Try finding existing customer in MongoDB by mobile or name
  let customerDoc = null;
  if (mobile) {
    customerDoc = await Customer.findOne({ mobile });
  } else if (customerName) {
    const escaped = customerName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matches = await Customer.find({ name: new RegExp(`^${escaped}`, 'i') }).limit(2);
    if (matches.length === 1) {
      customerDoc = matches[0];
    }
  }

  if (customerDoc) {
    customerName = customerDoc.name;
  }

  // Check missing required info
  if (!customerDoc && !mobile) {
    return {
      intent: 'CREATE_ORDER',
      reply: `Sure! To create this order${
        items.length > 0 ? ` (${items.map((i) => `${i.quantity}x ${i.name}`).join(', ')})` : ''
      }, please provide the customer's **10-digit mobile number**${
        !customerName ? ' and **name**' : ` for **${customerName}**`
      }.`,
      context: {
        pendingAction: 'CREATE_ORDER',
        draft: { customerName, mobile, items, discount, advancePayment },
      },
      data: { draft: { customerName, items } },
    };
  }

  if (!customerDoc && !customerName) {
    return {
      intent: 'CREATE_ORDER',
      reply: `Got mobile **${mobile}** (new customer). Please tell me the **customer's name**${
        items.length === 0 ? ' and the **garment items**' : ''
      } to create the order.`,
      context: {
        pendingAction: 'CREATE_ORDER',
        draft: { customerName, mobile, items, discount, advancePayment },
      },
      data: { draft: { mobile, items } },
    };
  }

  if (items.length === 0) {
    return {
      intent: 'CREATE_ORDER',
      reply: `Got customer **${customerName}** (${customerDoc?.mobile || mobile}). Which **garment items** should I add? (e.g. *"2 shirt wash & iron and 1 blazer dry clean"*)`,
      context: {
        pendingAction: 'CREATE_ORDER',
        draft: { customerName, mobile: customerDoc?.mobile || mobile, items, discount, advancePayment },
      },
      data: { draft: { customerName, mobile: customerDoc?.mobile || mobile } },
    };
  }

  // Create customer if new
  if (!customerDoc) {
    const custSeq = await getNextSequence('customerSeq', 1000);
    customerDoc = await Customer.create({
      customerId: `CUST-${custSeq}`,
      name: customerName,
      mobile,
    });
    await ActivityLog.create({
      type: 'CUSTOMER_CREATED',
      message: `AI Agent created customer ${customerDoc.name} (${customerDoc.customerId})`,
      customer: customerDoc._id,
      customerName: customerDoc.name,
      actorName: `${admin.name} (AI Agent)`,
    });
  }

  const orderSeq = await getNextSequence('orderSeq', 10000);
  const orderId = `XP-${orderSeq}`;
  const expectedDeliveryDate = new Date(Date.now() + deliveryDays * 86400000);

  const sanitizedItems = items.map((item) => ({
    category: CLOTHING_CATEGORIES.includes(item.category) ? item.category : 'Other',
    name: item.name,
    quantity: Math.max(1, Number(item.quantity) || 1),
    serviceType: item.serviceType,
    pricePerItem: Math.max(0, Number(item.pricePerItem) || 0),
    totalPrice: Math.round(Math.max(1, Number(item.quantity) || 1) * Math.max(0, Number(item.pricePerItem) || 0) * 100) / 100,
    status: 'Received',
    notes: '',
    updatedAt: new Date(),
  }));

  const order = new Order({
    orderId,
    customer: customerDoc._id,
    customerCode: customerDoc.customerId,
    customerName: customerDoc.name,
    customerMobile: customerDoc.mobile,
    receivedDate: new Date(),
    expectedDeliveryDate,
    specialInstructions: /\bexpress|urgent|24h\b/i.test(prompt) ? '24h Express Service' : '',
    items: sanitizedItems,
    discount: Math.max(0, Number(discount) || 0),
    advancePayment: Math.max(0, Number(advancePayment) || 0),
    subtotal: 0,
    totalBill: 0,
    remainingPayment: 0,
    createdBy: admin._id,
    timeline: [
      {
        title: 'Order Created (via AI Agent)',
        description: `Received ${sanitizedItems.reduce((s, i) => s + i.quantity, 0)} clothing item(s)`,
        status: 'Received',
        actor: `${admin.name} (AI Agent)`,
        timestamp: new Date(),
      },
    ],
  });

  Order.recalculateOrderFinancials(order);
  if (/\bfull\s*paid|fully\s*paid\b/i.test(prompt)) {
    order.advancePayment = order.totalBill;
    Order.recalculateOrderFinancials(order);
  }

  if (order.advancePayment > 0) {
    order.paymentHistory.push({
      amount: order.advancePayment,
      method: PAYMENT_METHODS.includes(paymentMethod) ? paymentMethod : 'Cash',
      note: 'Advance payment via AI Agent',
      recordedBy: admin.name,
      recordedAt: new Date(),
    });
  }

  await order.save();
  await syncCustomerStats(customerDoc._id);

  await ActivityLog.create({
    type: 'ORDER_CREATED',
    message: `AI Agent created order ${order.orderId} for ${customerDoc.name} (₹${order.totalBill})`,
    customer: customerDoc._id,
    customerName: customerDoc.name,
    order: order._id,
    orderId: order.orderId,
    actorName: `${admin.name} (AI Agent)`,
    metadata: { totalBill: order.totalBill, itemsCount: order.items.length },
  });

  const whatsappNotification = await dispatchOrderWhatsAppNotification(order, {
    eventType: 'order_created',
    trackingBaseUrl,
  }).catch(() => ({ autoSent: false }));

  if (whatsappNotification?.autoSent) {
    order.timeline.unshift({
      title: `WhatsApp Confirmation Sent (${order.customerMobile})`,
      description: 'Order confirmation sent automatically',
      status: order.status,
      actor: 'WhatsApp Bot',
      timestamp: new Date(),
    });
    await order.save();
  }

  emitOrderUpdate(order.toObject(), 'order:created');

  return {
    intent: 'CREATE_ORDER',
    reply: `Order **${order.orderId}** created for **${order.customerName}** (${order.customerMobile})! Total Bill: **₹${order.totalBill}**${
      order.remainingPayment > 0 ? ` · Balance Due: **₹${order.remainingPayment}**` : ' · **Paid in Full**'
    }.${whatsappNotification?.autoSent ? ' WhatsApp confirmation sent automatically!' : ''}`,
    context: null,
    data: { order: order.toObject() },
  };
}

async function handleFindOrder(prompt) {
  const orderId = extractOrderId(prompt);
  const mobile = extractMobile(prompt);

  if (orderId) {
    const order = await Order.findOne({ orderId }).lean();
    if (!order) {
      return {
        intent: 'FIND_ORDER',
        reply: `No order found with ID **${orderId}**.`,
        data: { orders: [] },
      };
    }
    return {
      intent: 'FIND_ORDER',
      reply: `Found order **${order.orderId}** for **${order.customerName}** (${order.customerMobile}) — Status: **${order.status}**, Total: **₹${order.totalBill}**, Balance Due: **₹${order.remainingPayment}**.`,
      data: { order, orders: [order] },
    };
  }

  if (mobile) {
    const orders = await Order.find({ customerMobile: mobile }).sort({ createdAt: -1 }).limit(10).lean();
    if (orders.length === 0) {
      return {
        intent: 'FIND_ORDER',
        reply: `No orders found for mobile number **${mobile}**.`,
        data: { orders: [] },
      };
    }
    return {
      intent: 'FIND_ORDER',
      reply: `Found **${orders.length}** order(s) for **${orders[0].customerName}** (${mobile}).`,
      data: { orders },
    };
  }

  return handleListOrders(prompt);
}

async function handleListOrders(prompt) {
  const lower = String(prompt || '').toLowerCase();
  const query = {};
  const labels = [];

  // Status filter
  const targetStatus = detectTargetOrderStatus(lower);
  if (targetStatus && !/\b(all|sabhi|sab)\b/.test(lower)) {
    query.status = targetStatus;
    labels.push(`status "${targetStatus}"`);
  }

  // Payment filter
  if (/\b(pending\s*payment|unpaid|due|udhaar|balance)\b/.test(lower)) {
    query.remainingPayment = { $gt: 0 };
    query.status = query.status || { $ne: 'Cancelled' };
    labels.push('pending payment');
  } else if (/\bpaid\b/.test(lower) && !/\bunpaid\b/.test(lower)) {
    query.paymentStatus = 'Paid';
    labels.push('paid');
  }

  // Date filter
  if (/\b(today|aaj)\b/.test(lower)) {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (/\bdue\b/.test(lower)) {
      const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      query.expectedDeliveryDate = { $gte: startOfToday, $lt: endOfToday };
      labels.push('due today');
    } else {
      query.receivedDate = { $gte: startOfToday };
      labels.push('created today');
    }
  }

  // Search keyword fallback (customer name)
  if (!query.status && !query.remainingPayment && !query.receivedDate && !query.expectedDeliveryDate) {
    const nameCandidate = extractCustomerNameFromPrompt(prompt, null);
    if (nameCandidate) {
      const escaped = nameCandidate.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.customerName = new RegExp(escaped, 'i');
      labels.push(`matching "${nameCandidate}"`);
    }
  }

  const orders = await Order.find(query).sort({ createdAt: -1 }).limit(15).lean();
  const filterDesc = labels.length > 0 ? ` (${labels.join(', ')})` : '';

  if (orders.length === 0) {
    return {
      intent: 'LIST_ORDERS',
      reply: `No orders found${filterDesc}.`,
      data: { orders: [] },
    };
  }

  const totalAmount = orders.reduce((s, o) => s + (Number(o.totalBill) || 0), 0);
  const totalDue = orders.reduce((s, o) => s + (Number(o.remainingPayment) || 0), 0);

  return {
    intent: 'LIST_ORDERS',
    reply: `Found **${orders.length}** order(s)${filterDesc} · Total Billed: **₹${totalAmount}** · Pending Due: **₹${totalDue}**.`,
    data: { orders },
  };
}

async function handleUpdateStatus({ prompt, admin, trackingBaseUrl }) {
  const orderId = extractOrderId(prompt);
  if (!orderId) {
    return {
      intent: 'UPDATE_STATUS',
      reply: 'Please specify the **Order ID** (for example: `Mark XP-10001 as Ready for Pickup`).',
    };
  }

  const order = await Order.findOne({ orderId });
  if (!order) {
    return {
      intent: 'UPDATE_STATUS',
      reply: `Order **${orderId}** was not found.`,
    };
  }

  const itemStage = detectTargetItemStatus(prompt);
  const orderStage = detectTargetOrderStatus(prompt);

  if (itemStage) {
    const now = new Date();
    for (const item of order.items) {
      item.status = itemStage;
      item.updatedAt = now;
    }
    order.statusOverridden = false;
    order.status = Order.computeOrderStatusFromItems(order.items);
    order.timeline.unshift({
      title: `All Items → ${itemStage} (AI Agent)`,
      description: `Updated all ${order.items.length} item(s) to ${itemStage}`,
      status: order.status,
      actor: `${admin.name} (AI Agent)`,
      timestamp: now,
    });
  } else if (orderStage && ORDER_STATUSES.includes(orderStage)) {
    const prev = order.status;
    order.status = orderStage;
    order.statusOverridden = true;
    const mapOrderToItem = {
      Received: 'Received',
      'In Progress': 'Washing',
      'Ready for Pickup': 'Ready',
      Delivered: 'Delivered',
    };
    if (mapOrderToItem[orderStage]) {
      for (const item of order.items) {
        item.status = mapOrderToItem[orderStage];
        item.updatedAt = new Date();
      }
      order.statusOverridden = false;
    }
    if (orderStage === 'Delivered' && !order.deliveredDate) {
      order.deliveredDate = new Date();
    }
    order.timeline.unshift({
      title: `Order Status → ${orderStage} (AI Agent)`,
      description: `Moved from ${prev} to ${orderStage}`,
      status: orderStage,
      actor: `${admin.name} (AI Agent)`,
      timestamp: new Date(),
    });
  } else {
    return {
      intent: 'UPDATE_STATUS',
      reply: `Please tell me what status to set for **${orderId}** (e.g. \`Washing\`, \`Ironing\`, \`Ready for Pickup\`, or \`Delivered\`).`,
      data: { order: order.toObject() },
    };
  }

  await order.save();
  await syncCustomerStats(order.customer);

  await ActivityLog.create({
    type: 'ORDER_STATUS_UPDATED',
    message: `AI Agent updated ${order.orderId} → ${order.status}`,
    customer: order.customer,
    customerName: order.customerName,
    order: order._id,
    orderId: order.orderId,
    actorName: `${admin.name} (AI Agent)`,
  });

  const wa = await dispatchOrderWhatsAppNotification(order, { trackingBaseUrl }).catch(() => ({
    autoSent: false,
  }));
  if (wa?.autoSent) {
    order.timeline.unshift({
      title: `WhatsApp Sent (${order.customerMobile})`,
      description: `Status alert sent automatically (${order.status})`,
      status: order.status,
      actor: 'WhatsApp Bot',
      timestamp: new Date(),
    });
    await order.save();
  }

  emitOrderUpdate(order.toObject(), 'order:updated');

  return {
    intent: 'UPDATE_STATUS',
    reply: `Updated **${order.orderId}** to **${order.status}**!${
      wa?.autoSent ? ' Customer has been notified on WhatsApp.' : ''
    }`,
    data: { order: order.toObject() },
  };
}

async function handleRecordPayment({ prompt, admin }) {
  const orderId = extractOrderId(prompt);
  if (!orderId) {
    return {
      intent: 'RECORD_PAYMENT',
      reply: 'Please include the **Order ID** (e.g. `Collect 300 UPI for XP-10001`).',
    };
  }

  const order = await Order.findOne({ orderId });
  if (!order) {
    return { intent: 'RECORD_PAYMENT', reply: `Order **${orderId}** was not found.` };
  }
  if (order.remainingPayment <= 0) {
    return {
      intent: 'RECORD_PAYMENT',
      reply: `Order **${orderId}** is already **Paid in Full** (₹${order.totalBill}).`,
      data: { order: order.toObject() },
    };
  }

  const explicitAmount = extractAmount(prompt, ['collect', 'pay', 'paid', 'payment', 'rs\\.?']);
  const isFull = /\b(full|all|complete|poora|pura|settle)\b/i.test(prompt);
  const payAmount = isFull
    ? order.remainingPayment
    : Math.min(order.remainingPayment, Number(explicitAmount) || order.remainingPayment);

  const method = extractPaymentMethod(prompt);
  order.advancePayment = Math.round((order.advancePayment + payAmount) * 100) / 100;
  Order.recalculateOrderFinancials(order);
  order.paymentHistory.push({
    amount: payAmount,
    method,
    note: 'Recorded via AI Agent',
    recordedBy: `${admin.name} (AI Agent)`,
    recordedAt: new Date(),
  });
  order.timeline.unshift({
    title: `Payment Recorded ₹${payAmount} (AI Agent)`,
    description: `Paid via ${method}. Remaining balance: ₹${order.remainingPayment}`,
    status: order.paymentStatus,
    actor: `${admin.name} (AI Agent)`,
    timestamp: new Date(),
  });

  await order.save();
  await syncCustomerStats(order.customer);

  await ActivityLog.create({
    type: 'PAYMENT_RECORDED',
    message: `AI Agent recorded ₹${payAmount} (${method}) for ${order.orderId}`,
    customer: order.customer,
    customerName: order.customerName,
    order: order._id,
    orderId: order.orderId,
    actorName: `${admin.name} (AI Agent)`,
  });

  emitOrderUpdate(order.toObject(), 'order:payment_updated');

  return {
    intent: 'RECORD_PAYMENT',
    reply: `Recorded **₹${payAmount}** (${method}) for **${order.orderId}**. Remaining Balance: **₹${order.remainingPayment}** (${order.paymentStatus}).`,
    data: { order: order.toObject() },
  };
}

async function handleFindCustomer(prompt) {
  const mobile = extractMobile(prompt);
  const custCode = extractCustomerCode(prompt);
  let customers = [];

  if (custCode) {
    customers = await Customer.find({ customerId: custCode }).lean();
  } else if (mobile) {
    customers = await Customer.find({ mobile }).lean();
  } else {
    const name = extractCustomerNameFromPrompt(prompt, null) || prompt.replace(/\b(find|search|customer|show|dikhao)\b/gi, '').trim();
    if (name) {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      customers = await Customer.find({ name: new RegExp(escaped, 'i') }).limit(8).lean();
    }
  }

  if (customers.length === 0) {
    return {
      intent: 'FIND_CUSTOMER',
      reply: 'No matching customer found.',
      data: { customers: [] },
    };
  }

  const first = customers[0];
  const recentOrders =
    customers.length === 1
      ? await Order.find({ customer: first._id }).sort({ createdAt: -1 }).limit(5).lean()
      : [];

  return {
    intent: 'FIND_CUSTOMER',
    reply:
      customers.length === 1
        ? `Customer **${first.name}** (${first.customerId}) · Mobile: **${first.mobile}** · Orders: **${first.totalOrders}** · Total Spent: **₹${first.totalSpent}** · Due: **₹${first.pendingBalance}**.`
        : `Found **${customers.length}** matching customer(s).`,
    data: { customers, orders: recentOrders },
  };
}

async function handleListCustomers(prompt) {
  const lower = String(prompt || '').toLowerCase();
  const query = /\b(pending|due|balance|udhaar)\b/.test(lower)
    ? { pendingBalance: { $gt: 0 } }
    : {};
  const customers = await Customer.find(query).sort({ totalSpent: -1, createdAt: -1 }).limit(12).lean();
  return {
    intent: 'LIST_CUSTOMERS',
    reply: `Showing **${customers.length}** customer(s)${
      query.pendingBalance ? ' with pending balance' : ''
    }.`,
    data: { customers },
  };
}

async function handleCreateCustomer({ prompt, admin }) {
  const mobile = extractMobile(prompt);
  const name = extractCustomerNameFromPrompt(prompt, mobile);
  if (!mobile || !name) {
    return {
      intent: 'CREATE_CUSTOMER',
      reply: 'Please include both the customer **name** and **10-digit mobile number** (e.g. `Add customer Rahul Sharma 9876543210`).',
    };
  }
  const existing = await Customer.findOne({ mobile });
  if (existing) {
    return {
      intent: 'CREATE_CUSTOMER',
      reply: `Customer **${existing.name}** (${existing.customerId}) already exists with mobile **${mobile}**.`,
      data: { customers: [existing] },
    };
  }
  const seq = await getNextSequence('customerSeq', 1000);
  const customer = await Customer.create({
    customerId: `CUST-${seq}`,
    name,
    mobile,
  });
  await ActivityLog.create({
    type: 'CUSTOMER_CREATED',
    message: `AI Agent added customer ${customer.name} (${customer.customerId})`,
    customer: customer._id,
    customerName: customer.name,
    actorName: `${admin.name} (AI Agent)`,
  });
  return {
    intent: 'CREATE_CUSTOMER',
    reply: `Created new customer **${customer.name}** (${customer.customerId}) with mobile **${customer.mobile}**.`,
    data: { customers: [customer] },
  };
}

async function handleDashboardStats() {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [totalCustomers, orders] = await Promise.all([
    Customer.countDocuments(),
    Order.find({ status: { $ne: 'Cancelled' } }).lean(),
  ]);

  let todaysOrders = 0;
  let todaysRevenue = 0;
  let monthlyRevenue = 0;
  let readyForPickup = 0;
  let inProgress = 0;
  let pendingPayments = 0;

  for (const o of orders) {
    const rec = new Date(o.receivedDate || o.createdAt);
    const bill = Number(o.totalBill) || 0;
    const rem = Number(o.remainingPayment) || 0;
    if (rec >= startOfToday) {
      todaysOrders += 1;
      todaysRevenue += bill;
    }
    if (rec >= startOfMonth) monthlyRevenue += bill;
    if (o.status === 'Ready for Pickup') readyForPickup += 1;
    if (['Received', 'In Progress', 'Partially Ready'].includes(o.status)) inProgress += 1;
    if (rem > 0) pendingPayments += rem;
  }

  const stats = {
    totalCustomers,
    totalOrders: orders.length,
    todaysOrders,
    todaysRevenue,
    monthlyRevenue,
    readyForPickup,
    inProgress,
    pendingPayments,
  };

  return {
    intent: 'DASHBOARD_STATS',
    reply: `Today: **${todaysOrders}** order(s) (**₹${todaysRevenue}** revenue). Monthly Revenue: **₹${monthlyRevenue}** · In Progress: **${inProgress}** · Ready for Pickup: **${readyForPickup}** · Pending Due: **₹${pendingPayments}**.`,
    data: { stats },
  };
}

function handleRateLookup(prompt) {
  const items = parseGarmentItemsFromPrompt(prompt);
  if (items.length === 0) {
    return {
      intent: 'RATE_LOOKUP',
      reply: 'Please mention a garment name (e.g. `Rate of lehenga dry clean` or `Price of saree steam iron`).',
    };
  }
  const lines = items.map(
    (i) => `• **${i.name}** (${i.serviceType}): **₹${i.pricePerItem}** per piece`
  );
  return {
    intent: 'RATE_LOOKUP',
    reply: `Here are the Xpress Hisar rates:\n${lines.join('\n')}`,
    data: { rateQuotes: items },
  };
}

function handleHelp() {
  return {
    intent: 'HELP',
    reply:
      'I am your **Xpress In-House AI Agent** (running 100% locally on your own backend with zero external AI APIs). Try asking me:\n' +
      '• **Create Order**: `"Create order for Aarav 9876543210 with 2 shirt wash & iron and 1 blazer dry clean, advance 200"`\n' +
      '• **Find Order**: `"Find order XP-10001"` or `"Orders for 9876543210"`\n' +
      '• **Read Order List**: `"Show today\'s orders"`, `"Pending payment orders"`, or `"Ready for pickup orders"`\n' +
      '• **Update Status**: `"Mark XP-10001 as Ready for Pickup"` or `"Deliver XP-10001"`\n' +
      '• **Collect Payment**: `"Collect 300 UPI for XP-10001"`\n' +
      '• **Stats & Rates**: `"Today\'s revenue"` or `"Price of saree steam iron"`',
  };
}

async function processAgentPrompt({ prompt, admin, context = null, trackingBaseUrl = '' }) {
  const cleanPrompt = String(prompt || '').trim();
  if (!cleanPrompt) {
    return handleHelp();
  }

  const intent = classifyIntent(cleanPrompt, context);

  switch (intent) {
    case 'CONTINUE_CREATE_ORDER':
    case 'CREATE_ORDER':
      return handleCreateOrder({ prompt: cleanPrompt, admin, context, trackingBaseUrl });
    case 'FIND_ORDER':
      return handleFindOrder(cleanPrompt);
    case 'LIST_ORDERS':
      return handleListOrders(cleanPrompt);
    case 'UPDATE_STATUS':
      return handleUpdateStatus({ prompt: cleanPrompt, admin, trackingBaseUrl });
    case 'RECORD_PAYMENT':
      return handleRecordPayment({ prompt: cleanPrompt, admin });
    case 'CREATE_CUSTOMER':
      return handleCreateCustomer({ prompt: cleanPrompt, admin });
    case 'FIND_CUSTOMER':
      return handleFindCustomer(cleanPrompt);
    case 'LIST_CUSTOMERS':
      return handleListCustomers(cleanPrompt);
    case 'DASHBOARD_STATS':
      return handleDashboardStats();
    case 'RATE_LOOKUP':
      return handleRateLookup(cleanPrompt);
    default:
      return handleHelp();
  }
}

module.exports = {
  processAgentPrompt,
  parseGarmentItemsFromPrompt,
  classifyIntent,
  extractOrderId,
  extractMobile,
};
