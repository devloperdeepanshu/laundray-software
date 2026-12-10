const mongoose = require('mongoose');

const ActivityLogSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: [
        'CUSTOMER_CREATED',
        'CUSTOMER_UPDATED',
        'ORDER_CREATED',
        'ITEM_STATUS_UPDATED',
        'ORDER_STATUS_UPDATED',
        'PAYMENT_RECORDED',
      ],
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      default: null,
    },
    customerName: {
      type: String,
      default: '',
    },
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      default: null,
    },
    orderId: {
      type: String,
      default: '',
    },
    actorName: {
      type: String,
      default: 'Admin',
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ActivityLog', ActivityLogSchema);
