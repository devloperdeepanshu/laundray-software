const CLOTHING_CATEGORIES = [
  'Shirt',
  'T-Shirt',
  'Trouser',
  'Jeans',
  'Suit',
  'Blazer',
  'Saree',
  'Kurta',
  'Bedsheet',
  'Blanket',
  'Other',
];

const SERVICE_TYPES = [
  'Normal Wash',
  'Dry Cleaning',
  'Ironing',
  'Steam Press',
  'Wash & Iron',
  'Premium Care',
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

const CATEGORY_BASE_PRICES = {
  Shirt: 60,
  'T-Shirt': 50,
  Trouser: 70,
  Jeans: 80,
  Suit: 250,
  Blazer: 200,
  Saree: 180,
  Kurta: 90,
  Bedsheet: 120,
  Blanket: 280,
  Other: 80,
};

const SERVICE_MULTIPLIERS = {
  'Normal Wash': 1,
  Ironing: 0.5,
  'Steam Press': 0.7,
  'Wash & Iron': 1.35,
  'Dry Cleaning': 1.8,
  'Premium Care': 2.2,
};

function getSuggestedPrice(category, serviceType) {
  const base = CATEGORY_BASE_PRICES[category] || 80;
  const mult = SERVICE_MULTIPLIERS[serviceType] || 1;
  return Math.round((base * mult) / 5) * 5;
}

module.exports = {
  CLOTHING_CATEGORIES,
  SERVICE_TYPES,
  ITEM_STATUSES,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  CATEGORY_BASE_PRICES,
  SERVICE_MULTIPLIERS,
  getSuggestedPrice,
};
