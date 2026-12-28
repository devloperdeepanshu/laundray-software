const CLOTHING_CATEGORIES = [
  'Shirt',
  'T-Shirt',
  'Trouser',
  'Jeans',
  'Suit',
  'Blazer',
  'Kurta',
  'Kurta Pajama',
  'Sherwani',
  'Indowestern Suit',
  'Jacket / Sweatshirt',
  'Leather Jacket',
  'Ladies Suit',
  'Lehenga',
  'Saree',
  'Blouse',
  'Dupatta',
  'Dress / Gown',
  'Long Coat',
  'Bedsheet',
  'Blanket',
  'Quilt',
  'Curtain',
  'Shoes / Footwear',
  'Bag / Suitcase',
  'Laundry (Per Kg)',
  'Other',
];

const SERVICE_TYPES = [
  'Dry Cleaning',
  'Wet Cleaning',
  'Wash & Fold',
  'Wash & Iron',
  'Wash & Steam Iron',
  'Steam Iron',
  'Stiffner (Chark)',
  'Shoe / Bag Care',
  'Express 24h',
  // Legacy aliases kept for backward compatibility with existing DB records
  'Normal Wash',
  'Ironing',
  'Steam Press',
  'Premium Care',
];

const ACTIVE_SERVICE_TYPES = [
  'Dry Cleaning',
  'Wet Cleaning',
  'Wash & Fold',
  'Wash & Iron',
  'Wash & Steam Iron',
  'Steam Iron',
  'Stiffner (Chark)',
  'Shoe / Bag Care',
  'Express 24h',
];

const ITEM_STATUSES = [
  'Received',
  'Washing',
  'Drying',
  'Ironing',
  'Quality Check',
  'Ready',
  'Delivered',
];

const ORDER_STATUSES = [
  'Received',
  'In Progress',
  'Partially Ready',
  'Ready for Pickup',
  'Delivered',
  'Cancelled',
];

const PAYMENT_METHODS = ['Cash', 'UPI', 'Card', 'Online'];

// Default base prices matching Express Laundry & Drycleaners (Hisar) rate card
const CATEGORY_BASE_PRICES = {
  Shirt: 100,
  'T-Shirt': 100,
  Trouser: 100,
  Jeans: 100,
  Suit: 300,
  Blazer: 250,
  Kurta: 200,
  'Kurta Pajama': 200,
  Sherwani: 500,
  'Indowestern Suit': 400,
  'Jacket / Sweatshirt': 250,
  'Leather Jacket': 800,
  'Ladies Suit': 200,
  Lehenga: 300,
  Saree: 200,
  Blouse: 80,
  Dupatta: 60,
  'Dress / Gown': 200,
  'Long Coat': 400,
  Bedsheet: 70,
  Blanket: 250,
  Quilt: 200,
  Curtain: 100,
  'Shoes / Footwear': 200,
  'Bag / Suitcase': 200,
  'Laundry (Per Kg)': 60,
  Other: 80,
};

const EXACT_RATE_OVERRIDES = {
  'Shirt|Steam Iron': 20,
  'Shirt|Stiffner (Chark)': 40,
  'Saree|Steam Iron': 70,
  'Saree|Stiffner (Chark)': 70,
  'Lehenga|Steam Iron': 100,
  'Kurta Pajama|Steam Iron': 40,
  'Kurta Pajama|Stiffner (Chark)': 60,
  'Kurta|Steam Iron': 40,
  'Kurta|Stiffner (Chark)': 60,
  'Curtain|Wash & Iron': 60,
  'Curtain|Dry Cleaning': 100,
  'Laundry (Per Kg)|Wash & Fold': 60,
  'Laundry (Per Kg)|Wash & Iron': 90,
  'Laundry (Per Kg)|Wash & Steam Iron': 120,
  'Shoes / Footwear|Shoe / Bag Care': 200,
  'Bag / Suitcase|Shoe / Bag Care': 300,
};

function getSuggestedPrice(category, serviceType) {
  const exactKey = `${category}|${serviceType}`;
  if (EXACT_RATE_OVERRIDES[exactKey] !== undefined) {
    return EXACT_RATE_OVERRIDES[exactKey];
  }
  if (serviceType === 'Steam Iron' || serviceType === 'Steam Press' || serviceType === 'Ironing') {
    return 20;
  }
  if (serviceType === 'Wash & Fold') {
    return category === 'Laundry (Per Kg)' ? 60 : Math.max(40, Math.round((CATEGORY_BASE_PRICES[category] || 80) * 0.6));
  }
  if (serviceType === 'Express 24h') {
    return Math.round((CATEGORY_BASE_PRICES[category] || 100) * 1.5);
  }
  return CATEGORY_BASE_PRICES[category] || 100;
}

const SHOP_INFO = {
  name: 'Express Laundry & Drycleaners',
  shortName: 'Express Laundry',
  tagline: 'Drycleaning • Wet Cleaning • Laundry • Steam Iron',
  city: 'Hisar, Haryana',
  ratingText: '5★ Rated on Google · 100+ Happy Customers',
  pickupPolicy: 'FREE Pickup & Delivery within 5 km | ₹100 within 10 km | ₹50/km local',
  expressText: 'Express Service: Delivery within 24 Hours!',
};

module.exports = {
  CLOTHING_CATEGORIES,
  SERVICE_TYPES,
  ACTIVE_SERVICE_TYPES,
  ITEM_STATUSES,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  CATEGORY_BASE_PRICES,
  getSuggestedPrice,
  SHOP_INFO,
};
