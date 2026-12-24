const express = require('express');
const GarmentPrice = require('../models/GarmentPrice');
const ShopSettings = require('../models/ShopSettings');
const DEFAULT_GARMENTS = require('../config/defaultGarments.json');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// Copies the starter list into the database once, so the shop can edit or remove any of it
async function seedDefaults() {
  const settings = await ShopSettings.getSettings();
  if (settings.garmentsSeeded) return;
  await GarmentPrice.updateMany({ group: 'shoes_bags' }, { $set: { group: 'bag' } });
  await GarmentPrice.bulkWrite(
    DEFAULT_GARMENTS.map((g) => {
      const nameKey = `${g.name.toLowerCase()}|${g.group}`;
      return {
        updateOne: {
          // Items the shop already saved are left untouched
          filter: {
            nameKey: { $in: [nameKey, g.name.toLowerCase()] },
            group: g.group,
            serviceType: g.serviceType,
          },
          update: { $setOnInsert: { name: g.name, unit: g.unit, price: g.price, nameKey } },
          upsert: true,
        },
      };
    })
  );
  await ShopSettings.updateOne({ key: 'default' }, { $set: { garmentsSeeded: true } });
}

function requireOwner(req, res, next) {
  if (req.admin.role === 'staff') {
    return res.status(403).json({ message: 'Only the shop admin can change or remove items.' });
  }
  return next();
}

// GET /api/garments
router.get('/', requireAuth, async (req, res, next) => {
  try {
    await seedDefaults();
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

// PUT /api/garments/:id
router.put('/:id', requireAuth, requireOwner, async (req, res, next) => {
  try {
    const garment = await GarmentPrice.findById(req.params.id);
    if (!garment) return res.status(404).json({ message: 'Item not found.' });

    for (const field of ['name', 'group', 'serviceType', 'unit', 'price']) {
      const value = req.body?.[field];
      if (value !== undefined && value !== '') garment[field] = value;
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
