const assert = require('assert');
const http = require('http');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { createApp } = require('../src/app');
const { runSeed } = require('../src/seed/seedData');

async function request(server, method, path, { body, token } = {}) {
  const addr = server.address();
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function runTests() {
  let memServer;
  let httpServer;

  try {
    memServer = await MongoMemoryServer.create();
    await mongoose.connect(memServer.getUri());
    await runSeed({ reset: true });

    const app = createApp();
    httpServer = http.createServer(app);
    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));

    console.log('1. Testing health endpoint...');
    const health = await request(httpServer, 'GET', '/api/health');
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.data.status, 'ok');

    console.log('2. Testing protected route rejection without JWT...');
    const unauth = await request(httpServer, 'GET', '/api/dashboard/overview');
    assert.strictEqual(unauth.status, 401);

    console.log('3. Testing admin login...');
    const login = await request(httpServer, 'POST', '/api/auth/login', {
      email: process.env.ADMIN_EMAIL || 'admin@freshpress.com',
      password: process.env.ADMIN_PASSWORD || 'Admin@123',
    });
    assert.strictEqual(login.status, 200);
    assert(login.data.token, 'JWT token should be returned');
    const token = login.data.token;

    console.log('4. Testing dashboard overview stats...');
    const dash = await request(httpServer, 'GET', '/api/dashboard/overview', { token });
    assert.strictEqual(dash.status, 200);
    assert(dash.data.stats.totalCustomers >= 5);
    assert(dash.data.stats.totalOrders >= 6);

    console.log('5. Testing customer creation and mobile search...');
    const createdCust = await request(httpServer, 'POST', '/api/customers', {
      token,
      body: {
        name: 'Test Customer',
        mobile: '9123456789',
        address: '101 Park Street',
      },
    });
    assert.strictEqual(createdCust.status, 201);
    assert(createdCust.data.customer.customerId.startsWith('CUST-'));

    const searchCust = await request(httpServer, 'GET', '/api/customers?search=9123456789', { token });
    assert.strictEqual(searchCust.status, 200);
    assert.strictEqual(searchCust.data.customers.length, 1);

    console.log('6. Testing multi-item order creation...');
    const tomorrow = new Date(Date.now() + 86400000).toISOString();
    const createdOrder = await request(httpServer, 'POST', '/api/orders', {
      token,
      body: {
        customerId: createdCust.data.customer.customerId,
        expectedDeliveryDate: tomorrow,
        specialInstructions: 'Handle carefully',
        advancePayment: 100,
        paymentMethod: 'UPI',
        items: [
          {
            category: 'Shirt',
            name: 'Silk Dress Shirt',
            quantity: 2,
            serviceType: 'Dry Cleaning',
            pricePerItem: 150,
          },
          {
            category: 'Jeans',
            name: 'Black Denim',
            quantity: 1,
            serviceType: 'Normal Wash',
            pricePerItem: 80,
          },
        ],
      },
    });
    assert.strictEqual(createdOrder.status, 201);
    const order = createdOrder.data.order;
    assert(order.orderId.startsWith('FP-'));
    assert.strictEqual(order.totalBill, 380);
    assert.strictEqual(order.advancePayment, 100);
    assert.strictEqual(order.remainingPayment, 280);
    assert.strictEqual(order.paymentStatus, 'Partial');
    assert.strictEqual(order.items.length, 2);

    console.log('7. Testing individual clothing item status tracking & smart order status...');
    const firstItemId = order.items[0]._id;
    const itemPatch1 = await request(
      httpServer,
      'PATCH',
      `/api/orders/${order.orderId}/items/${firstItemId}/status`,
      { token, body: { status: 'Ready' } }
    );
    assert.strictEqual(itemPatch1.status, 200);
    assert.strictEqual(itemPatch1.data.order.status, 'Partially Ready');

    const secondItemId = order.items[1]._id;
    const itemPatch2 = await request(
      httpServer,
      'PATCH',
      `/api/orders/${order.orderId}/items/${secondItemId}/status`,
      { token, body: { status: 'Ready' } }
    );
    assert.strictEqual(itemPatch2.status, 200);
    assert.strictEqual(itemPatch2.data.order.status, 'Ready for Pickup');

    console.log('8. Testing payment settlement...');
    const payRes = await request(httpServer, 'POST', `/api/orders/${order.orderId}/payments`, {
      token,
      body: { amount: 280, method: 'Cash', note: 'Final settlement' },
    });
    assert.strictEqual(payRes.status, 200);
    assert.strictEqual(payRes.data.order.remainingPayment, 0);
    assert.strictEqual(payRes.data.order.paymentStatus, 'Paid');

    console.log('9. Testing public customer tracking portal (Order ID & Mobile lookup)...');
    const trackRes = await request(httpServer, 'GET', `/api/portal/track/${order.orderId}`);
    assert.strictEqual(trackRes.status, 200);
    assert.strictEqual(trackRes.data.order.orderId, order.orderId);
    assert.strictEqual(trackRes.data.order.items.length, 2);

    const lookupRes = await request(httpServer, 'GET', `/api/portal/lookup?mobile=9123456789`);
    assert.strictEqual(lookupRes.status, 200);
    assert.strictEqual(lookupRes.data.customer.name, 'Test Customer');
    assert.strictEqual(lookupRes.data.orders.length, 1);

    console.log('ALL BACKEND API TESTS PASSED!');
  } finally {
    if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
    await mongoose.disconnect();
    if (memServer) await memServer.stop();
  }
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
