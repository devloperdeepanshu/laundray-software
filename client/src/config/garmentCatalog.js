export const CATALOG_GROUPS = [
  { id: 'all', label: 'All' },
  { id: 'bag', label: 'Bag' },
  { id: 'mens', label: 'Men' },
  { id: 'womens', label: 'Women' },
  { id: 'kids', label: 'Kids' },
  { id: 'shoes', label: 'Shoes' },
  { id: 'toy', label: 'Toy' },
  { id: 'household', label: 'Household' },
  { id: 'additional', label: 'Additional Services' },
  { id: 'other', label: 'Others' },
];

export const VISUAL_CATALOG_ITEMS = [
  // Men's Wear
  { id: 'shirt-dc', group: 'mens', category: 'Shirt', name: 'Shirt / Formal Shirt', serviceType: 'Dry Cleaning', pricePerItem: 100, tag: 'Men' },
  { id: 'tshirt-dc', group: 'mens', category: 'T-Shirt', name: 'T-Shirt / Short', serviceType: 'Dry Cleaning', pricePerItem: 100, tag: 'Men' },
  { id: 'trouser-dc', group: 'mens', category: 'Trouser', name: 'Trousers', serviceType: 'Dry Cleaning', pricePerItem: 100, tag: 'Men' },
  { id: 'jeans-dc', group: 'mens', category: 'Jeans', name: 'Jeans', serviceType: 'Dry Cleaning', pricePerItem: 100, tag: 'Men' },
  { id: 'blazer-dc', group: 'mens', category: 'Blazer', name: 'Blazer', serviceType: 'Dry Cleaning', pricePerItem: 250, tag: 'Men' },
  { id: 'suit-2pc', group: 'mens', category: 'Suit', name: "Men's Suit (2 Pcs)", serviceType: 'Dry Cleaning', pricePerItem: 300, tag: 'Men' },
  { id: 'suit-3pc', group: 'mens', category: 'Suit', name: "Men's Suit (3 Pcs)", serviceType: 'Dry Cleaning', pricePerItem: 500, tag: 'Men' },
  { id: 'kurta-pajama', group: 'mens', category: 'Kurta Pajama', name: 'Kurta Pajama', serviceType: 'Dry Cleaning', pricePerItem: 200, tag: 'Men' },
  { id: 'jacket-sweat', group: 'mens', category: 'Jacket / Sweatshirt', name: 'Jacket / Sweatshirt', serviceType: 'Dry Cleaning', pricePerItem: 250, tag: 'Men' },
  { id: 'sherwani', group: 'mens', category: 'Sherwani', name: 'Sherwani', serviceType: 'Dry Cleaning', pricePerItem: 500, tag: 'Men' },
  { id: 'leather-jacket', group: 'mens', category: 'Leather Jacket', name: 'Leather Jacket', serviceType: 'Dry Cleaning', pricePerItem: 800, tag: 'Men' },
  { id: 'indowestern', group: 'mens', category: 'Indowestern Suit', name: 'Indowestern Suit', serviceType: 'Dry Cleaning', pricePerItem: 400, tag: 'Men' },

  // Women's Wear
  { id: 'ladies-suit', group: 'womens', category: 'Ladies Suit', name: 'Ladies Suit', serviceType: 'Dry Cleaning', pricePerItem: 200, tag: 'Women' },
  { id: 'ladies-suit-heavy', group: 'womens', category: 'Ladies Suit', name: 'Ladies Suit (Heavy)', serviceType: 'Dry Cleaning', pricePerItem: 300, tag: 'Women' },
  { id: 'lehenga-light', group: 'womens', category: 'Lehenga', name: 'Lehenga', serviceType: 'Dry Cleaning', pricePerItem: 300, tag: 'Women' },
  { id: 'lehenga-heavy', group: 'womens', category: 'Lehenga', name: 'Lehenga (Heavy)', serviceType: 'Dry Cleaning', pricePerItem: 400, tag: 'Women' },
  { id: 'saree-dc', group: 'womens', category: 'Saree', name: 'Saree (Dryclean)', serviceType: 'Dry Cleaning', pricePerItem: 200, tag: 'Women' },
  { id: 'blouse', group: 'womens', category: 'Blouse', name: 'Blouse', serviceType: 'Dry Cleaning', pricePerItem: 80, tag: 'Women' },
  { id: 'dupatta', group: 'womens', category: 'Dupatta', name: 'Dupatta', serviceType: 'Dry Cleaning', pricePerItem: 60, tag: 'Women' },
  { id: 'dress-gown', group: 'womens', category: 'Dress / Gown', name: 'Dress / Gown', serviceType: 'Dry Cleaning', pricePerItem: 200, tag: 'Women' },
  { id: 'long-coat', group: 'womens', category: 'Long Coat', name: 'Long Coat', serviceType: 'Dry Cleaning', pricePerItem: 400, tag: 'Women' },

  // Household
  { id: 'blanket-s', group: 'household', category: 'Blanket', name: 'Blanket (Single)', serviceType: 'Dry Cleaning', pricePerItem: 250, tag: 'Home' },
  { id: 'blanket-d', group: 'household', category: 'Blanket', name: 'Blanket (Double)', serviceType: 'Dry Cleaning', pricePerItem: 350, tag: 'Home' },
  { id: 'quilt-s', group: 'household', category: 'Quilt', name: 'Quilt (Single)', serviceType: 'Dry Cleaning', pricePerItem: 200, tag: 'Home' },
  { id: 'quilt-d', group: 'household', category: 'Quilt', name: 'Quilt (Double)', serviceType: 'Dry Cleaning', pricePerItem: 400, tag: 'Home' },
  { id: 'bedsheet-s', group: 'household', category: 'Bedsheet', name: 'Bedsheet (Single)', serviceType: 'Wash & Iron', pricePerItem: 70, tag: 'Home' },
  { id: 'bedsheet-d', group: 'household', category: 'Bedsheet', name: 'Bedsheet (Double)', serviceType: 'Wash & Iron', pricePerItem: 120, tag: 'Home' },
  { id: 'curtain-wi', group: 'household', category: 'Curtain', name: 'Curtain (Wash & Iron)', serviceType: 'Wash & Iron', pricePerItem: 60, tag: 'Home' },
  { id: 'curtain-dc', group: 'household', category: 'Curtain', name: 'Curtain (Dryclean)', serviceType: 'Dry Cleaning', pricePerItem: 100, tag: 'Home' },

  // Footwear & Bags
  { id: 'sneakers', group: 'shoes_bags', category: 'Shoes / Footwear', name: 'Sneaker / Sports Shoes', serviceType: 'Shoe / Bag Care', pricePerItem: 200, tag: 'Shoes' },
  { id: 'suede-boot', group: 'shoes_bags', category: 'Shoes / Footwear', name: 'Suede / Boot', serviceType: 'Shoe / Bag Care', pricePerItem: 250, tag: 'Shoes' },
  { id: 'leather-boot', group: 'shoes_bags', category: 'Shoes / Footwear', name: 'Leather Boots', serviceType: 'Shoe / Bag Care', pricePerItem: 300, tag: 'Shoes' },
  { id: 'handbag', group: 'shoes_bags', category: 'Bag / Suitcase', name: 'Handbag', serviceType: 'Shoe / Bag Care', pricePerItem: 200, tag: 'Bags' },
  { id: 'laptop-bag', group: 'shoes_bags', category: 'Bag / Suitcase', name: 'Laptop Backpack', serviceType: 'Shoe / Bag Care', pricePerItem: 300, tag: 'Bags' },
  { id: 'suitcase-m', group: 'shoes_bags', category: 'Bag / Suitcase', name: 'Suitcase (M)', serviceType: 'Shoe / Bag Care', pricePerItem: 400, tag: 'Bags' },

  // Steam Iron, Chark & Per Kg
  { id: 'steam-shirt', group: 'steam_kg', category: 'Shirt', name: 'Steam Iron (Per Piece)', serviceType: 'Steam Iron', pricePerItem: 20, tag: 'Steam' },
  { id: 'steam-saree', group: 'steam_kg', category: 'Saree', name: 'Saree (Steam Iron)', serviceType: 'Steam Iron', pricePerItem: 70, tag: 'Steam' },
  { id: 'steam-lehenga', group: 'steam_kg', category: 'Lehenga', name: 'Lehenga (Steam Iron)', serviceType: 'Steam Iron', pricePerItem: 100, tag: 'Steam' },
  { id: 'steam-kurta', group: 'steam_kg', category: 'Kurta Pajama', name: 'Kurta Pajama (Steam)', serviceType: 'Steam Iron', pricePerItem: 40, tag: 'Steam' },
  { id: 'chark-shirt', group: 'steam_kg', category: 'Shirt', name: 'Shirt + Stiffner (Chark)', serviceType: 'Stiffner (Chark)', pricePerItem: 40, tag: 'Chark' },
  { id: 'kg-wash-fold', group: 'steam_kg', category: 'Laundry (Per Kg)', name: 'Wash & Fold (Per Kg)', serviceType: 'Wash & Fold', pricePerItem: 60, tag: 'Per Kg' },
  { id: 'kg-wash-iron', group: 'steam_kg', category: 'Laundry (Per Kg)', name: 'Wash & Iron (Per Kg)', serviceType: 'Wash & Iron', pricePerItem: 90, tag: 'Per Kg' },
  { id: 'kg-wash-steam', group: 'steam_kg', category: 'Laundry (Per Kg)', name: 'Wash & Steam Iron (Kg)', serviceType: 'Wash & Steam Iron', pricePerItem: 120, tag: 'Per Kg' },
];

