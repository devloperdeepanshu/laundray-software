import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft,
  Search,
  UserPlus,
  UserCheck,
  Plus,
  Trash2,
  Shirt,
  Sparkles,
  Check,
} from 'lucide-react';
import { customersApi, ordersApi } from '../../services/api';
import {
  CLOTHING_CATEGORIES,
  SERVICE_TYPES,
  ITEM_STATUSES,
  PAYMENT_METHODS,
  getSuggestedPrice,
  formatCurrency,
} from '../../config/constants';
import { useToast } from '../../context/ToastContext';

const QUICK_PRESETS = [
  { category: 'T-Shirt', name: 'T-Shirt / Shirt', serviceType: 'Dry Cleaning', pricePerItem: 100 },
  { category: 'Trouser', name: 'Trousers / Jeans', serviceType: 'Dry Cleaning', pricePerItem: 100 },
  { category: 'Suit', name: "Men's Suit (2 Pcs)", serviceType: 'Dry Cleaning', pricePerItem: 300 },
  { category: 'Blazer', name: 'Blazer', serviceType: 'Dry Cleaning', pricePerItem: 250 },
  { category: 'Kurta Pajama', name: 'Kurta Pajama', serviceType: 'Dry Cleaning', pricePerItem: 200 },
  { category: 'Ladies Suit', name: 'Ladies Suit', serviceType: 'Dry Cleaning', pricePerItem: 200 },
  { category: 'Lehenga', name: 'Lehenga', serviceType: 'Dry Cleaning', pricePerItem: 300 },
  { category: 'Saree', name: 'Saree (Steam Iron)', serviceType: 'Steam Iron', pricePerItem: 70 },
  { category: 'Blanket', name: 'Blanket (Single)', serviceType: 'Dry Cleaning', pricePerItem: 250 },
  { category: 'Shoes / Footwear', name: 'Sneaker / Sports Shoes', serviceType: 'Shoe / Bag Care', pricePerItem: 200 },
  { category: 'Laundry (Per Kg)', name: 'Wash & Fold (Kg)', serviceType: 'Wash & Fold', pricePerItem: 60 },
  { category: 'Laundry (Per Kg)', name: 'Wash & Steam Iron (Kg)', serviceType: 'Wash & Steam Iron', pricePerItem: 120 },
];

function createItem(overrides = {}) {
  const category = overrides.category || 'Shirt';
  const serviceType = overrides.serviceType || 'Dry Cleaning';
  const pricePerItem =
    overrides.pricePerItem !== undefined
      ? overrides.pricePerItem
      : getSuggestedPrice(category, serviceType);
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    category,
    name: overrides.name || `${category}`,
    quantity: overrides.quantity || 1,
    serviceType,
    pricePerItem,
    status: 'Received',
    notes: '',
  };
}

