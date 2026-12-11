/**
 * Settings → Price list: the public link for stores, adding products from stock,
 * what's on the list (with remove), and "Publish now".
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Icon, EmptyState, Sheet, useToast, useConfirm } from './ui.jsx';
import { useProducts, useStock } from '../db/hooks.js';
import { useCloudAccount } from '../hooks/useCloudAccount.js';
import { publishAllCatalog, setOnPriceList } from '../lib/catalogSync.js';
import { catalogUrl } from '../lib/catalog.js';
import { money, number } from '../lib/format.js';
import { useSettings } from '../lib/settings.js';
import { useT } from '../i18n/index.js';

const Thumb = ({ p }) => (p.image
  ? <img src={p.image} alt="" className="h-11 w-11 shrink-0 rounded-xl bg-white object-contain" />
  : <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-500/10 text-accent"><Icon name="box" /></span>);

/** Pick products already in PureLab (stock) and put them on the price list. */
function AddFromStock({ open, onClose, products, stock }) {
  const t = useT();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState(new Set());
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setQ(''); setPicked(new Set()); } }, [open]);

  const candidates = useMemo(() => {
    const n = q.trim().toLowerCase();
    return products.filter((p) => !p.onPriceList
      && (!n || [p.name, p.nameAr, p.size, p.barcode, p.sku].some((v) => String(v || '').toLowerCase().includes(n))));
  }, [products, q]);
  const inStock = candidates.filter((p) => (stock.get(p.id) || 0) > 0);

  const toggle = (id) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const add = async () => {
    setBusy(true);
    try {
      const r = await setOnPriceList([...picked], true);
      toast(r.published ? t('Added {n} products to the price list', { n: r.saved })
        : t('Added {n} products — they go online when you publish (sign in / internet needed)', { n: r.saved }), r.published ? 'success' : 'warn');
      onClose();
    } catch (err) {
      toast(t(err.message), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} title={t('Add from stock')} onClose={onClose} size="lg"
      footer={(
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>{t('Cancel')}</button>
          <button type="button" className="btn-primary" disabled={!picked.size || busy} onClick={add}>
            {busy && <Icon name="refresh" className="h-4 w-4 animate-spin" />}{t('Add ({n})', { n: picked.size })}
          </button>
        </>
      )}>
      <div className="sticky top-0 z-10 -mx-5 space-y-2 bg-surface px-5 pb-3">
        <div className="relative">
          <Icon name="search" className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input className="input ps-9" placeholder={t('Search name or barcode…')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {inStock.length > 0 && (
          <button type="button" className="text-sm font-semibold text-accent"
            onClick={() => setPicked(new Set([...picked, ...inStock.map((p) => p.id)]))}>
            {t('Select all in stock ({n})', { n: inStock.length })}
          </button>
        )}
      </div>
      {candidates.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">{products.some((p) => !p.onPriceList) ? t('No matching products') : t('All your products are already on the price list.')}</p>
      ) : (
        <ul className="divide-y divide-line">
          {candidates.map((p) => {
            const s = stock.get(p.id) || 0;
            return (
              <li key={p.id}>
                <label className="flex cursor-pointer items-center gap-3 py-2.5">
                  <input type="checkbox" className="h-5 w-5 shrink-0 accent-brand-600" checked={picked.has(p.id)} onChange={() => toggle(p.id)} />
                  <Thumb p={p} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink">{p.name}</span>
                    <span className="block truncate text-xs text-muted">{[p.size, t('In stock: {n}', { n: number(s) })].filter(Boolean).join(' · ')}</span>
                  </span>
                  {Number(p.price) > 0
                    ? <span className="text-sm font-bold tabular-nums text-ink">{money(p.price)}</span>
                    : <span className="badge bg-amber-500/15 text-amber-700 dark:text-amber-300">{t('No price yet')}</span>}
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </Sheet>
  );
}

export default function PriceListPanel() {
  const t = useT();
  const toast = useToast();
  const confirm = useConfirm();
  const settings = useSettings();
  const account = useCloudAccount();
  const products = useProducts();
  const stock = useStock();
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const member = account.state === 'owner' || account.state === 'staff';
  const listed = (products || []).filter((p) => p.onPriceList);
  const unpriced = listed.filter((p) => !(Number(p.price) > 0)).length;
  const url = catalogUrl();

  const publish = async () => {
    setBusy(true);
    try {
      const n = await publishAllCatalog();
      toast(t('Price list published ({n} products)', { n }));
    } catch (err) {
      toast(t(err.message), 'error');
    } finally {
      setBusy(false);
    }
  };
  const remove = async (p) => {
    if (!(await confirm({ message: t('Remove {name} from the price list? It stays in your products and stock.', { name: p.name }), confirmLabel: t('Remove') }))) return;
    await setOnPriceList([p.id], false);
    toast(t('Removed from the price list'));
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); toast(t('Link copied')); } catch { toast(url); }
  };
  const share = `https://wa.me/?text=${encodeURIComponent(`${t('Our price list')} — ${settings.company.name}\n${url}`)}`;

  return (
    <div className="space-y-5">
      <section className="card p-4 sm:p-6">
        <h2 className="text-base font-semibold text-ink">{t('Public price list')}</h2>
        <p className="mt-0.5 text-sm text-muted">{t('Send this link to retail stores. They can enter quantities and send the order back to you as an image or PDF.')}</p>
        <code className="mt-4 block break-all rounded-xl bg-subtle px-3 py-2.5 text-sm text-ink" dir="ltr">{url}</code>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" className="btn-secondary btn-sm" onClick={copy}><Icon name="copy" className="h-4 w-4" />{t('Copy')}</button>
          <a className="btn-secondary btn-sm" href={share} target="_blank" rel="noreferrer"><Icon name="whatsapp" className="h-4 w-4 text-emerald-600" />WhatsApp</a>
          <a className="btn-secondary btn-sm" href={url} target="_blank" rel="noreferrer"><Icon name="link" className="h-4 w-4" />{t('Open')}</a>
        </div>
        {!settings.company.phone && (
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
            <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0" />{t('Add your phone number in Settings → Business so stores can send orders to your WhatsApp.')}
          </p>
        )}
      </section>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-6">
          <div>
            <h2 className="font-semibold text-ink">{t('On the price list')}</h2>
            <p className="text-xs text-muted">{t('{n} products', { n: listed.length })}
              {unpriced > 0 && <span className="font-semibold text-amber-600"> · {t('{n} without a selling price (shown as “Price on request”)', { n: unpriced })}</span>}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary btn-sm" onClick={() => setAdding(true)}><Icon name="plus" className="h-4 w-4" />{t('Add from stock')}</button>
            <button type="button" className="btn-primary btn-sm" disabled={busy || !member} onClick={publish}>
              <Icon name={busy ? 'refresh' : 'upload'} className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />{t('Publish now')}
            </button>
          </div>
        </div>
        {!member && account.state !== 'disabled' && (
          <p className="flex items-center gap-2 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-800 dark:text-amber-200 sm:px-6">
            <Icon name="info" className="h-4 w-4" />{t('Sign in as the owner or staff to publish the price list.')}
          </p>
        )}
        {listed.length === 0 ? (
          <EmptyState icon="box" title={t('No products on the price list yet')}
            text={t('Add products you already have in stock — one tap each, or select several.')}
            action={<button type="button" className="btn-primary" onClick={() => setAdding(true)}><Icon name="plus" className="h-4 w-4" />{t('Add from stock')}</button>} />
        ) : (
          <ul className="divide-y divide-line">
            {listed.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-3 sm:px-6">
                <Thumb p={p} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold text-ink">{p.name}</div>
                  <div className="truncate text-xs text-muted">{[p.size, p.nameAr].filter(Boolean).join(' · ') || '—'}</div>
                </div>
                {Number(p.price) > 0
                  ? <div className="font-bold tabular-nums text-ink">{money(p.price)}</div>
                  : <span className="badge bg-amber-500/15 text-amber-700 dark:text-amber-300">{t('No price yet')}</span>}
                <button type="button" className="btn-icon -me-2 min-h-[36px] min-w-[36px] rounded-full text-faint hover:bg-rose-500/10 hover:text-rose-600"
                  onClick={() => remove(p)} aria-label={t('Remove from the price list')}>
                  <Icon name="x" className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <AddFromStock open={adding} onClose={() => setAdding(false)} products={products || []} stock={stock} />
    </div>
  );
}
