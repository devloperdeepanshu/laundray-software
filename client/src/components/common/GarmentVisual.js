import React from 'react';

const PALETTES = {
  Shirt: { bg: 'from-sky-50 to-blue-100 dark:from-sky-950/60 dark:to-blue-900/50', primary: '#2563EB', accent: '#93C5FD' },
  'T-Shirt': { bg: 'from-indigo-50 to-sky-100 dark:from-indigo-950/60 dark:to-sky-900/50', primary: '#4F46E5', accent: '#A5B4FC' },
  Trouser: { bg: 'from-slate-100 to-blue-100 dark:from-slate-800 dark:to-slate-700', primary: '#334155', accent: '#94A3B8' },
  Jeans: { bg: 'from-blue-100 to-indigo-100 dark:from-blue-950/70 dark:to-indigo-900/50', primary: '#1D4ED8', accent: '#60A5FA' },
  Suit: { bg: 'from-slate-100 to-indigo-100 dark:from-slate-800 dark:to-indigo-950', primary: '#0F2557', accent: '#38BDF8' },
  Blazer: { bg: 'from-navy-50 to-slate-200 dark:from-slate-800 dark:to-blue-950', primary: '#1E3A8A', accent: '#60A5FA' },
  'Kurta Pajama': { bg: 'from-amber-50 to-orange-100 dark:from-amber-950/50 dark:to-orange-900/40', primary: '#D97706', accent: '#FCD34D' },
  Sherwani: { bg: 'from-amber-100 to-rose-100 dark:from-amber-950/60 dark:to-rose-900/40', primary: '#B45309', accent: '#FBBF24' },
  'Indowestern Suit': { bg: 'from-purple-50 to-indigo-100 dark:from-purple-950/50 dark:to-indigo-900/50', primary: '#6D28D9', accent: '#C4B5FD' },
  'Jacket / Sweatshirt': { bg: 'from-cyan-50 to-teal-100 dark:from-cyan-950/60 dark:to-teal-900/40', primary: '#0F766E', accent: '#5EEAD4' },
  'Leather Jacket': { bg: 'from-stone-200 to-amber-100 dark:from-stone-800 dark:to-amber-950', primary: '#78350F', accent: '#D97706' },
  'Ladies Suit': { bg: 'from-pink-50 to-rose-100 dark:from-pink-950/50 dark:to-rose-900/40', primary: '#DB2777', accent: '#F9A8D4' },
  Lehenga: { bg: 'from-rose-50 to-amber-100 dark:from-rose-950/50 dark:to-amber-900/40', primary: '#E11D48', accent: '#FDA4AF' },
  Saree: { bg: 'from-fuchsia-50 to-pink-100 dark:from-fuchsia-950/50 dark:to-pink-900/40', primary: '#C026D3', accent: '#F0ABFC' },
  Blouse: { bg: 'from-rose-50 to-pink-100 dark:from-rose-950/50 dark:to-pink-900/40', primary: '#E11D48', accent: '#FBCFE8' },
  Dupatta: { bg: 'from-teal-50 to-emerald-100 dark:from-teal-950/50 dark:to-emerald-900/40', primary: '#0D9488', accent: '#99F6E4' },
  'Dress / Gown': { bg: 'from-violet-50 to-fuchsia-100 dark:from-violet-950/50 dark:to-fuchsia-900/40', primary: '#7C3AED', accent: '#DDD6FE' },
  'Long Coat': { bg: 'from-stone-100 to-slate-200 dark:from-stone-800 dark:to-slate-800', primary: '#44403C', accent: '#A8A29E' },
  Blanket: { bg: 'from-teal-50 to-cyan-100 dark:from-teal-950/60 dark:to-cyan-900/50', primary: '#0D9488', accent: '#5EEAD4' },
  Quilt: { bg: 'from-sky-50 to-teal-100 dark:from-sky-950/60 dark:to-teal-900/50', primary: '#0284C7', accent: '#7DD3FC' },
  Bedsheet: { bg: 'from-emerald-50 to-teal-100 dark:from-emerald-950/50 dark:to-teal-900/40', primary: '#059669', accent: '#6EE7B7' },
  Curtain: { bg: 'from-indigo-50 to-blue-100 dark:from-indigo-950/50 dark:to-blue-900/40', primary: '#4338CA', accent: '#A5B4FC' },
  'Shoes / Footwear': { bg: 'from-lime-50 to-emerald-100 dark:from-lime-950/40 dark:to-emerald-900/40', primary: '#16A34A', accent: '#BEF264' },
  'Bag / Suitcase': { bg: 'from-orange-50 to-amber-100 dark:from-orange-950/50 dark:to-amber-900/40', primary: '#EA580C', accent: '#FDBA74' },
  'Laundry (Per Kg)': { bg: 'from-blue-50 to-teal-100 dark:from-blue-950/60 dark:to-teal-900/50', primary: '#0EA5E9', accent: '#5EEAD4' },
};

