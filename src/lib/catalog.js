/**
 * Public price list: the small, public copy of a product that retail stores see at
 * /catalog.html. Only display fields are copied — never cost, stock, barcode or sales.
 */
export const CATALOG_URL_PATH = 'catalog.html';

export function catalogItem(product, settings) {
  return {
    name: String(product.name || '').trim(),
    nameAr: String(product.nameAr || '').trim(),
    size: String(product.size || '').trim(),
    price: Math.round((Number(product.price) || 0) * 100) / 100,
    currency: settings.currency || 'USD',
    category: product.category || '',
    unit: product.unit || '',
    image: product.image || '',
  };
}

export function catalogMeta(settings) {
  const c = settings.company || {};
  return {
    name: c.name || 'PureLab',
    tagline: c.tagline || '',
    logo: c.logo || '',
    phone: c.phone || '',
    currency: settings.currency || 'USD',
  };
}

/** Public link for this deployment (the web app's own origin, or the hosted site on desktop). */
export function catalogUrl() {
  if (typeof window !== 'undefined' && /^https?:/.test(window.location.protocol) && !/^(localhost|127\.)/.test(window.location.hostname)) {
    return new URL(CATALOG_URL_PATH, window.location.href.split('#')[0]).href;
  }
  return `https://purelab.onrender.com/${CATALOG_URL_PATH}`;
}
