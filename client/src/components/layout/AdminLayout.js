import Logo from '../common/Logo';
import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ClipboardList,
  PlusCircle,
  Users,
  Settings,
  Moon,
  Sun,
  LogOut,
  ExternalLink,
  Server,
  ShieldCheck,
  Search,
  Bot,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { ordersApi, customersApi } from '../../services/api';
import { formatCurrency } from '../../config/constants';
import ServerConfigModal from '../common/ServerConfigModal';

const SIDEBAR_GROUPS = [
  {
    section: 'HOME',
    items: [{ to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true }],
  },
  {
    section: 'LAUNDRY POS',
    items: [{ to: '/admin/orders/new', label: 'Order & Billing', icon: PlusCircle }],
  },
  {
    section: 'AI ASSISTANT',
    items: [{ to: '/admin/agent', label: 'AI Agent', icon: Bot }],
  },
  {
    section: 'ORDERS',
    items: [{ to: '/admin/orders', label: 'Store Orders', icon: ClipboardList }],
  },
  {
    section: 'CUSTOMERS',
    items: [{ to: '/admin/customers', label: 'Customers', icon: Users }],
  },
  {
    section: 'SETTINGS',
    items: [{ to: '/admin/settings', label: 'Settings', icon: Settings }],
  },
];

const MOBILE_NAV_ITEMS = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/orders', label: 'Orders', icon: ClipboardList },
  { to: '/admin/orders/new', label: 'Billing', icon: PlusCircle },
  { to: '/admin/customers', label: 'Customers', icon: Users },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