export default function CreateOrderPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();

  // Customer selection state
  const [customerMode, setCustomerMode] = useState('existing'); // 'existing' | 'new'
  const [custQuery, setCustQuery] = useState('');
  const [custResults, setCustResults] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [newCustomer, setNewCustomer] = useState({ name: '', mobile: '', address: '' });

  // Order metadata
  const todayStr = new Date().toISOString().slice(0, 10);
  const twoDaysLater = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  const [receivedDate, setReceivedDate] = useState(todayStr);
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState(twoDaysLater);
  const [specialInstructions, setSpecialInstructions] = useState('');

  // Dynamic clothing items
  const [items, setItems] = useState([createItem({ name: 'Formal Shirt' })]);

  // Billing
  const [discount, setDiscount] = useState(0);
  const [advancePayment, setAdvancePayment] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [submitting, setSubmitting] = useState(false);

  // Preload customer if ?customerId= passed
  useEffect(() => {
    const preselectedId = searchParams.get('customerId');
    if (preselectedId) {
      customersApi
        .getById(preselectedId)
        .then((res) => {
          if (res.customer) {
            setSelectedCustomer(res.customer);
            setCustomerMode('existing');
          }
        })
        .catch(() => {});
    }
  }, [searchParams]);

  // Search existing customers
  useEffect(() => {
    if (customerMode !== 'existing') return undefined;
    const timer = setTimeout(() => {
      customersApi
        .list({ search: custQuery, limit: 8 })
        .then((res) => setCustResults(res.customers || []))
        .catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [custQuery, customerMode]);

  const updateItemField = (itemId, field, value) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const updated = { ...item, [field]: value };
        if (field === 'category' || field === 'serviceType') {
          updated.pricePerItem = getSuggestedPrice(
            field === 'category' ? value : updated.category,
            field === 'serviceType' ? value : updated.serviceType
          );
          if (field === 'category' && (!item.name || CLOTHING_CATEGORIES.includes(item.name))) {
            updated.name = value;
          }
        }
        return updated;
      })
    );
  };

  const addPresetItem = (preset) => {
    setItems((prev) => [...prev, createItem(preset)]);
  };

  const removeItem = (itemId) => {
    if (items.length === 1) {
      showToast('At least one clothing item is required.', 'info');
      return;
    }
    setItems((prev) => prev.filter((item) => item.id !== itemId));
  };

  const subtotal = items.reduce(
    (sum, item) => sum + (Number(item.quantity) || 1) * (Number(item.pricePerItem) || 0),
    0
  );
  const cleanDiscount = Math.max(0, Math.min(subtotal, Number(discount) || 0));
  const totalBill = Math.max(0, subtotal - cleanDiscount);
  const cleanAdvance = Math.max(0, Math.min(totalBill, Number(advancePayment) || 0));
  const remainingPayment = Math.max(0, totalBill - cleanAdvance);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (customerMode === 'existing' && !selectedCustomer) {
      showToast('Please select an existing customer or switch to "New Customer".', 'error');
      return;
    }
    if (customerMode === 'new' && (!newCustomer.name.trim() || !newCustomer.mobile.trim())) {
      showToast('Please enter the new customer name and mobile number.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        customerId: customerMode === 'existing' ? selectedCustomer.customerId : undefined,
        customerName: customerMode === 'new' ? newCustomer.name : selectedCustomer.name,
        customerMobile: customerMode === 'new' ? newCustomer.mobile : selectedCustomer.mobile,
        customerAddress: customerMode === 'new' ? newCustomer.address : undefined,
        receivedDate,
        expectedDeliveryDate,
        specialInstructions,
        discount: cleanDiscount,
        advancePayment: cleanAdvance,
        paymentMethod,
        items: items.map(({ category, name, quantity, serviceType, pricePerItem, status, notes }) => ({
          category,
          name,
          quantity: Number(quantity) || 1,
          serviceType,
          pricePerItem: Number(pricePerItem) || 0,
          status,
          notes,
        })),
      };

      const res = await ordersApi.create(payload);
      if (res.whatsappNotification?.autoSent) {
        showToast(`Order ${res.order.orderId} created & WhatsApp confirmation sent!`);
      } else {
        showToast(`Order ${res.order.orderId} created!`);
      }
      navigate(`/admin/orders/${res.order.orderId}`);
    } catch (err) {
      showToast(err.message || 'Failed to create order.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={() => navigate('/admin/orders')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-blue-600 mb-1"
          >
            <ChevronLeft className="w-4 h-4" /> Back to Orders
          </button>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Create Laundry Order
          </h1>
        </div>
      </div>

      {/* Step 1: Customer Selection */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              1. Customer Information
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select an existing customer by mobile number or add a new customer
            </p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start">
            <button
              type="button"
              onClick={() => setCustomerMode('existing')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                customerMode === 'existing'
                  ? 'bg-white dark:bg-slate-900 text-[#0F2557] dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              Existing
            </button>
            <button
              type="button"
              onClick={() => {
                setCustomerMode('new');
                setSelectedCustomer(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                customerMode === 'new'
                  ? 'bg-white dark:bg-slate-900 text-[#0F2557] dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              New Customer
            </button>
          </div>
        </div>

        {customerMode === 'existing' ? (
          <div className="space-y-3">
            {selectedCustomer ? (
              <div className="p-4 rounded-2xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {selectedCustomer.name}
                    </span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-blue-600 text-white">
                      {selectedCustomer.customerId}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    Mobile: {selectedCustomer.mobile} · {selectedCustomer.totalOrders || 0} previous orders
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCustomer(null)}
                  className="text-xs font-bold text-blue-600 dark:text-sky-400 hover:underline"
                >
                  Change
                </button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={custQuery}
                    onChange={(e) => setCustQuery(e.target.value)}
                    placeholder="Search customer by mobile number or name..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-48 overflow-y-auto">
                  {custResults.map((c) => (
                    <button
                      key={c._id}
                      type="button"
                      onClick={() => setSelectedCustomer(c)}
                      className="text-left p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-blue-500 hover:bg-blue-50/40 dark:hover:bg-slate-800 transition-all"
                    >
                      <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
                        {c.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {c.mobile} · {c.customerId}
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Customer Name *
              </label>
              <input
                type="text"
                value={newCustomer.name}
                onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
                placeholder="Full name"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Mobile Number *
              </label>
              <input
                type="tel"
                value={newCustomer.mobile}
                onChange={(e) => setNewCustomer({ ...newCustomer, mobile: e.target.value })}
                placeholder="10-digit mobile"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Address (Optional)
              </label>
              <input
                type="text"
                value={newCustomer.address}
                onChange={(e) => setNewCustomer({ ...newCustomer, address: e.target.value })}
                placeholder="Pickup/Delivery address"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        )}
      </section>

      {/* Step 2: Schedule & Instructions */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            2. Order Schedule & Care Notes
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: '24h Express', days: 1 },
              { label: '2 Days (Household)', days: 2 },
              { label: '3 Days (Dryclean)', days: 3 },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() =>
                  setExpectedDeliveryDate(
                    new Date(Date.now() + opt.days * 86400000).toISOString().slice(0, 10)
                  )
                }
                className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-sky-300 text-[11px] font-bold hover:bg-blue-100 transition-colors"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Order Received Date
            </label>
            <input
              type="date"
              value={receivedDate}
              onChange={(e) => setReceivedDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Expected Delivery Date *
            </label>
            <input
              type="date"
              value={expectedDeliveryDate}
              onChange={(e) => setExpectedDeliveryDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Special Instructions
            </label>
            <input
              type="text"
              value={specialInstructions}
              onChange={(e) => setSpecialInstructions(e.target.value)}
              placeholder="e.g. Light starch, handle silk delicately"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
      </section>

      {/* Step 3: Dynamic Clothing Items */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Shirt className="w-4 h-4 text-blue-600" />
              3. Clothing Items ({items.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Each clothing entry is tracked individually through every stage
            </p>
          </div>
          <button
            type="button"
            onClick={() => setItems((prev) => [...prev, createItem()])}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-sky-300 text-xs font-bold hover:bg-blue-100 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Clothing Item
          </button>
        </div>

        {/* Quick Preset Chips */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 shrink-0">
            Quick Add:
          </span>
          {QUICK_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() => addPresetItem(preset)}
              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950 text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap transition-colors"
            >
              + {preset.name}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          <AnimatePresence>
            {items.map((item, idx) => {
              const lineTotal = (Number(item.quantity) || 1) * (Number(item.pricePerItem) || 0);
              return (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#0F2557] dark:text-sky-300">
                      Item #{idx + 1}
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {formatCurrency(lineTotal)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition-colors"
                        aria-label="Remove item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Category
                      </label>
                      <select
                        value={item.category}
                        onChange={(e) => updateItemField(item.id, 'category', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                      >
                        {CLOTHING_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="lg:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Clothing Name
                      </label>
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => updateItemField(item.id, 'name', e.target.value)}
                        placeholder="e.g. White Linen Shirt"
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Service Type
                      </label>
                      <select
                        value={item.serviceType}
                        onChange={(e) => updateItemField(item.id, 'serviceType', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                      >
                        {SERVICE_TYPES.map((srv) => (
                          <option key={srv} value={srv}>
                            {srv}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Qty
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={(e) => updateItemField(item.id, 'quantity', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Price / Item (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={item.pricePerItem}
                        onChange={(e) => updateItemField(item.id, 'pricePerItem', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Initial Tracking Status
                      </label>
                      <select
                        value={item.status}
                        onChange={(e) => updateItemField(item.id, 'status', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                      >
                        {ITEM_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Garment Note (Optional)
                      </label>
                      <input
                        type="text"
                        value={item.notes}
                        onChange={(e) => updateItemField(item.id, 'notes', e.target.value)}
                        placeholder="e.g. Collar stain, missing button"
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                      />
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </section>

      {/* Step 4: Billing & Payment */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft">
        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">
          4. Billing & Payment Summary
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Discount (₹)
              </label>
              <input
                type="number"
                min="0"
                max={subtotal}
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Advance Paid (₹)
              </label>
              <input
                type="number"
                min="0"
                max={totalBill}
                value={advancePayment}
                onChange={(e) => setAdvancePayment(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="bg-gradient-to-br from-[#0F2557] to-[#1D4ED8] text-white rounded-2xl p-5 space-y-2.5 shadow-card">
            <div className="flex justify-between text-xs text-sky-100">
              <span>Subtotal</span>
              <span>{formatCurrency(subtotal)}</span>
            </div>
            <div className="flex justify-between text-xs text-sky-100">
              <span>Discount</span>
              <span>- {formatCurrency(cleanDiscount)}</span>
            </div>
            <div className="flex justify-between text-base font-extrabold pt-2 border-t border-white/15">
              <span>Total Bill</span>
              <span>{formatCurrency(totalBill)}</span>
            </div>
            <div className="flex justify-between text-xs text-teal-200 font-semibold">
              <span>Advance Payment</span>
              <span>{formatCurrency(cleanAdvance)}</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-amber-200 pt-1">
              <span>Remaining Balance</span>
              <span>{formatCurrency(remainingPayment)}</span>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col sm:flex-row items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => navigate('/admin/orders')}
            className="w-full sm:w-auto px-5 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-600 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-r from-teal-600 to-blue-600 hover:from-teal-500 hover:to-blue-500 text-white text-sm font-bold shadow-glow disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Sparkles className="w-4 h-4 animate-spin" />
                <span>Generating Order...</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4" />
                <span>Create Laundry Order</span>
              </>
            )}
          </button>
        </div>
      </section>
    </form>
  );
}
