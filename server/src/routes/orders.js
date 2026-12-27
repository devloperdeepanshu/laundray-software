const express = require('express');
const Order = require('../models/Order');
const Customer = require('../models/Customer');
const ActivityLog = require('../models/ActivityLog');
const { getNextSequence } = require('../models/Counter');
const { requireAuth } = require('../middleware/auth');
const { syncCustomerStats, normalizeMobile } = require('../utils/customerStats');
const { emitOrderUpdate } = require('../utils/realtime');
const { dispatchOrderWhatsAppNotification } = require('../utils/whatsapp');
const {
  ITEM_STATUSES,
  ORDER_STATUSES,
  PAYMENT_METHODS,
} = require('../config/constants');

const router = express.Router();

function cleanTagCount(value) {
  const n = Math.floor(Number(value));
  return n >= 1 ? Math.min(10, n) : undefined;
}

function cleanBreakdown(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((b) => ({ name: String(b?.name || '').trim(), qty: Math.floor(Number(b?.qty) || 0) }))
    .filter((b) => b.name && b.qty > 0);
}

function isOrderCode(id) {
  const upper = String(id || '').trim().toUpperCase();
  return upper.startsWith('XP-') || upper.startsWith('FP-');
}

async function findOrderByParam(id, { populateCustomer = false, lean = false } = {}) {
  const query = isOrderCode(id)
    ? Order.findOne({ orderId: String(id).trim().toUpperCase() })
    : Order.findById(id);
  if (populateCustomer) query.populate('customer');
  if (lean) query.lean();
  return query;
}

