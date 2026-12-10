/**
 * Keeps the public price list (Firestore pl_catalog) in step with PureLab products.
 * Publishing needs an online owner/staff account; when that isn't available the
 * change is simply not published yet — "Publish now" in Settings → Price list catches up.
 */
import { db } from '../db/db.js';
import { getSettings } from './settings.js';
import { getCloudAccount } from '../hooks/useCloudAccount.js';
import {
  publishCatalogItem, unpublishCatalogItem, publishCatalogMeta, listCatalogIds,
} from '../sync/firebaseClient.js';

const member = () => {
  const a = getCloudAccount();
  return (a.state === 'owner' || a.state === 'staff') && a.fb ? a.fb : null;
};

export const canPublish = () => !!member();

/** Publish or remove one product. Returns 'published' | 'removed' | 'skipped'. */
export async function syncCatalogFor(product) {
  const fb = member();
  if (!fb || !product?.id) return 'skipped';
  if (product.onPriceList && !product.deleted) {
    await publishCatalogItem(fb, product, getSettings());
    await publishCatalogMeta(fb, getSettings());
    return 'published';
  }
  await unpublishCatalogItem(fb, product.id);
  return 'removed';
}

/** Republish everything: listed products, store info, and remove anything no longer listed. */
export async function publishAllCatalog() {
  const fb = member();
  if (!fb) throw new Error('Sign in as the owner or staff to publish the price list');
  const settings = getSettings();
  const listed = await db.products.filter((p) => !p.deleted && p.onPriceList).toArray();
  for (const p of listed) await publishCatalogItem(fb, p, settings);
  const keep = new Set(listed.map((p) => p.id));
  for (const id of await listCatalogIds(fb)) if (!keep.has(id)) await unpublishCatalogItem(fb, id);
  await publishCatalogMeta(fb, settings);
  return listed.length;
}
