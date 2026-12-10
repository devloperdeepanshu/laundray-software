import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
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
} from 'lucide-react';
import { portalApi } from '../../services/api';
import { getSocket } from '../../services/socket';
import { useTheme } from '../../context/ThemeContext';
import {
  ITEM_STATUSES,
  formatCurrency,
  formatDate,
  formatDateTime,
} from '../../config/constants';
import StatusBadge from '../../components/common/StatusBadge';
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

  const [catalog, setCatalog] = useState(null);
  const [showRates, setShowRates] = useState(false);
  const [serverModalOpen, setServerModalOpen] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);

  // Load rate card catalog once
  useEffect(() => {
    portalApi
      .getCatalog()
      .then((res) => setCatalog(res))
      .catch(() => {});
  }, []);

  const performOrderTrack = useCallback(
    async (idToTrack) => {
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
    },
    []
  );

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

  // Auto-track if /track/:orderId route param is present
  useEffect(() => {
    if (routeOrderId) {
      setMode('order');
      setQuery(routeOrderId);
      performOrderTrack(routeOrderId);
    }
  }, [routeOrderId, performOrderTrack]);

  // Real-time Socket.IO subscription for active order / mobile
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

  const quickTry = (type, value) => {
    setMode(type);
    setQuery(value);
    if (type === 'order') {
      navigate(`/track/${value}`);
      performOrderTrack(value);
    } else {
      navigate('/');
      performMobileLookup(value);
    }
  };

  const totalItems = activeOrder?.items?.length || 0;
  const readyItems = (activeOrder?.items || []).filter(
    (i) => i.status === 'Ready' || i.status === 'Delivered'
  ).length;
  const orderStageIdx = activeOrder ? getOrderStageIndex(activeOrder.status) : 0;

  return (
    <div className="min-h-app bg-[#F5F8FC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col safe-pb">
      {/* Top Hero Header */}
      <header className="bg-gradient-to-br from-[#0F2557] via-[#15357A] to-[#0D9488] text-white safe-pt pb-14 px-4 sm:px-6 relative overflow-hidden">
        <div className="absolute -top-20 -right-20 w-72 h-72 bg-sky-400/20 rounded-full blur-3xl pointer-events-none" />
        <div className="max-w-4xl mx-auto relative z-10">
          <div className="flex items-center justify-between gap-3 py-3">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/20">
                <Sparkles className="w-5 h-5 text-sky-300" />
              </div>
              <div>
                <span className="font-extrabold text-lg tracking-tight block leading-none">
                  FreshPress
                </span>
                <span className="text-[11px] text-sky-200/85 font-medium">
                  Garment Care & Live Tracker
                </span>
              </div>
            </Link>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowRates((v) => !v)}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold transition-colors"
              >
                <Tag className="w-3.5 h-3.5" />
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

          <div className="mt-6 sm:mt-8 text-center max-w-2xl mx-auto">
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
              Track every garment in real time
            </h1>
            <p className="text-xs sm:text-sm text-sky-100/90 mt-2">
              Enter your Order ID or registered mobile number to check live washing, pressing &
              pickup readiness.
            </p>
          </div>
        </div>
      </header>

      {/* Floating Search Card */}
      <main className="flex-1 px-4 sm:px-6 -mt-8 relative z-20 max-w-4xl w-full mx-auto pb-12 space-y-6">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-6 shadow-card border border-slate-100 dark:border-slate-800 space-y-4"
        >
          {/* Mode Toggle */}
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
                By Order ID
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
                By Mobile Number
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowRates((v) => !v)}
              className="sm:hidden inline-flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-sky-400"
            >
              <Tag className="w-3.5 h-3.5" />
              {showRates ? 'Hide Rates' : 'View Rate Card'}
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
                    ? 'Enter Order ID (e.g. FP-10001)'
                    : 'Enter Mobile Number (e.g. 9876543210)'
                }
                className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#0F2557] to-blue-600 hover:from-blue-700 hover:to-blue-600 text-white text-sm font-bold shadow-glow transition-all disabled:opacity-60 shrink-0"
            >
              {loading ? 'Searching...' : 'Track Laundry'}
            </button>
          </form>

          {/* Demo Quick-Try Chips */}
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <span className="text-slate-400 font-semibold">Try sample:</span>
            <button
              type="button"
              onClick={() => quickTry('order', 'FP-10001')}
              className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-sky-300 font-bold hover:bg-blue-100 transition-colors"
            >
              FP-10001 (In Progress)
            </button>
            <button
              type="button"
              onClick={() => quickTry('order', 'FP-10002')}
              className="px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 font-bold hover:bg-teal-100 transition-colors"
            >
              FP-10002 (Ready)
            </button>
            <button
              type="button"
              onClick={() => quickTry('mobile', '9876543210')}
              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold hover:bg-slate-200 transition-colors"
            >
              Mobile: 9876543210
            </button>
          </div>
        </motion.div>

        {/* Rate Card Panel (Toggleable) */}
        <AnimatePresence>
          {showRates && catalog && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-100 dark:border-slate-800 shadow-soft">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white mb-3">
                  Transparent Service Rate Card (₹ per piece)
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th className="py-2 pr-3 font-bold">Garment</th>
                        {catalog.services.map((srv) => (
                          <th key={srv} className="py-2 px-2 font-bold whitespace-nowrap">
                            {srv}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {catalog.rateCard.map((row) => (
                        <tr
                          key={row.category}
                          className="border-b border-slate-100 dark:border-slate-800/60"
                        >
                          <td className="py-2 pr-3 font-bold text-slate-900 dark:text-white">
                            {row.category}
                          </td>
                          {catalog.services.map((srv) => (
                            <td key={srv} className="py-2 px-2 text-slate-600 dark:text-slate-300">
                              ₹{row.prices[srv]}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Error state */}
        {error && (
          <EmptyState
            icon={Shirt}
            title="Order Not Found"
            description={error}
          />
        )}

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
            {/* Live Order Status Card */}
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

              {/* Overall Delivery Stepper */}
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
                    Great news! All your garments are fresh, pressed, and ready for pickup at
                    FreshPress.
                  </span>
                </div>
              )}
            </div>

            {/* Individual Clothing Item Tracking */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <Shirt className="w-5 h-5 text-blue-600" />
                    Garment-by-Garment Live Status
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    See the exact laundry stage for each individual clothing item
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {(activeOrder.items || []).map((item) => {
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
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                              {item.quantity}x {item.name}
                            </h3>
                            <StatusBadge status={item.status} size="xs" />
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            {item.category} · {item.serviceType}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                            {formatCurrency(item.totalPrice)}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {formatCurrency(item.pricePerItem)}/pc
                          </div>
                        </div>
                      </div>

                      {/* Item stage progress */}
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

        {/* Default Welcome Hint when no search performed yet */}
        {!activeOrder && !loading && !error && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-100 dark:border-slate-800 shadow-soft">
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-sky-400 flex items-center justify-center mb-3">
                <Radio className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Real-Time Tracking
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Watch your clothes progress from washing to steam pressing and quality check live.
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-100 dark:border-slate-800 shadow-soft">
              <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center mb-3">
                <Shirt className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Item-Level Precision
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Track each shirt, suit, saree, or blanket individually inside a single order.
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-100 dark:border-slate-800 shadow-soft">
              <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center mb-3">
                <Wallet className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Digital Billing Clarity
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Review itemized pricing, advance payments, and remaining dues anytime.
              </p>
            </div>
          </div>
        )}
      </main>

      <ServerConfigModal isOpen={serverModalOpen} onClose={() => setServerModalOpen(false)} />
    </div>
  );
}
