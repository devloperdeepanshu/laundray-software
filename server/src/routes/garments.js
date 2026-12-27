const express = require('express');
const GarmentPrice = require('../models/GarmentPrice');
const seedGarments = require('../utils/seedGarments');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function requireOwner(req, res, next) {
  if (req.admin.role === 'staff') {
    return res.status(403).json({ message: 'Only the shop admin can change or remove items.' });
  }
  return next();
}

// GET /api/garments
router.get('/', requireAuth, async (req, res, next) => {
  try {
    await seedGarments();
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
        tagCount: item?.tagCount ? Math.min(10, Math.max(1, Math.floor(Number(item.tagCount)) || 1)) : undefined,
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

// PUT /api/garments/:id
router.put('/:id', requireAuth, requireOwner, async (req, res, next) => {
  try {
    const garment = await GarmentPrice.findById(req.params.id);
    if (!garment) return res.status(404).json({ message: 'Item not found.' });

    for (const field of ['name', 'group', 'serviceType', 'unit', 'price']) {
      const value = req.body?.[field];
      if (value !== undefined && value !== '') garment[field] = value;
    }
    if (req.body && 'tagCount' in req.body) {
      const n = Math.floor(Number(req.body.tagCount));
      // Empty clears it, so the tag count goes back to automatic
      garment.tagCount = n >= 1 ? Math.min(10, n) : undefined;
    }
    garment.nameKey = `${garment.name.toLowerCase()}|${garment.group}`;
    await garment.save();
    res.json({ garment });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/garments/:id  (past orders keep their own copy of the item)
router.delete('/:id', requireAuth, requireOwner, async (req, res, next) => {
  try {
    const garment = await GarmentPrice.findByIdAndDelete(req.params.id);
    if (!garment) return res.status(404).json({ message: 'Item not found.' });
    res.json({ garment });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
