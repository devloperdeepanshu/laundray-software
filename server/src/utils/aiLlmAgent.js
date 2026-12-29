const Customer = require('../models/Customer');
const Order = require('../models/Order');
const ActivityLog = require('../models/ActivityLog');
const ShopSettings = require('../models/ShopSettings');
const { getNextSequence } = require('../models/Counter');
const { syncCustomerStats, normalizeMobile } = require('./customerStats');
const { emitOrderUpdate } = require('./realtime');
const { dispatchOrderWhatsAppNotification } = require('./whatsapp');
const { processAgentPrompt } = require('./aiAgentEngine');
const {
  CLOTHING_CATEGORIES,
  ACTIVE_SERVICE_TYPES,
  ITEM_STATUSES,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  getSuggestedPrice,
  SHOP_INFO,
} = require('../config/constants');

const PROVIDER_DEFAULTS = {
  groq: {
    url: 'https://api.groq.com/openai/v1/chat/completions',
    model: 'llama-3.3-70b-versatile',
    envKey: 'GROQ_API_KEY',
  },
  gemini: {
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    model: 'gemini-2.5-flash',
    envKey: 'GEMINI_API_KEY',
  },
  openrouter: {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'meta-llama/llama-3.3-70b-instruct:free',
    envKey: 'OPENROUTER_API_KEY',
  },
  ollama: {
    url: 'http://127.0.0.1:11434/v1/chat/completions',
    model: 'llama3.2',
    envKey: null,
  },
  openai_compatible: {
    url: '',
    model: 'gpt-4o-mini',
    envKey: 'AI_API_KEY',
  },
};