// GET /api/orders?search=&status=&paymentStatus=&page=1&limit=30
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || '').trim();
    const paymentStatus = String(req.query.paymentStatus || '').trim();
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 30));

    const query = {};
    if (status && status !== 'All') {
      query.status = status;
    }
    if (paymentStatus && paymentStatus !== 'All') {
      query.paymentStatus = paymentStatus;
    }
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      query.$or = [
        { orderId: regex },
        { customerName: regex },
        { customerMobile: regex },
        { customerCode: regex },
      ];
    }

    const [orders, total] = await Promise.all([
      Order.find(query)
        .select('-photos')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Order.countDocuments(query),
    ]);

    res.json({
      orders,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/orders
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const {
      customerId,
      customerName,
      customerMobile,
      customerAddress,
      receivedDate,
      expectedDeliveryDate,
      specialInstructions,
      items,
      discount = 0,
      advancePayment = 0,
      paymentMethod = 'Cash',
      extraCharge = 0,
      pickupOrder = false,
      homeDelivery = false,
      bagCount = 0,
      tokenNumber = '',
      photos = [],
    } = req.body || {};

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Please add at least one clothing item to the order.' });
    }

    if (!expectedDeliveryDate) {
      return res.status(400).json({ message: 'Expected delivery date is required.' });
    }

    // Resolve existing customer or create a new customer seamlessly
    let customerDoc = null;
    if (customerId) {
      customerDoc = customerId.startsWith('CUST-')
        ? await Customer.findOne({ customerId })
        : await Customer.findById(customerId);
    }

    const cleanMobile = normalizeMobile(customerMobile);
    if (!customerDoc && cleanMobile) {
      customerDoc = await Customer.findOne({ mobile: cleanMobile });
    }

    if (!customerDoc) {
      if (!customerName || !cleanMobile) {
        return res.status(400).json({
          message: 'Customer name and mobile number are required for a new customer.',
        });
      }
      const custSeq = await getNextSequence('customerSeq', 1000);
      customerDoc = await Customer.create({
        customerId: `CUST-${custSeq}`,
        name: String(customerName).trim(),
        mobile: cleanMobile,
        address: customerAddress ? String(customerAddress).trim() : '',
      });

      await ActivityLog.create({
        type: 'CUSTOMER_CREATED',
        message: `Created customer ${customerDoc.name} (${customerDoc.customerId}) during order intake`,
        customer: customerDoc._id,
        customerName: customerDoc.name,
        actorName: req.admin.name,
      });
    }

    // Validate & normalize clothing items
    const sanitizedItems = items.map((item, idx) => {
      const category = String(item.category || '').trim().slice(0, 40) || 'Other';
      const serviceType = String(item.serviceType || '').trim() || 'Dry Cleaning';
      const quantity = Math.max(1, Number(item.quantity) || 1);
      const pricePerItem = Math.max(0, Number(item.pricePerItem) || 0);
      const status = ITEM_STATUSES.includes(item.status) ? item.status : 'Received';
      const name = String(item.name || '').trim() || `${category} #${idx + 1}`;
      return {
        category,
        name,
        quantity,
        serviceType,
        pricePerItem,
        totalPrice: Math.round(quantity * pricePerItem * 100) / 100,
        status,
        notes: item.notes ? String(item.notes).trim() : '',
        unit: item.unit === 'kg' ? 'kg' : 'pc',
        tagCount: cleanTagCount(item.tagCount),
        breakdown: cleanBreakdown(item.breakdown),
        updatedAt: new Date(),
      };
    });

    const orderSeq = await getNextSequence('orderSeq', 10000);
    const orderId = `XP-${orderSeq}`;

    const order = new Order({
      orderId,
      customer: customerDoc._id,
      customerCode: customerDoc.customerId,
      customerName: customerDoc.name,
      customerMobile: customerDoc.mobile,
      receivedDate: receivedDate ? new Date(receivedDate) : new Date(),
      expectedDeliveryDate: new Date(expectedDeliveryDate),
      specialInstructions: specialInstructions ? String(specialInstructions).trim() : '',
      items: sanitizedItems,
      discount: Math.max(0, Number(discount) || 0),
      extraCharge: Math.max(0, Number(extraCharge) || 0),
      tokenNumber: String(tokenNumber || '').trim().slice(0, 30),
      photos: (Array.isArray(photos) ? photos : [])
        .filter((p) => typeof p === 'string' && p.startsWith('data:image/jpeg;base64,') && p.length < 400000)
        .slice(0, 4),
      pickupOrder: Boolean(pickupOrder),
      homeDelivery: Boolean(homeDelivery),
      bagCount: Math.max(0, Math.floor(Number(bagCount) || 0)),
      advancePayment: Math.max(0, Number(advancePayment) || 0),
      subtotal: 0,
      totalBill: 0,
      remainingPayment: 0,
      createdBy: req.admin._id,
      timeline: [
        {
          title: 'Order Created',
          description: `Received ${sanitizedItems.reduce(
            (sum, i) =>
              sum + (i.unit === 'kg' ? i.breakdown.reduce((n, b) => n + b.qty, 0) : i.quantity),
            0
          )} clothing item(s)`,
          status: 'Received',
          actor: req.admin.name,
          timestamp: new Date(),
        },
      ],
    });

    Order.recalculateOrderFinancials(order);

    if (order.advancePayment > 0) {
      order.paymentHistory.push({
        amount: order.advancePayment,
        method: PAYMENT_METHODS.includes(paymentMethod) ? paymentMethod : 'Cash',
        note: 'Advance payment at order creation',
        recordedBy: req.admin.name,
        recordedAt: new Date(),
      });
    }

    await order.save();
    await syncCustomerStats(customerDoc._id);

    await ActivityLog.create({
      type: 'ORDER_CREATED',
      message: `Created order ${order.orderId} for ${customerDoc.name} (₹${order.totalBill})`,
      customer: customerDoc._id,
      customerName: customerDoc.name,
      order: order._id,
      orderId: order.orderId,
      actorName: req.admin.name,
      metadata: { totalBill: order.totalBill, itemsCount: order.items.length },
    });

    const trackingBaseUrl = req.headers.origin || process.env.CLIENT_URL || '';
    const whatsappNotification = await dispatchOrderWhatsAppNotification(order, {
      eventType: 'order_created',
      trackingBaseUrl,
    });

    if (whatsappNotification.autoSent) {
      order.timeline.unshift({
        title: `WhatsApp Confirmation Sent (${order.customerMobile})`,
        description: `Order confirmation sent automatically from Admin WhatsApp`,
        status: order.status,
        actor: 'WhatsApp Bot',
        timestamp: new Date(),
      });
      await order.save();
    }

    emitOrderUpdate(order.toObject(), 'order:created');

    res.status(201).json({ order, whatsappNotification });
  } catch (err) {
    next(err);
  }
});

