const GarmentPrice = require('../models/GarmentPrice');
const ShopSettings = require('../models/ShopSettings');
const DEFAULT_GARMENTS = require('../config/defaultGarments.json');
const SHOP_PRICE_LIST = require('../config/shopPriceList.json');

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
}

module.exports = seedGarments;
