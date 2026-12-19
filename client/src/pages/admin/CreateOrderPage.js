import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft,
  Search,
  UserPlus,
  UserCheck,
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  Sparkles,
  Check,
  Zap,
  SlidersHorizontal,
} from 'lucide-react';
import { customersApi, ordersApi } from '../../services/api';
import {
  CLOTHING_CATEGORIES,
  SERVICE_TYPES,
  PAYMENT_METHODS,
  getSuggestedPrice,
  formatCurrency,
} from '../../config/constants';
import { ORDER_SERVICES, KG_CATEGORY, getServiceGarments } from '../../config/garmentCatalog';
import GarmentVisual from '../../components/common/GarmentVisual';
import Modal from '../../components/common/Modal';
import { useToast } from '../../context/ToastContext';

function makeCartRow({ catalogId = null, category, name, serviceType, pricePerItem, quantity = 1 }) {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    catalogId,
    category,
    name,
    quantity,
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

  // Visual Catalog state
  const [activeService, setActiveService] = useState(ORDER_SERVICES[0].id);
  const [kgWeight, setKgWeight] = useState(1);
  const [kgRate, setKgRate] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customDraft, setCustomDraft] = useState({
    category: 'Shirt',
    name: '',
    serviceType: 'Dry Cleaning',
    quantity: 1,
    pricePerItem: 100,
  });

  // Cart items (starts empty or user taps items to add effortlessly)
  const [items, setItems] = useState([]);

  // Schedule & Billing
  const todayStr = new Date().toISOString().slice(0, 10);
  const defaultDeliveryStr = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  const [receivedDate] = useState(todayStr);
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState(defaultDeliveryStr);
  const [deliveryDaysPreset, setDeliveryDaysPreset] = useState(2);
  const [specialInstructions, setSpecialInstructions] = useState('');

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
        .list({ search: custQuery, limit: 6 })
        .then((res) => setCustResults(res.customers || []))
        .catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [custQuery, customerMode]);

  const serviceDef = ORDER_SERVICES.find((x) => x.id === activeService) || ORDER_SERVICES[0];
  // Washing services are always billed by weight: entering kg is compulsory.
  const kgMode = !!serviceDef.kg;

  const filteredCatalog = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return getServiceGarments(activeService, getSuggestedPrice, { kgMode }).filter(
      (entry) =>
        !q || entry.name.toLowerCase().includes(q) || entry.category.toLowerCase().includes(q)
    );
  }, [activeService, kgMode, itemSearch]);

  const handleSelectService = (id) => {
    setActiveService(id);
    setKgRate('');
  };

  const handleAddKgLine = () => {
    const weight = Math.max(1, Number(kgWeight) || 1);
    const rate = Math.max(0, Number(kgRate === '' ? serviceDef.kgRate : kgRate) || 0);
    setItems((prev) => {
      const idx = prev.findIndex(
        (i) => i.unit === 'kg' && i.serviceType === activeService && Number(i.pricePerItem) === rate
      );
      if (idx >= 0) {
        return prev.map((row, i) =>
          i === idx ? { ...row, quantity: Number(row.quantity) + weight } : row
        );
      }
      return [
        ...prev,
        {
          ...makeCartRow({
            category: KG_CATEGORY,
            name: `${activeService} (Per Kg)`,
            serviceType: activeService,
            pricePerItem: rate,
            quantity: weight,
          }),
          unit: 'kg',
        },
      ];
    });
  };

  const getCatalogQty = (catalogId) =>
    items
      .filter((i) => i.catalogId === catalogId)
      .reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);

  const handleAddCatalogItem = (entry) => {
    setItems((prev) => {
      const existingIdx = prev.findIndex(
        (i) => i.catalogId === entry.id && i.serviceType === entry.serviceType
      );
      if (existingIdx >= 0) {
        return prev.map((row, idx) =>
          idx === existingIdx ? { ...row, quantity: Number(row.quantity) + 1 } : row
        );
      }
      return [
        ...prev,
        makeCartRow({
          catalogId: entry.id,
          category: entry.category,
          name: entry.name,
          serviceType: entry.serviceType,
          pricePerItem: entry.pricePerItem,
        }),
      ];
    });
  };

  const handleDecrementCatalogItem = (catalogId) => {
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.catalogId === catalogId);
      if (idx < 0) return prev;
      const target = prev[idx];
      if (target.quantity <= 1) {
        return prev.filter((_, i) => i !== idx);
      }
      return prev.map((row, i) =>
        i === idx ? { ...row, quantity: Number(row.quantity) - 1 } : row
      );
    });
  };

  const handleCartQty = (id, delta) => {
    setItems((prev) =>
      prev
        .map((row) => {
          if (row.id !== id) return row;
          // kg lines move in 0.5 kg steps and never drop below 1 kg via the stepper
          if (row.unit === 'kg' && delta > -row.quantity) {
            return { ...row, quantity: Math.max(1, Number(row.quantity) + delta * 0.5) };
          }
          return { ...row, quantity: Number(row.quantity) + delta };
        })
        .filter((row) => row.quantity > 0)
    );
  };

  const handleCartField = (id, field, value) => {
    setItems((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const updated = { ...row, [field]: value };
        if (field === 'serviceType') {
          updated.pricePerItem = getSuggestedPrice(row.category, value);
        }
        return updated;
      })
    );
  };

  const handleAddCustomItem = (e) => {
    e.preventDefault();
    setItems((prev) => [
      ...prev,
      makeCartRow({
        category: customDraft.category,
        name: customDraft.name.trim() || customDraft.category,
        serviceType: customDraft.serviceType,
        quantity: Math.max(1, Number(customDraft.quantity) || 1),
        pricePerItem: Math.max(0, Number(customDraft.pricePerItem) || 0),
      }),
    ]);
    setCustomModalOpen(false);
    setCustomDraft({
      category: 'Shirt',
      name: '',
      serviceType: 'Dry Cleaning',
      quantity: 1,
      pricePerItem: 100,
    });
  };

  const selectTurnaround = (days) => {
    setDeliveryDaysPreset(days);
    setExpectedDeliveryDate(
      new Date(Date.now() + days * 86400000).toISOString().slice(0, 10)
    );
  };

  const totalPieces = items.reduce(
    (sum, i) => sum + (i.unit === 'kg' ? 0 : Number(i.quantity) || 1),
    0
  );
  // Cart rows grouped into one slot per service (Wash & Iron, Dry Cleaning, ...)
  const groupedCartRows = useMemo(() => {
    const order = ORDER_SERVICES.map((x) => x.id);
    const rank = (svc) => (order.indexOf(svc) === -1 ? order.length : order.indexOf(svc));
    const sorted = [...items].sort((a, b) => rank(a.serviceType) - rank(b.serviceType));
    const stats = {};
    sorted.forEach((i) => {
      const g = (stats[i.serviceType] = stats[i.serviceType] || { pcs: 0, kg: 0, total: 0 });
      if (i.unit === 'kg') g.kg += Number(i.quantity) || 0;
      else g.pcs += Number(i.quantity) || 0;
      g.total += (Number(i.quantity) || 0) * (Number(i.pricePerItem) || 0);
    });
    const seen = new Set();
    return sorted.map((item) => {
      let header = null;
      if (!seen.has(item.serviceType)) {
        seen.add(item.serviceType);
        const g = stats[item.serviceType];
        header = {
          service: item.serviceType,
          total: g.total,
          summary: [g.pcs ? `${g.pcs} pcs` : '', g.kg ? `${g.kg} kg` : ''].filter(Boolean).join(' + '),
        };
      }
      return { item, header };
    });
  }, [items]);
  const totalKg = items.reduce((sum, i) => sum + (i.unit === 'kg' ? Number(i.quantity) || 0 : 0), 0);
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
      showToast('Please tap a customer or switch to "New Customer".', 'error');
      return;
    }
    if (customerMode === 'new' && (!newCustomer.name.trim() || !newCustomer.mobile.trim())) {
      showToast('Please enter the new customer name and mobile number.', 'error');
      return;
    }
    const missingKg = ORDER_SERVICES.find(
      (srv) =>
        srv.kg &&
        items.some((i) => i.serviceType === srv.id) &&
        !items.some((i) => i.unit === 'kg' && i.serviceType === srv.id)
    );
    if (missingKg) {
      showToast(`Enter the weight (kg) for ${missingKg.label}.`, 'error');
      return;
    }

    if (items.length === 0) {
      showToast('Please tap at least one garment item to add to the order.', 'error');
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
        showToast(`Order ${res.order.orderId} created & WhatsApp sent!`);
      } else {
        showToast(`Order ${res.order.orderId} created!`);
      }
      navigate(`/admin/orders/${res.order.orderId}?printTags=1`);
    } catch (err) {
      showToast(err.message || 'Failed to create order.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-5">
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
            Quick Order Entry
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Select customer, tap garment cards to add, and confirm bill
          </p>
        </div>
      </div>

      {/* Step 1: Compact Customer Picker */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 border border-slate-100 dark:border-slate-800 shadow-soft space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
            1. Select Customer
          </h2>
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
              New Walk-In
            </button>
          </div>
        </div>

        {customerMode === 'existing' ? (
          selectedCustomer ? (
            <div className="p-3.5 rounded-2xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#0F2557] text-white font-extrabold flex items-center justify-center shrink-0">
                  {selectedCustomer.name?.[0]?.toUpperCase() || 'C'}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-slate-900 dark:text-white truncate">
                      {selectedCustomer.name}
                    </span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-600 text-white">
                      {selectedCustomer.customerId}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {selectedCustomer.mobile} · {selectedCustomer.totalOrders || 0} orders
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="text-xs font-bold text-blue-600 dark:text-sky-400 hover:underline shrink-0"
              >
                Change
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={custQuery}
                  onChange={(e) => setCustQuery(e.target.value)}
                  placeholder="Type mobile number or customer name..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {custResults.map((c) => (
                  <button
                    key={c._id}
                    type="button"
                    onClick={() => setSelectedCustomer(c)}
                    className="text-left p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-blue-500 hover:bg-blue-50/40 dark:hover:bg-slate-800 transition-all flex items-center gap-2.5"
                  >
                    <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-sky-300 font-bold text-xs flex items-center justify-center shrink-0">
                      {c.name?.[0]?.toUpperCase() || 'C'}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-slate-900 dark:text-white truncate">
                        {c.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {c.mobile}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={newCustomer.name}
              onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
              placeholder="Customer Name *"
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
            <input
              type="tel"
              value={newCustomer.mobile}
              onChange={(e) => setNewCustomer({ ...newCustomer, mobile: e.target.value })}
              placeholder="Mobile Number *"
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
            <input
              type="text"
              value={newCustomer.address}
              onChange={(e) => setNewCustomer({ ...newCustomer, address: e.target.value })}
              placeholder="Address (Optional)"
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        )}
      </section>

      {/* Main Split: Visual Garment Picker (Left) + Order Cart & Checkout (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Visual Catalog Grid */}
        <section className="xl:col-span-7 bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 border border-slate-100 dark:border-slate-800 shadow-soft space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                2. Select Service &amp; Items
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                First pick the service, then tap garments to add
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCustomModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 text-xs font-bold text-slate-700 dark:text-slate-200 self-start"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Custom Item
            </button>
          </div>

          {/* Search + Category Pills */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
              placeholder="Search garment in this service..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Step A: pick the service first */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {ORDER_SERVICES.map((srv) => (
              <button
                key={srv.id}
                type="button"
                onClick={() => handleSelectService(srv.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                  activeService === srv.id
                    ? 'bg-[#0F2557] text-white dark:bg-blue-600 shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {srv.label}
              </button>
            ))}
          </div>

          {/* Step B: washing services are billed per kg (weight is compulsory) */}
          {serviceDef.kg && (
            <div className="space-y-3">
              {kgMode && (
                <div className="p-3 rounded-2xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900 flex flex-wrap items-end gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Weight (kg)</label>
                    <div className="inline-flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-0.5">
                      <button
                        type="button"
                        onClick={() => setKgWeight((w) => Math.max(1, (Number(w) || 1) - 0.5))}
                        className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
                        aria-label="Decrease kg"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        min="1"
                        step="0.5"
                        value={kgWeight}
                        onChange={(e) => setKgWeight(e.target.value)}
                        className="w-14 text-center text-sm font-extrabold bg-transparent focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setKgWeight((w) => (Number(w) || 0) + 0.5)}
                        className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
                        aria-label="Increase kg"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Rate ₹/kg</label>
                    <input
                      type="number"
                      min="0"
                      value={kgRate === '' ? serviceDef.kgRate : kgRate}
                      onChange={(e) => setKgRate(e.target.value)}
                      className="w-20 px-2 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-bold"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddKgLine}
                    className="px-4 py-2.5 rounded-xl bg-[#0F2557] dark:bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add {Number(kgWeight) || 1} kg · ₹
                    {Math.round(
                      (Number(kgWeight) || 1) *
                        (Number(kgRate === '' ? serviceDef.kgRate : kgRate) || 0)
                    )}
                  </button>
                  <p className="w-full text-[11px] text-slate-500 dark:text-slate-400">
                    Weight is required for this service. Garments tapped below are only counted — the bill is by weight.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Garment Photo/Illustration Cards Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[540px] overflow-y-auto pr-1">
            {filteredCatalog.map((entry) => {
              const qty = getCatalogQty(entry.id);
              return (
                <div
                  key={entry.id}
                  onClick={() => {
                    if (qty === 0) handleAddCatalogItem(entry);
                  }}
                  className={`rounded-2xl p-3 border transition-all flex flex-col justify-between gap-2.5 cursor-pointer select-none ${
                    qty > 0
                      ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30 shadow-sm'
                      : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 hover:border-blue-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <GarmentVisual category={entry.category} size="md" />
                    <span className="text-xs font-extrabold text-[#0F2557] dark:text-sky-300 bg-white dark:bg-slate-900 px-2 py-0.5 rounded-lg border border-slate-200/80 dark:border-slate-700">
                      {kgMode ? 'incl.' : `₹${entry.pricePerItem}`}
                    </span>
                  </div>

                  <div>
                    <div className="font-bold text-xs text-slate-900 dark:text-white leading-snug line-clamp-2">
                      {entry.name}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                      {kgMode ? 'Counted in kg' : entry.serviceType}
                    </div>
                  </div>

                  {qty > 0 ? (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center justify-between bg-[#0F2557] text-white rounded-xl px-1.5 py-1"
                    >
                      <button
                        type="button"
                        onClick={() => handleDecrementCatalogItem(entry.id)}
                        className="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center"
                        aria-label="Decrease"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-xs font-extrabold">{qty}</span>
                      <button
                        type="button"
                        onClick={() => handleAddCatalogItem(entry)}
                        className="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center"
                        aria-label="Increase"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAddCatalogItem(entry);
                      }}
                      className="w-full py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-blue-600 hover:text-white hover:border-blue-600 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors inline-flex items-center justify-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Right Side: Live Cart & Checkout */}
        <section className="xl:col-span-5 space-y-4">
          {/* Selected Items Cart */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 border border-slate-100 dark:border-slate-800 shadow-soft space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-blue-600" />
                3. Order Summary ({totalPieces} pcs{totalKg > 0 ? ` · ${totalKg} kg` : ''})
              </h2>
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={() => setItems([])}
                  className="text-xs font-bold text-rose-500 hover:underline"
                >
                  Clear All
                </button>
              )}
            </div>

            {items.length === 0 ? (
              <div className="py-8 text-center rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  No garments added yet. Tap any item card on the left!
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                <AnimatePresence>
                  {groupedCartRows.flatMap(({ item, header }) => [
                    header ? (
                      <div
                        key={`hdr-${header.service}`}
                        className="flex items-center justify-between gap-2 pt-1 first:pt-0 px-1"
                      >
                        <span className="text-[11px] font-extrabold uppercase tracking-wide text-[#0F2557] dark:text-sky-300">
                          {header.service}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {header.summary} · {formatCurrency(header.total)}
                        </span>
                      </div>
                    ) : null,
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <GarmentVisual category={item.category} size="sm" />
                          <div className="min-w-0">
                            <div className="font-bold text-xs text-slate-900 dark:text-white truncate">
                              {item.name}
                            </div>
                            <select
                              value={item.serviceType}
                              onChange={(e) => handleCartField(item.id, 'serviceType', e.target.value)}
                              className="mt-0.5 text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-0.5"
                            >
                              {SERVICE_TYPES.map((srv) => (
                                <option key={srv} value={srv}>
                                  {srv}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleCartQty(item.id, -item.quantity)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                          aria-label="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-slate-500">₹</span>
                          <input
                            type="number"
                            min="0"
                            value={item.pricePerItem}
                            onChange={(e) =>
                              handleCartField(item.id, 'pricePerItem', e.target.value)
                            }
                            className="w-16 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                          />
                        </div>

                        <div className="inline-flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-0.5">
                          <button
                            type="button"
                            onClick={() => handleCartQty(item.id, -1)}
                            className="w-6 h-6 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-6 text-center text-xs font-extrabold">
                            {item.quantity}{item.unit === 'kg' ? ' kg' : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCartQty(item.id, 1)}
                            className="w-6 h-6 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="text-xs font-extrabold text-slate-900 dark:text-white min-w-[54px] text-right">
                          {formatCurrency(item.quantity * item.pricePerItem)}
                        </div>
                      </div>
                    </motion.div>,
                  ])}
                </AnimatePresence>
              </div>
            )}
          </div>

          {/* Delivery & Payment Box */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 border border-slate-100 dark:border-slate-800 shadow-soft space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">
                Delivery Speed
              </label>
              <div className="grid grid-cols-3 gap-2 mb-2.5">
                {[
                  { label: '24h Express', days: 1, icon: Zap },
                  { label: '2 Days', days: 2 },
                  { label: '3 Days', days: 3 },
                ].map((opt) => (
                  <button
                    key={opt.days}
                    type="button"
                    onClick={() => selectTurnaround(opt.days)}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all inline-flex items-center justify-center gap-1 ${
                      deliveryDaysPreset === opt.days
                        ? 'bg-[#0F2557] text-white border-[#0F2557] dark:bg-blue-600'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {opt.icon && <opt.icon className="w-3 h-3 text-amber-300" />}
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="date"
                  value={expectedDeliveryDate}
                  onChange={(e) => {
                    setExpectedDeliveryDate(e.target.value);
                    setDeliveryDaysPreset(null);
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                  required
                />
                <input
                  type="text"
                  value={specialInstructions}
                  onChange={(e) => setSpecialInstructions(e.target.value)}
                  placeholder="Note (e.g. Starch / Hanger)"
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
            </div>

            {/* Payment Quick Inputs */}
            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Discount (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  max={subtotal}
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-500">
                    Advance Paid (₹)
                  </label>
                  <button
                    type="button"
                    onClick={() => setAdvancePayment(totalBill)}
                    className="text-[10px] font-extrabold text-teal-600 hover:underline"
                  >
                    Full Paid
                  </button>
                </div>
                <input
                  type="number"
                  min="0"
                  max={totalBill}
                  value={advancePayment}
                  onChange={(e) => setAdvancePayment(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {PAYMENT_METHODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPaymentMethod(m)}
                  className={`flex-1 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                    paymentMethod === m
                      ? 'bg-teal-600 text-white border-teal-600'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            {/* Grand Total Banner */}
            <div className="bg-gradient-to-br from-[#0F2557] to-[#1D4ED8] text-white rounded-2xl p-4 space-y-1.5">
              <div className="flex justify-between text-xs text-sky-100">
                <span>Subtotal ({totalPieces} pcs)</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              {cleanDiscount > 0 && (
                <div className="flex justify-between text-xs text-lime-200">
                  <span>Discount</span>
                  <span>- {formatCurrency(cleanDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-extrabold pt-1 border-t border-white/15">
                <span>Total Bill</span>
                <span>{formatCurrency(totalBill)}</span>
              </div>
              <div className="flex justify-between text-xs text-amber-200 font-bold">
                <span>Remaining Balance</span>
                <span>{formatCurrency(remainingPayment)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || items.length === 0}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-teal-600 to-blue-600 hover:from-teal-500 hover:to-blue-500 text-white text-sm font-extrabold shadow-glow flex items-center justify-center gap-2 disabled:opacity-50 transition-all"
            >
              {submitting ? (
                <>
                  <Sparkles className="w-4 h-4 animate-spin" />
                  <span>Creating Order...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Create Order · {formatCurrency(totalBill)}</span>
                </>
              )}
            </button>
          </div>
        </section>
      </div>
      </form>

      {/* Add Custom Item Modal */}
      <Modal
        isOpen={customModalOpen}
        onClose={() => setCustomModalOpen(false)}
        title="Add Custom Garment"
        subtitle="Add any special item with custom name or price"
      >
        <form onSubmit={handleAddCustomItem} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={customDraft.category}
                onChange={(e) =>
                  setCustomDraft((d) => ({
                    ...d,
                    category: e.target.value,
                    pricePerItem: getSuggestedPrice(e.target.value, d.serviceType),
                  }))
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                {CLOTHING_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Service
              </label>
              <select
                value={customDraft.serviceType}
                onChange={(e) =>
                  setCustomDraft((d) => ({
                    ...d,
                    serviceType: e.target.value,
                    pricePerItem: getSuggestedPrice(d.category, e.target.value),
                  }))
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                {SERVICE_TYPES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Item Name
            </label>
            <input
              type="text"
              value={customDraft.name}
              onChange={(e) => setCustomDraft((d) => ({ ...d, name: e.target.value }))}
              placeholder="e.g. Designer Sherwani / Cushion Cover"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Quantity
              </label>
              <input
                type="number"
                min="1"
                value={customDraft.quantity}
                onChange={(e) => setCustomDraft((d) => ({ ...d, quantity: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Price per Item (₹)
              </label>
              <input
                type="number"
                min="0"
                value={customDraft.pricePerItem}
                onChange={(e) => setCustomDraft((d) => ({ ...d, pricePerItem: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCustomModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold"
            >
              Add to Order
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
