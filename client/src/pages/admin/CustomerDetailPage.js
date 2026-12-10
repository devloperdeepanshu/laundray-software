import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ChevronLeft,
  Phone,
  Mail,
  MapPin,
  Plus,
  ShoppingBag,
  Wallet,
  Calendar,
  ArrowUpRight,
  History,
  FileText,
} from 'lucide-react';
import { customersApi } from '../../services/api';
import { formatCurrency, formatDate, formatDateTime } from '../../config/constants';
import StatusBadge from '../../components/common/StatusBadge';
import { ListRowsSkeleton } from '../../components/common/LoadingSkeleton';
import EmptyState from '../../components/common/EmptyState';

export default function CustomerDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [customer, setCustomer] = useState(null);
  const [orders, setOrders] = useState([]);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const res = await customersApi.getById(id);
      setCustomer(res.customer);
      setOrders(res.orders || []);
      setActivities(res.activities || []);
      setError('');
    } catch (err) {
      setError(err.message || 'Customer not found.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  if (loading) {
    return (
      <div className="space-y-4">
        <ListRowsSkeleton rows={4} />
      </div>
    );
  }

  if (error || !customer) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title="Customer not found"
        description={error || 'The requested customer profile could not be loaded.'}
        action={
          <button
            type="button"
            onClick={() => navigate('/admin/customers')}
            className="px-4 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold"
          >
            Back to Customers
          </button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/admin/customers')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-600"
        >
          <ChevronLeft className="w-4 h-4" />
          Back to Customers
        </button>

        <Link
          to={`/admin/orders/new?customerId=${customer.customerId}`}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0F2557] to-blue-600 text-white text-xs sm:text-sm font-bold shadow-glow"
        >
          <Plus className="w-4 h-4" />
          <span>New Order for {customer.name.split(' ')[0]}</span>
        </Link>
      </div>

      {/* Customer Profile Header Card */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-100 dark:border-slate-800 shadow-soft">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#0F2557] to-teal-500 text-white text-2xl font-extrabold flex items-center justify-center shrink-0 shadow-md">
              {customer.name?.[0]?.toUpperCase() || 'C'}
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                  {customer.name}
                </h1>
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-sky-300">
                  {customer.customerId}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 mt-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Phone className="w-3.5 h-3.5 text-teal-600" />
                  {customer.mobile}
                </span>
                {customer.email && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" />
                    {customer.email}
                  </span>
                )}
                {customer.address && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" />
                    {customer.address}
                  </span>
                )}
              </div>
              {customer.notes && (
                <div className="mt-3 inline-flex items-center gap-1.5 text-xs bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 px-3 py-1.5 rounded-xl border border-amber-200/70 dark:border-amber-800">
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>{customer.notes}</span>
                </div>
              )}
            </div>
          </div>

          {/* Lifetime Stats */}
          <div className="grid grid-cols-3 gap-3 shrink-0">
            <div className="bg-slate-50 dark:bg-slate-800/80 rounded-2xl p-3.5 text-center">
              <ShoppingBag className="w-4 h-4 text-blue-600 mx-auto mb-1" />
              <div className="text-lg font-extrabold text-slate-900 dark:text-white">
                {customer.totalOrders || 0}
              </div>
              <div className="text-[11px] text-slate-500">Orders</div>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800/80 rounded-2xl p-3.5 text-center">
              <Wallet className="w-4 h-4 text-teal-600 mx-auto mb-1" />
              <div className="text-lg font-extrabold text-slate-900 dark:text-white">
                {formatCurrency(customer.totalSpent)}
              </div>
              <div className="text-[11px] text-slate-500">Total Spent</div>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800/80 rounded-2xl p-3.5 text-center">
              <Calendar className="w-4 h-4 text-rose-500 mx-auto mb-1" />
              <div className="text-lg font-extrabold text-rose-600 dark:text-rose-400">
                {formatCurrency(customer.pendingBalance)}
              </div>
              <div className="text-[11px] text-slate-500">Pending Due</div>
            </div>
          </div>
        </div>
      </div>

      {/* Previous Orders & Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft">
          <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">
            Laundry Order History ({orders.length})
          </h2>

          {orders.length === 0 ? (
            <EmptyState
              icon={ShoppingBag}
              title="No orders placed yet"
              description="Create this customer's first laundry order."
            />
          ) : (
            <div className="space-y-3">
              {orders.map((order) => {
                const readyCount = (order.items || []).filter(
                  (i) => i.status === 'Ready' || i.status === 'Delivered'
                ).length;
                return (
                  <Link
                    key={order._id}
                    to={`/admin/orders/${order.orderId}`}
                    className="block p-4 rounded-2xl border border-slate-100 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 transition-all"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold text-sm text-[#0F2557] dark:text-sky-300">
                          {order.orderId}
                        </span>
                        <StatusBadge status={order.status} size="xs" />
                        <StatusBadge status={order.paymentStatus} size="xs" />
                      </div>
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white inline-flex items-center gap-1">
                        {formatCurrency(order.totalBill)}
                        <ArrowUpRight className="w-4 h-4 text-slate-400" />
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        Received {formatDate(order.receivedDate)} · Due {formatDate(order.expectedDeliveryDate)}
                      </span>
                      <span>
                        {readyCount}/{order.items?.length || 0} clothing items ready
                        {order.remainingPayment > 0 && (
                          <span className="ml-2 font-bold text-rose-600 dark:text-rose-400">
                            · Due: {formatCurrency(order.remainingPayment)}
                          </span>
                        )}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft">
          <div className="flex items-center gap-2 mb-4">
            <History className="w-4 h-4 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Customer Activity Log
            </h2>
          </div>

          {activities.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">No recorded activity.</p>
          ) : (
            <div className="space-y-3">
              {activities.map((act) => (
                <div key={act._id} className="flex items-start gap-2.5 text-xs">
                  <span className="w-2 h-2 rounded-full bg-teal-500 mt-1.5 shrink-0" />
                  <div>
                    <p className="text-slate-700 dark:text-slate-200 font-medium">{act.message}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {formatDateTime(act.createdAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
