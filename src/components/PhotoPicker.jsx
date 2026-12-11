/**
 * Product photo field: upload, take a photo (phone camera), choose a photo already used
 * by another product, or find the product on iHerb by its barcode.
 */
import React, { useMemo, useRef, useState } from 'react';
import { Icon, Sheet, useToast } from './ui.jsx';
import { useProducts } from '../db/hooks.js';
import { resizeImage } from '../lib/image.js';
import { useT } from '../i18n/index.js';

function ExistingPhotos({ open, onClose, onPick }) {
  const t = useT();
  const products = useProducts();
  const [q, setQ] = useState('');
  const photos = useMemo(() => {
    const seen = new Set();
    const n = q.trim().toLowerCase();
    return (products || []).filter((p) => p.image && !seen.has(p.image) && seen.add(p.image)
      && (!n || `${p.name} ${p.size || ''}`.toLowerCase().includes(n)));
  }, [products, q]);
  return (
    <Sheet open={open} title={t('Choose from existing photos')} onClose={onClose} size="lg">
      <div className="relative mb-3">
        <Icon name="search" className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
        <input className="input ps-9" placeholder={t('Search products…')} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {photos.length === 0 ? <p className="py-10 text-center text-sm text-muted">{t('No product photos yet.')}</p> : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photos.map((p) => (
            <button key={p.id} type="button" onClick={() => { onPick(p.image); onClose(); }}
              className="group flex flex-col items-center gap-1 rounded-2xl border border-line bg-white p-2 text-center transition hover:border-brand-500 active:scale-95">
              <img src={p.image} alt="" loading="lazy" className="h-24 w-full object-contain" />
              <span className="line-clamp-2 text-[11px] leading-tight text-slate-600">{p.name}{p.size ? ` · ${p.size}` : ''}</span>
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

export default function PhotoPicker({ value, onChange, onFindOnline, finding }) {
  const t = useT();
  const toast = useToast();
  const uploadRef = useRef(null);
  const cameraRef = useRef(null);
  const [gallery, setGallery] = useState(false);
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try { onChange(await resizeImage(file, 400)); } catch (err) { toast(t(err.message), 'error'); }
  };
  return (
    <div className="flex items-start gap-4">
      <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-line bg-white">
        {finding ? <Icon name="refresh" className="h-7 w-7 animate-spin text-faint" />
          : value ? <img src={value} alt="" className="h-full w-full object-contain p-1" /> : <Icon name="image" className="h-8 w-8 text-faint" />}
      </div>
      <div className="flex min-w-0 flex-1 flex-wrap gap-2">
        <button type="button" className="btn-secondary btn-sm" onClick={() => uploadRef.current?.click()}><Icon name="upload" className="h-4 w-4" />{t('Upload')}</button>
        <button type="button" className="btn-secondary btn-sm" onClick={() => cameraRef.current?.click()}><Icon name="camera" className="h-4 w-4" />{t('Take photo')}</button>
        <button type="button" className="btn-secondary btn-sm" onClick={() => setGallery(true)}><Icon name="grid" className="h-4 w-4" />{t('Choose from existing')}</button>
        {onFindOnline && (
          <button type="button" className="btn-secondary btn-sm" disabled={finding} onClick={onFindOnline}>
            <Icon name={finding ? 'refresh' : 'search'} className={`h-4 w-4 ${finding ? 'animate-spin' : ''}`} />{t('Find on iHerb')}
          </button>
        )}
        {value && <button type="button" className="btn-ghost btn-sm text-rose-600" onClick={() => onChange('')}>{t('Remove')}</button>}
      </div>
      <input ref={uploadRef} type="file" accept="image/*" className="hidden" onChange={pick} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={pick} />
      <ExistingPhotos open={gallery} onClose={() => setGallery(false)} onPick={onChange} />
    </div>
  );
}
