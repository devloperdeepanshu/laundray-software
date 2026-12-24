const mongoose = require('mongoose');
const { ACTIVE_SERVICE_TYPES } = require('../config/constants');

const GarmentPriceSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Garment name is required'], trim: true },
    // Lower-cased name, so "Baby Frock" and "baby frock" are one item
    nameKey: { type: String, required: true },
    group: {
      type: String,
      enum: ['mens', 'womens', 'kids', 'household', 'shoes_bags', 'other'],
      default: 'other',
    },
    serviceType: { type: String, enum: ACTIVE_SERVICE_TYPES, required: true },
    unit: { type: String, enum: ['pc', 'kg'], default: 'pc' },
    price: { type: Number, required: [true, 'Price is required'], min: 0 },
  },
  { timestamps: true }
);

GarmentPriceSchema.index({ nameKey: 1, serviceType: 1 }, { unique: true });

module.exports = mongoose.model('GarmentPrice', GarmentPriceSchema);