// ---------------------------------------------------------------------------
// Service-first ordering: pick a SERVICE first, then the garments for it.
// `kg: true` services can be billed either per kg or per piece.
// ---------------------------------------------------------------------------
export const ORDER_SERVICES = [
  { id: 'Dry Cleaning', label: 'Dryclean', groups: ['mens', 'womens', 'household'], kg: false },
  { id: 'Wash & Iron', label: 'Wash & Iron', groups: ['mens', 'womens', 'household'], kg: true, kgRate: 120 },
  { id: 'Wash & Fold', label: 'Wash & Fold', groups: ['mens', 'womens', 'household'], kg: true, kgRate: 80 },
  { id: 'Wash & Steam Iron', label: 'Wash & Steam Iron', groups: ['mens', 'womens', 'household'], kg: true, kgRate: 120 },
  { id: 'Premium Laundry', label: 'Premium Laundry', groups: ['mens', 'womens', 'household'], kg: true, kgRate: 150 },
  { id: 'Separate Wash', label: 'Separate Wash', groups: ['mens', 'womens', 'household'], kg: true, kgRate: 100 },
  { id: 'Steam Iron', label: 'Steam Iron', groups: ['mens', 'womens'], kg: false },
  { id: 'Stiffner (Chark)', label: 'Stiffner (Chark)', groups: ['mens', 'womens'], kg: false },
  { id: 'Wet Cleaning', label: 'Wet Cleaning', groups: ['mens', 'womens', 'household'], kg: false },
  { id: 'Shoe / Bag Care', label: 'Shoe / Bag Care', groups: ['shoes_bags'], kg: false },
  { id: 'Express 24h', label: 'Express 24h', groups: ['mens', 'womens', 'household'], kg: false },
];

