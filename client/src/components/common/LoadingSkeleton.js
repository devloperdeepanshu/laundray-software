import React from 'react';

export function StatCardsSkeleton({ count = 4 }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-100 dark:border-slate-800 shadow-soft"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="h-3.5 w-24 rounded-full skeleton-shimmer" />
            <div className="h-9 w-9 rounded-xl skeleton-shimmer" />
          </div>
          <div className="h-7 w-20 rounded-lg skeleton-shimmer mb-2" />
          <div className="h-3 w-32 rounded-full skeleton-shimmer" />
        </div>
      ))}
    </div>
  );
}

export function ListRowsSkeleton({ rows = 5 }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4"
        >
          <div className="space-y-2 flex-1">
            <div className="h-4 w-40 rounded-full skeleton-shimmer" />
            <div className="h-3 w-56 rounded-full skeleton-shimmer" />
          </div>
          <div className="h-7 w-20 rounded-full skeleton-shimmer" />
        </div>
      ))}
    </div>
  );
}
