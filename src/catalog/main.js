/**
 * Public retail price list (catalog.html).
 * Reads the price list that PureLab publishes to Firestore (pl_catalog, pl_catalog_meta)
 * through the public REST API — no sign-in, no Firebase SDK. English / Arabic (RTL).
 */
import './catalog.css';
import config from '../firebase.config.js';

const T = {
  en: {
    title: 'Price list', updated: 'Prices updated {date}', loading: 'Loading prices…', empty: 'No products are listed yet.',
    error: 'Could not load the price list. Check your internet connection and try again.', retry: 'Try again', unpublished: 'This price list has not been published yet.',
    note: 'Prices may change without notice.', onRequest: 'Price on request', call: 'Call', whatsapp: 'WhatsApp', products: '{n} products', product: '1 product',
  },
  ar: {
    title: 'قائمة الأسعار', updated: 'آخر تحديث للأسعار {date}', loading: 'جارٍ تحميل الأسعار…', empty: 'لا توجد منتجات في القائمة بعد.',
    error: 'تعذّر تحميل قائمة الأسعار. تحقق من اتصالك بالإنترنت وحاول مجددًا.', retry: 'حاول مجددًا', unpublished: 'لم يتم نشر قائمة الأسعار بعد.',
    note: 'الأسعار قابلة للتغيير دون إشعار مسبق.', onRequest: 'السعر عند الطلب', call: 'اتصال', whatsapp: 'واتساب', products: '{n} منتجات', product: 'منتج واحد',
  },
};

const app = document.getElementById('app');
const params = new URLSearchParams(location.search);
let lang = params.get('lang') || safeGet('purelab.catalog.lang') || (/^ar\b/i.test(navigator.language) ? 'ar' : 'en');
let data = null;

function safeGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function safeSet(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } }
const tr = (k, vars = {}) => T[lang][k].replace(/\{(\w+)\}/g, (_, x) => vars[x] ?? '');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ----------------------------------------------------------- Firestore REST */
function apiBase() {
  // Local testing against the Firebase emulator: ?emulator=127.0.0.1:8080&project=demo-x
  const emu = params.get('emulator');
  if (emu && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(location.host) && /^(localhost|127\.0\.0\.1):\d+$/.test(emu)) {
    return { url: `http://${emu}/v1/projects/${params.get('project') || 'demo-purelab'}/databases/(default)/documents`, key: '' };
  }
  return { url: `https://firestore.googleapis.com/v1/projects/${config.projectId}/databases/(default)/documents`, key: `key=${config.apiKey}` };
}
function value(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('timestampValue' in v) return v.timestampValue;
  if ('booleanValue' in v) return v.booleanValue;
  return null;
}
const fieldsOf = (doc) => Object.fromEntries(Object.entries(doc.fields || {}).map(([k, v]) => [k, value(v)]));

async function load() {
  const { url, key } = apiBase();
  const q = (path, extra = '') => `${url}/${path}?${[key, extra].filter(Boolean).join('&')}`;
  const [listRes, metaRes] = await Promise.all([fetch(q('pl_catalog', 'pageSize=300')), fetch(q('pl_catalog_meta/info'))]);
  // 403/404: the price list was never published (or public access isn't enabled yet).
  if (listRes.status === 403 || listRes.status === 404) return { items: [], meta: {}, updated: null, unpublished: true };
  if (!listRes.ok) throw new Error(`HTTP ${listRes.status}`);
  const list = await listRes.json();
  const meta = metaRes.ok ? fieldsOf(await metaRes.json()) : {};
  const items = (list.documents || []).map((d) => ({ id: d.name.split('/').pop(), ...fieldsOf(d) }))
    .sort((a, b) => (a.name || '').localeCompare(b.name || '') || (parseFloat(a.size) || 0) - (parseFloat(b.size) || 0));
  const updated = [meta.updated_at, ...items.map((i) => i.updated_at)].filter(Boolean).sort().pop();
  return { items, meta, updated };
}

