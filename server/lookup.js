/**
 * PureLab product lookup helper (Render web service).
 *
 *   GET /api/iherb?q=<UPC barcode or iHerb code>
 *   → { title, brand, name, size, upc, code, image: "data:image/jpeg;base64,…" }
 *
 * Browsers can't read iherb.com directly (cross-site restrictions), so PureLab asks this
 * helper. It only looks up iHerb products — it is not a general proxy. Plain Node, no deps.
 */
import http from 'node:http';
import { parseProductPage, firstResultUrl } from './parse.js';

const PORT = Number(process.env.PORT) || 10000;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';
const ALLOWED = [/^https:\/\/purelab\.onrender\.com$/, /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/, /^null$/];
const MAX_IMAGE = 3 * 1024 * 1024;
const cache = new Map(); // q -> { at, body, status }
const hits = new Map(); // ip -> [timestamps]

function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > 30;
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en-US', Accept: 'text/html' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
  return { status: res.status, text: await res.text() };
}

async function fetchImage(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Referer: 'https://www.iherb.com/' }, signal: AbortSignal.timeout(20000) });
  const type = res.headers.get('content-type') || '';
  if (!res.ok || !/^image\//.test(type)) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length || buf.length > MAX_IMAGE) return null;
  return `data:${type.split(';')[0]};base64,${buf.toString('base64')}`;
}

export class Blocked extends Error {}

export async function lookup(q) {
  const { status, text } = await fetchText(`https://www.iherb.com/search?kw=${encodeURIComponent(q)}`);
  const blocked = status === 403 || status === 429 || /cf-chl|challenge-platform|Access denied|Just a moment/i.test(text.slice(0, 20000));
  console.log(`[lookup] q=${q} iherb=${status} bytes=${text.length}${blocked ? ' BLOCKED' : ''}`);
  if (blocked && !/og:title/.test(text)) throw new Blocked(`iHerb refused the request (${status})`);
  // iHerb codes redirect straight to the product; barcodes land on a results list.
  let info = parseProductPage(text);
  if (!info || /^search\b/i.test(info.title)) {
    const url = firstResultUrl(text);
    if (!url) return null;
    info = parseProductPage((await fetchText(url)).text);
    if (!info) return null;
  }
  // Never return a different product than the barcode that was asked for.
  const digits = q.replace(/\D/g, '');
  if (/^\d{11,14}$/.test(q) && info.upc && info.upc.replace(/^0+/, '') !== digits.replace(/^0+/, '')) return null;
  if (/^[A-Z]{2,4}-\d+$/i.test(q) && info.code && info.code.toUpperCase() !== q.toUpperCase()) return null;
  const image = (await fetchImage(info.imageLarge)) || (await fetchImage(info.imageUrl));
  const { imageUrl, imageLarge, ...rest } = info;
  return { ...rest, image };
}

function send(res, status, body, origin) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': status === 200 ? 'public, max-age=86400' : 'no-store', Vary: 'Origin' };
  if (origin && ALLOWED.some((re) => re.test(origin))) headers['Access-Control-Allow-Origin'] = origin;
  res.writeHead(status, headers);
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  const url = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') { send(res, 204, {}, origin); return; }
  if (url.pathname === '/' || url.pathname === '/health') { send(res, 200, { ok: true, service: 'purelab-lookup' }, origin); return; }
  if (url.pathname !== '/api/iherb' || req.method !== 'GET') { send(res, 404, { error: 'Not found' }, origin); return; }

  const q = (url.searchParams.get('q') || '').trim();
  if (!/^[A-Za-z0-9-]{4,20}$/.test(q)) { send(res, 400, { error: 'Give a barcode or iHerb code (letters, digits, dashes)' }, origin); return; }
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  if (rateLimited(ip)) { send(res, 429, { error: 'Too many lookups — wait a minute' }, origin); return; }

  const key = q.toUpperCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 24 * 3600_000) { send(res, hit.status, hit.body, origin); return; }
  try {
    const found = await lookup(q);
    const entry = found ? { status: 200, body: found } : { status: 404, body: { error: 'Not found on iHerb' } };
    if (found) cache.set(key, { ...entry, at: Date.now() }); // only cache successes
    if (cache.size > 500) cache.delete(cache.keys().next().value);
    send(res, entry.status, entry.body, origin);
  } catch (err) {
    console.log(`[lookup] q=${q} error=${err.message}`);
    send(res, 502, { error: `iHerb lookup failed: ${err.message}` }, origin);
  }
});

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  server.listen(PORT, () => console.log(`purelab-lookup listening on :${PORT}`));
}
export { server };
