import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  FileText,
  MessageCircle,
  PackageCheck,
  QrCode,
  Receipt,
  Share2,
  Shirt,
  Tag,
  Truck,
  Usb,
  Bluetooth,
  User,
  Wallet,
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
import { SHOP_CONFIG } from '../../config/shopConfig';
import {
  buildMiniReceiptEscPos,
  isWebSerialSupported,
  isWebBluetoothSupported,
  hasGrantedSerialPort,
  printRawBytesViaSerial,
  printRawBytesViaBle,
} from '../../utils/escposPrinter';
import StatusBadge from '../../components/common/StatusBadge';
import GarmentVisual from '../../components/common/GarmentVisual';
import Modal from '../../components/common/Modal';
import ThermalTagPrinterModal from '../../components/common/ThermalTagPrinterModal';
import EmptyState from '../../components/common/EmptyState';
import { ListRowsSkeleton } from '../../components/common/LoadingSkeleton';
import { useToast } from '../../context/ToastContext';

function ActionTile({ icon: Icon, label, onClick, disabled = false, tone = 'default' }) {
  const toneClass =
    tone === 'emerald'
      ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100/70'
      : tone === 'blue'
      ? 'text-[#1D4ED8] dark:text-sky-300 bg-blue-50/70 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800 hover:bg-blue-100/70'
      : 'text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800';

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-1 px-2.5 py-2 rounded-xl border text-[10px] sm:text-[11px] font-bold transition-all min-w-[72px] sm:min-w-[82px] disabled:opacity-45 ${toneClass}`}
    >
      <Icon className="w-4 h-4 shrink-0" />
      <span className="leading-tight text-center whitespace-nowrap">{label}</span>
    </button>
  );
}

export default function OrderDetailPage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updatingItemId, setUpdatingItemId] = useState(null);

  // Modals
  const [tagPrinterOpen, setTagPrinterOpen] = useState(false);
  const [receiptModal, setReceiptModal] = useState({ open: false, mode: 'invoice' }); // 'invoice' | 'mini' | 'challan' | 'qr'
  const [printingSlip, setPrintingSlip] = useState(false);

  // Payment modal
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('UPI');
  const [payNote, setPayNote] = useState('');
  const [paying, setPaying] = useState(false);

  // WhatsApp notification modal
  const [waModal, setWaModal] = useState({
    open: false,
    customerPhone: '',
    adminWhatsappNumber: '',
    message: '',
    needsQrLink: false,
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

  const handleToggleDelivered = (item) => {
    const nextStatus = item.status === 'Delivered' ? 'Ready' : 'Delivered';
    handleItemStatusChange(item._id, nextStatus);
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
          needsQrLink: Boolean(wa.needsQrLink),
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

  // via: 'auto' (granted COM port, else Bluetooth BLE) | 'ble' (force BLE)
  const handleThermalSlipPrint = async (mode, via = 'auto') => {
    setPrintingSlip(true);
    try {
      const bytes = buildMiniReceiptEscPos(order, { mode });
      const useBle =
        isWebBluetoothSupported() && (via === 'ble' || !(await hasGrantedSerialPort()));
      if (useBle) {
        await printRawBytesViaBle(bytes);
      } else {
        await printRawBytesViaSerial(bytes, { baudRate: 9600 });
      }
      showToast(`Printed ${mode === 'challan' ? 'Challan' : 'Mini Invoice'} to Thermal Printer!`);
    } catch (err) {
      if (err.name === 'NotFoundError') {
        showToast('Printer port selection cancelled.', 'info');
      } else {
        showToast(err.message || 'Thermal print failed.', 'error');
      }
    } finally {
      setPrintingSlip(false);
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
  const totalPieces = (order.items || []).reduce(
    (sum, i) => sum + (i.unit === 'kg' ? (i.breakdown || []).reduce((n, b) => n + b.qty, 0) : Number(i.quantity) || 1),
    0
  );
  const readyCount = (order.items || []).filter(
    (i) => i.status === 'Ready' || i.status === 'Delivered'
  ).length;
  const trackingUrl = `${window.location.origin}/track/${order.orderId}`;

  return (
    <div className="space-y-4">
      {/* Top Order Header + 2-Row Action Tile Toolbar (matching reference POS layout) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-soft">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          {/* Left: Order Number, Status & Invoice Meta */}
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F2557] dark:text-white tracking-tight">
                {order.orderId}
              </h1>
              <StatusBadge status={order.status} size="md" />
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>
                Invoice ID:{' '}
                <strong className="text-[#1D4ED8] dark:text-sky-400">
                  #INV-{order.orderId}
                </strong>
              </span>
              <span>Created: {formatDateTime(order.receivedDate)}</span>
              <span>
                Progress:{' '}
                <strong className="text-teal-600 dark:text-teal-400">
                  {readyCount}/{totalItems} ready ({totalPieces} pcs)
                </strong>
              </span>
            </div>
          </div>

          {/* Right: Quick Action Tiles */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <ActionTile
              icon={Truck}
              label="Deliver Now"
              disabled={order.status === 'Delivered'}
              onClick={() => handleBulkStatus('Delivered')}
              tone="blue"
            />
            <ActionTile
              icon={Wallet}
              label={order.remainingPayment > 0 ? 'Pay Now' : 'Paid'}
              disabled={order.remainingPayment <= 0}
              onClick={openPayModal}
              tone="emerald"
            />
            <ActionTile
              icon={ArrowLeft}
              label="Back to Orders"
              onClick={() => navigate('/admin/orders')}
            />
            <ActionTile
              icon={FileText}
              label="View Invoice"
              onClick={() => setReceiptModal({ open: true, mode: 'invoice' })}
            />
            <ActionTile
              icon={Receipt}
              label="Mini Invoice"
              onClick={() => setReceiptModal({ open: true, mode: 'mini' })}
            />
            <ActionTile
              icon={ClipboardList}
              label="Print Challan"
              onClick={() => setReceiptModal({ open: true, mode: 'challan' })}
            />
            <ActionTile
              icon={Tag}
              label="View / Print Tag"
              onClick={() => setTagPrinterOpen(true)}
              tone="blue"
            />
            <ActionTile
              icon={QrCode}
              label="Order QR"
              onClick={() => setReceiptModal({ open: true, mode: 'qr' })}
            />
            <ActionTile
              icon={MessageCircle}
              label={sendingWa ? 'Sending...' : 'WhatsApp'}
              disabled={sendingWa}
              onClick={handleOpenManualWhatsApp}
              tone="emerald"
            />
          </div>
        </div>

        {/* Customer Strip Bar */}
        <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#1D4ED8] text-white font-extrabold text-sm flex items-center justify-center shrink-0">
              {order.customerName?.[0]?.toUpperCase() || 'C'}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                  {order.customerName}
                </span>
                <span className="text-xs font-semibold text-slate-500">
                  | {order.customerMobile}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Customer ID: {order.customerCode} · {SHOP_CONFIG.fullLocation}
              </p>
            </div>
          </div>

          <Link
            to={`/admin/customers/${order.customerCode}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-blue-400 text-xs font-bold text-slate-700 dark:text-slate-200 self-start sm:self-auto"
          >
            <User className="w-3.5 h-3.5 text-blue-600" />
            <span>Go to Profile</span>
          </Link>
        </div>
      </div>

      {/* 3-Column Info Row: Order Information | Order Timeline | Payment Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Column 1: Order Information */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-soft space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <PackageCheck className="w-4 h-4 text-blue-600" />
              Order Information
            </h2>
            <select
              value={order.status}
              onChange={(e) => handleOrderStatusChange(e.target.value)}
              className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold"
            >
              {ORDER_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs pt-1">
            <div>
              <span className="text-slate-400 block text-[11px]">Booking Date</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {formatDate(order.receivedDate)}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px]">Delivery Date</span>
              <span className="font-bold text-blue-600 dark:text-sky-400">
                {formatDate(order.expectedDeliveryDate)}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px]">Order No</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {order.orderId}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px]">Total Garments</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {totalPieces} pcs ({totalItems} lines)
              </span>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px]">Order Type</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                Express Store / Pickup
              </span>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px]">Payment Status</span>
              <StatusBadge status={order.paymentStatus} size="xs" className="mt-0.5" />
            </div>
          </div>

          {order.specialInstructions && (
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200">
              <strong>Note:</strong> {order.specialInstructions}
            </div>
          )}
        </div>

        {/* Column 2: Order Timeline */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-soft flex flex-col">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-teal-600" />
            Order Timeline
          </h2>

          <div className="space-y-3 max-h-48 overflow-y-auto pr-1 flex-1">
            {(order.timeline || []).map((ev, i) => (
              <div key={ev._id || i} className="flex items-start gap-2.5 text-xs">
                <span
                  className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                    i === 0
                      ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400'
                      : 'bg-blue-50 text-blue-600 dark:bg-slate-800 dark:text-sky-400'
                  }`}
                >
                  <CheckCircle2 className="w-3 h-3" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                      {ev.title}
                    </span>
                    {i === 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold shrink-0">
                        Current
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {formatDateTime(ev.timestamp)} · {ev.actor}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Column 3: Payment Summary */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-soft flex flex-col justify-between gap-3">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Wallet className="w-4 h-4 text-blue-600" />
                Payment Summary
              </h2>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                  order.remainingPayment > 0
                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                {order.remainingPayment > 0 ? 'Pending Payment' : 'Fully Paid'}
              </span>
            </div>

            <div className="space-y-1.5 text-xs pt-1">
              <div className="flex justify-between text-slate-500">
                <span>Item Total</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {formatCurrency(order.subtotal)}
                </span>
              </div>
              {order.discount > 0 && (
                <div className="flex justify-between text-teal-600">
                  <span>Discount</span>
                  <span>- {formatCurrency(order.discount)}</span>
                </div>
              )}
              {order.extraCharge > 0 && (
                <div className="flex justify-between text-slate-500">
                  <span>Extra Charge</span>
                  <span>+ {formatCurrency(order.extraCharge)}</span>
                </div>
              )}
              {order.tokenNumber && (
                <div className="text-[11px] font-semibold text-slate-500">Token: {order.tokenNumber}</div>
              )}
              {order.photos?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {order.photos.map((src, i) => (
                    <img key={i} src={src} alt={`Order ${i + 1}`} className="w-16 h-16 object-cover rounded-lg" />
                  ))}
                </div>
              )}
              {(order.pickupOrder || order.homeDelivery || order.bagCount > 0) && (
                <div className="text-[11px] font-semibold text-slate-500">
                  {[order.pickupOrder && 'Pickup', order.homeDelivery && 'Home Delivery', order.bagCount > 0 && `Bags: ${order.bagCount}`]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}
              <div className="flex justify-between text-sm font-extrabold text-[#1D4ED8] dark:text-sky-300 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                <span>Grand Total</span>
                <span>{formatCurrency(order.totalBill)}</span>
              </div>
              <div className="flex justify-between text-xs font-bold text-emerald-600">
                <span>Paid Amount</span>
                <span>{formatCurrency(order.advancePayment)}</span>
              </div>
              <div className="flex justify-between text-xs font-extrabold text-rose-600 dark:text-rose-400">
                <span>Balance Amount</span>
                <span>{formatCurrency(order.remainingPayment)}</span>
              </div>
            </div>
          </div>

          {order.remainingPayment > 0 ? (
            <button
              type="button"
              onClick={openPayModal}
              className="w-full py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-blue-700 text-white text-xs font-extrabold shadow-sm transition-colors"
            >
              Collect Payment ({formatCurrency(order.remainingPayment)})
            </button>
          ) : (
            <div className="w-full py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-center text-xs font-bold border border-emerald-200 dark:border-emerald-800">
              ✓ Payment Settled
            </div>
          )}
        </div>
      </div>

      {/* Full-Width Garment Details Table (with DELIVERED checkbox matching screenshot!) */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-soft overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Shirt className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
              Garment Details
            </h2>
            <span className="text-xs font-bold text-slate-400">({totalItems} Item(s))</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase text-slate-400 mr-1">
              Mark All:
            </span>
            {['Washing', 'Ironing', 'Quality Check', 'Ready', 'Delivered'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => handleBulkStatus(st)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950 text-[11px] font-bold text-slate-700 dark:text-slate-200 transition-colors"
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4 w-10">#</th>
                <th className="py-3 px-3">Item Name</th>
                <th className="py-3 px-3 text-center">Qty</th>
                <th className="py-3 px-3 text-right">Unit Price</th>
                <th className="py-3 px-3 text-right">Total Price</th>
                <th className="py-3 px-3 text-center">Pending Delivery</th>
                <th className="py-3 px-3">Stage / Update</th>
                <th className="py-3 px-3">Remarks</th>
                <th className="py-3 px-4 text-center">Delivered</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {(order.items || []).map((item, idx) => {
                const currentIdx = ITEM_STATUSES.indexOf(item.status);
                const hasNext = currentIdx >= 0 && currentIdx < ITEM_STATUSES.length - 1;
                const nextStatus = hasNext ? ITEM_STATUSES[currentIdx + 1] : null;
                const isUpdating = updatingItemId === item._id;
                const isDelivered = item.status === 'Delivered';
                const pendingQty = isDelivered ? 0 : item.quantity;

                return (
                  <tr
                    key={item._id}
                    className="hover:bg-blue-50/30 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-4 font-bold text-slate-400">{idx + 1}</td>

                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-2.5">
                        <GarmentVisual category={item.category} size="sm" />
                        <div>
                          <div className="font-extrabold text-slate-900 dark:text-white">
                            {item.name}{' '}
                            <span className="font-semibold text-slate-500">
                              ({item.serviceType})
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-1.5">
                            <StatusBadge status={item.status} size="xs" />
                            <span className="text-[10px] text-slate-400">{item.category}</span>
                          </div>
                          {item.breakdown?.length > 0 && (
                            <div className="mt-1 text-[10px] text-slate-500">
                              {item.breakdown.map((b) => `${b.name} × ${b.qty}`).join(', ')}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-3 text-center font-extrabold text-slate-800 dark:text-slate-100">
                      {item.quantity}{item.unit === 'kg' ? ' kg' : ''}
                    </td>

                    <td className="py-3.5 px-3 text-right text-slate-600 dark:text-slate-300 font-semibold">
                      {formatCurrency(item.pricePerItem)}
                    </td>

                    <td className="py-3.5 px-3 text-right font-extrabold text-slate-900 dark:text-white">
                      {formatCurrency(item.totalPrice)}
                    </td>

                    <td className="py-3.5 px-3 text-center font-extrabold">
                      <span
                        className={
                          pendingQty > 0 ? 'text-amber-600' : 'text-emerald-600'
                        }
                      >
                        {pendingQty}
                      </span>
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-1.5">
                        <select
                          disabled={isUpdating}
                          value={item.status}
                          onChange={(e) => handleItemStatusChange(item._id, e.target.value)}
                          className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold"
                        >
                          {ITEM_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        {hasNext && (
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => handleAdvanceItem(item)}
                            title={`Move to ${nextStatus}`}
                            className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-600 hover:text-white text-blue-700 dark:text-sky-300 transition-colors"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-3 text-slate-500 max-w-[140px] truncate">
                      {item.notes || '—'}
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      <input
                        type="checkbox"
                        disabled={isUpdating}
                        checked={isDelivered}
                        onChange={() => handleToggleDelivered(item)}
                        className="w-4 h-4 rounded accent-emerald-600 cursor-pointer"
                        aria-label={`Mark ${item.name} as delivered`}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Payment Ledger */}
      {order.paymentHistory?.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-soft">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white mb-3">
            Payment History
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {order.paymentHistory.map((p, i) => (
              <div
                key={p._id || i}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-xs border border-slate-100 dark:border-slate-700"
              >
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {formatCurrency(p.amount)} · {p.method}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {p.note || 'Payment recorded'} · {p.recordedBy}
                  </div>
                </div>
                <span className="text-[10px] text-slate-400">
                  {formatDateTime(p.recordedAt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      <Modal
        isOpen={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        title="Collect Payment"
        subtitle={`Order ${order.orderId} · Balance Due: ${formatCurrency(order.remainingPayment)}`}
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

      {/* Invoice / Mini Invoice / Challan / Order QR Modal */}
      <Modal
        isOpen={receiptModal.open}
        onClose={() => setReceiptModal((r) => ({ ...r, open: false }))}
        title={
          receiptModal.mode === 'challan'
            ? `Order Challan · ${order.orderId}`
            : receiptModal.mode === 'mini'
            ? `Mini Thermal Invoice · ${order.orderId}`
            : receiptModal.mode === 'qr'
            ? `Customer Tracking QR · ${order.orderId}`
            : `Invoice · #INV-${order.orderId}`
        }
        subtitle={`${SHOP_CONFIG.name} · ${SHOP_CONFIG.fullLocation}`}
      >
        <div className="space-y-4 text-xs">
          {receiptModal.mode === 'qr' ? (
            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center space-y-3">
              <div className="font-extrabold text-sm text-[#0F2557] dark:text-white">
                {order.orderId} · {order.customerName}
              </div>
              <p className="text-xs text-slate-500">
                Customer can track live garment status anytime at:
              </p>
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[11px] break-all">
                {trackingUrl}
              </div>
              <button
                type="button"
                onClick={copyTrackingLink}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white font-bold"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy Tracking URL
              </button>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 space-y-2 border border-slate-200 dark:border-slate-700 font-mono">
              <div className="flex justify-between font-bold text-sm text-slate-900 dark:text-white">
                <span>{SHOP_CONFIG.name}</span>
                <span>{order.orderId}</span>
              </div>
              <div className="text-slate-500">
                Customer: {order.customerName} ({order.customerMobile})
              </div>
              <div className="text-slate-500">
                In: {formatDate(order.receivedDate)} · Due: {formatDate(order.expectedDeliveryDate)}
              </div>

              <div className="border-t border-dashed border-slate-300 dark:border-slate-600 my-2 pt-2 space-y-1.5">
                {(order.items || []).map((item) => (
                  <div key={item._id} className="flex justify-between">
                    <span>
                      {item.quantity}x {item.name} ({item.serviceType})
                    </span>
                    <span className="font-semibold">
                      {receiptModal.mode === 'challan'
                        ? item.status
                        : formatCurrency(item.totalPrice)}
                    </span>
                  </div>
                ))}
              </div>

              {receiptModal.mode !== 'challan' && (
                <div className="border-t border-dashed border-slate-300 dark:border-slate-600 pt-2 space-y-1">
                  <div className="flex justify-between font-bold text-slate-900 dark:text-white">
                    <span>Grand Total</span>
                    <span>{formatCurrency(order.totalBill)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-600">
                    <span>Paid</span>
                    <span>{formatCurrency(order.advancePayment)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-rose-600">
                    <span>Balance Due</span>
                    <span>{formatCurrency(order.remainingPayment)}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {(isWebSerialSupported() || isWebBluetoothSupported()) && receiptModal.mode !== 'qr' && (
              <button
                type="button"
                disabled={printingSlip}
                onClick={() =>
                  handleThermalSlipPrint(receiptModal.mode === 'challan' ? 'challan' : 'invoice')
                }
                className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Usb className="w-4 h-4" />
                {printingSlip ? 'Printing...' : 'Print Thermal (EZO / COM)'}
              </button>
            )}
            {isWebBluetoothSupported() && receiptModal.mode !== 'qr' && (
              <button
                type="button"
                disabled={printingSlip}
                onClick={() =>
                  handleThermalSlipPrint(
                    receiptModal.mode === 'challan' ? 'challan' : 'invoice',
                    'ble'
                  )
                }
                title="Print via Bluetooth BLE"
                className="py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Bluetooth className="w-4 h-4" />
                BLE
              </button>
            )}
            <button
              type="button"
              onClick={copyTrackingLink}
              className="flex-1 py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold inline-flex items-center justify-center gap-1.5"
            >
              <Share2 className="w-4 h-4" />
              Copy Track Link
            </button>
          </div>
        </div>
      </Modal>

      {/* WhatsApp Quick-Send Modal */}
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