export const KG_CATEGORY = 'Laundry (Per Kg)';

const SERVICE_SUFFIX_RE = /\s*\((Dryclean|Wash & Iron|Steam Iron|Steam)\)/i;

// Keep the catalog's existing per-item rate. Only services that were already
// priced differently (steam iron, chark, wash & fold, express) use their own rate.
function existingRate(entry, service, priceFor) {
  if (entry.serviceType === service) return entry.pricePerItem;
  if (service === 'Steam Iron' || service === 'Stiffner (Chark)' || service === 'Wash & Fold') {
    return priceFor(entry.category, service);
  }
  if (service === 'Express 24h') return Math.round(entry.pricePerItem * 1.5);
  return entry.pricePerItem;
}

/**
 * Garments available under a service. `priceFor(category, service)` supplies
 * the per-piece rate. In kg mode garments are only counted (price 0) because
 * the weight line carries the bill.
 */
export function getServiceGarments(service, priceFor, { kgMode = false } = {}) {
  const def = ORDER_SERVICES.find((s) => s.id === service);
  if (!def) return [];
  const seen = new Set();
  const out = [];
  VISUAL_CATALOG_ITEMS.forEach((entry) => {
    if (!def.groups.includes(entry.group) || entry.category === KG_CATEGORY) return;
    const name = entry.name.replace(SERVICE_SUFFIX_RE, '');
    if (seen.has(name)) return;
    seen.add(name);
    out.push({
      id: `${entry.id}|${service}${kgMode ? '|kg' : ''}`,
      // Bags and shoes are separate categories on screen
      group: entry.group !== 'shoes_bags' ? entry.group : entry.category === 'Bag / Suitcase' ? 'bag' : 'shoes',
      category: entry.category,
      name,
      serviceType: service,
      pricePerItem: kgMode ? 0 : existingRate(entry, service, priceFor),
    });
  });
  return out;
}