export default function AdminLayout() {
  const { admin, logout } = useAuth();
  const { darkMode, toggleDarkMode } = useTheme();
  const navigate = useNavigate();
  const [serverModalOpen, setServerModalOpen] = useState(false);

  // Live clock for top bar
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  // Global quick search (Order ID, phone, or customer name)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState({ orders: [], customers: [] });
  const [searchOpen, setSearchOpen] = useState(false);
  const searchBoxRef = useRef(null);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults({ orders: [], customers: [] });
      return undefined;
    }
    const timer = setTimeout(async () => {
      try {
        const [ordRes, custRes] = await Promise.all([
          ordersApi.list({ search: q, limit: 4 }),
          customersApi.list({ search: q, limit: 3 }),
        ]);
        setSearchResults({
          orders: ordRes.orders || [],
          customers: custRes.customers || [],
        });
        setSearchOpen(true);
      } catch (e) {
        // Ignore transient search errors
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const firstOrder = searchResults.orders[0];
    const firstCustomer = searchResults.customers[0];
    if (firstOrder) {
      setSearchOpen(false);
      setSearchQuery('');
      navigate(`/admin/orders/${firstOrder.orderId}`);
    } else if (firstCustomer) {
      setSearchOpen(false);
      setSearchQuery('');
      navigate(`/admin/customers/${firstCustomer.customerId}`);
    } else if (searchQuery.trim()) {
      setSearchOpen(false);
      navigate(`/admin/orders?search=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/admin/login');
  };

  // The billing screen takes the whole window: no header, sidebar or bottom nav
  const fullScreen = useLocation().pathname === '/admin/orders/new';

  const formattedDate = now.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const formattedTime = now.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="min-h-app bg-[#F4F7FB] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Global Top Royal Blue Header */}
      {!fullScreen && (
<header className="sticky top-0 z-30 bg-gradient-to-r from-[#0F2557] via-[#173B8F] to-[#1D4ED8] text-white shadow-md safe-pt">
        <div className="px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          {/* Left: Brand + Live Date/Time */}
          <div className="flex items-center gap-4 shrink-0">
            <div className="flex items-center gap-2">
              <Logo size={26} tone="light" subtitle={false} />
              <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-lime-400 text-[#0F2557] uppercase">
                Hisar
              </span>
            </div>

            <div className="hidden xl:flex flex-col pl-4 border-l border-white/20 text-[11px] leading-tight">
              <span className="text-sky-100/85 font-medium">{formattedDate}</span>
              <span className="font-extrabold text-white">{formattedTime}</span>
            </div>
          </div>

          {/* Center: Global Quick Search Bar */}
          <div ref={searchBoxRef} className="relative flex-1 max-w-md hidden md:block">
            <form onSubmit={handleSearchSubmit}>
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => {
                  if (searchQuery.trim().length >= 2) setSearchOpen(true);
                }}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Order no, phone or customer name..."
                className="w-full pl-10 pr-4 py-2 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-lime-300 shadow-inner"
              />
            </form>

            {searchOpen && (searchResults.orders.length > 0 || searchResults.customers.length > 0) && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden z-50 text-slate-900 dark:text-white">
                {searchResults.orders.length > 0 && (
                  <div className="p-2">
                    <div className="px-2.5 py-1 text-[10px] font-extrabold uppercase text-slate-400">
                      Orders
                    </div>
                    {searchResults.orders.map((ord) => (
                      <button
                        key={ord._id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          setSearchQuery('');
                          navigate(`/admin/orders/${ord.orderId}`);
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-blue-50 dark:hover:bg-slate-800 flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="font-extrabold text-[#0F2557] dark:text-sky-300">
                            {ord.orderId}
                          </span>
                          <span className="ml-2 font-semibold">{ord.customerName}</span>
                          <span className="ml-1.5 text-slate-400">{ord.customerMobile}</span>
                        </div>
                        <span className="font-bold text-teal-600">{formatCurrency(ord.totalBill)}</span>
                      </button>
                    ))}
                  </div>
                )}
                {searchResults.customers.length > 0 && (
                  <div className="p-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="px-2.5 py-1 text-[10px] font-extrabold uppercase text-slate-400">
                      Customers
                    </div>
                    {searchResults.customers.map((cust) => (
                      <button
                        key={cust._id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          setSearchQuery('');
                          navigate(`/admin/customers/${cust.customerId}`);
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-blue-50 dark:hover:bg-slate-800 flex items-center justify-between text-xs"
                      >
                        <span className="font-bold">{cust.name}</span>
                        <span className="text-slate-500">{cust.mobile}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <NavLink
              to="/admin/agent"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-lime-400 hover:bg-lime-300 text-[#0F2557] text-xs font-extrabold shadow-sm transition-colors"
              title="Open In-House AI Agent"
            >
              <Bot className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">AI Agent</span>
            </NavLink>
            <NavLink
              to="/"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold transition-colors"
              title="Customer Portal"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Portal</span>
            </NavLink>

            <button
              type="button"
              onClick={toggleDarkMode}
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition-colors"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setServerModalOpen(true)}
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition-colors"
              aria-label="Server settings"
              title="API Server Config"
            >
              <Server className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="p-2 rounded-xl bg-rose-500/30 hover:bg-rose-500/45 text-white transition-colors"
              aria-label="Sign out"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>
)}

      {/* Body Wrapper with Clean Left Sidebar */}
      <div className="flex flex-1 min-w-0">
        {/* Desktop Grouped Sidebar */}
        {!fullScreen && (
<aside className="hidden lg:flex lg:flex-col lg:w-56 lg:shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800 justify-between">
          <div className="p-3.5 space-y-4 overflow-y-auto">
            {/* Staff mini card */}
            <div className="px-3 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/60 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#0F2557] text-lime-300 flex items-center justify-center font-extrabold text-xs shrink-0">
                {admin?.name?.[0]?.toUpperCase() || 'A'}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {admin?.name || 'Admin'}
                </p>
                <p className="text-[10px] text-slate-500 capitalize flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-teal-600" />
                  {admin?.role || 'owner'}
                </p>
              </div>
            </div>

            {SIDEBAR_GROUPS.map((group) => (
              <div key={group.section} className="space-y-1">
                <div className="px-3 text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">
                  {group.section}
                </div>
                {group.items.map(({ to, label, icon: Icon, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold transition-all ${
                        isActive
                          ? 'bg-blue-50 dark:bg-blue-950/60 text-[#1D4ED8] dark:text-sky-300 border-l-4 border-[#1D4ED8]'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{label}</span>
                  </NavLink>
                ))}
              </div>
            ))}
          </div>

          <div className="p-3 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-400 text-center">
            Xpress Laundry · Hisar
          </div>
        </aside>
)}

        {/* Main Content Area */}
        <main
          className={`flex-1 min-w-0 w-full mx-auto ${
            fullScreen ? 'px-2 sm:px-3 py-2 safe-pt' : 'px-4 sm:px-6 py-5 pb-24 lg:pb-8 max-w-[1440px]'
          }`}
        >
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      {!fullScreen && (
<nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-lg border-t border-slate-200 dark:border-slate-800 safe-nav-pb">
        <div className="grid grid-cols-5 gap-1 px-1.5 pt-1.5">
          {MOBILE_NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-semibold transition-colors ${
                  isActive
                    ? 'text-blue-600 dark:text-sky-400 bg-blue-50/70 dark:bg-blue-950/50'
                    : 'text-slate-500 dark:text-slate-400'
                }`
              }
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
)}

      <ServerConfigModal isOpen={serverModalOpen} onClose={() => setServerModalOpen(false)} />
    </div>
  );
}
