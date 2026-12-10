const Admin = require('../models/Admin');
const Customer = require('../models/Customer');
const Order = require('../models/Order');
const ActivityLog = require('../models/ActivityLog');
const { Counter } = require('../models/Counter');
const { syncCustomerStats } = require('../utils/customerStats');
const { connectDatabase, disconnectDatabase } = require('../config/db');

async function seedIfEmpty() {
  const adminCount = await Admin.countDocuments();
  if (adminCount > 0) return { seeded: false };

  return runSeed({ reset: false });
}

async function runSeed({ reset = true } = {}) {
  if (reset) {
    await Promise.all([
      Admin.deleteMany({}),
      Customer.deleteMany({}),
      Order.deleteMany({}),
      ActivityLog.deleteMany({}),
      Counter.deleteMany({}),
    ]);
  }

  const adminEmail = process.env.ADMIN_EMAIL || 'admin@freshpress.com';
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@123';
  const adminName = process.env.ADMIN_NAME || 'FreshPress Owner';

  const owner = await Admin.create({
    name: adminName,
    email: adminEmail,
    password: adminPassword,
    role: 'owner',
    phone: '9876500001',
  });

  await Admin.create({
    name: 'Riya Sharma (Desk Staff)',
    email: 'staff@freshpress.com',
    password: 'Staff@123',
    role: 'staff',
    phone: '9876500002',
  });

  await Counter.create([
    { _id: 'customerSeq', seq: 1005 },
    { _id: 'orderSeq', seq: 10006 },
  ]);

  const customers = await Customer.insertMany([
    {
      customerId: 'CUST-1001',
      name: 'Aarav Mehta',
      mobile: '9876543210',
      email: 'aarav.mehta@example.com',
      address: '42 Marine Drive, Suite 8B',
      notes: 'Prefers light starch on formal shirts',
    },
    {
      customerId: 'CUST-1002',
      name: 'Priya Nair',
      mobile: '9820112233',
      email: 'priya.nair@example.com',
      address: '14 Palm Grove Residency',
      notes: 'Delicate silk sarees - fold with tissue',
    },
    {
      customerId: 'CUST-1003',
      name: 'Rohan Kapoor',
      mobile: '9811223344',
      email: 'rohan.k@example.com',
      address: '78 Skyline Towers',
      notes: 'Express delivery preferred',
    },
    {
      customerId: 'CUST-1004',
      name: 'Sneha Verma',
      mobile: '9900112233',
      email: 'sneha.v@example.com',
      address: '21 Green Park Avenue',
      notes: 'No fabric softener on towels',
    },
    {
      customerId: 'CUST-1005',
      name: 'Vikram Deshmukh',
      mobile: '9765432109',
      email: 'vikram.d@example.com',
      address: '9 Lakeview Enclave',
      notes: '',
    },
  ]);

  const now = new Date();
  const daysAgo = (d) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000);
  const daysAhead = (d) => new Date(now.getTime() + d * 24 * 60 * 60 * 1000);

  const sampleOrders = [
    {
      orderId: 'FP-10001',
      customer: customers[0]._id,
      customerCode: customers[0].customerId,
      customerName: customers[0].name,
      customerMobile: customers[0].mobile,
      receivedDate: daysAgo(0),
      expectedDeliveryDate: daysAhead(1),
      specialInstructions: 'Light starch on white shirts. Deliver on hangers.',
      items: [
        {
          category: 'Shirt',
          name: 'White Formal Shirt',
          quantity: 3,
          serviceType: 'Wash & Iron',
          pricePerItem: 80,
          totalPrice: 240,
          status: 'Ready',
          updatedAt: daysAgo(0),
        },
        {
          category: 'Suit',
          name: 'Navy Two-Piece Suit',
          quantity: 1,
          serviceType: 'Dry Cleaning',
          pricePerItem: 450,
          totalPrice: 450,
          status: 'Ironing',
          updatedAt: daysAgo(0),
        },
        {
          category: 'Trouser',
          name: 'Charcoal Chino Trouser',
          quantity: 2,
          serviceType: 'Steam Press',
          pricePerItem: 50,
          totalPrice: 100,
          status: 'Quality Check',
          updatedAt: daysAgo(0),
        },
      ],
      discount: 0,
      advancePayment: 300,
      paymentHistory: [
        {
          amount: 300,
          method: 'UPI',
          note: 'Advance at drop-off',
          recordedBy: owner.name,
          recordedAt: daysAgo(0),
        },
      ],
      timeline: [
        {
          title: 'White Formal Shirt → Ready',
          description: 'Passed quality check and hung on hanger',
          status: 'Ready',
          itemName: 'White Formal Shirt',
          actor: owner.name,
          timestamp: daysAgo(0),
        },
        {
          title: 'Order Created',
          description: 'Received 6 clothing item(s)',
          status: 'Received',
          actor: owner.name,
          timestamp: daysAgo(0),
        },
      ],
      createdBy: owner._id,
    },
    {
      orderId: 'FP-10002',
      customer: customers[1]._id,
      customerCode: customers[1].customerId,
      customerName: customers[1].name,
      customerMobile: customers[1].mobile,
      receivedDate: daysAgo(1),
      expectedDeliveryDate: daysAhead(1),
      specialInstructions: 'Handle Zari border with extreme care.',
      items: [
        {
          category: 'Saree',
          name: 'Kanjeevaram Silk Saree',
          quantity: 2,
          serviceType: 'Premium Care',
          pricePerItem: 400,
          totalPrice: 800,
          status: 'Ready',
          updatedAt: daysAgo(0),
        },
        {
          category: 'Kurta',
          name: 'Embroidered Linen Kurta',
          quantity: 2,
          serviceType: 'Dry Cleaning',
          pricePerItem: 160,
          totalPrice: 320,
          status: 'Ready',
          updatedAt: daysAgo(0),
        },
      ],
      discount: 70,
      advancePayment: 1050,
      paymentHistory: [
        {
          amount: 1050,
          method: 'Card',
          note: 'Full payment upfront',
          recordedBy: owner.name,
          recordedAt: daysAgo(1),
        },
      ],
      timeline: [
        {
          title: 'All Items Ready for Pickup',
          description: 'Silk sarees wrapped in butter paper',
          status: 'Ready for Pickup',
          actor: owner.name,
          timestamp: daysAgo(0),
        },
      ],
      createdBy: owner._id,
    },
    {
      orderId: 'FP-10003',
      customer: customers[2]._id,
      customerCode: customers[2].customerId,
      customerName: customers[2].name,
      customerMobile: customers[2].mobile,
      receivedDate: daysAgo(0),
      expectedDeliveryDate: daysAhead(2),
      specialInstructions: 'Remove coffee stain on blazer lapel.',
      items: [
        {
          category: 'Blazer',
          name: 'Slim Fit Wool Blazer',
          quantity: 1,
          serviceType: 'Dry Cleaning',
          pricePerItem: 360,
          totalPrice: 360,
          status: 'Washing',
          updatedAt: daysAgo(0),
        },
        {
          category: 'Jeans',
          name: 'Indigo Selvedge Jeans',
          quantity: 2,
          serviceType: 'Normal Wash',
          pricePerItem: 80,
          totalPrice: 160,
          status: 'Drying',
          updatedAt: daysAgo(0),
        },
        {
          category: 'T-Shirt',
          name: 'Polo Cotton T-Shirts',
          quantity: 4,
          serviceType: 'Wash & Iron',
          pricePerItem: 70,
          totalPrice: 280,
          status: 'Received',
          updatedAt: daysAgo(0),
        },
      ],
      discount: 0,
      advancePayment: 0,
      paymentHistory: [],
      timeline: [
        {
          title: 'Order Created',
          description: 'Received 7 clothing item(s)',
          status: 'Received',
          actor: owner.name,
          timestamp: daysAgo(0),
        },
      ],
      createdBy: owner._id,
    },
    {
      orderId: 'FP-10004',
      customer: customers[3]._id,
      customerCode: customers[3].customerId,
      customerName: customers[3].name,
      customerMobile: customers[3].mobile,
      receivedDate: daysAgo(3),
      expectedDeliveryDate: daysAgo(1),
      deliveredDate: daysAgo(1),
      specialInstructions: 'Vacuum seal blanket if possible.',
      items: [
        {
          category: 'Blanket',
          name: 'King Size Mink Blanket',
          quantity: 1,
          serviceType: 'Premium Care',
          pricePerItem: 620,
          totalPrice: 620,
          status: 'Delivered',
          updatedAt: daysAgo(1),
        },
        {
          category: 'Bedsheet',
          name: 'Egyptian Cotton Bedsheet Set',
          quantity: 2,
          serviceType: 'Wash & Iron',
          pricePerItem: 160,
          totalPrice: 320,
          status: 'Delivered',
          updatedAt: daysAgo(1),
        },
      ],
      discount: 40,
      advancePayment: 900,
      paymentHistory: [
        {
          amount: 400,
          method: 'Cash',
          note: 'Advance payment',
          recordedBy: owner.name,
          recordedAt: daysAgo(3),
        },
        {
          amount: 500,
          method: 'UPI',
          note: 'Balance settled on delivery',
          recordedBy: owner.name,
          recordedAt: daysAgo(1),
        },
      ],
      timeline: [
        {
          title: 'Order Delivered',
          description: 'Handed over to customer',
          status: 'Delivered',
          actor: owner.name,
          timestamp: daysAgo(1),
        },
      ],
      createdBy: owner._id,
    },
    {
      orderId: 'FP-10005',
      customer: customers[4]._id,
      customerCode: customers[4].customerId,
      customerName: customers[4].name,
      customerMobile: customers[4].mobile,
      receivedDate: daysAgo(4),
      expectedDeliveryDate: daysAgo(2),
      deliveredDate: daysAgo(2),
      specialInstructions: '',
      items: [
        {
          category: 'Shirt',
          name: 'Linen Casual Shirts',
          quantity: 5,
          serviceType: 'Steam Press',
          pricePerItem: 45,
          totalPrice: 225,
          status: 'Delivered',
          updatedAt: daysAgo(2),
        },
      ],
      discount: 0,
      advancePayment: 225,
      paymentHistory: [
        {
          amount: 225,
          method: 'Cash',
          note: 'Paid in full',
          recordedBy: owner.name,
          recordedAt: daysAgo(2),
        },
      ],
      timeline: [
        {
          title: 'Order Delivered',
          description: 'Completed and delivered',
          status: 'Delivered',
          actor: owner.name,
          timestamp: daysAgo(2),
        },
      ],
      createdBy: owner._id,
    },
    {
      orderId: 'FP-10006',
      customer: customers[0]._id,
      customerCode: customers[0].customerId,
      customerName: customers[0].name,
      customerMobile: customers[0].mobile,
      receivedDate: daysAgo(5),
      expectedDeliveryDate: daysAgo(3),
      deliveredDate: daysAgo(3),
      specialInstructions: 'Previous weekly laundry batch',
      items: [
        {
          category: 'Shirt',
          name: 'Oxford Blue Shirt',
          quantity: 4,
          serviceType: 'Wash & Iron',
          pricePerItem: 80,
          totalPrice: 320,
          status: 'Delivered',
          updatedAt: daysAgo(3),
        },
        {
          category: 'Trouser',
          name: 'Formal Grey Trouser',
          quantity: 2,
          serviceType: 'Dry Cleaning',
          pricePerItem: 125,
          totalPrice: 250,
          status: 'Delivered',
          updatedAt: daysAgo(3),
        },
      ],
      discount: 0,
      advancePayment: 570,
      paymentHistory: [
        {
          amount: 570,
          method: 'UPI',
          note: 'Paid on pickup',
          recordedBy: owner.name,
          recordedAt: daysAgo(3),
        },
      ],
      timeline: [
        {
          title: 'Order Delivered',
          description: 'Picked up by Aarav Mehta',
          status: 'Delivered',
          actor: owner.name,
          timestamp: daysAgo(3),
        },
      ],
      createdBy: owner._id,
    },
  ];

  const createdOrders = [];
  for (const data of sampleOrders) {
    const order = new Order({
      ...data,
      subtotal: 0,
      totalBill: 0,
      remainingPayment: 0,
    });
    Order.recalculateOrderFinancials(order);
    await order.save();
    createdOrders.push(order);
  }

  for (const cust of customers) {
    await syncCustomerStats(cust._id);
  }

  await ActivityLog.insertMany([
    {
      type: 'ITEM_STATUS_UPDATED',
      message: 'FP-10001: "White Formal Shirt" marked as Ready',
      customer: customers[0]._id,
      customerName: customers[0].name,
      order: createdOrders[0]._id,
      orderId: createdOrders[0].orderId,
      actorName: owner.name,
      createdAt: daysAgo(0),
    },
    {
      type: 'ORDER_CREATED',
      message: 'Created order FP-10003 for Rohan Kapoor (₹800)',
      customer: customers[2]._id,
      customerName: customers[2].name,
      order: createdOrders[2]._id,
      orderId: createdOrders[2].orderId,
      actorName: owner.name,
      createdAt: daysAgo(0),
    },
    {
      type: 'ORDER_STATUS_UPDATED',
      message: 'Order FP-10002 is Ready for Pickup',
      customer: customers[1]._id,
      customerName: customers[1].name,
      order: createdOrders[1]._id,
      orderId: createdOrders[1].orderId,
      actorName: owner.name,
      createdAt: daysAgo(0),
    },
    {
      type: 'PAYMENT_RECORDED',
      message: 'Recorded ₹500 (UPI) for FP-10004',
      customer: customers[3]._id,
      customerName: customers[3].name,
      order: createdOrders[3]._id,
      orderId: createdOrders[3].orderId,
      actorName: owner.name,
      createdAt: daysAgo(1),
    },
  ]);

  console.log(`[Seed] Seeded ${customers.length} customers, ${createdOrders.length} orders, and admin (${adminEmail}).`);
  return { seeded: true, adminEmail };
}

if (require.main === module) {
  require('dotenv').config();
  connectDatabase()
    .then(() => runSeed({ reset: true }))
    .then(async () => {
      await disconnectDatabase();
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Seed] Failed:', err);
      process.exit(1);
    });
}

module.exports = {
  seedIfEmpty,
  runSeed,
};
