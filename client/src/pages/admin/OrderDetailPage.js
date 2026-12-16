import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ChevronLeft,
  Shirt,
  CheckCircle2,
  ArrowRight,
  Wallet,
  Copy,
  Share2,
  Clock,
  Phone,
  Calendar,
  FileText,
  Sparkles,
  Receipt,
  MessageCircle,
  ExternalLink,
  Printer,
} from 'lucide-react';
import { ordersApi } from '../../services/api';
import { getSocket } from '../../services/socket';
import {
  ITEM_STATUSES,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  formatCurrency,
  formatDate,
  formatDateTime,
} from '../../config/constants';
import StatusBadge from '../../components/common/StatusBadge';
import GarmentVisual from '../../components/common/GarmentVisual';
import Modal from '../../components/common/Modal';
import ThermalTagPrinterModal from '../../components/common/ThermalTagPrinterModal';
import EmptyState from '../../components/common/EmptyState';
import { ListRowsSkeleton } from '../../components/common/LoadingSkeleton';
import { useToast } from '../../context/ToastContext';

export default function OrderDetailPage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updatingItemId, setUpdatingItemId] = useState(null);
  const [tagPrinterOpen, setTagPrinterOpen] = useState(false);

  // Payment modal
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('UPI');
  const [payNote, setPayNote] = useState('');
  const [paying, setPaying] = useState(false);

  // Receipt modal
  const [receiptOpen, setReceiptOpen] = useState(false);

  // WhatsApp notification modal
  const [waModal, setWaModal] = useState({
    open: false,
    customerPhone: '',
    adminWhatsappNumber: '',
    message: '',
  });
  const [sendingWa, setSendingWa] = useState(false);

  const loadOrder = useCallback(async () => {
    try {
      const res = await ordersApi.getById(id);
      setOrder(res.order);
    } catch (err) {
      showToast(err.message || 'Order not found.', 'error');
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  useEffect(() => {
    if (order && searchParams.get('printTags') === '1') {
      setTagPrinterOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [order, searchParams, setSearchParams]);

  useEffect(() => {
    if (!order?.orderId) return undefined;
    const socket = getSocket();
    socket.emit('join:order', order.orderId);

    const handleRealtime = (payload) => {
      if (payload?.order && payload.order.orderId === order.orderId) {
        setOrder(payload.order);
      }
    };
    socket.on('order:updated', handleRealtime);
    socket.on('order:item_updated', handleRealtime);
    socket.on('order:payment_updated', handleRealtime);

    return () => {
      socket.emit('leave:order', order.orderId);
      socket.off('order:updated', handleRealtime);
      socket.off('order:item_updated', handleRealtime);
      socket.off('order:payment_updated', handleRealtime);
    };
  }, [order?.orderId]);

  const handleWhatsAppResult = useCallback(
    (wa) => {
      if (!wa || !wa.enabled) return;
      if (wa.autoSent) {
        showToast(`WhatsApp message sent automatically to ${order?.customerMobile}!`);
        return;
      }
      if (wa.error) {
        showToast(wa.error, 'info');
      }
      if (wa.promptRecommended && wa.message) {
        setWaModal({
          open: true,
          customerPhone: wa.customerPhone || '',
          adminWhatsappNumber: wa.adminWhatsappNumber || '',
          message: wa.message,
          needsQrLink: Boolean(wa.needsQrLink),
        });
      }
    },
    [order?.customerMobile, showToast]
  );

  const handleItemStatusChange = async (itemId, status) => {
    setUpdatingItemId(itemId);
    try {
      const res = await ordersApi.updateItemStatus(order.orderId, itemId, { status });
      setOrder(res.order);
      showToast(`Updated "${res.updatedItem.name}" → ${status}`);
      handleWhatsAppResult(res.whatsappNotification);
    } catch (err) {
      showToast(err.message || 'Failed to update garment status.', 'error');
    } finally {
      setUpdatingItemId(null);
    }
  };

  const handleAdvanceItem = (item) => {
    const idx = ITEM_STATUSES.indexOf(item.status);
    if (idx >= 0 && idx < ITEM_STATUSES.length - 1) {
      handleItemStatusChange(item._id, ITEM_STATUSES[idx + 1]);
    }
  };

  const handleBulkStatus = async (status) => {
    try {
      const res = await ordersApi.bulkUpdateItems(order.orderId, status);
      setOrder(res.order);
      showToast(`All garments marked as ${status}.`);
      handleWhatsAppResult(res.whatsappNotification);
    } catch (err) {
      showToast(err.message || 'Bulk update failed.', 'error');
    }
  };

  const handleOrderStatusChange = async (status) => {
    try {
      const res = await ordersApi.updateOrderStatus(order.orderId, { status });
      setOrder(res.order);
      showToast(`Order status set to ${status}.`);
      handleWhatsAppResult(res.whatsappNotification);
    } catch (err) {
      showToast(err.message || 'Status update failed.', 'error');
    }
  };

  const handleOpenManualWhatsApp = async () => {
    setSendingWa(true);
    try {
      const res = await ordersApi.notifyWhatsApp(order.orderId);
      setOrder(res.order);
      const wa = res.whatsappNotification;
      if (wa?.autoSent) {
        showToast(`WhatsApp update sent automatically to ${order.customerMobile}.`);
      } else if (wa) {
        setWaModal({
          open: true,
          customerPhone: wa.customerPhone || '',
          adminWhatsappNumber: wa.adminWhatsappNumber || '',
          message: wa.message || '',
        });
      }
    } catch (err) {
      showToast(err.message || 'Could not prepare WhatsApp message.', 'error');
    } finally {
      setSendingWa(false);
    }
  };

  const openPayModal = () => {
    setPayAmount(String(order.remainingPayment || 0));
    setPayMethod('UPI');
    setPayNote('');
    setPayModalOpen(true);
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    setPaying(true);
    try {
      const res = await ordersApi.recordPayment(order.orderId, {
        amount: Number(payAmount),
        method: payMethod,
        note: payNote,
      });
      setOrder(res.order);
      setPayModalOpen(false);
      showToast('Payment recorded successfully.');
    } catch (err) {
      showToast(err.message || 'Failed to record payment.', 'error');
    } finally {
      setPaying(false);
    }
  };

  const copyTrackingLink = async () => {
    const url = `${window.location.origin}/track/${order.orderId}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast(`Tracking link copied: ${order.orderId}`);
    } catch (e) {
      showToast(`Tracking ID: ${order.orderId}`, 'info');
    }
  };

  if (loading) return <ListRowsSkeleton rows={5} />;

  if (!order) {
    return (
      <EmptyState
        icon={Shirt}
        title="Order not found"
        description="The requested order could not be located."
        action={
          <button
            type="button"
            onClick={() => navigate('/admin/orders')}
            className="px-4 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold"
          >
            Back to Orders
          </button>
        }
      />
    );
  }

  const totalItems = order.items?.length || 0;
  const readyCount = (order.items || []).filter(
    (i) => i.status === 'Ready' || i.status === 'Delivered'
  ).length;
  const readinessPct = totalItems > 0 ? Math.round((readyCount / totalItems) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={() => navigate('/admin/orders')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-blue-600 mb-1"
          >
            <ChevronLeft className="w-4 h-4" /> Back to Orders
          </button>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F2557] dark:text-white tracking-tight">
              {order.orderId}
            </h1>
            <StatusBadge status={order.status} size="md" />
            <StatusBadge status={order.paymentStatus} size="md" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTagPrinterOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F2557] hover:bg-blue-700 text-white text-xs font-bold shadow-md"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Tags
          </button>
          <button
            type="button"
            disabled={sendingWa}
            onClick={handleOpenManualWhatsApp}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md disabled:opacity-60"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            {sendingWa ? 'Preparing...' : 'WhatsApp Customer'}
          </button>
          <button
            type="button"
            onClick={copyTrackingLink}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 shadow-soft"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Track Link
          </button>
          <button
            type="button"
            onClick={() => setReceiptOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 shadow-soft"
          >
            <Receipt className="w-3.5 h-3.5" />
            Digital Receipt
          </button>
          {order.remainingPayment > 0 && (
            <button
              type="button"
              onClick={openPayModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-md"
            >
              <Wallet className="w-3.5 h-3.5" />
              Collect {formatCurrency(order.remainingPayment)}
            </button>
          )}
        </div>
      </div>

      {/* Customer + Order Summary Card */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <Link
                to={`/admin/customers/${order.customerCode}`}
                className="text-lg font-extrabold text-slate-900 dark:text-white hover:text-blue-600 transition-colors"
              >
                {order.customerName}
              </Link>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1">
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-teal-600" />
                  {order.customerMobile}
                </span>
                <span>ID: {order.customerCode}</span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  Received {formatDate(order.receivedDate)}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-sky-400">
                  <Clock className="w-3.5 h-3.5" />
                  Expected {formatDate(order.expectedDeliveryDate)}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                Overall Status
              </label>
              <select
                value={order.status}
                onChange={(e) => handleOrderStatusChange(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
              >
                {ORDER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {order.specialInstructions && (
            <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
              <FileText className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Special Instructions: </span>
                {order.specialInstructions}
              </div>
            </div>
          )}

          {/* Garment Readiness Progress */}
          <div className="pt-2">
            <div className="flex items-center justify-between text-xs font-bold mb-2">
              <span className="text-slate-600 dark:text-slate-300">
                Garment Completion ({readyCount} of {totalItems} items ready/delivered)
              </span>
              <span className="text-teal-600 dark:text-teal-400">{readinessPct}%</span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${readinessPct}%` }}
                className="h-full rounded-full bg-gradient-to-r from-blue-600 to-teal-400"
              />
            </div>
          </div>
        </div>

        {/* Financial Card */}
        <div className="bg-gradient-to-br from-[#0F2557] to-blue-700 text-white rounded-3xl p-5 sm:p-6 shadow-card flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-sky-100">
              <span>Subtotal</span>
              <span>{formatCurrency(order.subtotal)}</span>
            </div>
            {order.discount > 0 && (
              <div className="flex items-center justify-between text-xs text-sky-100">
                <span>Discount</span>
                <span>- {formatCurrency(order.discount)}</span>
              </div>
            )}
            <div className="flex items-center justify-between text-lg font-extrabold pt-2 border-t border-white/15">
              <span>Total Bill</span>
              <span>{formatCurrency(order.totalBill)}</span>
            </div>
            <div className="flex items-center justify-between text-xs text-teal-200 font-semibold">
              <span>Paid so far</span>
              <span>{formatCurrency(order.advancePayment)}</span>
            </div>
            <div className="flex items-center justify-between text-base font-extrabold text-amber-200 pt-1">
              <span>Remaining Due</span>
              <span>{formatCurrency(order.remainingPayment)}</span>
            </div>
          </div>

          {order.remainingPayment > 0 ? (
            <button
              type="button"
              onClick={openPayModal}
              className="w-full py-2.5 rounded-xl bg-white text-[#0F2557] font-bold text-xs hover:bg-sky-50 transition-colors"
            >
              Record Payment
            </button>
          ) : (
            <div className="w-full py-2 rounded-xl bg-emerald-500/25 border border-emerald-300/30 text-center text-xs font-bold text-emerald-100">
              ✓ Fully Paid
            </div>
          )}
        </div>
      </div>

      {/* INDIVIDUAL CLOTHING TRACKING SECTION */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-teal-600" />
              Individual Clothing Tracking
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Update each garment independently — customer portal updates in real time
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase text-slate-400">Bulk Set All:</span>
            {['Washing', 'Ironing', 'Ready', 'Delivered'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => handleBulkStatus(st)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors"
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          {(order.items || []).map((item, idx) => {
            const currentIdx = ITEM_STATUSES.indexOf(item.status);
            const hasNext = currentIdx >= 0 && currentIdx < ITEM_STATUSES.length - 1;
            const nextStatus = hasNext ? ITEM_STATUSES[currentIdx + 1] : null;
            const isUpdating = updatingItemId === item._id;

            return (
              <motion.div
                key={item._id}
                layout
                className="p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <GarmentVisual category={item.category} size="sm" />
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-extrabold text-slate-400">#{idx + 1}</span>
                        <h3 className="font-bold text-base text-slate-900 dark:text-white">
                          {item.name}
                        </h3>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                          {item.category}
                        </span>
                        <StatusBadge status={item.status} size="xs" />
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Qty: <strong className="text-slate-700 dark:text-slate-200">{item.quantity}</strong> ·{' '}
                        Service: <strong className="text-slate-700 dark:text-slate-200">{item.serviceType}</strong> ·{' '}
                        {formatCurrency(item.pricePerItem)}/pc ={' '}
                        <strong className="text-slate-900 dark:text-white">
                          {formatCurrency(item.totalPrice)}
                        </strong>
                      </p>
                      {item.notes && (
                        <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">
                          Note: {item.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  {hasNext && (
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => handleAdvanceItem(item)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-teal-500 text-white text-xs font-bold shadow-sm hover:opacity-95 disabled:opacity-50 shrink-0"
                    >
                      <span>Move to {nextStatus}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* 7-Stage Interactive Garment Pipeline */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5">
                  {ITEM_STATUSES.map((stage, stageIdx) => {
                    const completed = stageIdx <= currentIdx;
                    const active = stageIdx === currentIdx;
                    return (
                      <button
                        key={stage}
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleItemStatusChange(item._id, stage)}
                        className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border transition-all flex items-center justify-center gap-1 ${
                          active
                            ? 'bg-[#0F2557] text-white border-[#0F2557] dark:bg-blue-600 dark:border-blue-500 shadow-sm'
                            : completed
                            ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800'
                            : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-blue-400'
                        }`}
                      >
                        {completed && <CheckCircle2 className="w-3 h-3 shrink-0" />}
                        <span className="truncate">{stage}</span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Payment History & Order Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft">
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
            Payment Ledger
          </h3>
          {order.paymentHistory?.length > 0 ? (
            <div className="space-y-2.5">
              {order.paymentHistory.map((p, i) => (
                <div
                  key={p._id || i}
                  className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {formatCurrency(p.amount)} via {p.method}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      {p.note || 'Payment recorded'} · by {p.recordedBy}
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {formatDateTime(p.recordedAt)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-6 text-center">No payments recorded yet.</p>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft">
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
            Live Order Timeline
          </h3>
          <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
            {(order.timeline || []).map((ev, i) => (
              <div key={ev._id || i} className="flex items-start gap-3 text-xs">
                <span className="w-2 h-2 rounded-full bg-blue-600 mt-1.5 shrink-0" />
                <div className="flex-1">
                  <div className="font-bold text-slate-800 dark:text-slate-100">{ev.title}</div>
                  {ev.description && (
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">{ev.description}</p>
                  )}
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {ev.actor} · {formatDateTime(ev.timestamp)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Record Payment Modal */}
      <Modal
        isOpen={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        title="Collect Payment"
        subtitle={`Order ${order.orderId} · Remaining Balance: ${formatCurrency(order.remainingPayment)}`}
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Amount (₹) *
            </label>
            <input
              type="number"
              min="1"
              max={order.remainingPayment}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Payment Method
            </label>
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Note (Optional)
            </label>
            <input
              type="text"
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              placeholder="e.g. Paid via GPay on pickup"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPayModalOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={paying}
              className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold"
            >
              {paying ? 'Recording...' : 'Confirm Payment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Digital Receipt Modal */}
      <Modal
        isOpen={receiptOpen}
        onClose={() => setReceiptOpen(false)}
        title={`Digital Receipt · ${order.orderId}`}
        subtitle="Share tracking link or show receipt to customer"
      >
        <div className="space-y-4 text-xs">
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 space-y-2 border border-slate-200 dark:border-slate-700">
            <div className="flex justify-between font-bold text-sm text-slate-900 dark:text-white">
              <span>Xpress Laundry & Drycleaners (Hisar)</span>
              <span>{order.orderId}</span>
            </div>
            <div className="text-slate-500">
              Customer: {order.customerName} ({order.customerMobile})
            </div>
            <div className="text-slate-500">
              Received: {formatDate(order.receivedDate)} · Due: {formatDate(order.expectedDeliveryDate)}
            </div>

            <div className="border-t border-dashed border-slate-300 dark:border-slate-600 my-2 pt-2 space-y-1.5">
              {(order.items || []).map((item) => (
                <div key={item._id} className="flex justify-between">
                  <span>
                    {item.quantity}x {item.name} ({item.serviceType})
                  </span>
                  <span className="font-semibold">{formatCurrency(item.totalPrice)}</span>
                </div>
              ))}
            </div>

            <div className="border-t border-dashed border-slate-300 dark:border-slate-600 pt-2 space-y-1">
              <div className="flex justify-between font-bold text-slate-900 dark:text-white">
                <span>Total Bill</span>
                <span>{formatCurrency(order.totalBill)}</span>
              </div>
              <div className="flex justify-between text-teal-600">
                <span>Paid</span>
                <span>{formatCurrency(order.advancePayment)}</span>
              </div>
              <div className="flex justify-between font-bold text-rose-600">
                <span>Balance Due</span>
                <span>{formatCurrency(order.remainingPayment)}</span>
              </div>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={copyTrackingLink}
              className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white font-bold inline-flex items-center justify-center gap-1.5"
            >
              <Share2 className="w-4 h-4" />
              Copy Customer Tracking Link
            </button>
          </div>
        </div>
      </Modal>

      {/* WhatsApp Quick-Send Modal (from Admin's WhatsApp Number) */}
      <Modal
        isOpen={waModal.open}
        onClose={() => setWaModal((m) => ({ ...m, open: false }))}
        title="Send WhatsApp Status Update"
        subtitle={`To ${order.customerName} (${order.customerMobile})${
          waModal.adminWhatsappNumber ? ` · From Admin: ${waModal.adminWhatsappNumber}` : ''
        }`}
      >
        <div className="space-y-4">
          {waModal.needsQrLink && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
              <span>
                Link your Admin WhatsApp QR once in Settings for automatic zero-click sending.
              </span>
              <Link
                to="/admin/settings"
                className="font-bold underline shrink-0 text-amber-800 dark:text-amber-100"
              >
                Link QR
              </Link>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Message Preview (Editable)
            </label>
            <textarea
              rows={7}
              value={waModal.message}
              onChange={(e) => setWaModal((m) => ({ ...m, message: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium leading-relaxed"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(waModal.message);
                  showToast('WhatsApp message copied!');
                } catch (e) {
                  showToast('Unable to copy automatically.', 'error');
                }
              }}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              Copy Text
            </button>

            <a
              href={
                waModal.customerPhone
                  ? `https://wa.me/${waModal.customerPhone}?text=${encodeURIComponent(waModal.message)}`
                  : '#'
              }
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setWaModal((m) => ({ ...m, open: false }))}
              className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-md"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Open Admin WhatsApp & Send</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </Modal>

      <ThermalTagPrinterModal
        isOpen={tagPrinterOpen}
        onClose={() => setTagPrinterOpen(false)}
        order={order}
      />
    </div>
  );
}
