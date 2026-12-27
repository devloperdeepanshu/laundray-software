const GarmentPrice = require('../models/GarmentPrice');
const ShopSettings = require('../models/ShopSettings');
const DEFAULT_GARMENTS = require('../config/defaultGarments.json');
const SHOP_PRICE_LIST = require('../config/shopPriceList.json');
const { setTagCount } = require('../config/setComponents');

// Raise this when shopPriceList.json is replaced, so it is loaded again once
const PRICE_LIST_VERSION = 1;

const keyOf = (g) => `${g.name.toLowerCase()}|${g.group}`;
const matchOf = (g) => ({
  // Older rows were keyed by name alone
  nameKey: { $in: [keyOf(g), g.name.toLowerCase()] },
  group: g.group,
  serviceType: g.serviceType,
});

const upsert = (list, operator) =>
  GarmentPrice.bulkWrite(
    list.map((g) => ({
      updateOne: {
        filter: matchOf(g),
        update: { [operator]: { name: g.name, unit: g.unit, price: g.price, nameKey: keyOf(g) } },
        upsert: true,
      },
    }))
  );

async function seedGarments() {
  const settings = await ShopSettings.getSettings();

  if (!settings.garmentsSeeded) {
    await GarmentPrice.updateMany({ group: 'shoes_bags' }, { $set: { group: 'bag' } });
    // Items the shop already saved are left untouched
    await upsert(DEFAULT_GARMENTS, '$setOnInsert');
    await ShopSettings.updateOne({ key: 'default' }, { $set: { garmentsSeeded: true } });
  }

  if ((settings.priceListVersion || 0) < PRICE_LIST_VERSION) {
    // Drop placeholder items nobody has re-priced; count-only names stay for the KG popup
    await GarmentPrice.bulkWrite(
      DEFAULT_GARMENTS.filter((g) => g.unit !== 'count').map((g) => ({
        deleteOne: { filter: { ...matchOf(g), price: g.price } },
      }))
    );
    // The shop's own price list wins over whatever is stored
    await upsert(SHOP_PRICE_LIST, '$set');
    await ShopSettings.updateOne(
      { key: 'default' },
      { $set: { priceListVersion: PRICE_LIST_VERSION } }
    );
  }

  // Fill "Tags per piece" once for set items (Suit 3 Pcs = 3, Kurta Pajama = 2, ...).
  // Anything the shop already set by hand is left alone.
  if (!settings.tagCountsSeeded) {
    const unset = await GarmentPrice.find({ unit: 'pc', tagCount: { $exists: false } })
      .select('name')
      .lean();
    const ops = unset
      .map((g) => ({ id: g._id, count: setTagCount(g.name) }))
      .filter((x) => x.count)
      .map((x) => ({ updateOne: { filter: { _id: x.id }, update: { $set: { tagCount: x.count } } } }));
    if (ops.length) await GarmentPrice.bulkWrite(ops);
    await ShopSettings.updateOne({ key: 'default' }, { $set: { tagCountsSeeded: true } });
  }
}

module.exports = seedGarments;
