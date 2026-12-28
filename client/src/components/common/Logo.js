import React, { useId } from 'react';

/** Small square "X" tile, used where only an icon fits (app icon, favicon). */
export function LogoMark({ size = 40, className = '' }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      role="img"
      aria-label="Xpress"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={`bg${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0F2557" />
          <stop offset="1" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient id={`g${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#A3E635" />
          <stop offset="1" stopColor="#14B8A6" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill={`url(#bg${uid})`} />
      <g transform="skewX(-10) translate(46 0)" stroke={`url(#g${uid})`} strokeWidth="64" strokeLinecap="round">
        <path d="M156 150L336 362M336 150L156 362" />
      </g>
    </svg>
  );
}

/**
 * Xpress wordmark. The line under the name is smooth where the iron has been and
 * wrinkled where it has not: "Xpress" = X + press. `size` is the font size in px.
 * `tone="light"` is for dark/blue backgrounds.
 */
export default function Logo({ size = 40, tone = 'light', subtitle = true, className = '' }) {
  const uid = useId().replace(/:/g, '');
  const light = tone === 'light';
  return (
    <span className={`inline-flex flex-col items-start leading-none ${className}`} aria-label="Xpress Laundry">
      <span
        className={`font-black italic tracking-tight ${light ? 'text-white' : 'text-[#0F2557] dark:text-white'}`}
        style={{ fontSize: size, lineHeight: 1 }}
      >
        <span className="bg-gradient-to-br from-lime-400 to-teal-400 bg-clip-text text-transparent pr-[0.04em]">X</span>
        press
      </span>
      <svg
        viewBox="90 404 1020 112"
        className={`w-full mt-1 ${light ? 'text-white' : 'text-[#0F2557] dark:text-white'}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`line${uid}`} gradientUnits="userSpaceOnUse" x1="96" y1="0" x2="1100" y2="0">
            <stop offset="0" stopColor="#A3E635" />
            <stop offset="1" stopColor="#14B8A6" />
          </linearGradient>
        </defs>
        <path d="M98 500H736" stroke={`url(#line${uid})`} strokeWidth="16" strokeLinecap="round" fill="none" />
        <path
          d="M960 500c14-26 28-26 42 0s28 26 42 0 28-26 42 0"
          stroke="#14B8A6"
          strokeWidth="16"
          strokeLinecap="round"
          fill="none"
          opacity=".7"
        />
        <g transform="translate(756 424)">
          <path d="M0 78V66C0 36 22 16 54 16h46c28 0 50 22 78 62z" fill="currentColor" />
          <path d="M30 20C26-14 104-14 100 20" stroke="currentColor" strokeWidth="13" strokeLinecap="round" fill="none" />
          <rect x="-6" y="72" width="198" height="16" rx="8" fill={`url(#line${uid})`} />
        </g>
      </svg>
      {subtitle && (
        <span
          className={`font-bold uppercase mt-1 whitespace-nowrap ${light ? 'text-sky-100/80' : 'text-slate-500 dark:text-slate-400'}`}
          style={{ fontSize: Math.max(8, Math.round(size * 0.17)), letterSpacing: '0.2em' }}
        >
          Laundry &amp; Drycleaners
        </span>
      )}
    </span>
  );
}
