import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ClipboardList,
  PlusCircle,
  Users,
  Settings,
  Moon,
  Sun,
  LogOut,
  Sparkles,
  ExternalLink,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { SHOP_CONFIG } from '../../config/shopConfig';
import ServerConfigModal from '../common/ServerConfigModal';

const NAV_ITEMS = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/orders', label: 'Orders', icon: ClipboardList },
  { to: '/admin/orders/new', label: 'New Order', icon: PlusCircle },
  { to: '/admin/customers', label: 'Customers', icon: Users },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

export default function AdminLayout() {
  const { admin, logout } = useAuth();
  const { darkMode, toggleDarkMode } = useTheme();
  const navigate = useNavigate();
  const [serverModalOpen, setServerModalOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/admin/login');
  };

  return (
    <div className="min-h-app bg-[#F5F8FC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#0F2557] text-white shadow-xl z-30">
        <div className="px-6 py-6 flex items-center gap-3 border-b border-white/10">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-lime-400 to-teal-400 flex items-center justify-center shadow-lg">
            <Sparkles className="w-5 h-5 text-[#0F2557]" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold tracking-tight leading-none">
              XPRESS <span className="text-lime-300 text-xs font-bold">HISAR</span>
            </h1>
            <p className="text-[11px] text-sky-200/80 font-medium mt-1">Laundry & Drycleaners</p>
          </div>
        </div>

        <nav className="flex-1 px-4 py-5 space-y-1.5 overflow-y-auto">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-semibold transition-all ${
                  isActive
                    ? 'bg-white text-[#0F2557] shadow-card'
                    : 'text-sky-100/80 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <Icon className="w-5 h-5" />
              <span>{label}</span>
            </NavLink>
          ))}

          <div className="pt-4 mt-4 border-t border-white/10 space-y-1.5">
            <NavLink
              to="/"
              className="flex items-center gap-3 px-4 py-2.5 rounded-2xl text-xs font-semibold text-sky-200 hover:bg-white/10 hover:text-white transition-all"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Customer Portal</span>
            </NavLink>
            <button
              type="button"
              onClick={() => setServerModalOpen(true)}
              className="w-full flex items-center gap-3 px-4 py-2.5 rounded-2xl text-xs font-semibold text-sky-200 hover:bg-white/10 hover:text-white transition-all"
            >
              <Server className="w-4 h-4" />
              <span>API Server Config</span>
            </button>
          </div>
        </nav>

        <div className="p-4 border-t border-white/10">
          <div className="bg-white/10 rounded-2xl p-3.5 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-lime-400/20 text-lime-300 flex items-center justify-center font-bold text-sm">
                {admin?.name?.[0]?.toUpperCase() || 'A'}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold truncate">{admin?.name || 'Admin'}</p>
                <p className="text-[11px] text-sky-200/75 capitalize flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-lime-300" />
                  {admin?.role || 'owner'}
                </p>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-semibold transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Mobile & Desktop Bar */}
        <header className="sticky top-0 z-20 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border-b border-slate-200/70 dark:border-slate-800 safe-pt">
          <div className="px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 lg:hidden">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#0F2557] to-teal-500 flex items-center justify-center text-lime-300">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <span className="font-extrabold text-base text-[#0F2557] dark:text-white tracking-tight">
                  XPRESS
                </span>
                <span className="ml-1.5 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-sky-300">
                  Hisar
                </span>
              </div>
            </div>

            <div className="hidden lg:block text-xs font-medium text-slate-500 dark:text-slate-400">
              {SHOP_CONFIG.name} ({SHOP_CONFIG.city}) · {SHOP_CONFIG.tagline}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Portal</span>
              </button>

              <button
                type="button"
                onClick={toggleDarkMode}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                aria-label="Toggle theme"
              >
                {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => setServerModalOpen(true)}
                className="lg:hidden p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                aria-label="Server settings"
              >
                <Server className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className="lg:hidden p-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-10 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-lg border-t border-slate-200 dark:border-slate-800 safe-nav-pb">
        <div className="grid grid-cols-5 gap-1 px-1.5 pt-1.5">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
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

      <ServerConfigModal isOpen={serverModalOpen} onClose={() => setServerModalOpen(false)} />
    </div>
  );
}
