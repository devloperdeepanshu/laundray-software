import React from 'react';
import { motion } from 'framer-motion';
import { formatCurrency } from '../../config/constants';

export default function RevenueChart({ data = [] }) {
  const maxRevenue = Math.max(...data.map((d) => d.revenue), 100);

  return (
    <div className="w-full">
      <div className="flex items-end justify-between gap-2 sm:gap-3 h-44 pt-6 pb-2">
        {data.map((item, idx) => {
          const heightPct = Math.max(8, Math.round((item.revenue / maxRevenue) * 100));
          return (
            <div key={item.date || idx} className="flex-1 flex flex-col items-center h-full group">
              <div className="relative flex-1 w-full flex items-end justify-center">
                {/* Hover tooltip */}
                <div className="opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[10px] font-semibold px-2 py-1 rounded-lg whitespace-nowrap shadow-lg z-10">
                  {formatCurrency(item.revenue)} · {item.orders} ord
                </div>
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: `${heightPct}%` }}
                  transition={{ duration: 0.5, delay: idx * 0.05 }}
                  className="w-full max-w-[38px] rounded-t-xl bg-gradient-to-t from-blue-700 via-blue-500 to-sky-400 group-hover:from-teal-600 group-hover:to-teal-400 transition-colors cursor-pointer relative overflow-hidden"
                >
                  <div className="absolute inset-x-0 top-0 h-1 bg-white/30" />
                </motion.div>
              </div>
              <span className="mt-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
