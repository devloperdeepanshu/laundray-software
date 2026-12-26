const express = require('express');
const GarmentPrice = require('../models/GarmentPrice');
const seedGarments = require('../utils/seedGarments');
const Order = require('../models/Order');
const Customer = require('../models/Customer');
const ShopSettings = require('../models/ShopSettings');
const { normalizeMobile } = require('../utils/customerStats');
const { normalizeWhatsAppPhone } = require('../utils/whatsapp');
const {
  CLOTHING_CATEGORIES,
  ACTIVE_SERVICE_TYPES,
  ITEM_STATUSES,
  ORDER_STATUSES,
  SHOP_INFO,
  getSuggestedPrice,
} = require('../config/constants');

const router = express.Router();

function formatPublicOrder(order) {
  return {
    orderId: order.orderId,
    customerCode: order.customerCode,
    customerName: order.customerName,
    customerMobile: order.customerMobile,
    receivedDate: order.receivedDate,
    expectedDeliveryDate: order.expectedDeliveryDate,
    deliveredDate: order.deliveredDate,
    specialInstructions: order.specialInstructions,
    status: order.status,
    subtotal: order.subtotal,
    discount: order.discount,
    extraCharge: order.extraCharge,
    totalBill: order.totalBill,
    advancePayment: order.advancePayment,
    remainingPayment: order.remainingPayment,
    paymentStatus: order.paymentStatus,
    items: (order.items || []).map((item) => ({
      _id: item._id,
      category: item.category,
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      serviceType: item.serviceType,
      pricePerItem: item.pricePerItem,
      totalPrice: item.totalPrice,
      status: item.status,
      notes: item.notes,
      updatedAt: item.updatedAt,
    })),
    timeline: (order.timeline || []).slice(0, 20),
    updatedAt: order.updatedAt,
  };
}

const RATE_SECTIONS = [
  ['mens', "Men's Wear"],
  ['womens', "Women's Wear"],
  ['kids', 'Kids'],
  ['household', 'Household'],
  ['bag', 'Bags'],
  ['shoes', 'Shoes'],
  ['toy', 'Toys'],
  ['additional', 'Additional Services'],
  ['other', 'Others'],
];

// The public price list comes from the same items the shop bills with
async function buildRateSections() {
  await seedGarments();
  const garments = await GarmentPrice.find({ unit: { $ne: 'count' } })
    .sort({ serviceType: 1, name: 1 })
    .lean();
  const known = new Set(RATE_SECTIONS.map(([id]) => id));
  const custom = [...new Set(garments.map((g) => g.group))].filter((id) => !known.has(id));

  return [...RATE_SECTIONS, ...custom.map((id) => [id, id])]
    .map(([id, title]) => ({
      id,
      title,
      items: garments
        .filter((g) => g.group === id)
        .map((g) => ({
          name: `${g.name} · ${g.serviceType}`,
          price: `₹${g.price}${g.unit === 'kg' ? ' / kg' : ''}`,
        })),
    }))
    .filter((section) => section.items.length > 0);
}

// GET /api/portal/catalog
router.get('/catalog', async (req, res, next) => {
  try {
    const settings = await ShopSettings.getSettings();
    const rateCard = CLOTHING_CATEGORIES.filter((c) => c !== 'Other').map((category) => {
      const prices = {};
      for (const service of ACTIVE_SERVICE_TYPES) {
        prices[service] = getSuggestedPrice(category, service);
      }
      return { category, prices };
    });

    res.json({
      shop: {
        ...SHOP_INFO,
        whatsappNumber: settings.adminWhatsappNumber || '',
        whatsappLinkNumber: normalizeWhatsAppPhone(
          settings.adminWhatsappNumber,
          settings.defaultCountryCode || '91'
        ),
      },
      categories: CLOTHING_CATEGORIES,
      services: ACTIVE_SERVICE_TYPES,
      itemStatuses: ITEM_STATUSES,
      orderStatuses: ORDER_STATUSES,
      rateCard,
      rateSections: await buildRateSections(),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/portal/track/:orderId
router.get('/track/:orderId', async (req, res, next) => {
  try {
    const cleanId = String(req.params.orderId || '').trim().toUpperCase();
    if (!cleanId) {
      return res.status(400).json({ message: 'Please provide an Order ID.' });
    }

    const order = await Order.findOne({ orderId: cleanId }).lean();
    if (!order) {
      return res.status(404).json({
        message: `No laundry order found with ID "${cleanId}". Please double-check your receipt.`,
      });
    }

    res.json({ order: formatPublicOrder(order) });
  } catch (err) {
    next(err);
  }
});

// GET /api/portal/lookup?mobile=9876543210
router.get('/lookup', async (req, res, next) => {
  try {
    const mobile = normalizeMobile(req.query.mobile);
    if (!mobile || mobile.length < 6) {
      return res.status(400).json({ message: 'Please enter a valid mobile number.' });
    }

    // Match exact or trailing digits (helps with +91 / country-code variations)
    const escaped = mobile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const customer = await Customer.findOne({
      $or: [{ mobile }, { mobile: new RegExp(`${escaped}$`) }],
    }).lean();

    if (!customer) {
      return res.status(404).json({
        message: `No customer orders found for mobile number "${mobile}".`,
      });
    }

    const orders = await Order.find({ customer: customer._id })
      .sort({ receivedDate: -1 })
      .lean();

    res.json({
      customer: {
        customerId: customer.customerId,
        name: customer.name,
        mobile: customer.mobile,
        totalOrders: customer.totalOrders,
        totalSpent: customer.totalSpent,
        pendingBalance: customer.pendingBalance,
      },
      orders: orders.map(formatPublicOrder),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
