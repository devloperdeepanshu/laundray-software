const assert = require('assert');
const mongoose = require('mongoose');
const { createApp } = require('../src/app');
const Admin = require('../src/models/Admin');
const Customer = require('../src/models/Customer');
const Order = require('../src/models/Order');
const ActivityLog = require('../src/models/ActivityLog');
const ShopSettings = require('../src/models/ShopSettings');
const { signToken } = require('../src/middleware/auth');
const {
  normalizeWhatsAppPhone,
  buildOrderStatusMessage,
  buildWaMeUrl,
} = require('../src/utils/whatsapp');
const {
  classifyIntent,
  parseGarmentItemsFromPrompt,
  extractOrderId,
  extractMobile,
} = require('../src/utils/aiAgentEngine');
const {
  TOOL_DEFINITIONS,
  PROVIDER_DEFAULTS,
} = require('../src/utils/aiLlmAgent');
const {
  getSuggestedPrice,
  CLOTHING_CATEGORIES,
  ACTIVE_SERVICE_TYPES,
  ITEM_STATUSES,
} = require('../src/config/constants');
const { normalizeMobile } = require('../src/utils/customerStats');

async function runVerification() {
  console.log('1. Verifying Express app initialization...');
  const app = createApp();
  assert(app, 'Express app should initialize');

  console.log('2. Verifying Xpress Hisar pricing and constants...');
  assert(CLOTHING_CATEGORIES.length >= 25);
  assert.strictEqual(ACTIVE_SERVICE_TYPES.length, 9);
  assert.strictEqual(ITEM_STATUSES.length, 7);
  assert.strictEqual(getSuggestedPrice('Saree', 'Steam Iron'), 70);
  assert.strictEqual(getSuggestedPrice('Laundry (Per Kg)', 'Wash & Fold'), 60);
  assert.strictEqual(getSuggestedPrice('Sherwani', 'Dry Cleaning'), 500);

  console.log('3. Verifying Customer & Admin Mongoose schema validation...');
  const admin = new Admin({
    name: 'Test Owner',
    email: 'owner@freshpress.com',
    password: 'Password123',
    role: 'owner',
  });
  await admin.validate();
  const token = signToken(admin);
  assert(typeof token === 'string' && token.split('.').length === 3, 'JWT token should be valid');

  const customer = new Customer({
    customerId: 'CUST-1001',
    name: 'Aarav Mehta',
    mobile: normalizeMobile(' 98765 43210 '),
  });
  assert.strictEqual(customer.mobile, '9876543210');
  await customer.validate();

  console.log('4. Verifying Order financials & individual clothing item status derivation...');
  const order = new Order({
    orderId: 'FP-10001',
    customer: new mongoose.Types.ObjectId(),
    customerCode: 'CUST-1001',
    customerName: 'Aarav Mehta',
    customerMobile: '9876543210',
    expectedDeliveryDate: new Date(Date.now() + 86400000),
    discount: 50,
    advancePayment: 200,
    subtotal: 0,
    totalBill: 0,
    remainingPayment: 0,
    items: [
      {
        category: 'Shirt',
        name: 'White Formal Shirt',
        quantity: 2,
        serviceType: 'Wash & Iron',
        pricePerItem: 80,
        totalPrice: 0,
        status: 'Ready',
      },
      {
        category: 'Suit',
        name: 'Navy Suit',
        quantity: 1,
        serviceType: 'Dry Cleaning',
        pricePerItem: 450,
        totalPrice: 0,
        status: 'Ironing',
      },
    ],
  });

  Order.recalculateOrderFinancials(order);
  await order.validate();

  assert.strictEqual(order.subtotal, 610);
  assert.strictEqual(order.totalBill, 560);
  assert.strictEqual(order.advancePayment, 200);
  assert.strictEqual(order.remainingPayment, 360);
  assert.strictEqual(order.paymentStatus, 'Partial');
  assert.strictEqual(order.status, 'Partially Ready');

  // Move second item to Ready -> Order should automatically become Ready for Pickup
  order.items[1].status = 'Ready';
  Order.recalculateOrderFinancials(order);
  assert.strictEqual(order.status, 'Ready for Pickup');

  // Move all items to Delivered -> Order becomes Delivered
  order.items[0].status = 'Delivered';
  order.items[1].status = 'Delivered';
  Order.recalculateOrderFinancials(order);
  assert.strictEqual(order.status, 'Delivered');

  // Settle payment
  order.advancePayment = 560;
  Order.recalculateOrderFinancials(order);
  assert.strictEqual(order.remainingPayment, 0);
  assert.strictEqual(order.paymentStatus, 'Paid');

  console.log('5. Verifying ActivityLog & ShopSettings schemas...');
  const act = new ActivityLog({
    type: 'ORDER_CREATED',
    message: 'Created FP-10001',
    orderId: 'FP-10001',
  });
  await act.validate();

  const shopSettings = new ShopSettings({
    adminWhatsappNumber: '9876543210',
    whatsappProvider: 'whatsapp_web',
    aiProvider: 'groq',
    aiModel: 'llama-3.3-70b-versatile',
    aiApiKey: 'test-key',
  });
  await shopSettings.validate();

  console.log('6. Verifying WhatsApp phone normalization, Baileys loader & message builder...');
  const { getWhatsAppClientStatus } = require('../src/utils/whatsappClient');
  assert.strictEqual(getWhatsAppClientStatus().state, 'disconnected');
  assert.strictEqual(normalizeWhatsAppPhone('98765 43210', '91'), '919876543210');
  assert.strictEqual(normalizeWhatsAppPhone('+91-9876543210', '91'), '919876543210');
  const msg = buildOrderStatusMessage(order, { settings: shopSettings });
  assert(msg.includes('FP-10001'));
  assert(msg.includes('Aarav Mehta'));
  assert(msg.includes('Garment Breakdown:'));
  assert(msg.includes('Track Live Order Progress:'));

  const createdMsg = buildOrderStatusMessage(order, {
    settings: shopSettings,
    eventType: 'order_created',
  });
  assert(createdMsg.includes('ORDER CONFIRMED & RECEIVED!'));

  const waUrl = buildWaMeUrl('919876543210', msg);
  assert(waUrl.startsWith('https://wa.me/919876543210?text='));

  console.log('7. Verifying in-house AI Agent NLP parser & intent classification...');
  assert.strictEqual(extractOrderId('Mark XP-10007 ready'), 'XP-10007');
  assert.strictEqual(extractMobile('Create order for Aarav 9876543210'), '9876543210');
  assert.strictEqual(
    classifyIntent('Create order for Rahul 9876543210 with 2 shirt wash & iron'),
    'CREATE_ORDER'
  );
  assert.strictEqual(classifyIntent('Show pending payment orders'), 'LIST_ORDERS');
  assert.strictEqual(classifyIntent('Find order XP-10001'), 'FIND_ORDER');
  assert.strictEqual(classifyIntent('Mark XP-10001 as Ready for Pickup'), 'UPDATE_STATUS');
  assert.strictEqual(classifyIntent("Today's revenue"), 'DASHBOARD_STATS');
  const parsedItems = parseGarmentItemsFromPrompt(
    '2 formal shirt wash & iron aur 1 blazer dry clean, 1 saree steam iron'
  );
  assert.strictEqual(parsedItems.length, 3);
  assert.strictEqual(parsedItems[0].category, 'Shirt');
  assert.strictEqual(parsedItems[0].quantity, 2);
  assert.strictEqual(parsedItems[1].category, 'Blazer');
  assert.strictEqual(parsedItems[1].serviceType, 'Dry Cleaning');
  assert.strictEqual(parsedItems[2].category, 'Saree');
  assert.strictEqual(parsedItems[2].serviceType, 'Steam Iron');
  assert.strictEqual(parsedItems[2].pricePerItem, 70);

  console.log('8. Verifying ChatGPT-style Multi-Provider LLM Tool Definitions...');
  assert.strictEqual(TOOL_DEFINITIONS.length, 9);
  for (const tool of TOOL_DEFINITIONS) {
    const props = tool.function?.parameters?.properties;
    assert(props && Object.keys(props).length > 0, `Tool ${tool.function?.name} must have non-empty properties for Gemini compatibility`);
  }
  assert(PROVIDER_DEFAULTS.groq && PROVIDER_DEFAULTS.groq.url.includes('groq.com'));
  assert(PROVIDER_DEFAULTS.gemini && PROVIDER_DEFAULTS.gemini.url.includes('generativelanguage.googleapis.com'));
  assert.strictEqual(PROVIDER_DEFAULTS.gemini.model, 'gemini-2.5-flash');

  console.log('9. Verifying Database Disconnected temporary hide lock...');
  const http = require('http');
  await new Promise((resolve, reject) => {
    const srv = app.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      http.get(`http://127.0.0.1:${port}/api/health`, (res1) => {
        let b1 = '';
        res1.on('data', (c) => (b1 += c));
        res1.on('end', () => {
          try {
            const j1 = JSON.parse(b1);
            assert.strictEqual(res1.statusCode, 200);
            assert.strictEqual(j1.databaseConnected, false);
            http.get(`http://127.0.0.1:${port}/api/orders`, (res2) => {
              let b2 = '';
              res2.on('data', (c) => (b2 += c));
              res2.on('end', () => {
                try {
                  const j2 = JSON.parse(b2);
                  assert.strictEqual(res2.statusCode, 503);
                  assert.strictEqual(j2.code, 'DB_DISCONNECTED');
                  srv.close(resolve);
                } catch (e) {
                  srv.close(() => reject(e));
                }
              });
            });
          } catch (e) {
            srv.close(() => reject(e));
          }
        });
      });
    });
  });

  console.log('ALL MODULE & DOMAIN VERIFICATION CHECKS PASSED!');
}

runVerification().catch((err) => {
  console.error('VERIFICATION FAILED:', err);
  process.exit(1);
});
