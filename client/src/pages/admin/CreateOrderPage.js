import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Camera, ChevronLeft, Search, User, Plus, Minus, Trash2, Pencil, Check, X } from 'lucide-react';
import { customersApi, ordersApi, garmentsApi } from '../../services/api';
import { getSuggestedPrice, formatCurrency } from '../../config/constants';
import { ORDER_SERVICES, CATALOG_GROUPS, KG_CATEGORY, getServiceGarments, getCountGarments } from '../../config/garmentCatalog';
import GarmentVisual from '../../components/common/GarmentVisual';
import AddGarmentPriceModal from '../../components/common/AddGarmentPriceModal';
import Modal from '../../components/common/Modal';
import { useToast } from '../../context/ToastContext';

// Shrink a camera photo so it fits comfortably inside the order record
async function compressPhoto(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.6);
}

const PANEL = 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl';
const FIELD =
  'w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white';
const LABEL = 'block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1';
const chip = (active) =>
  `px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border ${
    active
      ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
  }`;

// yyyy-mm-ddThh:mm in the shop's local time, for date inputs
const localStamp = (date = new Date()) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const daysFromNow = (days) => localStamp(new Date(Date.now() + days * 86400000)).slice(0, 10);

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

  const [custQuery, setCustQuery] = useState('');
  const [custResults, setCustResults] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [customerDraft, setCustomerDraft] = useState(null);
  const [savingCustomer, setSavingCustomer] = useState(false);

  const [activeService, setActiveService] = useState('all');
  const [activeGroup, setActiveGroup] = useState('all');
  const [itemSearch, setItemSearch] = useState('');
  const [savedGarments, setSavedGarments] = useState([]);
  // Add/edit price popup: null when closed, otherwise the first row's values
  const [priceDraft, setPriceDraft] = useState(null);
  const [tokenNumber, setTokenNumber] = useState('');
  const [photos, setPhotos] = useState([]);
  // Weight entry popup: null when closed
  const [kgDraft, setKgDraft] = useState(null);
  const [items, setItems] = useState([]);

  const [receivedDate, setReceivedDate] = useState(() => localStamp());
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState(() => daysFromNow(2));
  const [pickupOrder, setPickupOrder] = useState(false);
  const [homeDelivery, setHomeDelivery] = useState(false);
  const [expressDelivery, setExpressDelivery] = useState(false);
  const [bagGiven, setBagGiven] = useState(false);
  const [bagCount, setBagCount] = useState(1);

  const [discount, setDiscount] = useState('');
  const [extraCharge, setExtraCharge] = useState('');
  const [payMode, setPayMode] = useState('later'); // 'later' | 'Cash' | 'Online'
  const [paidAmount, setPaidAmount] = useState(''); // blank means full amount
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const id = searchParams.get('customerId');
    if (!id) return;
    customersApi
      .getById(id)
      .then((res) => res.customer && setSelectedCustomer(res.customer))
      .catch(() => {});
  }, [searchParams]);

  useEffect(() => {
    garmentsApi
      .list()
      .then((res) => setSavedGarments(res.garments || []))
      .catch(() => showToast('Could not load your saved items.', 'error'));
  }, [showToast]);

  useEffect(() => {
    if (!custQuery.trim()) {
      setCustResults([]);
      return undefined;
    }
    const timer = setTimeout(() => {
      customersApi
        .list({ search: custQuery, limit: 6 })
        .then((res) => setCustResults(res.customers || []))
        .catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [custQuery]);

  const groups = useMemo(() => {
    const known = new Set(CATALOG_GROUPS.map((g) => g.id));
    const custom = [...new Set(savedGarments.map((g) => g.group))].filter((id) => !known.has(id) && id !== 'shoes_bags');
    return [...CATALOG_GROUPS, ...custom.map((id) => ({ id, label: id }))];
  }, [savedGarments]);

  const services = useMemo(() => {
    const known = new Set(ORDER_SERVICES.map((x) => x.id));
    const custom = [...new Set(savedGarments.map((g) => g.serviceType))].filter((id) => !known.has(id));
    return [...ORDER_SERVICES, ...custom.map((id) => ({ id, label: id, custom: true }))];
  }, [savedGarments]);

  const garmentNames = useMemo(
    () => [...new Set([...savedGarments.map((g) => g.name), ...getServiceGarments('Dry Cleaning', getSuggestedPrice).map((g) => g.name)])],
    [savedGarments]
  );

  // Built-in garments plus saved ones; a saved item replaces a built-in of the same name
  const serviceGarments = useMemo(() => {
    const shown = services.filter((x) => activeService === 'all' || x.id === activeService);
    return shown.flatMap((service) => {
      const saved = savedGarments
        .filter((g) => g.serviceType === service.id)
        .map((g) => ({
          id: `db-${g._id}`,
          group: g.group,
          category: g.unit === 'kg' ? KG_CATEGORY : 'Other',
          name: g.name,
          serviceType: g.serviceType,
          pricePerItem: g.price,
          unit: g.unit,
        }));
      let builtIn = [];
      if (service.kg) {
        builtIn = [
          {
            // One weight card for whichever category is selected
            id: `kg-${service.id}-${activeGroup}`,
            group: activeGroup,
            category: KG_CATEGORY,
            name: 'Clothes',
            serviceType: service.id,
            pricePerItem: service.kgRate,
            unit: 'kg',
          },
        ];
      } else if (!service.custom) {
        builtIn = getServiceGarments(service.id, getSuggestedPrice);
      }
      const key = (g) => `${g.name}|${g.group}`.toLowerCase();
      const names = new Set(saved.map(key));
      return [...saved, ...builtIn.filter((g) => !names.has(key(g)))];
    });
  }, [activeService, activeGroup, savedGarments, services]);

  const filteredCatalog = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return serviceGarments.filter(
      (entry) =>
        (activeGroup === 'all' || entry.group === activeGroup) &&
        (!q || entry.name.toLowerCase().includes(q) || entry.category.toLowerCase().includes(q))
    );
  }, [serviceGarments, activeGroup, itemSearch]);

  const [breakdownSearch, setBreakdownSearch] = useState('');
  // Only the selected category's garments, plus anything already counted or typed in
  const breakdownNames = [
    ...new Set([
      ...Object.keys(kgDraft?.counts || {}),
      ...getCountGarments(kgDraft?.group || 'all', savedGarments),
    ]),
  ].filter((n) => n.toLowerCase().includes(breakdownSearch.trim().toLowerCase()));

  const addBreakdownGarment = () => {
    const name = window.prompt('Garment name')?.trim().slice(0, 40);
    if (name) changeKgCount(name, 1);
  };

  const addPhotos = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    try {
      const added = await Promise.all(files.slice(0, 4 - photos.length).map(compressPhoto));
      setPhotos((prev) => [...prev, ...added].slice(0, 4));
    } catch (err) {
      showToast('Could not read that photo.', 'error');
    }
  };

  const handleGarmentsSaved = (saved) => {
    const ids = new Set(saved.map((g) => g._id));
    setSavedGarments((prev) => [...saved, ...prev.filter((g) => !ids.has(g._id))]);
    setPriceDraft(null);
    setActiveService(saved[0].serviceType);
    setActiveGroup('all');
    setItemSearch(saved.length === 1 ? saved[0].name : '');
  };

  const groupLabel = (id) => groups.find((g) => g.id === id)?.label || id;
  const kgLineName = (entry) => {
    const category = entry.group === 'all' ? '' : ` - ${groupLabel(entry.group)}`;
    return entry.id.startsWith('kg-')
      ? `${entry.serviceType}${category} (Per Kg)`
      : `${entry.name}${category}`;
  };
  const findKgLine = (entry) =>
    items.find(
      (i) => i.unit === 'kg' && i.catalogId === entry.id
    );

  const openKgModal = (row, entry) => {
    setBreakdownSearch('');
    setKgDraft({
      id: row?.id || null,
      catalogId: row?.catalogId || entry?.id,
      group: row?.group || entry?.group || 'all',
      service: row?.serviceType || entry.serviceType,
      name: row?.name || kgLineName(entry),
      alias: row?.notes || '',
      weight: row?.quantity ?? '',
      rate: row?.pricePerItem ?? entry.pricePerItem,
      counts: Object.fromEntries((row?.breakdown || []).map((b) => [b.name, b.qty])),
    });
  };

  const changeKgCount = (name, delta) =>
    setKgDraft((d) => ({
      ...d,
      counts: { ...d.counts, [name]: Math.max(0, (d.counts[name] || 0) + delta) },
    }));

  const handleSaveKgLine = (e) => {
    e.preventDefault();
    const weight = Number(kgDraft.weight);
    if (!(weight >= 1)) {
      showToast('Enter the weight (minimum 1 kg).', 'error');
      return;
    }
    const data = {
      quantity: weight,
      notes: (kgDraft.alias || '').trim(),
      pricePerItem: Math.max(0, Number(kgDraft.rate) || 0),
      breakdown: Object.entries(kgDraft.counts)
        .filter(([, qty]) => qty > 0)
        .map(([name, qty]) => ({ name, qty })),
    };
    setItems((prev) =>
      kgDraft.id
        ? prev.map((row) => (row.id === kgDraft.id ? { ...row, ...data } : row))
        : [
            ...prev,
            {
              ...makeCartRow({
                catalogId: kgDraft.catalogId,
                category: KG_CATEGORY,
                name: kgDraft.name,
                serviceType: kgDraft.service,
                pricePerItem: data.pricePerItem,
              }),
              ...data,
              group: kgDraft.group,
              unit: 'kg',
            },
          ]
    );
    setKgDraft(null);
  };

  const getCatalogQty = (catalogId) =>
    items.filter((i) => i.catalogId === catalogId).reduce((sum, i) => sum + i.quantity, 0);

  const addCatalogItem = (entry) =>
    setItems((prev) =>
      prev.some((i) => i.catalogId === entry.id)
        ? prev.map((i) => (i.catalogId === entry.id ? { ...i, quantity: i.quantity + 1 } : i))
        : [
            ...prev,
            makeCartRow({
              catalogId: entry.id,
              category: entry.category,
              name: entry.name,
              serviceType: entry.serviceType,
              pricePerItem: entry.pricePerItem,
            }),
          ]
    );

  const removeCatalogItem = (catalogId) =>
    setItems((prev) =>
      prev
        .map((i) => (i.catalogId === catalogId ? { ...i, quantity: i.quantity - 1 } : i))
        .filter((i) => i.quantity > 0)
    );

  const setRowPrice = (id, value) =>
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, pricePerItem: value } : i)));

  const toggleExpress = (checked) => {
    setExpressDelivery(checked);
    setExpectedDeliveryDate(daysFromNow(checked ? 1 : 2));
  };

  const handleSaveCustomer = async (e) => {
    e.preventDefault();
    setSavingCustomer(true);
    try {
      const res = await customersApi.create(customerDraft);
      setSelectedCustomer(res.customer);
      setCustomerDraft(null);
      setCustQuery('');
      showToast('Customer added!');
    } catch (err) {
      showToast(err.message || 'Could not add customer.', 'error');
    } finally {
      setSavingCustomer(false);
    }
  };

  const piecesIn = (i) =>
    i.unit === 'kg' ? (i.breakdown || []).reduce((n, b) => n + b.qty, 0) : i.quantity;
  const totalPieces = items.reduce((sum, i) => sum + piecesIn(i), 0);
  const lineTotal = (i) => i.quantity * (Number(i.pricePerItem) || 0);
  const subtotal = items.reduce((sum, i) => sum + lineTotal(i), 0);
  // Blank discount box means the customer's permanent discount applies
  const autoDiscount = Math.round((subtotal * (selectedCustomer?.permanentDiscount || 0)) / 100);
  const cleanDiscount = Math.max(0, Math.min(subtotal, discount === '' ? autoDiscount : Number(discount) || 0));
  const cleanCharge = Math.max(0, Number(extraCharge) || 0);
  const totalBill = Math.max(0, subtotal - cleanDiscount + cleanCharge);
  const paid =
    payMode === 'later'
      ? 0
      : Math.max(0, Math.min(totalBill, paidAmount === '' ? totalBill : Number(paidAmount) || 0));

  const handleBookOrder = async () => {
    if (!selectedCustomer) {
      showToast('Select a customer, or press + to add one.', 'error');
      return;
    }
    if (items.length === 0) {
      showToast('Please add at least one garment.', 'error');
      return;
    }
    if (!expectedDeliveryDate || !receivedDate) {
      showToast('Please set the order and delivery dates.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await ordersApi.create({
        customerId: selectedCustomer.customerId,
        customerName: selectedCustomer.name,
        customerMobile: selectedCustomer.mobile,
        receivedDate: new Date(receivedDate).toISOString(),
        expectedDeliveryDate,
        specialInstructions: [expressDelivery && 'EXPRESS', remarks.trim()].filter(Boolean).join(' - '),
        discount: cleanDiscount,
        extraCharge: cleanCharge,
        advancePayment: paid,
        paymentMethod: payMode === 'later' ? 'Cash' : payMode,
        tokenNumber,
        photos,
        pickupOrder,
        homeDelivery,
        bagCount: bagGiven ? Math.max(1, Number(bagCount) || 1) : 0,
        items: items.map(({ category, name, quantity, serviceType, pricePerItem, status, notes, unit, breakdown }) => ({
          unit,
          breakdown,
          category,
          name,
          quantity,
          serviceType,
          pricePerItem: Number(pricePerItem) || 0,
          status,
          notes,
        })),
      });
      showToast(
        `Order ${res.order.orderId} created${res.whatsappNotification?.autoSent ? ' & WhatsApp sent' : ''}!`
      );
      navigate(`/admin/orders/${res.order.orderId}?printTags=1`);
    } catch (err) {
      showToast(err.message || 'Failed to create order.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => navigate('/admin/orders')} aria-label="Back to orders" className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">Order &amp; Billing</h1>
        </div>

        {/* Top bar: customer | delivery options | dates */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-3">
          <section className={`${PANEL} p-3 xl:col-span-4`}>
            <span className={LABEL}>Customer</span>
            {selectedCustomer ? (
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/40">
                <User className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {selectedCustomer.name} · {selectedCustomer.mobile}
                </span>
                <button type="button" onClick={() => setSelectedCustomer(null)} aria-label="Change customer" className="ml-auto text-slate-500">
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="relative">
                <div className="flex gap-2">
                  <input value={custQuery} onChange={(e) => setCustQuery(e.target.value)} placeholder="Search name or phone" className={FIELD} />
                  <button
                    type="button"
                    aria-label="Add customer"
                    onClick={() => {
                      const isPhone = /^[\d+\s-]+$/.test(custQuery);
                      setCustomerDraft({ name: isPhone ? '' : custQuery, mobile: isPhone ? custQuery : '', whatsappNumber: '', source: '', permanentDiscount: '', openingBalance: '', address: '' });
                    }}
                    className="px-3 rounded-xl bg-[#1D4ED8] text-white shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                {custResults.length > 0 && (
                  <div className={`${PANEL} absolute z-20 inset-x-0 mt-1 shadow-lg max-h-60 overflow-y-auto`}>
                    {custResults.map((c) => (
                      <button
                        key={c._id}
                        type="button"
                        onClick={() => {
                          setSelectedCustomer(c);
                          setCustQuery('');
                        }}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white"
                      >
                        <b>{c.name}</b> · {c.mobile}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          <section className={`${PANEL} p-3 xl:col-span-4`}>
            <span className={LABEL}>Delivery Options</span>
            <div className="grid grid-cols-2 gap-2">
              {[
                ['Pickup Order', pickupOrder, setPickupOrder],
                ['Home Delivery', homeDelivery, setHomeDelivery],
                ['Express Delivery', expressDelivery, toggleExpress],
                ['Bag Given', bagGiven, setBagGiven],
              ].map(([label, checked, set]) => (
                <label key={label} className={`${FIELD} flex items-center gap-2 cursor-pointer`}>
                  <input type="checkbox" checked={checked} onChange={(e) => set(e.target.checked)} />
                  {label}
                </label>
              ))}
            </div>
            {bagGiven && (
              <label className="mt-2 flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                Bag Count
                <input type="number" min="1" value={bagCount} onChange={(e) => setBagCount(e.target.value)} className={`${FIELD} !w-20`} />
              </label>
            )}
          </section>

          <section className={`${PANEL} p-3 md:col-span-2 xl:col-span-4 grid grid-cols-2 gap-2 content-start`}>
            <label className={LABEL}>
              Order Date
              <input type="datetime-local" value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} className={`${FIELD} mt-1`} />
            </label>
            <label className={LABEL}>
              Expected Delivery
              <input type="date" value={expectedDeliveryDate} onChange={(e) => setExpectedDeliveryDate(e.target.value)} className={`${FIELD} mt-1`} />
            </label>
            <label className={`${LABEL} col-span-2`}>
              Token Number
              <input value={tokenNumber} maxLength={30} onChange={(e) => setTokenNumber(e.target.value)} placeholder="Token number" className={`${FIELD} mt-1`} />
            </label>
          </section>
        </div>

        {/* Main area: garments on the left, selected items and payment on the right */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          <div className="lg:col-span-7 space-y-3 min-w-0">
            <section className={`${PANEL} p-3 space-y-2`}>
              <div className="flex items-center gap-2 overflow-x-auto">
                <span className="w-16 shrink-0 text-xs font-bold text-slate-500">Category</span>
                {groups.map((g) => (
                  <button key={g.id} type="button" onClick={() => setActiveGroup(g.id)} className={chip(activeGroup === g.id)}>
                    {g.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 overflow-x-auto">
                <span className="w-16 shrink-0 text-xs font-bold text-slate-500">Service</span>
                {[{ id: 'all', label: 'All' }, ...services].map((srv) => (
                  <button key={srv.id} type="button" onClick={() => setActiveService(srv.id)} className={chip(activeService === srv.id)}>
                    {srv.label}
                  </button>
                ))}
              </div>
            </section>

            <section className={`${PANEL} p-3 space-y-3`}>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-500 hidden sm:block">Garments</span>
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input value={itemSearch} onChange={(e) => setItemSearch(e.target.value)} placeholder="Search garment..." className={`${FIELD} !pl-9`} />
                </div>
                <button type="button" onClick={() => setPriceDraft({ name: itemSearch.trim() })} aria-label="Add garment price" className="p-2 rounded-xl bg-[#1D4ED8] text-white shrink-0">
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {filteredCatalog.length === 0 ? (
                <div className="py-10 text-center text-xs font-bold text-slate-500">
                  No Data Found
                  <button type="button" onClick={() => setPriceDraft({ name: itemSearch.trim() })} className="block mx-auto mt-2 text-blue-600">
                    + Add this item
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-3 xl:grid-cols-5 gap-2 max-h-[480px] overflow-y-auto">
                  {filteredCatalog.map((entry) => {
                    const isKg = entry.unit === 'kg';
                    const qty = getCatalogQty(entry.id);
                    const kgLine = isKg ? findKgLine(entry) : null;
                    return (
                      <div
                        key={entry.id}
                        className={`relative p-2 rounded-xl border flex flex-col items-center text-center gap-1 ${
                          qty || kgLine ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <button
                          type="button"
                          aria-label={`Edit price of ${entry.name}`}
                          onClick={() =>
                            setPriceDraft({
                              name: entry.name,
                              group: entry.group,
                              serviceType: entry.serviceType,
                              unit: entry.unit === 'kg' ? 'kg' : 'pc',
                              price: entry.pricePerItem,
                            })
                          }
                          className="absolute top-1 right-1 p-1 text-slate-400 hover:text-blue-600"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <GarmentVisual category={entry.category} size="sm" />
                        <div className="text-[11px] font-extrabold uppercase leading-tight line-clamp-2 text-slate-900 dark:text-white">
                          {entry.name}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate w-full">{entry.serviceType}</div>
                        <div className="text-xs font-extrabold text-blue-700 dark:text-sky-300">₹{entry.pricePerItem}</div>
                        {isKg ? (
                          <button
                            type="button"
                            onClick={() => openKgModal(kgLine, entry)}
                            className="mt-auto w-full py-1.5 rounded-lg bg-[#1D4ED8] text-white text-[11px] font-bold"
                          >
                            {kgLine ? 'Edit KG' : 'Add KG'}
                          </button>
                        ) : (
                          <div className="mt-auto flex items-center gap-2 text-slate-900 dark:text-white">
                            <button type="button" disabled={!qty} onClick={() => removeCatalogItem(entry.id)} aria-label={`Remove ${entry.name}`} className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center disabled:opacity-40">
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-5 text-xs font-extrabold">{qty}</span>
                            <button type="button" onClick={() => addCatalogItem(entry)} aria-label={`Add ${entry.name}`} className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <div className="lg:col-span-5 space-y-3 min-w-0">
            <section className={`${PANEL} p-3`}>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">Selected ({items.length})</h2>
                {items.length > 0 && (
                  <button type="button" onClick={() => setItems([])} className="text-xs font-bold text-blue-600">
                    Clear All
                  </button>
                )}
              </div>
              {items.length === 0 ? (
                <p className="py-10 text-center text-xs font-semibold text-slate-400">No garments selected</p>
              ) : (
                <div className="mt-2 max-h-72 overflow-y-auto">
                  <div className="grid grid-cols-[1fr_3rem_4rem_4rem_3.5rem] gap-1 text-[10px] font-bold uppercase text-slate-400 pb-1">
                    <span>Garment</span>
                    <span className="text-center">Qty</span>
                    <span className="text-right">Price</span>
                    <span className="text-right">Total</span>
                  </div>
                  {items.map((item) => (
                    <div key={item.id} className="grid grid-cols-[1fr_3rem_4rem_4rem_3.5rem] gap-1 items-center py-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-900 dark:text-white">
                      <div className="min-w-0">
                        <div className="font-bold truncate">
                          {item.name}
                          {item.notes ? ` (${item.notes})` : ''}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {item.serviceType}
                          {item.unit === 'kg' ? ` · ${item.quantity} kg` : ''}
                        </div>
                        {item.breakdown?.map((b) => (
                          <span key={b.name} className="inline-block mr-1 px-1.5 rounded bg-blue-50 dark:bg-blue-950 text-[10px] font-semibold text-blue-700 dark:text-sky-300">
                            {b.name} × {b.qty}
                          </span>
                        ))}
                      </div>
                      <span className="text-center font-bold">{piecesIn(item) || '-'}</span>
                      <input type="number" min="0" aria-label={`Price of ${item.name}`} value={item.pricePerItem} onChange={(e) => setRowPrice(item.id, e.target.value)} className="w-full text-right bg-transparent border-b border-slate-200 dark:border-slate-700" />
                      <span className="text-right font-extrabold">{formatCurrency(lineTotal(item))}</span>
                      <div className="flex justify-end gap-1">
                        {item.unit === 'kg' && (
                          <button type="button" onClick={() => openKgModal(item)} aria-label="Edit" className="p-1 text-blue-600">
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button type="button" onClick={() => setItems((prev) => prev.filter((i) => i.id !== item.id))} aria-label="Delete" className="p-1 text-rose-500">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs font-bold text-slate-500">
                Items: {totalPieces}
              </div>
            </section>

            <section className={`${PANEL} p-3 space-y-3`}>
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <span className={LABEL}>Sub Total</span>
                  <div className="py-2 text-sm font-extrabold text-slate-900 dark:text-white">{formatCurrency(subtotal)}</div>
                </div>
                <label className={LABEL}>
                  Charge
                  <input type="number" min="0" placeholder="0" value={extraCharge} onChange={(e) => setExtraCharge(e.target.value)} className={`${FIELD} mt-1`} />
                </label>
                <label className={LABEL}>
                  Discount
                  <input type="number" min="0" placeholder={String(autoDiscount)} value={discount} onChange={(e) => setDiscount(e.target.value)} className={`${FIELD} mt-1`} />
                </label>
                <div>
                  <span className={LABEL}>Grand Total</span>
                  <div className="py-2 text-sm font-extrabold text-blue-700 dark:text-sky-300">{formatCurrency(totalBill)}</div>
                </div>
              </div>

              <span className={LABEL}>Payment</span>
              <div className="grid grid-cols-3 gap-2">
                {[
                  ['later', 'Pay Later'],
                  ['Cash', 'Cash'],
                  ['Online', 'Online'],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setPayMode(id);
                      setPaidAmount('');
                    }}
                    className={chip(payMode === id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {payMode !== 'later' && (
                <label className={LABEL}>
                  Amount paid (balance {formatCurrency(totalBill - paid)})
                  <input type="number" min="0" placeholder={String(totalBill)} value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} className={`${FIELD} mt-1`} />
                </label>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {photos.map((src, i) => (
                  <div key={src.slice(-40) + i} className="relative">
                    <img src={src} alt={`Order ${i + 1}`} className="w-14 h-14 object-cover rounded-lg" />
                    <button type="button" aria-label="Remove photo" onClick={() => setPhotos((prev) => prev.filter((_, x) => x !== i))} className="absolute -top-1 -right-1 bg-rose-500 text-white rounded-full p-0.5">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                {photos.length < 4 && (
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-blue-400 text-xs font-bold text-blue-600 cursor-pointer">
                    <Camera className="w-4 h-4" /> Order Photos
                    <input type="file" accept="image/*" multiple onChange={addPhotos} className="hidden" />
                  </label>
                )}
              </div>
              <input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Remarks" className={FIELD} />
            </section>
          </div>
        </div>

        <div className="sticky bottom-2 z-10">
          <button
            type="button"
            onClick={handleBookOrder}
            disabled={submitting}
            className="w-full py-3.5 rounded-xl bg-[#1D4ED8] hover:bg-blue-700 text-white text-sm font-extrabold shadow-lg flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Check className="w-4 h-4" />
            {submitting ? 'Booking...' : `Book Order · ${formatCurrency(totalBill)}`}
          </button>
        </div>
      </div>

      <Modal isOpen={!!customerDraft} onClose={() => setCustomerDraft(null)} title="Add Customer">
        {customerDraft && (
          <form onSubmit={handleSaveCustomer} className="space-y-3">
            {[
              ['name', 'Name *', 'text', true],
              ['mobile', 'Phone *', 'tel', true],
              ['whatsappNumber', 'WhatsApp number (optional)', 'tel', false],
              ['source', 'Source (e.g. Walk-in, Google)', 'text', false],
              ['permanentDiscount', 'Permanent Discount (%)', 'number', false],
              ['openingBalance', 'Opening Balance (₹)', 'number', false],
              ['address', 'Address (optional)', 'text', false],
            ].map(([field, label, type, required]) => (
              <label key={field} className={LABEL}>
                {label}
                <input
                  type={type}
                  required={required}
                  value={customerDraft[field]}
                  onChange={(e) => {
                    const { value } = e.target;
                    setCustomerDraft((d) => ({ ...d, [field]: value }));
                  }}
                  className={`${FIELD} mt-1`}
                />
              </label>
            ))}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCustomerDraft(null)} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={savingCustomer} className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold disabled:opacity-60">
                Save
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        isOpen={!!kgDraft}
        onClose={() => setKgDraft(null)}
        title="Garment Details"
        subtitle={kgDraft ? `${kgDraft.service} · ${groupLabel(kgDraft.group)} · billed by weight` : ''}
      >
        {kgDraft && (
          <form onSubmit={handleSaveKgLine} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              {[
                ['weight', 'Weight (kg)', '0.001'],
                ['rate', 'Price per kg (₹)', 'any'],
              ].map(([field, label, step]) => (
                <label key={field} className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {label}
                  <input
                    type="number"
                    min="0"
                    step={step}
                    autoFocus={field === 'weight'}
                    value={kgDraft[field]}
                    onChange={(e) => {
                      const { value } = e.target;
                      setKgDraft((d) => ({ ...d, [field]: value }));
                    }}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
                  />
                </label>
              ))}
            </div>

            <label className={LABEL}>
              Garment Alias
              <input
                value={kgDraft.alias}
                onChange={(e) => {
                  const { value } = e.target;
                  setKgDraft((d) => ({ ...d, alias: value }));
                }}
                className={`${FIELD} mt-1`}
              />
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
              <input type="checkbox" checked={expressDelivery} onChange={(e) => toggleExpress(e.target.checked)} />
              Express delivery
            </label>
            <button type="button" onClick={addBreakdownGarment} className="text-xs font-bold text-blue-600">
              + Add Garment
            </button>

            <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Garment Breakdown (optional) · Total {Object.values(kgDraft.counts).reduce((a, b) => a + b, 0)}
            </div>
            {Object.entries(kgDraft.counts).some(([, qty]) => qty > 0) && (
              <div className="flex flex-wrap gap-1">
                {Object.entries(kgDraft.counts)
                  .filter(([, qty]) => qty > 0)
                  .map(([name, qty]) => (
                    <span key={name} className="px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950 text-[11px] font-semibold text-blue-700 dark:text-sky-300">
                      {name} × {qty}
                    </span>
                  ))}
              </div>
            )}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={breakdownSearch}
                onChange={(e) => setBreakdownSearch(e.target.value)}
                // Enter here must not save the whole kg line
                onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
                placeholder="Search garments..."
                aria-label="Search garments"
                className={`${FIELD} !pl-9`}
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-60 overflow-y-auto">
              {breakdownNames.map((n) => ({ id: n, name: n })).map((g) => (
                <div key={g.id} className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-900 dark:text-white truncate">{g.name}</div>
                  <div className="flex items-center justify-between">
                    <button type="button" onClick={() => changeKgCount(g.name, -1)} aria-label={`Remove ${g.name}`} className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">{kgDraft.counts[g.name] || 0}</span>
                    <button type="button" onClick={() => changeKgCount(g.name, 1)} aria-label={`Add ${g.name}`} className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setKgDraft(null)} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold">
                {kgDraft.id ? 'Update' : 'Add Garment'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {priceDraft && (
        <AddGarmentPriceModal
          defaultService={activeService === 'all' ? 'Dry Cleaning' : activeService}
          initial={priceDraft}
          groups={groups}
          services={services}
          garmentNames={garmentNames}
          onClose={() => setPriceDraft(null)}
          onSaved={handleGarmentsSaved}
        />
      )}
    </>
  );
}
