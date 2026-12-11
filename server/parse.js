/** Extract product info from an iHerb product page (pure, unit-tested). */

const ENTITIES = { '&amp;': '&', '&quot;': '"', '&#x27;': "'", '&#39;': "'", '&lt;': '<', '&gt;': '>', '&reg;': '®', '&trade;': '™' };
export const decode = (s) => String(s || '')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&[a-z]+;|&#x27;/gi, (m) => ENTITIES[m] ?? m);

const SIZE_RE = /(\d[\d,.]*)\s*(veg(?:gie)?\s+capsules|veg\s+caps|vegetarian\s+capsules|softgels?|capsules?|caps|tablets?|lozenges?|gummies|chewables?|packets?|count|fl\s*oz|oz|ml|g)\b/i;

/** "NOW Foods, Vitamin D-3, High Potency, 30 Softgels" → { brand, name, size } */
export function splitTitle(title) {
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
export function parseProductPage(html) {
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
export function firstResultUrl(html) {
  return html.match(/href="(https:\/\/www\.iherb\.com\/pr\/[^"#?]+)"/i)?.[1] || null;
}
