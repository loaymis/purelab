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
import { lookup, Blocked } from './parse.js';

const PORT = Number(process.env.PORT) || 10000;
const ALLOWED = [/^https:\/\/purelab\.onrender\.com$/, /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/, /^null$/];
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
    const found = await lookup(q, console.log);
    const entry = found ? { status: 200, body: found } : { status: 404, body: { error: 'Not found on iHerb' } };
    if (found) cache.set(key, { ...entry, at: Date.now() }); // only cache successes
    if (cache.size > 500) cache.delete(cache.keys().next().value);
    send(res, entry.status, entry.body, origin);
  } catch (err) {
    console.log(`[lookup] q=${q} error=${err.message}`);
    send(res, 502, { error: `iHerb lookup failed: ${err.message}`, blocked: err instanceof Blocked }, origin);
  }
});

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  server.listen(PORT, () => console.log(`purelab-lookup listening on :${PORT}`));
}
export { server };
