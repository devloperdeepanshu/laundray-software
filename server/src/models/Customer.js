const mongoose = require('mongoose');

const CustomerSchema = new mongoose.Schema(
  {
    customerId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
    },
    mobile: {
      type: String,
      required: [true, 'Mobile number is required'],
      unique: true,
      trim: true,
      index: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    whatsappNumber: { type: String, trim: true, default: '' },
    source: { type: String, trim: true, default: '' },
    // Percent taken off every new order for this customer
    permanentDiscount: { type: Number, default: 0, min: 0, max: 100 },
    openingBalance: { type: Number, default: 0, min: 0 },
    totalOrders: {
      type: Number,
      default: 0,
    },
    totalSpent: {
      type: Number,
      default: 0,
    },
    pendingBalance: {
      type: Number,
      default: 0,
    },
    lastOrderAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

CustomerSchema.index({ name: 'text', mobile: 'text', customerId: 'text' });

module.exports = mongoose.model('Customer', CustomerSchema);
