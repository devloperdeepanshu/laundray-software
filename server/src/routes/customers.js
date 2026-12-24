const express = require('express');
const Customer = require('../models/Customer');
const Order = require('../models/Order');
const ActivityLog = require('../models/ActivityLog');
const { getNextSequence } = require('../models/Counter');
const { requireAuth } = require('../middleware/auth');
const { normalizeMobile } = require('../utils/customerStats');
const { emitDashboardRefresh } = require('../utils/realtime');

const router = express.Router();

// GET /api/customers?search=&page=1&limit=25
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 30));

    const query = {};
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      query.$or = [{ name: regex }, { mobile: regex }, { customerId: regex }, { email: regex }];
    }

    const [customers, total] = await Promise.all([
      Customer.find(query)
        .sort({ lastOrderAt: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Customer.countDocuments(query),
    ]);

    res.json({
      customers,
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

// POST /api/customers
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { name, mobile, email, address, notes, whatsappNumber, source, permanentDiscount, openingBalance } =
      req.body || {};
    const cleanMobile = normalizeMobile(mobile);

    if (!name || !cleanMobile) {
      return res.status(400).json({ message: 'Customer name and mobile number are required.' });
    }

    const existing = await Customer.findOne({ mobile: cleanMobile });
    if (existing) {
      return res.status(409).json({
        message: `A customer with mobile ${cleanMobile} already exists (${existing.customerId}).`,
        customer: existing,
      });
    }

    const seq = await getNextSequence('customerSeq', 1000);
    const customerId = `CUST-${seq}`;

    const customer = await Customer.create({
      customerId,
      name: String(name).trim(),
      mobile: cleanMobile,
      email: email ? String(email).trim().toLowerCase() : '',
      address: address ? String(address).trim() : '',
      notes: notes ? String(notes).trim() : '',
      whatsappNumber: normalizeMobile(whatsappNumber),
      source: source ? String(source).trim() : '',
      permanentDiscount: Math.min(100, Math.max(0, Number(permanentDiscount) || 0)),
      openingBalance: Math.max(0, Number(openingBalance) || 0),
      pendingBalance: Math.max(0, Number(openingBalance) || 0),
    });

    await ActivityLog.create({
      type: 'CUSTOMER_CREATED',
      message: `Added new customer ${customer.name} (${customer.customerId})`,
      customer: customer._id,
      customerName: customer.name,
      actorName: req.admin.name,
    });

    emitDashboardRefresh('customer_created');

    res.status(201).json({ customer });
  } catch (err) {
    next(err);
  }
});

// GET /api/customers/:id
router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const customer =
      id.startsWith('CUST-')
        ? await Customer.findOne({ customerId: id }).lean()
        : await Customer.findById(id).lean();

    if (!customer) {
      return res.status(404).json({ message: 'Customer not found.' });
    }

    const [orders, activities] = await Promise.all([
      Order.find({ customer: customer._id }).select('-photos').sort({ receivedDate: -1 }).lean(),
      ActivityLog.find({ customer: customer._id }).sort({ createdAt: -1 }).limit(30).lean(),
    ]);

    res.json({ customer, orders, activities });
  } catch (err) {
    next(err);
  }
});

// PUT /api/customers/:id
router.put('/:id', requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const customer = id.startsWith('CUST-')
      ? await Customer.findOne({ customerId: id })
      : await Customer.findById(id);

    if (!customer) {
      return res.status(404).json({ message: 'Customer not found.' });
    }

    const { name, mobile, email, address, notes } = req.body || {};
    if (mobile !== undefined) {
      const cleanMobile = normalizeMobile(mobile);
      if (!cleanMobile) {
        return res.status(400).json({ message: 'Mobile number cannot be empty.' });
      }
      const duplicate = await Customer.findOne({
        mobile: cleanMobile,
        _id: { $ne: customer._id },
      });
      if (duplicate) {
        return res.status(409).json({
          message: `Another customer (${duplicate.name}) already uses mobile ${cleanMobile}.`,
        });
      }
      customer.mobile = cleanMobile;
    }

    if (name !== undefined && String(name).trim()) {
      customer.name = String(name).trim();
    }
    if (email !== undefined) customer.email = String(email).trim().toLowerCase();
    if (address !== undefined) customer.address = String(address).trim();
    if (notes !== undefined) customer.notes = String(notes).trim();

    await customer.save();

    // Keep customer snapshot in orders synced
    await Order.updateMany(
      { customer: customer._id },
      {
        customerName: customer.name,
        customerMobile: customer.mobile,
      }
    );

    await ActivityLog.create({
      type: 'CUSTOMER_UPDATED',
      message: `Updated details for ${customer.name} (${customer.customerId})`,
      customer: customer._id,
      customerName: customer.name,
      actorName: req.admin.name,
    });

    emitDashboardRefresh('customer_updated');

    res.json({ customer });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