// GET /api/orders/:id
router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const order = await findOrderByParam(req.params.id, { populateCustomer: true, lean: true });

    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    res.json({ order });
  } catch (err) {
    next(err);
  }
});

// PUT /api/orders/:id (update order info / clothing items)
router.put('/:id', requireAuth, async (req, res, next) => {
  try {
    const order = await findOrderByParam(req.params.id);

    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    const { expectedDeliveryDate, specialInstructions, discount, items } = req.body || {};

    if (expectedDeliveryDate) {
      order.expectedDeliveryDate = new Date(expectedDeliveryDate);
    }
    if (specialInstructions !== undefined) {
      order.specialInstructions = String(specialInstructions).trim();
    }
    if (discount !== undefined) {
      order.discount = Math.max(0, Number(discount) || 0);
    }
    if (Array.isArray(items) && items.length > 0) {
      order.items = items.map((item, idx) => ({
        _id: item._id || undefined,
        unit: item.unit === 'kg' ? 'kg' : 'pc',
        tagCount: cleanTagCount(item.tagCount),
        breakdown: cleanBreakdown(item.breakdown),
        category: String(item.category || '').trim().slice(0, 40) || 'Other',
        name: String(item.name || '').trim() || `Item #${idx + 1}`,
        quantity: Math.max(1, Number(item.quantity) || 1),
        serviceType: String(item.serviceType || '').trim() || 'Normal Wash',
        pricePerItem: Math.max(0, Number(item.pricePerItem) || 0),
        totalPrice: Math.round(Math.max(1, Number(item.quantity) || 1) * Math.max(0, Number(item.pricePerItem) || 0) * 100) / 100,
        status: ITEM_STATUSES.includes(item.status) ? item.status : 'Received',
        notes: item.notes ? String(item.notes).trim() : '',
        updatedAt: new Date(),
      }));
    }

    Order.recalculateOrderFinancials(order);
    order.timeline.unshift({
      title: 'Order Updated',
      description: 'Order items or instructions updated',
      status: order.status,
      actor: req.admin.name,
      timestamp: new Date(),
    });

    await order.save();
    await syncCustomerStats(order.customer);

    const trackingBaseUrl = req.headers.origin || process.env.CLIENT_URL || '';
    const whatsappNotification = await dispatchOrderWhatsAppNotification(order, {
      trackingBaseUrl,
    });

    if (whatsappNotification.autoSent) {
      order.timeline.unshift({
        title: `WhatsApp Sent (${order.customerMobile})`,
        description: `Automated status alert sent for order ${order.orderId} → ${order.status}`,
        status: order.status,
        actor: 'WhatsApp Bot',
        timestamp: new Date(),
      });
      await order.save();
    }

    emitOrderUpdate(order.toObject(), 'order:updated');

    res.json({ order, whatsappNotification });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/orders/:id/items/:itemId/status (INDIVIDUAL CLOTHING TRACKING)
router.patch('/:id/items/:itemId/status', requireAuth, async (req, res, next) => {
  try {
    const { id, itemId } = req.params;
    const { status, notes } = req.body || {};

    if (!ITEM_STATUSES.includes(status)) {
      return res.status(400).json({ message: `Invalid item status. Allowed: ${ITEM_STATUSES.join(', ')}` });
    }

    const order = await findOrderByParam(id);

    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    const item = order.items.id(itemId);
    if (!item) {
      return res.status(404).json({ message: 'Clothing item not found in this order.' });
    }

    const previousOrderStatus = order.status;
    const previousStatus = item.status;
    item.status = status;
    item.updatedAt = new Date();
    if (notes !== undefined) item.notes = String(notes).trim();

    // Re-evaluate automatic order status unless manually cancelled
    if (order.status !== 'Cancelled') {
      order.statusOverridden = false;
      order.status = Order.computeOrderStatusFromItems(order.items);
      if (order.status === 'Delivered' && !order.deliveredDate) {
        order.deliveredDate = new Date();
      }
    }

    order.timeline.unshift({
      title: `${item.name} → ${status}`,
      description: `Changed from ${previousStatus} to ${status} (Qty: ${item.quantity}, ${item.serviceType})`,
      status,
      itemId: item._id,
      itemName: item.name,
      actor: req.admin.name,
      timestamp: new Date(),
    });

    await order.save();
    await syncCustomerStats(order.customer);

    await ActivityLog.create({
      type: 'ITEM_STATUS_UPDATED',
      message: `${order.orderId}: "${item.name}" marked as ${status}`,
      customer: order.customer,
      customerName: order.customerName,
      order: order._id,
      orderId: order.orderId,
      actorName: req.admin.name,
      metadata: { itemId: item._id, itemName: item.name, previousStatus, status },
    });

    const trackingBaseUrl = req.headers.origin || process.env.CLIENT_URL || '';
    const whatsappNotification = await dispatchOrderWhatsAppNotification(order, {
      itemChanged: item,
      orderStatusChanged: previousOrderStatus !== order.status,
      trackingBaseUrl,
    });

    if (whatsappNotification.autoSent) {
      order.timeline.unshift({
        title: `WhatsApp Sent (${order.customerMobile})`,
        description: `Automated status alert sent for ${item.name} → ${status}`,
        status,
        actor: 'WhatsApp Bot',
        timestamp: new Date(),
      });
      await order.save();
    }

    emitOrderUpdate(order.toObject(), 'order:item_updated');

    res.json({ order, updatedItem: item, whatsappNotification });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/orders/:id/items/bulk-status (Move all items in order to a status)
router.patch('/:id/items/bulk-status', requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body || {};

    if (!ITEM_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Invalid item status.' });
    }

    const order = await findOrderByParam(id);

    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    const now = new Date();
    for (const item of order.items) {
      item.status = status;
      item.updatedAt = now;
    }

    order.statusOverridden = false;
    order.status = Order.computeOrderStatusFromItems(order.items);
    if (order.status === 'Delivered' && !order.deliveredDate) {
      order.deliveredDate = now;
    }

    order.timeline.unshift({
      title: `All Items → ${status}`,
      description: `Updated all ${order.items.length} clothing item(s) to ${status}`,
      status: order.status,
      actor: req.admin.name,
      timestamp: now,
    });

    await order.save();
    await syncCustomerStats(order.customer);

    await ActivityLog.create({
      type: 'ORDER_STATUS_UPDATED',
      message: `${order.orderId}: All items updated to ${status}`,
      customer: order.customer,
      customerName: order.customerName,
      order: order._id,
      orderId: order.orderId,
      actorName: req.admin.name,
    });

    const trackingBaseUrl = req.headers.origin || process.env.CLIENT_URL || '';
    const whatsappNotification = await dispatchOrderWhatsAppNotification(order, {
      trackingBaseUrl,
    });

    if (whatsappNotification.autoSent) {
      order.timeline.unshift({
        title: `WhatsApp Sent (${order.customerMobile})`,
        description: `Automated status alert sent for order ${order.orderId} → ${order.status}`,
        status: order.status,
        actor: 'WhatsApp Bot',
        timestamp: new Date(),
      });
      await order.save();
    }

    emitOrderUpdate(order.toObject(), 'order:updated');

    res.json({ order, whatsappNotification });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/orders/:id/status (Order-level status update)
router.patch('/:id/status', requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, syncItems = false } = req.body || {};

    if (!ORDER_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Invalid order status.' });
    }

    const order = await findOrderByParam(id);

    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    const previousStatus = order.status;
    order.status = status;
    order.statusOverridden = true;

    if (syncItems) {
      const mapOrderToItem = {
        Received: 'Received',
        'In Progress': 'Washing',
        'Ready for Pickup': 'Ready',
        Delivered: 'Delivered',
      };
      const mapped = mapOrderToItem[status];
      if (mapped) {
        for (const item of order.items) {
          item.status = mapped;
          item.updatedAt = new Date();
        }
        order.statusOverridden = false;
      }
    }

    if (status === 'Delivered' && !order.deliveredDate) {
      order.deliveredDate = new Date();
    }

    order.timeline.unshift({
      title: `Order Status → ${status}`,
      description: `Order moved from ${previousStatus} to ${status}`,
      status,
      actor: req.admin.name,
      timestamp: new Date(),
    });

    await order.save();
    await syncCustomerStats(order.customer);

    await ActivityLog.create({
      type: 'ORDER_STATUS_UPDATED',
      message: `Order ${order.orderId} marked as ${status}`,
      customer: order.customer,
      customerName: order.customerName,
      order: order._id,
      orderId: order.orderId,
      actorName: req.admin.name,
    });

    const trackingBaseUrl = req.headers.origin || process.env.CLIENT_URL || '';
    const whatsappNotification = await dispatchOrderWhatsAppNotification(order, {
      trackingBaseUrl,
    });

    if (whatsappNotification.autoSent) {
      order.timeline.unshift({
        title: `WhatsApp Sent (${order.customerMobile})`,
        description: `Automated status alert sent for order ${order.orderId} → ${order.status}`,
        status: order.status,
        actor: 'WhatsApp Bot',
        timestamp: new Date(),
      });
      await order.save();
    }

    emitOrderUpdate(order.toObject(), 'order:updated');

    res.json({ order, whatsappNotification });
  } catch (err) {
    next(err);
  }
});

// POST /api/orders/:id/payments (Record additional or final payment)
router.post('/:id/payments', requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { amount, method = 'Cash', note = '' } = req.body || {};
    const payAmount = Math.round((Number(amount) || 0) * 100) / 100;

    if (payAmount <= 0) {
      return res.status(400).json({ message: 'Payment amount must be greater than 0.' });
    }

    const order = await findOrderByParam(id);

    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    if (order.remainingPayment <= 0) {
      return res.status(400).json({ message: 'This order is already fully paid.' });
    }

    const acceptedAmount = Math.min(payAmount, order.remainingPayment);
    order.advancePayment = Math.round((order.advancePayment + acceptedAmount) * 100) / 100;
    Order.recalculateOrderFinancials(order);

    const validMethod = PAYMENT_METHODS.includes(method) ? method : 'Cash';
    order.paymentHistory.push({
      amount: acceptedAmount,
      method: validMethod,
      note: String(note || '').trim(),
      recordedBy: req.admin.name,
      recordedAt: new Date(),
    });

    order.timeline.unshift({
      title: `Payment Recorded (₹${acceptedAmount})`,
      description: `Paid via ${validMethod}. Remaining balance: ₹${order.remainingPayment}`,
      status: order.paymentStatus,
      actor: req.admin.name,
      timestamp: new Date(),
    });

    await order.save();
    await syncCustomerStats(order.customer);

    await ActivityLog.create({
      type: 'PAYMENT_RECORDED',
      message: `Recorded ₹${acceptedAmount} (${validMethod}) for ${order.orderId}`,
      customer: order.customer,
      customerName: order.customerName,
      order: order._id,
      orderId: order.orderId,
      actorName: req.admin.name,
      metadata: { amount: acceptedAmount, method: validMethod },
    });

    emitOrderUpdate(order.toObject(), 'order:payment_updated');

    res.json({ order });
  } catch (err) {
    next(err);
  }
});

// POST /api/orders/:id/notify-whatsapp (Manual or custom WhatsApp alert)
router.post('/:id/notify-whatsapp', requireAuth, async (req, res, next) => {
  try {
    const order = await findOrderByParam(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    const { customMessage = '' } = req.body || {};
    const trackingBaseUrl = req.headers.origin || process.env.CLIENT_URL || '';
    const whatsappNotification = await dispatchOrderWhatsAppNotification(order, {
      trackingBaseUrl,
      force: true,
      customMessage,
    });

    order.timeline.unshift({
      title: whatsappNotification.autoSent
        ? `WhatsApp Sent (${order.customerMobile})`
        : `WhatsApp Update Prepared (${order.customerMobile})`,
      description: whatsappNotification.autoSent
        ? `Sent status message (${order.status}) to customer`
        : `Prepared WhatsApp message from admin number`,
      status: order.status,
      actor: req.admin.name,
      timestamp: new Date(),
    });
    await order.save();

    res.json({ order, whatsappNotification });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