// Names offered for counting inside a weight (kg) line. No prices: the weight is billed.
const COUNT_GARMENTS = {
  mens: ['Shirt', 'T-Shirt', 'Pant', 'Jeans', 'Trousers', 'Shorts', 'Lower / Track Pant', 'Kurta', 'Pajama', 'Sherwani', 'Coat', 'Blazer', 'Waistcoat', 'Jacket', 'Sweater', 'Sweatshirt', 'Hoodie', 'Vest', 'Undergarments', 'Socks', 'Tie', 'Muffler', 'Cap', 'Handkerchief', 'Turban', 'Night Suit', 'Dhoti'],
  womens: ['Kurti', 'Kameez', 'Salwar', 'Chunni / Dupatta', 'Saree', 'Blouse', 'Petticoat', 'Lehenga', 'Top', 'T-Shirt', 'Shirt', 'Jeans', 'Pant', 'Palazzo', 'Leggings', 'Skirt', 'Dress', 'Gown', 'Sweater', 'Cardigan', 'Jacket', 'Shawl', 'Stole', 'Night Suit', 'Nighty', 'Undergarments', 'Socks'],
  kids: ['Kids Shirt', 'Kids T-Shirt', 'Kids Pant', 'Kids Jeans', 'Kids Shorts', 'Kids Frock', 'Kids Dress', 'Kids Skirt', 'Kids Sweater', 'Kids Jacket', 'Kids Night Suit', 'School Uniform', 'Kids Undergarments', 'Kids Socks', 'Baby Suit'],
  household: ['Bedsheet (Single)', 'Bedsheet (Double)', 'Pillow Cover', 'Cushion Cover', 'Blanket', 'Quilt', 'Comforter', 'Curtain', 'Towel', 'Bath Robe', 'Table Cloth', 'Sofa Cover', 'Door Mat', 'Carpet'],
  bag: ['Backpack', 'Laptop Bag', 'Handbag', 'Bag Trolley Small', 'Bag Trolley Medium', 'Bag Trolley Large'],
  shoes: ['Sports Shoes', 'Leather Shoes', 'Boots', 'Sandals', 'Slippers'],
  toy: ['Soft Toy Small', 'Soft Toy Medium', 'Soft Toy Large'],
};

/** Garment names for one category, or every name when the category is "all". */
export function getCountGarments(group, saved = []) {
  const names =
    group === 'all' ? Object.values(COUNT_GARMENTS).flat() : [...(COUNT_GARMENTS[group] || [])];
  saved.forEach((g) => {
    if (g.unit !== 'kg' && (group === 'all' || g.group === group)) names.push(g.name);
  });
  return [...new Set(names)];
}

// ---------------------------------------------------------------------------
// Set items: one billed unit is several garments, so tags are printed per garment
// (e.g. 1 Kurta Pajama -> a "Kurta" tag + a "Pajama" tag). Matching ignores case,
// "+", "&" and extra spaces, so shop price-list names like "KURTA PAJAMA",
// "kurta+ pajama" or "SUIT 3 PCS" all work. Edit freely; first match wins.
// ---------------------------------------------------------------------------
export const SET_RULES = [
  [/\bsuit 3 (pcs|pc|piece)\b|\b3 (pcs|pc|piece) suit\b|\bthree piece\b/, ['Coat', 'Pant', 'Waistcoat']],
  [/\bsuit 2 (pcs|pc|piece)\b|\b2 (pcs|pc|piece) suit\b|\btwo piece\b|\bcoat pant\b|\bjodhpuri suit\b/, ['Coat', 'Pant']],
  [/\bsherwani 2 (pcs|pc|piece)\b/, ['Sherwani', 'Pajama']],
  [/\bindo ?western suit\b|\bindowestern suit\b/, ['Jacket', 'Kurta', 'Pajama']],
  [/\bkurta (pajama|pyjama|payjama)\b/, ['Kurta', 'Pajama']],
  [/\bladies suit\b/, ['Kameez', 'Salwar', 'Dupatta']],
  [/\blehenga 2 (pcs|pc|piece)\b/, ['Lehenga', 'Choli']],
  [/\bsaree with blouse\b/, ['Saree', 'Blouse']],
  [/\bshirt trouser\b/, ['Shirt', 'Trouser']],
  [/\blehenga chunni\b/, ['Lehenga', 'Chunni']],
];

function normalizeName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(SERVICE_SUFFIX_RE, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function getSetComponents(itemName) {
  const clean = normalizeName(itemName);
  const hit = SET_RULES.find(([re]) => re.test(clean));
  return hit ? hit[1] : null;
}
