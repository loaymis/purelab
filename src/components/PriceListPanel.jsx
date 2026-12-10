/** Settings → Price list: the public link for stores, what's on it, and "Publish now". */
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon, EmptyState, useToast } from './ui.jsx';
import { useProducts } from '../db/hooks.js';
import { useCloudAccount } from '../hooks/useCloudAccount.js';
import { publishAllCatalog } from '../lib/catalogSync.js';
import { catalogUrl } from '../lib/catalog.js';
import { money } from '../lib/format.js';
import { useSettings } from '../lib/settings.js';
import { useT } from '../i18n/index.js';

export default function PriceListPanel() {
  const t = useT();
  const toast = useToast();
  const settings = useSettings();
  const account = useCloudAccount();
  const products = useProducts();
  const [busy, setBusy] = useState(false);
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
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); toast(t('Link copied')); } catch { toast(url); }
  };
  const share = `https://wa.me/?text=${encodeURIComponent(`${t('Our price list')} — ${settings.company.name}\n${url}`)}`;

  return (
    <div className="space-y-5">
      <section className="card p-4 sm:p-6">
        <h2 className="text-base font-semibold text-ink">{t('Public price list')}</h2>
        <p className="mt-0.5 text-sm text-muted">{t('Send this link to retail stores. It shows the products you mark “Show on public price list”, in English and Arabic, and updates when you change a price.')}</p>
        <code className="mt-4 block break-all rounded-xl bg-subtle px-3 py-2.5 text-sm text-ink" dir="ltr">{url}</code>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" className="btn-secondary btn-sm" onClick={copy}><Icon name="copy" className="h-4 w-4" />{t('Copy')}</button>
          <a className="btn-secondary btn-sm" href={share} target="_blank" rel="noreferrer"><Icon name="whatsapp" className="h-4 w-4 text-emerald-600" />WhatsApp</a>
          <a className="btn-secondary btn-sm" href={url} target="_blank" rel="noreferrer"><Icon name="link" className="h-4 w-4" />{t('Open')}</a>
        </div>
      </section>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-6">
          <div>
            <h2 className="font-semibold text-ink">{t('On the price list')}</h2>
            <p className="text-xs text-muted">{t('{n} products', { n: listed.length })}
              {unpriced > 0 && <span className="font-semibold text-amber-600"> · {t('{n} without a selling price (shown as “Price on request”)', { n: unpriced })}</span>}
            </p>
          </div>
          <button type="button" className="btn-primary btn-sm" disabled={busy || !member} onClick={publish}>
            <Icon name={busy ? 'refresh' : 'upload'} className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />{t('Publish now')}
          </button>
        </div>
        {!member && account.state !== 'disabled' && (
          <p className="flex items-center gap-2 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-800 dark:text-amber-200 sm:px-6">
            <Icon name="info" className="h-4 w-4" />{t('Sign in as the owner or staff to publish the price list.')}
          </p>
        )}
        {listed.length === 0 ? (
          <EmptyState icon="box" title={t('No products on the price list yet')}
            text={t('Edit a product and tick “Show on public price list”.')}
            action={<Link to="/products" className="btn-primary">{t('Go to Products')}</Link>} />
        ) : (
          <ul className="divide-y divide-line">
            {listed.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-3 sm:px-6">
                {p.image ? <img src={p.image} alt="" className="h-11 w-11 rounded-xl bg-white object-contain" />
                  : <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-500/10 text-accent"><Icon name="box" /></span>}
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold text-ink">{p.name}</div>
                  <div className="truncate text-xs text-muted">{[p.size, p.nameAr].filter(Boolean).join(' · ') || '—'}</div>
                </div>
                {Number(p.price) > 0
                  ? <div className="font-bold tabular-nums text-ink">{money(p.price)}</div>
                  : <span className="badge bg-amber-500/15 text-amber-700 dark:text-amber-300">{t('No price yet')}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
