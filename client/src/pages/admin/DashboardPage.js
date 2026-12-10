import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Users,
  ShoppingBag,
  Sparkles,
  Clock,
  CheckCircle2,
  PackageCheck,
  Wallet,
  TrendingUp,
  Calendar,
  Plus,
  ArrowUpRight,
  Activity,
  Shirt,
} from 'lucide-react';
import { dashboardApi } from '../../services/api';
import { getSocket } from '../../services/socket';
import { formatCurrency, formatDate, formatDateTime } from '../../config/constants';
import StatusBadge from '../../components/common/StatusBadge';
import RevenueChart from '../../components/common/RevenueChart';
import { StatCardsSkeleton, ListRowsSkeleton } from '../../components/common/LoadingSkeleton';
import EmptyState from '../../components/common/EmptyState';

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchOverview = useCallback(async () => {
    try {
      const res = await dashboardApi.getOverview();
      setData(res);
      setError('');
    } catch (err) {
      setError(err.message || 'Unable to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
    const socket = getSocket();
    socket.emit('join:admin');

    const handleRefresh = () => {
      fetchOverview();
    };

    socket.on('dashboard:refresh', handleRefresh);
    socket.on('order:created', handleRefresh);
    socket.on('order:updated', handleRefresh);

    return () => {
      socket.off('dashboard:refresh', handleRefresh);
      socket.off('order:created', handleRefresh);
      socket.off('order:updated', handleRefresh);
    };
  }, [fetchOverview]);

  const stats = data?.stats || {};
  const charts = data?.charts || { revenueTrend: [], statusBreakdown: [], serviceBreakdown: [] };
  const recentOrders = data?.recentOrders || [];
  const recentActivity = data?.recentActivity || [];

  const primaryCards = [
    {
      label: "Today's Revenue",
      value: formatCurrency(stats.todaysRevenue),
      sub: `${stats.newOrdersToday || 0} new order(s) today`,
      icon: TrendingUp,
      accent: 'from-blue-600 to-sky-500',
    },
    {
      label: 'Monthly Revenue',
      value: formatCurrency(stats.monthlyRevenue),
      sub: `${stats.totalOrders || 0} total orders`,
      icon: Calendar,
      accent: 'from-[#0F2557] to-blue-700',
    },
    {
      label: 'Pending Payments',
      value: formatCurrency(stats.pendingPayments),
      sub: `${stats.pendingPaymentCount || 0} order(s) with balance due`,
      icon: Wallet,
      accent: 'from-amber-500 to-orange-500',
    },
    {
      label: 'Total Customers',
      value: stats.totalCustomers ?? 0,
      sub: `${stats.itemsReadyCount || 0}/${stats.totalItemsCount || 0} garments ready`,
      icon: Users,
      accent: 'from-teal-600 to-emerald-500',
    },
  ];

  const operationalCards = [
    { label: 'Total Orders', value: stats.totalOrders ?? 0, icon: ShoppingBag, color: 'text-blue-600 bg-blue-50 dark:bg-blue-950/50 dark:text-sky-400' },
    { label: 'New Today', value: stats.newOrdersToday ?? 0, icon: Sparkles, color: 'text-sky-600 bg-sky-50 dark:bg-sky-950/50 dark:text-sky-300' },
    { label: 'In Progress', value: stats.ordersInProgress ?? 0, icon: Clock, color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/50 dark:text-amber-300' },
    { label: 'Ready for Pickup', value: stats.readyForPickup ?? 0, icon: CheckCircle2, color: 'text-teal-600 bg-teal-50 dark:bg-teal-950/50 dark:text-teal-300' },
    { label: 'Delivered', value: stats.deliveredOrders ?? 0, icon: PackageCheck, color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 dark:text-emerald-300' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Operations Overview
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Live shop metrics, garment workflow status, and revenue insights
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            to="/admin/customers"
            className="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-soft transition-colors"
          >
            Customers
          </Link>
          <Link
            to="/admin/orders/new"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0F2557] to-blue-600 hover:from-blue-700 hover:to-blue-600 text-white text-xs sm:text-sm font-bold shadow-glow transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>New Laundry Order</span>
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <>
          <StatCardsSkeleton count={4} />
          <ListRowsSkeleton rows={4} />
        </>
      ) : (
        <>
          {/* Hero Financial & Customer Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {primaryCards.map((card, i) => {
              const Icon = card.icon;
              return (
                <motion.div
                  key={card.label}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-100 dark:border-slate-800 shadow-soft hover:shadow-card transition-shadow"
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      {card.label}
                    </span>
                    <div
                      className={`w-10 h-10 rounded-xl bg-gradient-to-br ${card.accent} text-white flex items-center justify-center shadow-md`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                    {card.value}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 font-medium">
                    {card.sub}
                  </p>
                </motion.div>
              );
            })}
          </div>

          {/* Operational Pipeline Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {operationalCards.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-100 dark:border-slate-800 shadow-soft flex items-center gap-3"
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${item.color}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xl font-extrabold text-slate-900 dark:text-white leading-none">
                      {item.value}
                    </div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
                      {item.label}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    7-Day Revenue & Orders
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Daily billed volume across active and completed orders
                  </p>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-sky-300">
                  Last 7 Days
                </span>
              </div>
              <RevenueChart data={charts.revenueTrend} />
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft flex flex-col justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white mb-1">
                  Service Mix
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                  Garment volume by service type
                </p>

                {charts.serviceBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-400 py-8 text-center">No garment data yet.</p>
                ) : (
                  <div className="space-y-3">
                    {charts.serviceBreakdown.slice(0, 5).map((srv) => {
                      const maxCount = Math.max(...charts.serviceBreakdown.map((s) => s.count), 1);
                      const pct = Math.round((srv.count / maxCount) * 100);
                      return (
                        <div key={srv.name}>
                          <div className="flex items-center justify-between text-xs font-semibold mb-1">
                            <span className="text-slate-700 dark:text-slate-200">{srv.name}</span>
                            <span className="text-slate-500 dark:text-slate-400">{srv.count} pcs</span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              style={{ width: `${pct}%` }}
                              className="h-full rounded-full bg-gradient-to-r from-blue-600 to-teal-400"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  Garments Ready / Delivered
                </span>
                <span className="font-bold text-teal-600 dark:text-teal-400">
                  {stats.itemsReadyCount || 0} of {stats.totalItemsCount || 0}
                </span>
              </div>
            </div>
          </div>

          {/* Recent Orders + Recent Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">Recent Orders</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Tap an order to track individual clothing items
                  </p>
                </div>
                <Link
                  to="/admin/orders"
                  className="text-xs font-bold text-blue-600 dark:text-sky-400 inline-flex items-center gap-1 hover:underline"
                >
                  View All <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {recentOrders.length === 0 ? (
                <EmptyState
                  icon={Shirt}
                  title="No orders yet"
                  description="Create your first laundry order to start tracking garments."
                />
              ) : (
                <div className="space-y-2.5">
                  {recentOrders.map((order) => {
                    const readyItems = (order.items || []).filter(
                      (i) => i.status === 'Ready' || i.status === 'Delivered'
                    ).length;
                    return (
                      <Link
                        key={order._id}
                        to={`/admin/orders/${order.orderId}`}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800 hover:border-blue-200 dark:hover:border-blue-800 hover:bg-blue-50/30 dark:hover:bg-slate-800/60 transition-all"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-extrabold text-sm text-[#0F2557] dark:text-sky-300">
                              {order.orderId}
                            </span>
                            <StatusBadge status={order.status} size="xs" />
                            <StatusBadge status={order.paymentStatus} size="xs" />
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 font-medium mt-1 truncate">
                            {order.customerName} · {order.customerMobile} · Due{' '}
                            {formatDate(order.expectedDeliveryDate)}
                          </p>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                          <div className="text-left sm:text-right">
                            <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                              {formatCurrency(order.totalBill)}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {readyItems}/{order.items?.length || 0} items ready
                            </div>
                          </div>
                          <ArrowUpRight className="w-4 h-4 text-slate-400" />
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft">
              <div className="flex items-center gap-2 mb-4">
                <Activity className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Recent Customer Activity
                </h2>
              </div>

              {recentActivity.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">No activity logged yet.</p>
              ) : (
                <div className="space-y-3.5 max-h-[420px] overflow-y-auto pr-1">
                  {recentActivity.map((act) => (
                    <div key={act._id} className="flex items-start gap-3">
                      <span className="w-2 h-2 rounded-full bg-blue-500 mt-1.5 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-700 dark:text-slate-200 leading-relaxed">
                          {act.message}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {act.actorName} · {formatDateTime(act.createdAt)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
