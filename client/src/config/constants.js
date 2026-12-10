export const CLOTHING_CATEGORIES = [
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

export const SERVICE_TYPES = [
  'Normal Wash',
  'Dry Cleaning',
  'Ironing',
  'Steam Press',
  'Wash & Iron',
  'Premium Care',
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

export function getSuggestedPrice(category, serviceType) {
  const base = CATEGORY_BASE_PRICES[category] || 80;
  const mult = SERVICE_MULTIPLIERS[serviceType] || 1;
  return Math.round((base * mult) / 5) * 5;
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
