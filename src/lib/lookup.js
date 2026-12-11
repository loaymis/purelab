/**
 * Product lookup on iHerb by barcode (UPC) or iHerb code, through the PureLab helper
 * service (server/lookup.js on Render). Browsers can't read iherb.com directly.
 */
import { resizeDataUrl } from './image.js';
import { desktop } from './platform.js';

/** Thrown when iHerb refuses online (data-centre) lookups — the desktop app still works. */
export class LookupBlocked extends Error {}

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
  let body;
  if (desktop?.lookupIherb) {
    // Desktop app: looked up directly from this computer's internet connection.
    const r = await desktop.lookupIherb(q);
    if (!r.ok) throw r.blocked ? new LookupBlocked(r.error) : new Error(r.error);
    body = r.result;
  } else {
    const res = await fetch(`${baseUrl()}/api/iherb?q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(90000) });
    if (res.status === 404) return null;
    body = await res.json().catch(() => ({}));
    if (!res.ok) throw body.blocked ? new LookupBlocked(body.error) : new Error(body.error || `Lookup failed (${res.status})`);
  }
  if (!body) return null;
  return { ...body, image: body.image ? await resizeDataUrl(body.image, 400) : '' };
}
