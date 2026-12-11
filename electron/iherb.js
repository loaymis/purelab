/**
 * iHerb product lookup (shared): page parsing + lookup by barcode / iHerb code.
 * Used by the desktop app's main process (requests come from the user's own internet
 * connection, which iHerb allows) and by the web helper in server/.
 */

const ENTITIES = { '&amp;': '&', '&quot;': '"', '&#x27;': "'", '&#39;': "'", '&lt;': '<', '&gt;': '>', '&reg;': '®', '&trade;': '™' };
const decode = (s) => String(s || '')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&[a-z]+;|&#x27;/gi, (m) => ENTITIES[m] ?? m);

const SIZE_RE = /(\d[\d,.]*)\s*(veg(?:gie)?\s+capsules|veg\s+caps|vegetarian\s+capsules|softgels?|capsules?|caps|tablets?|lozenges?|gummies|chewables?|packets?|count|fl\s*oz|oz|ml|g)\b/i;

/** "NOW Foods, Vitamin D-3, High Potency, 30 Softgels" → { brand, name, size } */
function splitTitle(title) {
  const parts = decode(title).replace(/\s*\|\s*iHerb\s*$/i, '').split(/,\s+/).map((p) => p.trim()).filter(Boolean);
  let size = '';
  const rest = [];
  for (const p of parts) {
    const m = !size && p.match(SIZE_RE);
    if (m && p.replace(/\([^)]*\)/g, '').trim().length - m[0].length < 6) size = `${m[1].replace(/,/g, '')} ${m[2].toLowerCase().replace(/\s+/g, ' ')}`;
    else rest.push(p);
  }
  return { brand: rest[0] || '', name: rest.join(' ').replace(/\s+/g, ' ').trim(), size };
}

/** Parse an iHerb product page. Returns null when it isn't a product page. */
function parseProductPage(html) {
  const title = html.match(/<meta property="og:title" content="([^"]+)"/i)?.[1];
  const images = [...html.matchAll(/<meta property="og:image" content="([^"]+)"/gi)].map((m) => m[1]);
  if (!title || !images.length) return null;
  const upc = html.match(/UPC:\s*<span>\s*(\d{11,14})/i)?.[1] || null;
  const code = html.match(/Product code:\s*<span>\s*([A-Z0-9-]{4,20})/i)?.[1] || null;
  const { brand, name, size } = splitTitle(title);
  return {
    title: decode(title).replace(/\s*\|\s*iHerb\s*$/i, ''),
    brand, name, size, upc, code,
    imageUrl: images[0],
    imageLarge: images[0].replace(/\/(s|m|v|t)\/(\d+\.\w+)$/, '/l/$2'),
  };
}

/** First product link on an iHerb search results page. */
function firstResultUrl(html) {
  return html.match(/href="(https:\/\/www\.iherb\.com\/pr\/[^"#?]+)"/i)?.[1] || null;
}

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';

class Blocked extends Error {}

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en-US', Accept: 'text/html' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
  return { status: res.status, text: await res.text() };
}

async function fetchImage(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Referer: 'https://www.iherb.com/' }, signal: AbortSignal.timeout(20000) });
  const type = res.headers.get('content-type') || '';
  if (!res.ok || !/^image\//.test(type)) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length || buf.length > 3 * 1024 * 1024) return null;
  return `data:${type.split(';')[0]};base64,${buf.toString('base64')}`;
}

/** Look a product up on iHerb. Returns null when not found; throws Blocked when refused. */
async function lookup(q, log = () => {}) {
  if (!/^[A-Za-z0-9-]{4,20}$/.test(String(q || ''))) return null;
  const { status, text } = await fetchText(`https://www.iherb.com/search?kw=${encodeURIComponent(q)}`);
  const blocked = status === 403 || status === 429 || /cf-chl|challenge-platform|Access denied|Just a moment/i.test(text.slice(0, 20000));
  log(`[lookup] q=${q} iherb=${status} bytes=${text.length}${blocked ? ' BLOCKED' : ''}`);
  if (blocked && !/og:title/.test(text)) throw new Blocked(`iHerb refused the request (${status})`);
  // iHerb codes redirect straight to the product; barcodes land on a results list.
  let info = parseProductPage(text);
  if (!info || /^search\b/i.test(info.title)) {
    const url = firstResultUrl(text);
    if (!url) return null;
    info = parseProductPage((await fetchText(url)).text);
    if (!info) return null;
  }
  // Never return a different product than the code that was asked for.
  const digits = q.replace(/\D/g, '');
  if (/^\d{11,14}$/.test(q) && info.upc && info.upc.replace(/^0+/, '') !== digits.replace(/^0+/, '')) return null;
  if (/^[A-Z]{2,4}-\d+$/i.test(q) && info.code && info.code.toUpperCase() !== q.toUpperCase()) return null;
  const image = (await fetchImage(info.imageLarge)) || (await fetchImage(info.imageUrl));
  const { imageUrl, imageLarge, ...rest } = info;
  return { ...rest, image };
}

module.exports = { decode, splitTitle, parseProductPage, firstResultUrl, lookup, Blocked };
