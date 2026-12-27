const mongoose = require('mongoose');
const {
  ITEM_STATUSES,
  ORDER_STATUSES,
  PAYMENT_METHODS,
} = require('../config/constants');

const ClothingItemSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      trim: true,
      maxlength: 40,
      required: true,
    },
    name: {
      type: String,
      required: [true, 'Clothing item name is required'],
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    serviceType: {
      type: String,
      trim: true,
      maxlength: 40,
      required: true,
    },
    pricePerItem: {
      type: Number,
      required: true,
      min: 0,
    },
    totalPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ITEM_STATUSES,
      default: 'Received',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    unit: { type: String, enum: ['pc', 'kg'], default: 'pc' },
    // Tags printed per piece of this item (unset = automatic from the item name)
    tagCount: { type: Number, min: 1, max: 10 },
    // Optional piece count for items billed by weight
    breakdown: {
      type: [{ _id: false, name: { type: String, trim: true }, qty: { type: Number, min: 1 } }],
      default: [],
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const PaymentRecordSchema = new mongoose.Schema(
  {
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    method: {
      type: String,
      enum: PAYMENT_METHODS,
      default: 'Cash',
    },
    note: {
      type: String,
      trim: true,
      default: '',
    },
    recordedAt: {
      type: Date,
      default: Date.now,
    },
    recordedBy: {
      type: String,
      default: 'Admin',
    },
  },
  { _id: true }
);

const TimelineEventSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    description: { type: String, default: '' },
    status: { type: String, default: '' },
    itemId: { type: mongoose.Schema.Types.ObjectId, default: null },
    itemName: { type: String, default: '' },
    actor: { type: String, default: 'System' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: true }
);

const OrderSchema = new mongoose.Schema(
  {
    orderId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
      index: true,
    },
    customerCode: {
      type: String,
      required: true,
    },
    customerName: {
      type: String,
      required: true,
      trim: true,
    },
    customerMobile: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    receivedDate: {
      type: Date,
      default: Date.now,
    },
    expectedDeliveryDate: {
      type: Date,
      required: [true, 'Expected delivery date is required'],
    },
    deliveredDate: {
      type: Date,
      default: null,
    },
    specialInstructions: {
      type: String,
      trim: true,
      default: '',
    },
    items: {
      type: [ClothingItemSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'At least one clothing item is required',
      },
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
    discount: {
      type: Number,
      default: 0,
      min: 0,
    },
    extraCharge: {
      type: Number,
      default: 0,
      min: 0,
    },
    tokenNumber: { type: String, trim: true, default: '', maxlength: 30 },
    // Small compressed JPEG data URLs taken at intake
    photos: { type: [String], default: [] },
    pickupOrder: { type: Boolean, default: false },
    homeDelivery: { type: Boolean, default: false },
    bagCount: { type: Number, default: 0, min: 0 },
    totalBill: {
      type: Number,
      required: true,
      min: 0,
    },
    advancePayment: {
      type: Number,
      default: 0,
      min: 0,
    },
    remainingPayment: {
      type: Number,
      required: true,
      min: 0,
    },
    paymentStatus: {
      type: String,
      enum: ['Unpaid', 'Partial', 'Paid'],
      default: 'Unpaid',
    },
    paymentHistory: {
      type: [PaymentRecordSchema],
      default: [],
    },
    status: {
      type: String,
      enum: ORDER_STATUSES,
      default: 'Received',
      index: true,
    },
    statusOverridden: {
      type: Boolean,
      default: false,
    },
    timeline: {
      type: [TimelineEventSchema],
      default: [],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
    },
  },
  { timestamps: true }
);

function computeOrderStatusFromItems(items) {
  if (!items || items.length === 0) return 'Received';
  const statuses = items.map((i) => i.status);
  if (statuses.every((s) => s === 'Delivered')) return 'Delivered';
  if (statuses.every((s) => s === 'Ready' || s === 'Delivered')) return 'Ready for Pickup';
  if (statuses.some((s) => s === 'Ready' || s === 'Delivered')) return 'Partially Ready';
  if (statuses.every((s) => s === 'Received')) return 'Received';
  return 'In Progress';
}

function recalculateOrderFinancials(order) {
  let subtotal = 0;
  for (const item of order.items) {
    const qty = Math.max(1, Number(item.quantity) || 1);
    const price = Math.max(0, Number(item.pricePerItem) || 0);
    item.quantity = qty;
    item.pricePerItem = price;
    item.totalPrice = Math.round(qty * price * 100) / 100;
    subtotal += item.totalPrice;
  }
  order.subtotal = Math.round(subtotal * 100) / 100;
  const discount = Math.max(0, Math.min(order.subtotal, Number(order.discount) || 0));
  order.discount = discount;
  const extraCharge = Math.max(0, Number(order.extraCharge) || 0);
  order.extraCharge = extraCharge;
  order.totalBill = Math.max(0, Math.round((order.subtotal - discount + extraCharge) * 100) / 100);

  const paidTotal = Math.max(0, Number(order.advancePayment) || 0);
  order.advancePayment = Math.min(order.totalBill, Math.round(paidTotal * 100) / 100);
  order.remainingPayment = Math.max(0, Math.round((order.totalBill - order.advancePayment) * 100) / 100);

  if (order.totalBill === 0 || order.remainingPayment === 0) {
    order.paymentStatus = 'Paid';
  } else if (order.advancePayment > 0) {
    order.paymentStatus = 'Partial';
  } else {
    order.paymentStatus = 'Unpaid';
  }

  if (!order.statusOverridden && order.status !== 'Cancelled') {
    order.status = computeOrderStatusFromItems(order.items);
  }
  if (order.status === 'Delivered' && !order.deliveredDate) {
    order.deliveredDate = new Date();
  }
}

OrderSchema.statics.computeOrderStatusFromItems = computeOrderStatusFromItems;
OrderSchema.statics.recalculateOrderFinancials = recalculateOrderFinancials;

module.exports = mongoose.model('Order', OrderSchema);
