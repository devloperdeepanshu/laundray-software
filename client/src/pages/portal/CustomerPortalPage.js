import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Search,
  Phone,
  Hash,
  Shirt,
  CheckCircle2,
  Clock,
  Calendar,
  Wallet,
  Moon,
  Sun,
  Lock,
  Radio,
  Server,
  ChevronRight,
  Tag,
  PackageCheck,
  Star,
  Truck,
  Zap,
  MapPin,
  MessageCircle,
} from 'lucide-react';
import { portalApi } from '../../services/api';
import { getSocket } from '../../services/socket';
import { ORDER_SERVICES, KG_CATEGORY } from '../../config/garmentCatalog';
import { useTheme } from '../../context/ThemeContext';
import { SHOP_CONFIG } from '../../config/shopConfig';
import Logo from '../../components/common/Logo';
import {
  ITEM_STATUSES,
  formatCurrency,
  formatDate,
  formatDateTime,
} from '../../config/constants';
import StatusBadge from '../../components/common/StatusBadge';
import GarmentVisual from '../../components/common/GarmentVisual';
import ServerConfigModal from '../../components/common/ServerConfigModal';
import EmptyState from '../../components/common/EmptyState';

const ORDER_STAGES = ['Received', 'In Progress', 'Partially Ready', 'Ready for Pickup', 'Delivered'];

function getOrderStageIndex(status) {
  const idx = ORDER_STAGES.indexOf(status);
  return idx >= 0 ? idx : 0;
}

