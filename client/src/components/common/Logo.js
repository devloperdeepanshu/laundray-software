import React, { useId } from 'react';

/** The Xpress Laundry "X" mark. Self-contained SVG, safe to use many times on one page. */
export function LogoMark({ size = 40, className = '' }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      role="img"
      aria-label="Xpress Laundry"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={`bg${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0F2557" />
          <stop offset="1" stopColor="#1D6FE8" />
        </linearGradient>
        <linearGradient id={`fresh${uid}`} gradientUnits="userSpaceOnUse" x1="370" y1="130" x2="150" y2="390">
          <stop offset="0" stopColor="#A3E635" />
          <stop offset="1" stopColor="#2DD4BF" />
        </linearGradient>
        <linearGradient id={`streak${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#A3E635" />
          <stop offset="1" stopColor="#2DD4BF" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill={`url(#bg${uid})`} />
      <g strokeLinecap="round" fill="none">
        <path d="M370 130L150 390" stroke={`url(#fresh${uid})`} strokeWidth="74" />
        <path d="M150 130L370 390" stroke="#0F2557" strokeWidth="102" opacity=".25" />
        <path d="M150 130L370 390" stroke="#fff" strokeWidth="74" />
      </g>
      <g stroke={`url(#streak${uid})`} strokeWidth="16" strokeLinecap="round" opacity=".9">
        <path d="M44 200h40M44 256h28M44 312h40" />
      </g>
      <path
        transform="translate(12 -6)"
        fill="#A3E635"
        d="M432 62c5 25 13 33 38 38-25 5-33 13-38 38-5-25-13-33-38-38 25-5 33-13 38-38z"
      />
    </svg>
  );
}

/**
 * Mark + wordmark. `tone="light"` is for dark/blue backgrounds, `tone="dark"` for white ones.
 */
export default function Logo({ size = 40, tone = 'light', subtitle = true, className = '' }) {
  const light = tone === 'light';
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark size={size} />
      <span className="leading-none">
        <span
          className={`block font-extrabold tracking-tight ${light ? 'text-white' : 'text-[#0F2557] dark:text-white'}`}
          style={{ fontSize: Math.round(size * 0.5) }}
        >
          Xpress<span className="text-lime-400">.</span>
        </span>
        {subtitle && (
          <span
            className={`block font-bold uppercase tracking-[0.16em] mt-1 ${light ? 'text-sky-100/80' : 'text-slate-500 dark:text-slate-400'}`}
            style={{ fontSize: Math.max(8, Math.round(size * 0.22)) }}
          >
            Laundry &amp; Drycleaners
          </span>
        )}
      </span>
    </span>
  );
}