const TOOL_DEFINITIONS = [
  {
    type: 'function',
    function: {
      name: 'create_order',
      description: 'Create a new laundry order for an existing or new customer and generate XP-xxxxx Order ID.',
      parameters: {
        type: 'object',
        properties: {
          customerName: { type: 'string', description: 'Full name of the customer' },
          customerMobile: { type: 'string', description: '10-digit mobile number of the customer' },
          items: {
            type: 'array',
            description: 'List of clothing/household/footwear items in this order',
            items: {
              type: 'object',
              properties: {
                category: { type: 'string', enum: CLOTHING_CATEGORIES },
                name: { type: 'string', description: 'Garment name e.g. White Formal Shirt' },
                quantity: { type: 'number', description: 'Number of pieces' },
                serviceType: { type: 'string', enum: ACTIVE_SERVICE_TYPES },
                pricePerItem: { type: 'number', description: 'Optional override price per piece in INR' },
              },
              required: ['category', 'quantity', 'serviceType'],
            },
          },
          deliveryDays: { type: 'number', description: 'Days until expected delivery (1=tomorrow/express, 2=default, 3=dryclean)' },
          advancePayment: { type: 'number', description: 'Advance payment received in INR' },
          discount: { type: 'number', description: 'Discount amount in INR' },
          paymentMethod: { type: 'string', enum: PAYMENT_METHODS },
          specialInstructions: { type: 'string' },
        },
        required: ['customerMobile', 'items'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'find_order',
      description: 'Find a specific order by Order ID (e.g. XP-10001) or search orders by customer mobile or name.',
      parameters: {
        type: 'object',
        properties: {
          orderId: { type: 'string', description: 'Order ID like XP-10001 or FP-10001' },
          mobile: { type: 'string', description: 'Customer mobile number' },
          customerName: { type: 'string', description: 'Customer name' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_orders',
      description: 'Read/list orders with optional filters (status, unpaid/pending payment, today only).',
      parameters: {
        type: 'object',
        properties: {
          status: { type: 'string', enum: ORDER_STATUSES },
          pendingPaymentOnly: { type: 'boolean', description: 'True to show only orders with remaining balance > 0' },
          todayOnly: { type: 'boolean', description: 'True to show only orders created today' },
          limit: { type: 'number' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_order_status',
      description: 'Update the overall status or all garment stages of an order (and notify customer on WhatsApp).',
      parameters: {
        type: 'object',
        properties: {
          orderId: { type: 'string', description: 'Order ID like XP-10001' },
          status: { type: 'string', enum: ORDER_STATUSES },
          itemStage: { type: 'string', enum: ITEM_STATUSES, description: 'Optional garment stage to set on all items' },
        },
        required: ['orderId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'record_payment',
      description: 'Record a partial or full payment for an order.',
      parameters: {
        type: 'object',
        properties: {
          orderId: { type: 'string' },
          amount: { type: 'number', description: 'Amount paid in INR' },
          settleFull: { type: 'boolean', description: 'True to settle entire remaining balance' },
          method: { type: 'string', enum: PAYMENT_METHODS },
        },
        required: ['orderId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'find_customer',
      description: 'Search customers by mobile number, customer ID (CUST-xxxx), or name.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_customer',
      description: 'Register a new customer.',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          mobile: { type: 'string' },
          address: { type: 'string' },
        },
        required: ['name', 'mobile'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_dashboard_stats',
      description: 'Get live shop stats: today orders, today revenue, monthly revenue, ready for pickup count, pending dues.',
      parameters: {
        type: 'object',
        properties: {
          scope: {
            type: 'string',
            enum: ['all', 'today', 'revenue'],
            description: 'Stats scope to retrieve (use "all" by default)',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_rate_card',
      description: 'Look up Xpress Laundry Hisar suggested price for a garment category and service.',
      parameters: {
        type: 'object',
        properties: {
          category: { type: 'string', enum: CLOTHING_CATEGORIES },
          serviceType: { type: 'string', enum: ACTIVE_SERVICE_TYPES },
        },
        required: ['category', 'serviceType'],
      },
    },
  },
];

async function executeToolCall(name, args, { admin, trackingBaseUrl, collectedData }) {
  switch (name) {
    case 'create_order': {
      const cleanMobile = normalizeMobile(args.customerMobile);
      if (!cleanMobile) return { error: 'Valid 10-digit customerMobile is required.' };
      if (!Array.isArray(args.items) || args.items.length === 0) {
        return { error: 'At least one garment item is required.' };
      }

      let customerDoc = await Customer.findOne({ mobile: cleanMobile });
      if (!customerDoc) {
        const custName = String(args.customerName || '').trim();
        if (!custName) return { error: 'customerName is required for a new customer.' };
        const custSeq = await getNextSequence('customerSeq', 1000);
        customerDoc = await Customer.create({
          customerId: `CUST-${custSeq}`,
          name: custName,
          mobile: cleanMobile,
        });
      }

      const orderSeq = await getNextSequence('orderSeq', 10000);
      const orderId = `XP-${orderSeq}`;
      const days = Math.max(0, Math.min(30, Number(args.deliveryDays) || 2));
      const expectedDeliveryDate = new Date(Date.now() + days * 86400000);

      const sanitizedItems = args.items.map((item) => {
        const category = CLOTHING_CATEGORIES.includes(item.category) ? item.category : 'Other';
        const serviceType = ACTIVE_SERVICE_TYPES.includes(item.serviceType)
          ? item.serviceType
          : 'Dry Cleaning';
        const quantity = Math.max(1, Number(item.quantity) || 1);
        const pricePerItem =
          item.pricePerItem !== undefined
            ? Math.max(0, Number(item.pricePerItem) || 0)
            : getSuggestedPrice(category, serviceType);
        return {
          category,
          name: String(item.name || category).trim(),
          quantity,
          serviceType,
          pricePerItem,
          totalPrice: Math.round(quantity * pricePerItem * 100) / 100,
          status: 'Received',
          updatedAt: new Date(),
        };
      });

      const order = new Order({
        orderId,
        customer: customerDoc._id,
        customerCode: customerDoc.customerId,
        customerName: customerDoc.name,
        customerMobile: customerDoc.mobile,
        receivedDate: new Date(),
        expectedDeliveryDate,
        specialInstructions: String(args.specialInstructions || '').trim(),
        items: sanitizedItems,
        discount: Math.max(0, Number(args.discount) || 0),
        advancePayment: Math.max(0, Number(args.advancePayment) || 0),
        subtotal: 0,
        totalBill: 0,
        remainingPayment: 0,
        createdBy: admin._id,
        timeline: [
          {
            title: 'Order Created (AI Agent)',
            description: `Received ${sanitizedItems.reduce((s, i) => s + i.quantity, 0)} garment(s)`,
            status: 'Received',
            actor: `${admin.name} (AI Agent)`,
            timestamp: new Date(),
          },
        ],
      });

      Order.recalculateOrderFinancials(order);
      if (order.advancePayment > 0) {
        order.paymentHistory.push({
          amount: order.advancePayment,
          method: PAYMENT_METHODS.includes(args.paymentMethod) ? args.paymentMethod : 'Cash',
          note: 'Advance via AI Agent',
          recordedBy: admin.name,
          recordedAt: new Date(),
        });
      }

      await order.save();
      await syncCustomerStats(customerDoc._id);
      await ActivityLog.create({
        type: 'ORDER_CREATED',
        message: `AI Agent created ${order.orderId} for ${customerDoc.name} (₹${order.totalBill})`,
        customer: customerDoc._id,
        customerName: customerDoc.name,
        order: order._id,
        orderId: order.orderId,
        actorName: `${admin.name} (AI Agent)`,
      });

      const wa = await dispatchOrderWhatsAppNotification(order, {
        eventType: 'order_created',
        trackingBaseUrl,
      }).catch(() => ({ autoSent: false }));

      emitOrderUpdate(order.toObject(), 'order:created');
      collectedData.order = order.toObject();
      return {
        success: true,
        orderId: order.orderId,
        customerName: order.customerName,
        totalBill: order.totalBill,
        remainingPayment: order.remainingPayment,
        whatsappSent: Boolean(wa?.autoSent),
      };
    }

    case 'find_order': {
      let orders = [];
      if (args.orderId) {
        const cleanId = String(args.orderId).trim().toUpperCase();
        const found = await Order.findOne({ orderId: cleanId }).lean();
        if (found) orders = [found];
      } else if (args.mobile) {
        orders = await Order.find({ customerMobile: normalizeMobile(args.mobile) })
          .sort({ createdAt: -1 })
          .limit(10)
          .lean();
      } else if (args.customerName) {
        const esc = String(args.customerName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        orders = await Order.find({ customerName: new RegExp(esc, 'i') })
          .sort({ createdAt: -1 })
          .limit(10)
          .lean();
      }
      if (orders.length === 1) collectedData.order = orders[0];
      collectedData.orders = orders;
      return { count: orders.length, orders };
    }

    case 'list_orders': {
      const query = {};
      if (args.status && ORDER_STATUSES.includes(args.status)) query.status = args.status;
      if (args.pendingPaymentOnly) {
        query.remainingPayment = { $gt: 0 };
        query.status = query.status || { $ne: 'Cancelled' };
      }
      if (args.todayOnly) {
        const now = new Date();
        query.receivedDate = { $gte: new Date(now.getFullYear(), now.getMonth(), now.getDate()) };
      }
      const limit = Math.min(20, Math.max(1, Number(args.limit) || 12));
      const orders = await Order.find(query).sort({ createdAt: -1 }).limit(limit).lean();
      collectedData.orders = orders;
      return { count: orders.length, orders };
    }

    case 'update_order_status': {
      const cleanId = String(args.orderId || '').trim().toUpperCase();
      const order = await Order.findOne({ orderId: cleanId });
      if (!order) return { error: `Order ${cleanId} not found.` };

      if (args.itemStage && ITEM_STATUSES.includes(args.itemStage)) {
        for (const item of order.items) {
          item.status = args.itemStage;
          item.updatedAt = new Date();
        }
        order.statusOverridden = false;
        order.status = Order.computeOrderStatusFromItems(order.items);
      } else if (args.status && ORDER_STATUSES.includes(args.status)) {
        order.status = args.status;
        order.statusOverridden = true;
        const mapOrderToItem = {
          Received: 'Received',
          'In Progress': 'Washing',
          'Ready for Pickup': 'Ready',
          Delivered: 'Delivered',
        };
        if (mapOrderToItem[args.status]) {
          for (const item of order.items) {
            item.status = mapOrderToItem[args.status];
            item.updatedAt = new Date();
          }
          order.statusOverridden = false;
        }
      } else {
        return { error: 'Provide a valid status or itemStage.' };
      }

      if (order.status === 'Delivered' && !order.deliveredDate) {
        order.deliveredDate = new Date();
      }
      order.timeline.unshift({
        title: `Status → ${order.status} (AI Agent)`,
        description: 'Updated via AI Agent',
        status: order.status,
        actor: `${admin.name} (AI Agent)`,
        timestamp: new Date(),
      });

      await order.save();
      await syncCustomerStats(order.customer);
      const wa = await dispatchOrderWhatsAppNotification(order, { trackingBaseUrl }).catch(() => ({
        autoSent: false,
      }));
      emitOrderUpdate(order.toObject(), 'order:updated');
      collectedData.order = order.toObject();
      return {
        success: true,
        orderId: order.orderId,
        status: order.status,
        whatsappSent: Boolean(wa?.autoSent),
      };
    }

    case 'record_payment': {
      const cleanId = String(args.orderId || '').trim().toUpperCase();
      const order = await Order.findOne({ orderId: cleanId });
      if (!order) return { error: `Order ${cleanId} not found.` };
      if (order.remainingPayment <= 0) return { message: 'Already paid in full.', orderId: cleanId };

      const amount = args.settleFull
        ? order.remainingPayment
        : Math.min(order.remainingPayment, Math.max(0, Number(args.amount) || 0));
      if (amount <= 0) return { error: 'Payment amount must be greater than 0.' };

      const method = PAYMENT_METHODS.includes(args.method) ? args.method : 'Cash';
      order.advancePayment = Math.round((order.advancePayment + amount) * 100) / 100;
      Order.recalculateOrderFinancials(order);
      order.paymentHistory.push({
        amount,
        method,
        note: 'Via AI Agent',
        recordedBy: admin.name,
        recordedAt: new Date(),
      });
      await order.save();
      await syncCustomerStats(order.customer);
      emitOrderUpdate(order.toObject(), 'order:payment_updated');
      collectedData.order = order.toObject();
      return {
        success: true,
        orderId: order.orderId,
        paidNow: amount,
        remainingPayment: order.remainingPayment,
        paymentStatus: order.paymentStatus,
      };
    }

    case 'find_customer': {
      const q = String(args.query || '').trim();
      const esc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(esc, 'i');
      const customers = await Customer.find({
        $or: [{ mobile: regex }, { name: regex }, { customerId: regex }],
      })
        .limit(8)
        .lean();
      collectedData.customers = customers;
      return { count: customers.length, customers };
    }

    case 'create_customer': {
      const cleanMobile = normalizeMobile(args.mobile);
      if (!args.name || !cleanMobile) return { error: 'name and mobile are required.' };
      const existing = await Customer.findOne({ mobile: cleanMobile }).lean();
      if (existing) {
        collectedData.customers = [existing];
        return { message: 'Customer already exists.', customer: existing };
      }
      const seq = await getNextSequence('customerSeq', 1000);
      const created = await Customer.create({
        customerId: `CUST-${seq}`,
        name: String(args.name).trim(),
        mobile: cleanMobile,
        address: String(args.address || '').trim(),
      });
      collectedData.customers = [created.toObject()];
      return { success: true, customer: created.toObject() };
    }

    case 'get_dashboard_stats': {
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
      collectedData.stats = stats;
      return stats;
    }

    case 'get_rate_card': {
      const price = getSuggestedPrice(args.category, args.serviceType);
      return { category: args.category, serviceType: args.serviceType, priceInr: price };
    }

    default:
      return { error: `Unknown tool: ${name}` };
  }
}

function resolveActiveProviderConfig(settings) {
  let provider = settings?.aiProvider || 'inhouse';
  let apiKey = settings?.aiApiKey || '';

  // Allow environment variable auto-detection if DB is still set to 'inhouse'
  if (provider === 'inhouse') {
    if (process.env.GROQ_API_KEY) {
      provider = 'groq';
      apiKey = process.env.GROQ_API_KEY;
    } else if (process.env.GEMINI_API_KEY) {
      provider = 'gemini';
      apiKey = process.env.GEMINI_API_KEY;
    } else if (process.env.OPENROUTER_API_KEY) {
      provider = 'openrouter';
      apiKey = process.env.OPENROUTER_API_KEY;
    }
  }

  if (provider === 'inhouse') return null;

  const defaults = PROVIDER_DEFAULTS[provider];
  if (!defaults) return null;

  const finalKey = apiKey || (defaults.envKey ? process.env[defaults.envKey] : '') || process.env.AI_API_KEY || '';
  if (provider !== 'ollama' && !finalKey) {
    return null;
  }

  let endpoint = defaults.url;
  if (provider === 'ollama') {
    const base = (settings?.aiBaseUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '');
    endpoint = `${base}/v1/chat/completions`;
  } else if (provider === 'openai_compatible') {
    const base = (settings?.aiBaseUrl || '').replace(/\/+$/, '');
    if (!base) return null;
    endpoint = base.endsWith('/chat/completions') ? base : `${base}/v1/chat/completions`;
  }

  let selectedModel = String(settings?.aiModel || '').trim() || defaults.model;
  if (provider === 'gemini' && selectedModel === 'gemini-2.0-flash') {
    selectedModel = 'gemini-2.5-flash';
  }

  return {
    provider,
    endpoint,
    apiKey: finalKey,
    model: selectedModel,
  };
}

async function runConversationalAiAgent({ prompt, admin, context = null, trackingBaseUrl = '' }) {
  const settings = await ShopSettings.getSettings({ includeSecrets: true });
  const providerCfg = resolveActiveProviderConfig(settings);

  // If no LLM provider configured, run deterministic in-house NLP engine
  if (!providerCfg) {
    const fallback = await processAgentPrompt({ prompt, admin, context, trackingBaseUrl });
    return {
      ...fallback,
      providerUsed: 'inhouse',
      modelUsed: 'Xpress NLP Engine',
    };
  }

  const systemPrompt = [
    `You are the smart AI Shop Assistant for "${SHOP_INFO.name}" (${SHOP_INFO.city}).`,
    `Speak naturally like ChatGPT in crisp, friendly English or Hinglish matching the user's language.`,
    `Always use your tools to read/create/update real database records—never invent Order IDs, customer details, or amounts.`,
    `Currency is INR (₹). Default turnaround is 2 days unless express/tomorrow/today is requested.`,
    `When an order is created or updated, briefly confirm the Order ID, customer, total bill, and remaining balance.`,
  ].join(' ');

  const historyMessages = Array.isArray(context?.history)
    ? context.history
        .slice(-8)
        .filter((m) => String(m?.content || '').trim().length > 0)
        .map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: String(m.content || '').trim(),
        }))
    : [];

  const messages = [
    { role: 'system', content: systemPrompt },
    ...historyMessages,
    { role: 'user', content: String(prompt || '').trim() },
  ];

  const collectedData = {};
  let lastIntent = 'LLM_CHAT';

  try {
    for (let round = 0; round < 4; round += 1) {
      const headers = { 'Content-Type': 'application/json' };
      if (providerCfg.apiKey) {
        headers.Authorization = `Bearer ${providerCfg.apiKey}`;
      }

      const response = await fetch(providerCfg.endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: providerCfg.model,
          messages,
          tools: TOOL_DEFINITIONS,
          tool_choice: 'auto',
          temperature: 0.2,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const errObj = Array.isArray(payload) ? payload[0]?.error : payload?.error;
        const errMsg =
          errObj?.message ||
          payload?.message ||
          `LLM provider HTTP ${response.status}`;
        throw new Error(errMsg);
      }

      const assistantMsg = payload.choices?.[0]?.message;
      if (!assistantMsg) {
        throw new Error('Empty response from AI provider.');
      }

      const toolCalls = assistantMsg.tool_calls;
      if (Array.isArray(toolCalls) && toolCalls.length > 0) {
        messages.push(assistantMsg);
        for (const tc of toolCalls) {
          const fnName = tc.function?.name;
          lastIntent = fnName ? fnName.toUpperCase() : lastIntent;
          let parsedArgs = {};
          try {
            parsedArgs = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {};
          } catch (e) {
            parsedArgs = {};
          }
          const toolResult = await executeToolCall(fnName, parsedArgs, {
            admin,
            trackingBaseUrl,
            collectedData,
          });
          messages.push({
            role: 'tool',
            tool_call_id: tc.id,
            name: fnName,
            content: JSON.stringify(toolResult),
          });
        }
        continue;
      }

      return {
        intent: lastIntent,
        providerUsed: providerCfg.provider,
        modelUsed: providerCfg.model,
        reply: assistantMsg.content || 'Done!',
        data: collectedData,
        context: null,
      };
    }

    return {
      intent: lastIntent,
      providerUsed: providerCfg.provider,
      modelUsed: providerCfg.model,
      reply: 'Completed your request.',
      data: collectedData,
      context: null,
    };
  } catch (err) {
    // Graceful fallback to built-in deterministic engine if external free API fails/rate-limits
    const fallback = await processAgentPrompt({ prompt, admin, context, trackingBaseUrl });
    return {
      ...fallback,
      providerUsed: 'inhouse-fallback',
      modelUsed: 'Xpress NLP Engine',
      providerError: err.message,
      reply: `${fallback.reply}\n\n_(Note: ${providerCfg.provider} API fallback used: ${err.message})_`,
    };
  }
}

module.exports = {
  runConversationalAiAgent,
  TOOL_DEFINITIONS,
  PROVIDER_DEFAULTS,
};
