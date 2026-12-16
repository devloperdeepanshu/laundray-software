import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Search,
  Plus,
  ClipboardList,
  ArrowUpRight,
  Calendar,
  Shirt,
  Printer,
} from 'lucide-react';
import { ordersApi } from '../../services/api';
import { getSocket } from '../../services/socket';
import { formatCurrency, formatDate, ORDER_STATUSES } from '../../config/constants';
import StatusBadge from '../../components/common/StatusBadge';
import EmptyState from '../../components/common/EmptyState';
import { ListRowsSkeleton } from '../../components/common/LoadingSkeleton';
import { useToast } from '../../context/ToastContext';

const STATUS_FILTERS = ['All', ...ORDER_STATUSES];

export default function OrdersPage() {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [paymentFilter, setPaymentFilter] = useState('All');
  const [loading, setLoading] = useState(true);

  const loadOrders = useCallback(async () => {
    try {
      const data = await ordersApi.list({
        search,
        status: statusFilter,
        paymentStatus: paymentFilter,
        limit: 50,
      });
      setOrders(data.orders || []);
    } catch (err) {
      showToast(err.message || 'Failed to load orders.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, paymentFilter, showToast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadOrders();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadOrders]);

  useEffect(() => {
    const socket = getSocket();
    socket.emit('join:admin');
    const onUpdate = () => loadOrders();
    socket.on('order:created', onUpdate);
    socket.on('order:updated', onUpdate);
    socket.on('order:item_updated', onUpdate);
    socket.on('order:payment_updated', onUpdate);
    return () => {
      socket.off('order:created', onUpdate);
      socket.off('order:updated', onUpdate);
      socket.off('order:item_updated', onUpdate);
      socket.off('order:payment_updated', onUpdate);
    };
  }, [loadOrders]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Laundry Orders
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Track individual garments, update progress, and collect payments
          </p>
        </div>

        <Link
          to="/admin/orders/new"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0F2557] to-blue-600 text-white text-sm font-bold shadow-glow"
        >
          <Plus className="w-4 h-4" />
          <span>Create Order</span>
        </Link>
      </div>

      {/* Search & Filters */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-100 dark:border-slate-800 shadow-soft space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Order ID (XP-10001), customer name, or mobile..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="All">All Payments</option>
            <option value="Unpaid">Unpaid</option>
            <option value="Partial">Partial</option>
            <option value="Paid">Paid</option>
          </select>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                statusFilter === st
                  ? 'bg-[#0F2557] text-white dark:bg-blue-600 shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <ListRowsSkeleton rows={5} />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No matching orders"
          description="Try clearing your filters or create a new laundry order."
          action={
            <Link
              to="/admin/orders/new"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold"
            >
              <Plus className="w-4 h-4" /> Create Order
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {orders.map((order, idx) => {
            const totalItems = order.items?.length || 0;
            const readyItems = (order.items || []).filter(
              (i) => i.status === 'Ready' || i.status === 'Delivered'
            ).length;
            const progressPct = totalItems > 0 ? Math.round((readyItems / totalItems) * 100) : 0;

            return (
              <motion.div
                key={order._id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(idx * 0.03, 0.2) }}
              >
                <Link
                  to={`/admin/orders/${order.orderId}`}
                  className="block bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-100 dark:border-slate-800 shadow-soft hover:shadow-card hover:border-blue-200 dark:hover:border-blue-800 transition-all"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-base font-extrabold text-[#0F2557] dark:text-sky-300">
                          {order.orderId}
                        </span>
                        <StatusBadge status={order.status} size="xs" />
                        <StatusBadge status={order.paymentStatus} size="xs" />
                      </div>
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 mt-1">
                        {order.customerName}{' '}
                        <span className="text-xs font-normal text-slate-500">
                          ({order.customerMobile})
                        </span>
                      </p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          Due {formatDate(order.expectedDeliveryDate)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Shirt className="w-3.5 h-3.5" />
                          {totalItems} garment line(s) · {readyItems} ready
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
                      <div className="text-left sm:text-right">
                        <div className="text-lg font-extrabold text-slate-900 dark:text-white">
                          {formatCurrency(order.totalBill)}
                        </div>
                        {order.remainingPayment > 0 ? (
                          <div className="text-xs font-bold text-rose-600 dark:text-rose-400">
                            Due: {formatCurrency(order.remainingPayment)}
                          </div>
                        ) : (
                          <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                            Settled
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          navigate(`/admin/orders/${order.orderId}?printTags=1`);
                        }}
                        className="px-2.5 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 text-[#0F2557] dark:text-sky-300 text-xs font-bold inline-flex items-center gap-1"
                        title="Print Thermal Tags"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Tags</span>
                      </button>
                      <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500">
                        <ArrowUpRight className="w-4 h-4" />
                      </div>
                    </div>
                  </div>

                  {/* Garment readiness progress bar */}
                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-3">
                    <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        style={{ width: `${progressPct}%` }}
                        className="h-full rounded-full bg-gradient-to-r from-blue-600 to-teal-400 transition-all duration-300"
                      />
                    </div>
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 w-20 text-right">
                      {progressPct}% ready
                    </span>
                  </div>
                </Link>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