export default function CustomerPortalPage() {
  const { orderId: routeOrderId } = useParams();
  const navigate = useNavigate();
  const { darkMode, toggleDarkMode } = useTheme();

  const [mode, setMode] = useState('order'); // 'order' | 'mobile'
  const [query, setQuery] = useState(routeOrderId || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [activeOrder, setActiveOrder] = useState(null);
  const [customerSummary, setCustomerSummary] = useState(null);
  const [customerOrders, setCustomerOrders] = useState([]);

  const [activeRateTab, setActiveRateTab] = useState(SHOP_CONFIG.rateSections[0].id);
  const [serverModalOpen, setServerModalOpen] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);
  const [shopWhatsApp, setShopWhatsApp] = useState('');
  // Built-in list shows until the live prices arrive
  const [rateSections, setRateSections] = useState(SHOP_CONFIG.rateSections);

  useEffect(() => {
    portalApi
      .getCatalog()
      .then((res) => {
        if (res?.rateSections?.length) setRateSections(res.rateSections);
        if (res?.shop?.whatsappLinkNumber) {
          setShopWhatsApp(res.shop.whatsappLinkNumber);
        }
      })
      .catch(() => {});
  }, []);

  const performOrderTrack = useCallback(async (idToTrack) => {
    const clean = String(idToTrack || '').trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setError('');
    try {
      const res = await portalApi.trackOrder(clean);
      setActiveOrder(res.order);
      setCustomerSummary(null);
      setCustomerOrders([]);
    } catch (err) {
      setActiveOrder(null);
      setError(err.message || 'Order not found.');
    } finally {
      setLoading(false);
    }
  }, []);

  const performMobileLookup = useCallback(async (mobileToTrack) => {
    const clean = String(mobileToTrack || '').trim();
    if (!clean) return;
    setLoading(true);
    setError('');
    try {
      const res = await portalApi.lookupByMobile(clean);
      setCustomerSummary(res.customer);
      setCustomerOrders(res.orders || []);
      setActiveOrder(res.orders?.[0] || null);
    } catch (err) {
      setCustomerSummary(null);
      setCustomerOrders([]);
      setActiveOrder(null);
      setError(err.message || 'No orders found for this mobile number.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (routeOrderId) {
      setMode('order');
      setQuery(routeOrderId);
      performOrderTrack(routeOrderId);
    }
  }, [routeOrderId, performOrderTrack]);

  useEffect(() => {
    if (!activeOrder?.orderId && !customerSummary?.mobile) return undefined;

    const socket = getSocket();
    setLiveConnected(socket.connected);

    const onConnect = () => setLiveConnected(true);
    const onDisconnect = () => setLiveConnected(false);

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);

    if (activeOrder?.orderId) {
      socket.emit('join:order', activeOrder.orderId);
    }
    if (customerSummary?.mobile) {
      socket.emit('join:mobile', customerSummary.mobile);
    }

    const onOrderUpdated = (payload) => {
      if (!payload?.order) return;
      const updated = payload.order;
      setActiveOrder((prev) => (prev && prev.orderId === updated.orderId ? updated : prev));
      setCustomerOrders((prev) =>
        prev.map((o) => (o.orderId === updated.orderId ? updated : o))
      );
    };

    socket.on('order:updated', onOrderUpdated);

    return () => {
      if (activeOrder?.orderId) {
        socket.emit('leave:order', activeOrder.orderId);
      }
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('order:updated', onOrderUpdated);
    };
  }, [activeOrder?.orderId, customerSummary?.mobile]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    if (mode === 'order') {
      const cleanId = query.trim().toUpperCase();
      navigate(`/track/${cleanId}`);
      performOrderTrack(cleanId);
    } else {
      performMobileLookup(query.trim());
    }
  };

  const scrollToRates = () => {
    const el = document.getElementById('xpress-rate-card');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const isKgItem = (i) => i.category === KG_CATEGORY;
  const orderItems = activeOrder?.items || [];
  const totalPcs = orderItems.reduce((n, i) => n + (isKgItem(i) ? 0 : Number(i.quantity) || 0), 0);
  const totalKg = orderItems.reduce((n, i) => n + (isKgItem(i) ? Number(i.quantity) || 0 : 0), 0);
  const portalGroups = (() => {
    const order = ORDER_SERVICES.map((x) => x.id);
    const rank = (svc) => (order.indexOf(svc) === -1 ? order.length : order.indexOf(svc));
    const map = new Map();
    orderItems.forEach((i) => {
      if (!map.has(i.serviceType)) map.set(i.serviceType, []);
      map.get(i.serviceType).push(i);
    });
    return [...map.entries()]
      .sort((a, b) => rank(a[0]) - rank(b[0]))
      .map(([service, items]) => {
        const pcs = items.reduce((n, i) => n + (isKgItem(i) ? 0 : Number(i.quantity) || 0), 0);
        const kg = items.reduce((n, i) => n + (isKgItem(i) ? Number(i.quantity) || 0 : 0), 0);
        const total = items.reduce((n, i) => n + (Number(i.totalPrice) || 0), 0);
        return { service, items, pcs, kg, total };
      });
  })();
  const totalItems = activeOrder?.items?.length || 0;
  const readyItems = (activeOrder?.items || []).filter(
    (i) => i.status === 'Ready' || i.status === 'Delivered'
  ).length;
  const orderStageIdx = activeOrder ? getOrderStageIndex(activeOrder.status) : 0;
  const currentRateSection =
    rateSections.find((s) => s.id === activeRateTab) || rateSections[0];

  return (
    <div className="min-h-app bg-[#F5F8FC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col safe-pb">
      {/* Top Hero Header */}
      <header className="bg-gradient-to-br from-[#0F2557] via-[#133275] to-[#0D9488] text-white safe-pt pb-16 px-4 sm:px-6 relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-80 h-80 bg-lime-400/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-sky-400/20 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-5xl mx-auto relative z-10">
          {/* Nav */}
          <div className="flex items-center justify-between gap-3 py-3">
            <Link to="/" className="flex items-center" aria-label="Express Laundry home">
              <Logo size={44} tone="light" />
              <span className="ml-2 text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-lime-400 text-[#0F2557] uppercase self-start mt-1">
                {SHOP_CONFIG.city}
              </span>
            </Link>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={scrollToRates}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold transition-colors"
              >
                <Tag className="w-3.5 h-3.5 text-lime-300" />
                Rate Card
              </button>
              <button
                type="button"
                onClick={toggleDarkMode}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
                aria-label="Toggle dark mode"
              >
                {darkMode ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setServerModalOpen(true)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
                aria-label="API Server Config"
              >
                <Server className="w-4 h-4" />
              </button>
              <Link
                to="/admin"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white text-[#0F2557] text-xs font-bold shadow-md hover:bg-sky-50 transition-colors"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Staff Panel</span>
              </Link>
            </div>
          </div>

          {/* Trust Pills */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/15 text-amber-200">
              <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
              {SHOP_CONFIG.googleRating} · {SHOP_CONFIG.happyCustomers}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-lime-400/20 border border-lime-300/30 text-lime-200">
              <Truck className="w-3.5 h-3.5" />
              Free Pickup & Delivery within 5 KM
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-400/20 border border-sky-300/30 text-sky-100">
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              24-Hour Express Service
            </span>
          </div>

          <div className="mt-6 text-center max-w-2xl mx-auto">
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              Fresh. Clean. <span className="text-lime-300">Express.</span>
            </h1>
            <p className="text-sm sm:text-base text-sky-100/90 mt-3 font-medium">
              Dry cleaning, laundry &amp; steam iron — picked up from your door and back in 24 hours.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <a
                href="#track-order"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-lime-400 text-[#0F2557] text-sm font-extrabold shadow-lg hover:bg-lime-300 transition-colors"
              >
                <Search className="w-4 h-4" />
                Track my order
              </a>
              {shopWhatsApp && (
                <a
                  href={`https://wa.me/${shopWhatsApp}?text=${encodeURIComponent(
                    `Hello ${SHOP_CONFIG.name}, I would like to book a pickup.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white/15 border border-white/25 text-white text-sm font-bold hover:bg-white/25 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  Book a pickup
                </a>
              )}
            </div>
            <p className="text-[11px] text-sky-100/70 mt-4 font-semibold tracking-wide">
              {SHOP_CONFIG.tagline} · {SHOP_CONFIG.city}
            </p>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 px-4 sm:px-6 -mt-9 relative z-20 max-w-5xl w-full mx-auto pb-12 space-y-8">
        {/* Floating Order Tracking Card */}
        <motion.div
          id="track-order"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="scroll-mt-4 bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-6 shadow-card border border-slate-100 dark:border-slate-800 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => {
                  setMode('order');
                  setQuery('');
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all ${
                  mode === 'order'
                    ? 'bg-[#0F2557] text-white dark:bg-blue-600 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Hash className="w-3.5 h-3.5" />
                Track by Order ID
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('mobile');
                  setQuery('');
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all ${
                  mode === 'mobile'
                    ? 'bg-[#0F2557] text-white dark:bg-blue-600 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Phone className="w-3.5 h-3.5" />
                Track by Mobile Number
              </button>
            </div>

            <button
              type="button"
              onClick={scrollToRates}
              className="sm:hidden inline-flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-sky-400"
            >
              <Tag className="w-3.5 h-3.5" />
              View Rate Card
            </button>
          </div>

          <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type={mode === 'mobile' ? 'tel' : 'text'}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  mode === 'order'
                    ? 'Enter your Receipt Order ID (e.g. XP-10001)'
                    : 'Enter your registered 10-digit mobile number'
                }
                className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#0F2557] to-blue-600 hover:from-blue-700 hover:to-blue-600 text-white text-sm font-bold shadow-glow transition-all disabled:opacity-60 shrink-0"
            >
              {loading ? 'Searching...' : 'Track Order'}
            </button>
          </form>
        </motion.div>

        {/* Error state */}
        {error && <EmptyState icon={Shirt} title="Order Not Found" description={error} />}

        {/* Customer Mobile Lookup Multi-Order Selector */}
        {customerSummary && (
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-100 dark:border-slate-800 shadow-soft space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Welcome back, {customerSummary.name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {customerSummary.customerId} · {customerSummary.mobile} ·{' '}
                  {customerSummary.totalOrders} total order(s)
                </p>
              </div>
              {customerSummary.pendingBalance > 0 && (
                <span className="text-xs font-bold px-3 py-1.5 rounded-full bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 self-start">
                  Pending Balance: {formatCurrency(customerSummary.pendingBalance)}
                </span>
              )}
            </div>

            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {customerOrders.map((ord) => (
                <button
                  key={ord.orderId}
                  type="button"
                  onClick={() => setActiveOrder(ord)}
                  className={`p-3 rounded-2xl border text-left min-w-[180px] transition-all shrink-0 ${
                    activeOrder?.orderId === ord.orderId
                      ? 'bg-[#0F2557] text-white border-[#0F2557] shadow-md'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-xs">{ord.orderId}</span>
                    <ChevronRight className="w-3.5 h-3.5 opacity-70" />
                  </div>
                  <div className="text-[11px] opacity-80 mt-1">{ord.status}</div>
                  <div className="text-xs font-bold mt-1">{formatCurrency(ord.totalBill)}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Active Tracked Order Details */}
        {activeOrder && (
          <motion.div
            key={activeOrder.orderId}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-5"
          >
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-card space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-xl sm:text-2xl font-extrabold text-[#0F2557] dark:text-white">
                      {activeOrder.orderId}
                    </span>
                    <StatusBadge status={activeOrder.status} size="md" />
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/50 px-2.5 py-1 rounded-full">
                      <Radio className={`w-3 h-3 ${liveConnected ? 'animate-pulse' : ''}`} />
                      Live Updates
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                    {activeOrder.customerName} · {totalItems} garment item(s) ·{' '}
                    <span className="font-semibold text-teal-600 dark:text-teal-400">
                      {readyItems} of {totalItems} ready
                    </span>
                  </p>
                </div>

                <div className="text-left sm:text-right text-xs space-y-1">
                  <div className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 sm:justify-end">
                    <Calendar className="w-3.5 h-3.5" />
                    Received: {formatDate(activeOrder.receivedDate)}
                  </div>
                  <div className="font-bold text-blue-600 dark:text-sky-400 flex items-center gap-1 sm:justify-end">
                    <Clock className="w-3.5 h-3.5" />
                    Expected Ready: {formatDate(activeOrder.expectedDeliveryDate)}
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                  {ORDER_STAGES.map((stage, idx) => {
                    const reached = idx <= orderStageIdx;
                    const current = idx === orderStageIdx;
                    return (
                      <div key={stage} className="text-center">
                        <div
                          className={`h-2 rounded-full mb-2 transition-all ${
                            current
                              ? 'bg-gradient-to-r from-blue-600 to-teal-400'
                              : reached
                              ? 'bg-teal-500'
                              : 'bg-slate-200 dark:bg-slate-800'
                          }`}
                        />
                        <span
                          className={`text-[10px] sm:text-xs font-bold block leading-tight ${
                            current
                              ? 'text-[#0F2557] dark:text-sky-300'
                              : reached
                              ? 'text-teal-600 dark:text-teal-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {stage}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {activeOrder.status === 'Ready for Pickup' && (
                <div className="p-3.5 rounded-2xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 flex items-center gap-3 text-xs text-teal-900 dark:text-teal-200 font-semibold">
                  <PackageCheck className="w-5 h-5 text-teal-600 shrink-0" />
                  <span>
                    All your garments are fresh, steam-finished, and ready for pickup or delivery
                    from {SHOP_CONFIG.name}, {SHOP_CONFIG.city}.
                  </span>
                </div>
              )}
            </div>

            {/* Individual Clothing Item Tracking */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft space-y-4">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Shirt className="w-5 h-5 text-blue-600" />
                  Garment-by-Garment Live Status
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Real-time progress for each individual item in your order
                </p>
              </div>

              <div className="flex flex-wrap gap-2 text-xs font-extrabold">
                <span className="px-3 py-1.5 rounded-xl bg-[#0F2557] text-white">
                  Total: {[totalPcs ? `${totalPcs} pcs` : '', totalKg ? `${totalKg} kg` : ''].filter(Boolean).join(' + ') || '0 items'}
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                  {portalGroups.length} {portalGroups.length === 1 ? 'service' : 'services'}
                </span>
              </div>

              <div className="space-y-5">
                {portalGroups.map((group) => (
                  <div key={group.service} className="space-y-3">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wide text-[#0F2557] dark:text-sky-300">
                        {group.service}
                      </h3>
                      <span className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {[group.pcs ? `${group.pcs} pcs` : '', group.kg ? `${group.kg} kg` : '']
                          .filter(Boolean)
                          .join(' + ')}{' '}
                        · {formatCurrency(group.total)}
                      </span>
                    </div>
                {group.items.map((item) => {
                  const stageIdx = ITEM_STATUSES.indexOf(item.status);
                  const pct =
                    stageIdx >= 0
                      ? Math.round(((stageIdx + 1) / ITEM_STATUSES.length) * 100)
                      : 15;

                  return (
                    <div
                      key={item._id}
                      className="p-4 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <GarmentVisual category={item.category} size="sm" />
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                                {isKgItem(item) ? `${item.quantity} kg` : `${item.quantity}x`} {item.name}
                              </h3>
                              <StatusBadge status={item.status} size="xs" />
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                              {item.category} · {item.serviceType}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                            {formatCurrency(item.totalPrice)}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {formatCurrency(item.pricePerItem)}/{isKgItem(item) ? 'kg' : 'pc'}
                          </div>
                        </div>
                      </div>

                      <div>
                        <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden mb-2">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full rounded-full bg-gradient-to-r from-blue-600 to-teal-400 transition-all duration-300"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-1 overflow-x-auto">
                          {ITEM_STATUSES.map((st, idx) => {
                            const done = idx <= stageIdx;
                            return (
                              <span
                                key={st}
                                className={`text-[10px] font-bold whitespace-nowrap inline-flex items-center gap-0.5 ${
                                  idx === stageIdx
                                    ? 'text-[#0F2557] dark:text-sky-300'
                                    : done
                                    ? 'text-teal-600 dark:text-teal-400'
                                    : 'text-slate-400'
                                }`}
                              >
                                {done && <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />}
                                {st}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
                  </div>
                ))}
              </div>
            </div>

            {/* Billing & Timeline */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Wallet className="w-4 h-4 text-teal-600" />
                    Payment Breakdown
                  </h3>
                  <StatusBadge status={activeOrder.paymentStatus} size="xs" />
                </div>
                <div className="space-y-2 text-xs pt-1">
                  <div className="flex justify-between text-slate-500">
                    <span>Subtotal</span>
                    <span>{formatCurrency(activeOrder.subtotal)}</span>
                  </div>
                  {activeOrder.extraCharge > 0 && (
                    <div className="flex justify-between">
                      <span>Extra Charge</span>
                      <span>+ {formatCurrency(activeOrder.extraCharge)}</span>
                    </div>
                  )}
                  {activeOrder.discount > 0 && (
                    <div className="flex justify-between text-teal-600">
                      <span>Discount</span>
                      <span>- {formatCurrency(activeOrder.discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-extrabold text-slate-900 dark:text-white pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span>Total Bill</span>
                    <span>{formatCurrency(activeOrder.totalBill)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-600 font-semibold">
                    <span>Paid</span>
                    <span>{formatCurrency(activeOrder.advancePayment)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-extrabold text-rose-600 dark:text-rose-400">
                    <span>Remaining Balance</span>
                    <span>{formatCurrency(activeOrder.remainingPayment)}</span>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft">
                <h3 className="text-base font-bold text-slate-900 dark:text-white mb-3">
                  Recent Status Updates
                </h3>
                <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
                  {(activeOrder.timeline || []).map((ev, idx) => (
                    <div key={ev._id || idx} className="flex items-start gap-2.5 text-xs">
                      <span className="w-2 h-2 rounded-full bg-teal-500 mt-1.5 shrink-0" />
                      <div>
                        <p className="font-bold text-slate-800 dark:text-slate-100">{ev.title}</p>
                        <p className="text-[11px] text-slate-400">
                          {formatDateTime(ev.timestamp)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* Pickup & Express Delivery Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {SHOP_CONFIG.deliveryZones.map((zone) => (
            <div
              key={zone.label}
              className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-100 dark:border-slate-800 shadow-soft flex items-center justify-between gap-3"
            >
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                  {zone.badge}
                </span>
                <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white mt-0.5">
                  {zone.label}
                </h3>
              </div>
              <span className="px-3 py-1.5 rounded-xl bg-[#0F2557] text-lime-300 text-xs font-extrabold shrink-0">
                {zone.charge}
              </span>
            </div>
          ))}
        </section>

        {/* Services Grid */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                Our Garment & Care Services
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Specialized drycleaning, wet cleaning, steam iron, shoes & household care in{' '}
                {SHOP_CONFIG.city}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 rounded-full self-start">
              <Zap className="w-3.5 h-3.5" />
              {SHOP_CONFIG.expressHighlight}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {SHOP_CONFIG.servicesSummary.map((srv) => (
              <div
                key={srv.title}
                className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-100 dark:border-slate-800 shadow-soft flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="font-extrabold text-sm text-[#0F2557] dark:text-white">
                      {srv.title}
                    </h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-sky-300">
                      {srv.turnAround}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {srv.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Official Express Rate Card */}
        <section
          id="xpress-rate-card"
          className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-7 border border-slate-100 dark:border-slate-800 shadow-card space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Tag className="w-5 h-5 text-teal-600" />
                Express Laundry, Hisar — Official Price List
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Transparent rates for Men&apos;s Wear, Women&apos;s Wear, Household, Shoes, Bags,
                Steam Iron & Chark
              </p>
            </div>
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 self-start">
              {currentRateSection.delivery}
            </span>
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {rateSections.map((section) => (
              <button
                key={section.id}
                type="button"
                onClick={() => setActiveRateTab(section.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                  activeRateTab === section.id
                    ? 'bg-[#0F2557] text-white dark:bg-blue-600 shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {section.title}
              </button>
            ))}
          </div>

          {/* Rate Rows */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {currentRateSection.items.map((item) => (
              <div
                key={item.name}
                className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800"
              >
                <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {item.name}
                </span>
                <span className="text-xs sm:text-sm font-extrabold text-[#0F2557] dark:text-sky-300 shrink-0">
                  {item.price}
                </span>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/70 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 py-6 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
        <div className="flex justify-center mb-3">
          <Logo size={34} tone="dark" />
        </div>
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-teal-600" />
            {SHOP_CONFIG.name} · {SHOP_CONFIG.fullLocation}
          </div>
          <div className="flex items-center gap-3 flex-wrap justify-center">
            <span>{SHOP_CONFIG.tagline}</span>
            {shopWhatsApp && (
              <a
                href={`https://wa.me/${shopWhatsApp}?text=${encodeURIComponent(
                  `Hello ${SHOP_CONFIG.name}, I would like to book a pickup / inquire about an order.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-700 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp Shop
              </a>
            )}
          </div>
        </div>
      </footer>

      <ServerConfigModal isOpen={serverModalOpen} onClose={() => setServerModalOpen(false)} />
    </div>
  );
}