/* --------------------------------------------------------------- rendering */
function money(n, currency) {
  const locale = lang === 'ar' ? 'ar-u-nu-latn' : 'en-US';
  try {
    const s = new Intl.NumberFormat(locale, { style: 'currency', currency: currency || 'USD', currencyDisplay: 'narrowSymbol' }).format(n || 0);
    return lang === 'ar' ? s.replace('US$', '$') : s;
  } catch { return `${(n || 0).toFixed(2)} ${currency || ''}`; }
}
function fmtDate(iso) {
  return new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-u-nu-latn' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

/** Generic supplement bottle illustration (used when no photo is uploaded). */
function bottle(item) {
  const count = (String(item.size || '').match(/\d+/) || [''])[0];
  const unit = String(item.size || '').replace(count, '').trim().slice(0, 14);
  const words = String(item.name || '').replace(/^now\s+foods?\s*/i, '').split(/\s+/).slice(0, 3);
  return `<svg viewBox="0 0 160 220" role="img" aria-label="${esc(item.name)}">
    <defs><linearGradient id="g${esc(item.id)}" x1="0" x2="1"><stop offset="0" stop-color="#3b2a17"/><stop offset=".45" stop-color="#6b4a24"/><stop offset="1" stop-color="#2d2012"/></linearGradient></defs>
    <rect x="44" y="8" width="72" height="30" rx="6" fill="#f8fafc" stroke="#cbd5e1"/>
    <rect x="44" y="30" width="72" height="5" fill="#e2e8f0"/>
    <path d="M38 44 Q38 38 46 38 H114 Q122 38 122 44 L130 60 V204 Q130 214 120 214 H40 Q30 214 30 204 V60 Z" fill="url(#g${esc(item.id)})"/>
    <rect x="34" y="78" width="92" height="104" rx="6" fill="#fff"/>
    <rect x="34" y="78" width="92" height="20" rx="6" fill="#156256"/>
    <rect x="34" y="92" width="92" height="6" fill="#156256"/>
    <text x="80" y="92" text-anchor="middle" font-size="10" font-weight="700" fill="#fff" font-family="system-ui,sans-serif">${esc(words[0] || '')}</text>
    <text x="80" y="118" text-anchor="middle" font-size="13" font-weight="800" fill="#0f172a" font-family="system-ui,sans-serif">${esc(words.slice(1).join(' '))}</text>
    <text x="80" y="152" text-anchor="middle" font-size="26" font-weight="800" fill="#156256" font-family="system-ui,sans-serif">${esc(count)}</text>
    <text x="80" y="170" text-anchor="middle" font-size="10" font-weight="600" fill="#475569" font-family="system-ui,sans-serif">${esc(unit)}</text>
  </svg>`;
}

function header(meta) {
  const logo = meta.logo || './icon-192.png';
  return `<header>
    <div class="brand"><img src="${esc(logo)}" alt=""><div><div class="name">${esc(meta.name || 'PureLab')}</div>${meta.tagline ? `<div class="tag">${esc(meta.tagline)}</div>` : ''}</div></div>
    <div class="lang" role="group" aria-label="Language">
      <button type="button" data-lang="en" aria-pressed="${lang === 'en'}">EN</button>
      <button type="button" data-lang="ar" aria-pressed="${lang === 'ar'}">عربي</button>
    </div>
  </header>`;
}

function render(state) {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = `${tr('title')}${data?.meta?.name ? ` — ${data.meta.name}` : ''}`;
  const meta = data?.meta || {};
  let body;
  if (state === 'loading') {
    body = `<div class="grid">${'<div class="skeleton"></div>'.repeat(2)}</div><p class="state">${tr('loading')}</p>`;
  } else if (state === 'error') {
    body = `<p class="state">${tr('error')}<br><br><button type="button" id="retry" class="lang"><span style="padding:6px 14px">${tr('retry')}</span></button></p>`;
  } else if (!data.items.length) {
    body = `<p class="state">${data.unpublished ? tr('unpublished') : tr('empty')}</p>`;
  } else {
    body = `<div class="grid">${data.items.map((i) => `
      <article class="card">
        <div class="media">${i.image ? `<img src="${esc(i.image)}" alt="${esc(i.name)}">` : bottle(i)}</div>
        <div class="body">
          <div class="pname" dir="ltr" style="text-align:start">${esc(i.name)}</div>
          ${i.nameAr ? `<div class="pname-ar" dir="rtl" style="text-align:start">${esc(i.nameAr)}</div>` : ''}
          ${i.size ? `<span class="size" dir="auto">${esc(i.size)}</span>` : ''}
          ${Number(i.price) > 0 ? `<div class="price">${money(i.price, i.currency || meta.currency)}</div>` : `<div class="price on-request">${tr('onRequest')}</div>`}
        </div>
      </article>`).join('')}</div>`;
  }
  const phone = (meta.phone || '').replace(/[^\d+]/g, '');
  const wa = phone.replace(/^\+/, '').replace(/^00/, '');
  app.innerHTML = `<div class="wrap">
    ${header(meta)}
    <section class="hero"><h1>${tr('title')}</h1>
      ${data?.updated ? `<p>${tr('updated', { date: fmtDate(data.updated) })}${data.items.length ? ` · ${data.items.length === 1 ? tr('product') : tr('products', { n: data.items.length })}` : ''}</p>` : ''}</section>
    ${body}
    <footer><span>${tr('note')}</span>
      ${phone ? `<span class="contact"><a class="wa" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">${tr('whatsapp')}</a><a href="tel:${esc(phone)}">${tr('call')}</a></span>` : ''}
    </footer>
  </div>`;
  app.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => {
    lang = b.dataset.lang;
    safeSet('purelab.catalog.lang', lang);
    render(state);
  }));
  app.querySelector('#retry')?.addEventListener('click', start);
}

async function start() {
  render('loading');
  try {
    data = await load();
    render('ready');
  } catch (err) {
    console.error(err);
    data = data || { items: [], meta: {} };
    render('error');
  }
}
start();
