/**
 * Product lookup on iHerb by barcode (UPC) or iHerb code, through the PureLab helper
 * service (server/lookup.js on Render). Browsers can't read iherb.com directly.
 */
import { resizeDataUrl } from './image.js';

export const LOOKUP_URL = 'https://purelab-lookup.onrender.com';

function baseUrl() {
  try { return localStorage.getItem('purelab.lookupUrl') || LOOKUP_URL; } catch { return LOOKUP_URL; }
}

/**
 * @returns {Promise<null | { name, brand, size, upc, code, image }>} null when not found.
 * The free helper sleeps when idle, so the first lookup can take up to a minute.
 */
export async function lookupIherb(query) {
  const q = String(query || '').trim();
  if (!/^[A-Za-z0-9-]{4,20}$/.test(q)) return null;
  const res = await fetch(`${baseUrl()}/api/iherb?q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(90000) });
  if (res.status === 404) return null;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Lookup failed (${res.status})`);
  return { ...body, image: body.image ? await resizeDataUrl(body.image, 400) : '' };
}
