const mongoose = require('mongoose');

const GarmentPriceSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Garment name is required'], trim: true },
    // Lower-cased name, so "Baby Frock" and "baby frock" are one item
    nameKey: { type: String, required: true },
    // Free text so the shop can create its own categories and services
    group: { type: String, trim: true, default: 'other', maxlength: 40 },
    serviceType: { type: String, required: true, trim: true, maxlength: 40 },
    unit: { type: String, enum: ['pc', 'kg', 'count'], default: 'pc' },
    price: { type: Number, required: [true, 'Price is required'], min: 0 },
    // How many tags one piece prints (e.g. 2 for kurta + pajama). Empty = work it out from the name.
    tagCount: { type: Number, min: 1, max: 10 },
  },
  { timestamps: true }
);

GarmentPriceSchema.index({ nameKey: 1, serviceType: 1 }, { unique: true });

module.exports = mongoose.model('GarmentPrice', GarmentPriceSchema);
