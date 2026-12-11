/** Product photo, or a coloured initials tile when there is no photo. */
import React from 'react';

const TONES = {
  Pharmaceutical: 'from-sky-500 to-sky-700',
  'Dermo-cosmetic': 'from-brand-500 to-brand-700',
  Supplement: 'from-amber-400 to-amber-600',
  'Medical device': 'from-violet-500 to-violet-700',
  Other: 'from-slate-400 to-slate-600',
};

export default function ProductThumb({ product, className = 'h-11 w-11', rounded = 'rounded-xl' }) {
  if (product?.image) {
    return <img src={product.image} alt="" loading="lazy" className={`${className} ${rounded} shrink-0 bg-white object-contain`} />;
  }
  const letters = String(product?.name || '?').replace(/^(PureLab|NOW Foods|NOW)\s+/i, '').slice(0, 2).toUpperCase();
  return (
    <span className={`${className} ${rounded} flex shrink-0 items-center justify-center bg-gradient-to-br text-sm font-bold text-white ${TONES[product?.category] || TONES.Other}`}>
      {letters}
    </span>
  );
}
