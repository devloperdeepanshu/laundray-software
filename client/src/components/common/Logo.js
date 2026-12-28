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
 * Xpress wordmark: bold italic name with a green X and a speed line.
 * `size` is the font size in px. `tone="light"` is for dark/blue backgrounds.
 */
export default function Logo({ size = 40, tone = 'light', subtitle = true, className = '' }) {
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
      <span className="flex items-center gap-1 mt-1.5 w-full" aria-hidden="true">
        <span className="h-[3px] flex-1 rounded-full bg-gradient-to-r from-lime-400 to-teal-400" />
        <span className="h-[3px] w-[7%] rounded-full bg-teal-400/60" />
        <span className="h-[3px] w-[3%] rounded-full bg-teal-400/35" />
      </span>
      {subtitle && (
        <span
          className={`font-bold uppercase mt-1.5 whitespace-nowrap ${light ? 'text-sky-100/80' : 'text-slate-500 dark:text-slate-400'}`}
          style={{ fontSize: Math.max(8, Math.round(size * 0.17)), letterSpacing: '0.2em' }}
        >
          Laundry &amp; Drycleaners
        </span>
      )}
    </span>
  );
}
