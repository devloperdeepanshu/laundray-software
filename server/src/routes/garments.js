const express = require('express');
const GarmentPrice = require('../models/GarmentPrice');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// GET /api/garments
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const garments = await GarmentPrice.find().sort({ name: 1 }).lean();
    res.json({ garments });
  } catch (err) {
    next(err);
  }
});

// POST /api/garments/bulk  { items: [{ name, group, serviceType, unit, price }] }
// Same name + service updates the existing price instead of adding a duplicate.
router.post('/bulk', requireAuth, async (req, res, next) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 500) : [];
    if (items.length === 0) {
      return res.status(400).json({ message: 'Add at least one garment.' });
    }

    const docs = items.map((item) => {
      const name = String(item?.name || '').trim();
      return new GarmentPrice({
        name,
        // Same name may exist once per category, e.g. "Clothes" for Men and for Kids
        nameKey: `${name.toLowerCase()}|${item?.group || 'other'}`,
        group: item?.group || 'other',
        serviceType: item?.serviceType,
        unit: item?.unit,
        price: item?.price === '' ? undefined : item?.price,
      });
    });
    // Validate every row first so a bad row does not leave a half-saved batch
    await Promise.all(docs.map((d) => d.validate()));

    const garments = [];
    for (const d of docs) {
      const { _id, ...data } = d.toObject();
      garments.push(
        await GarmentPrice.findOneAndUpdate(
          {
            nameKey: { $in: [data.nameKey, data.name.toLowerCase()] },
            group: data.group,
            serviceType: data.serviceType,
          },
          { $set: data },
          { upsert: true, new: true }
        ).lean()
      );
    }
    res.status(201).json({ garments });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
