import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, Database, Inbox, RefreshCw } from 'lucide-react';
import Logo from './Logo';
import api from '../../services/api';

// Hardcoded lock: hides all MongoDB data across the app without modifying database records.
// Change to false in code to restore live data views.
export const DATABASE_HIDE_LOCK = true;

export default function DatabaseDisconnectedModal() {
  const [checking, setChecking] = useState(false);
  const [retryNote, setRetryNote] = useState('');

  const handleRetry = async () => {
    if (checking) return;
    setChecking(true);
    setRetryNote('');
    try {
      const { data } = await api.get('/health');
      if (DATABASE_HIDE_LOCK || data?.databaseConnected === false) {
        setRetryNote('Database is still disconnected. No data available.');
      }
    } catch (err) {
      setRetryNote('Unable to connect to database. No data available.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-app bg-[#F5F8FC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Empty Top Bar */}
      <header className="px-4 sm:px-6 py-4 border-b border-slate-200/70 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <Logo size={36} tone="dark" />
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
            Database Offline
          </span>
        </div>
      </header>

      {/* Empty Backdrop + Modal Popup */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="db-disconnected-title"
          className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xl p-6 sm:p-8 text-center space-y-5"
        >
          <div className="mx-auto w-16 h-16 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 flex items-center justify-center relative">
            <Database className="w-8 h-8 text-rose-600 dark:text-rose-400" />
            <span className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-amber-500 text-white flex items-center justify-center shadow">
              <AlertTriangle className="w-4 h-4" />
            </span>
          </div>

          <div className="space-y-2">
            <span className="inline-block text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
              Database Not Connected
            </span>
            <h1
              id="db-disconnected-title"
              className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white"
            >
              No Data Available
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Your database is not connected right now, so there is no data available to display.
            </p>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Aapka database connected nahi hai, isliye abhi koi bhi data show nahi ho raha hai.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-1">
            {[
              { label: 'Orders', value: '0' },
              { label: 'Customers', value: '0' },
              { label: 'Status', value: 'Empty' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-700/60 p-3"
              >
                <div className="flex items-center justify-center gap-1 text-slate-400 mb-0.5">
                  <Inbox className="w-3.5 h-3.5" />
                  <span className="text-[10px] font-bold uppercase tracking-wide">{item.label}</span>
                </div>
                <p className="text-sm font-extrabold text-slate-700 dark:text-slate-200">
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          {retryNote && (
            <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200/70 dark:border-rose-800/60 rounded-xl px-3 py-2">
              {retryNote}
            </p>
          )}

          <button
            type="button"
            onClick={handleRetry}
            disabled={checking}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#0F2557] hover:bg-blue-900 text-white text-sm font-bold shadow-md disabled:opacity-60 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? 'Checking Connection...' : 'Retry Connection'}</span>
          </button>
        </motion.div>
      </main>
    </div>
  );
}
