export const CLOTHING_CATEGORIES = [
  'Shirt',
  'T-Shirt',
  'Trouser',
  'Jeans',
  'Suit',
  'Blazer',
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

export const SERVICE_TYPES = [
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

export const ITEM_STATUSES = [
  'Received',
  'Washing',
  'Drying',
  'Ironing',
  'Quality Check',
  'Ready',
  'Delivered',
];

export const ORDER_STATUSES = [
  'Received',
  'In Progress',
  'Partially Ready',
  'Ready for Pickup',
  'Delivered',
  'Cancelled',
];

export const PAYMENT_METHODS = ['Cash', 'UPI', 'Card', 'Online'];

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
  'Curtain|Wash & Iron': 60,
  'Curtain|Dry Cleaning': 100,
  'Laundry (Per Kg)|Wash & Fold': 60,
  'Laundry (Per Kg)|Wash & Iron': 90,
  'Laundry (Per Kg)|Wash & Steam Iron': 120,
  'Shoes / Footwear|Shoe / Bag Care': 200,
  'Bag / Suitcase|Shoe / Bag Care': 300,
};

export function getSuggestedPrice(category, serviceType) {
  const exactKey = `${category}|${serviceType}`;
  if (EXACT_RATE_OVERRIDES[exactKey] !== undefined) {
    return EXACT_RATE_OVERRIDES[exactKey];
  }
  if (serviceType === 'Steam Iron') return 20;
  if (serviceType === 'Wash & Fold') {
    return category === 'Laundry (Per Kg)'
      ? 60
      : Math.max(40, Math.round((CATEGORY_BASE_PRICES[category] || 80) * 0.6));
  }
  if (serviceType === 'Express 24h') {
    return Math.round((CATEGORY_BASE_PRICES[category] || 100) * 1.5);
  }
  return CATEGORY_BASE_PRICES[category] || 100;
}

export function formatCurrency(amount) {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatDate(dateVal) {
  if (!dateVal) return '—';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(dateVal) {
  if (!dateVal) return '—';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const STATUS_COLORS = {
  Received: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  Washing: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-900/30 dark:text-sky-300 dark:border-sky-800',
  Drying: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-900/30 dark:text-indigo-300 dark:border-indigo-800',
  Ironing: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800',
  'Quality Check': 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-300 dark:border-purple-800',
  'In Progress': 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800',
  'Partially Ready': 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-900/30 dark:text-cyan-300 dark:border-cyan-800',
  Ready: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-900/30 dark:text-teal-300 dark:border-teal-800',
  'Ready for Pickup': 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-900/30 dark:text-teal-300 dark:border-teal-800',
  Delivered: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800',
  Cancelled: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800',
  Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800',
  Partial: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800',
  Unpaid: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800',
};