function renderGarmentSvg(category, primary, accent) {
  switch (category) {
    case 'Shirt':
    case 'Kurta Pajama':
    case 'Kurta':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" fill="none">
          <path d="M22 12L10 20L15 30L21 27V52H43V27L49 30L54 20L42 12L37 16H27L22 12Z" fill={primary} />
          <path d="M25 12L32 20L39 12" stroke={accent} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M32 20V50" stroke={accent} strokeWidth="2" strokeDasharray="3 3" />
          <rect x="35" y="28" width="6" height="6" rx="1.5" fill={accent} />
        </svg>
      );
    case 'T-Shirt':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" fill="none">
          <path d="M22 14L9 22L14 32L20 29V51H44V29L50 32L55 22L42 14C39 18 25 18 22 14Z" fill={primary} />
          <path d="M23 14C26 19 38 19 41 14" stroke={accent} strokeWidth="2.5" strokeLinecap="round" />
          <rect x="24" y="27" width="16" height="4" rx="2" fill={accent} opacity="0.8" />
        </svg>
      );
    case 'Trouser':
    case 'Jeans':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" fill="none">
          <path d="M19 10H45L48 54H36L32 28L28 54H16L19 10Z" fill={primary} />
          <path d="M19 15H45" stroke={accent} strokeWidth="2.5" />
          <path d="M32 10V22" stroke={accent} strokeWidth="2" />
          <path d="M20 20C23 20 25 18 25 15" stroke={accent} strokeWidth="2" strokeLinecap="round" />
          <path d="M44 20C41 20 39 18 39 15" stroke={accent} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'Suit':
    case 'Blazer':
    case 'Sherwani':
    case 'Indowestern Suit':
    case 'Long Coat':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" fill="none">
          <path d="M21 11L9 20L13 38L19 36V53H45V36L51 38L55 20L43 11L32 26L21 11Z" fill={primary} />
          <path d="M24 12L32 26L40 12" fill="#FFFFFF" />
          <path d="M32 16L30 24L32 28L34 24L32 16Z" fill={accent} />
          <circle cx="32" cy="36" r="1.8" fill={accent} />
          <circle cx="32" cy="43" r="1.8" fill={accent} />
        </svg>
      );
    case 'Jacket / Sweatshirt':
    case 'Leather Jacket':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" fill="none">
          <path d="M21 13L10 21L13 36L19 34V52H45V34L51 36L54 21L43 13H21Z" fill={primary} />
          <path d="M32 13V52" stroke={accent} strokeWidth="2.5" />
          <rect x="20" y="10" width="24" height="5" rx="2.5" fill={accent} />
          <rect x="21" y="37" width="7" height="3" rx="1.5" fill={accent} />
          <rect x="36" y="37" width="7" height="3" rx="1.5" fill={accent} />
        </svg>
      );
    case 'Saree':
    case 'Lehenga':
    case 'Ladies Suit':
    case 'Dress / Gown':
    case 'Blouse':
    case 'Dupatta':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" fill="none">
          <path d="M23 11L27 25L15 52H49L37 25L41 11L35 15H29L23 11Z" fill={primary} />
          <path d="M26 25H38" stroke={accent} strokeWidth="2.5" strokeLinecap="round" />
          <path d="M18 46H46" stroke={accent} strokeWidth="3" strokeLinecap="round" />
          <path d="M28 31L22 52M36 31L42 52" stroke={accent} strokeWidth="1.5" opacity="0.75" />
        </svg>
      );
    case 'Blanket':
    case 'Quilt':
    case 'Bedsheet':
    case 'Curtain':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" fill="none">
          <rect x="12" y="16" width="40" height="14" rx="5" fill={primary} />
          <rect x="12" y="28" width="40" height="12" rx="4" fill={accent} />
          <rect x="12" y="38" width="40" height="12" rx="5" fill={primary} opacity="0.9" />
          <path d="M18 23H46M18 44H46" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
        </svg>
      );
    case 'Shoes / Footwear':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" fill="none">
          <path d="M10 38C10 32 16 24 23 22L31 28C37 32 46 32 52 35C54 36 55 39 54 42H10V38Z" fill={primary} />
          <rect x="9" y="42" width="46" height="6" rx="3" fill={accent} />
          <path d="M24 27L28 24M28 30L32 27" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'Bag / Suitcase':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" fill="none">
          <path d="M24 18V13C24 11.5 25.5 10 27 10H37C38.5 10 40 11.5 40 13V18" stroke={primary} strokeWidth="3.5" />
          <rect x="14" y="18" width="36" height="32" rx="6" fill={primary} />
          <rect x="20" y="24" width="24" height="10" rx="3" fill={accent} />
          <circle cx="20" cy="52" r="3" fill={primary} />
          <circle cx="44" cy="52" r="3" fill={primary} />
        </svg>
      );
    case 'Laundry (Per Kg)':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" fill="none">
          <path d="M12 24H52L46 50H18L12 24Z" fill={primary} />
          <rect x="9" y="19" width="46" height="6" rx="3" fill={accent} />
          <path d="M22 31V43M32 31V43M42 31V43" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" opacity="0.8" />
          <circle cx="24" cy="14" r="3" fill={accent} />
          <circle cx="38" cy="12" r="4" fill={primary} opacity="0.7" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" fill="none">
          <path d="M32 12C35 12 37 14 37 16C37 18 35 20 32 21L52 34C54 35 53 38 50 38H14C11 38 10 35 12 34L32 21" stroke={primary} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="18" y="38" width="28" height="14" rx="4" fill={accent} />
        </svg>
      );
  }
}

export default function GarmentVisual({ category, size = 'md' }) {
  const palette = PALETTES[category] || {
    bg: 'from-blue-50 to-sky-100 dark:from-slate-800 dark:to-slate-700',
    primary: '#1D4ED8',
    accent: '#7DD3FC',
  };

  const sizeClass =
    size === 'sm'
      ? 'w-11 h-11 p-1.5 rounded-xl'
      : size === 'lg'
      ? 'w-16 h-16 p-2.5 rounded-2xl'
      : 'w-14 h-14 p-2 rounded-2xl';

  return (
    <div
      className={`bg-gradient-to-br ${palette.bg} ${sizeClass} flex items-center justify-center shrink-0 border border-white/60 dark:border-slate-700/60 shadow-sm`}
    >
      {renderGarmentSvg(category, palette.primary, palette.accent)}
    </div>
  );
}
