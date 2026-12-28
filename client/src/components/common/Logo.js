import React, { useId } from 'react';

/** The Express Laundry "E" mark. Self-contained SVG, safe to use many times on one page. */
export function LogoMark({ size = 40, className = '' }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      role="img"
      aria-label="Express Laundry"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={`bg${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0F2557" />
          <stop offset="1" stopColor="#1D6FE8" />
        </linearGradient>
        <linearGradient id={`fresh${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#A3E635" />
          <stop offset="1" stopColor="#2DD4BF" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill={`url(#bg${uid})`} />
      <g transform="skewX(-8) translate(70 0)">
        <rect x="132" y="108" width="62" height="296" rx="26" fill="#fff" />
        <rect x="132" y="108" width="196" height="62" rx="26" fill="#fff" />
        <rect x="132" y="225" width="160" height="62" rx="26" fill={`url(#fresh${uid})`} />
        <rect x="132" y="342" width="196" height="62" rx="26" fill="#fff" />
      </g>
      <g stroke={`url(#fresh${uid})`} strokeWidth="16" strokeLinecap="round" opacity=".9">
        <path d="M52 190h44M52 256h30M52 322h44" />
      </g>
      <path
        fill="#A3E635"
        d="M418 66c5 25 13 33 38 38-25 5-33 13-38 38-5-25-13-33-38-38 25-5 33-13 38-38z"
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
          Express<span className="text-lime-400">.</span>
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
