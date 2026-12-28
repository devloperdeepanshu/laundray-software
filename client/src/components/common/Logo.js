import React, { useId } from 'react';

/** The Xpress Laundry mark: the X is a shirt collar over a hanger, and the hook is the "p". Self-contained SVG, safe to use many times on one page. */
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
        <linearGradient id={`fresh${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#A3E635" />
          <stop offset="1" stopColor="#2DD4BF" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill={`url(#bg${uid})`} />
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {/* top half of the X: shirt collar */}
        <path d="M132 118L256 262L380 118" stroke="#fff" strokeWidth="58" />
        {/* bottom half of the X: clothes hanger */}
        <path d="M132 404L256 262L380 404" stroke={`url(#fresh${uid})`} strokeWidth="58" />
        {/* hanger hook, which is also the "p" of Xpress */}
        <path d="M256 250V186A34 34 0 1 1 290 220" stroke="#0F2557" strokeWidth="38" />
        <path d="M256 250V186A34 34 0 1 1 290 220" stroke="#A3E635" strokeWidth="20" />
      </g>
      <path
        transform="translate(8 -2)"
        fill="#A3E635"
        d="M440 400c4 20 10 26 30 30-20 4-26 10-30 30-4-20-10-26-30-30 20-4 26-10 30-30z"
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
