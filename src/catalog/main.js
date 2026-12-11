/**
 * Public retail price list (catalog.html) with ordering.
 *
 * Reads the price list PureLab publishes to Firestore (pl_catalog, pl_catalog_meta) via the
 * public REST API — no sign-in, no Firebase SDK. English / Arabic (RTL).
 * Stores type quantities only, then send the order back as an image (PNG), a PDF, or a
 * WhatsApp text message to the business's phone number.
 */
import './catalog.css';
import config from '../firebase.config.js';

const T = {
  en: {
    title: 'Price list', updated: 'Prices updated {date}', loading: 'Loading prices…', empty: 'No products are listed yet.',
    error: 'Could not load the price list. Check your internet connection and try again.', retry: 'Try again',
    unpublished: 'This price list has not been published yet.',
    note: 'Prices may change without notice.', onRequest: 'Price on request', call: 'Call', whatsapp: 'WhatsApp',
    products: '{n} products', product: '1 product',
    qty: 'Quantity', less: 'Less', more: 'More', items: '{n} items', item: '1 item', total: 'Total',
    send: 'Send order', yourOrder: 'Your order', orderTitle: 'Order request', sendImage: 'Send as image',
    sendPdf: 'Send as PDF', sendText: 'Send as WhatsApp text', clear: 'Clear quantities', close: 'Close',
    preparing: 'Preparing…', downloaded: 'Saved. Now attach it in WhatsApp.', hint: 'Enter quantities, then tap “Send order”.',
    noPhone: 'Tip: choose WhatsApp in the share menu and pick the chat to send the order.',
    qtyCol: 'Qty', priceCol: 'Price', amountCol: 'Amount', totalItems: 'Total items', withPrice: 'Total (priced items)',
    hello: 'Hello, I would like to order:', orderFrom: 'Order request — {name}',
  },
  ar: {
    title: 'قائمة الأسعار', updated: 'آخر تحديث للأسعار {date}', loading: 'جارٍ تحميل الأسعار…', empty: 'لا توجد منتجات في القائمة بعد.',
    error: 'تعذّر تحميل قائمة الأسعار. تحقق من اتصالك بالإنترنت وحاول مجددًا.', retry: 'حاول مجددًا',
    unpublished: 'لم يتم نشر قائمة الأسعار بعد.',
    note: 'الأسعار قابلة للتغيير دون إشعار مسبق.', onRequest: 'السعر عند الطلب', call: 'اتصال', whatsapp: 'واتساب',
    products: '{n} منتجات', product: 'منتج واحد',
    qty: 'الكمية', less: 'إنقاص', more: 'زيادة', items: '{n} قطعة', item: 'قطعة واحدة', total: 'الإجمالي',
    send: 'إرسال الطلب', yourOrder: 'طلبك', orderTitle: 'طلب شراء', sendImage: 'إرسال كصورة',
    sendPdf: 'إرسال كملف PDF', sendText: 'إرسال كرسالة واتساب', clear: 'مسح الكميات', close: 'إغلاق',
    preparing: 'جارٍ التحضير…', downloaded: 'تم الحفظ. أرفقه الآن في واتساب.', hint: 'أدخل الكميات ثم اضغط «إرسال الطلب».',
    noPhone: 'نصيحة: اختر واتساب من قائمة المشاركة ثم اختر المحادثة لإرسال الطلب.',
    qtyCol: 'الكمية', priceCol: 'السعر', amountCol: 'المبلغ', totalItems: 'إجمالي القطع', withPrice: 'الإجمالي (للمنتجات المسعّرة)',
    hello: 'مرحبًا، أرغب بطلب:', orderFrom: 'طلب شراء — {name}',
  },
};

const app = document.getElementById('app');
const params = new URLSearchParams(location.search);
const ORDER_KEY = 'purelab.catalog.order';
let lang = params.get('lang') || safeGet('purelab.catalog.lang') || (/^ar\b/i.test(navigator.language) ? 'ar' : 'en');
let data = null;
let order = {}; // productId -> quantity
try { order = JSON.parse(safeGet(ORDER_KEY) || '{}') || {}; } catch { order = {}; }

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

/* ------------------------------------------------------------------ helpers */
function money(n, currency) {
  const locale = lang === 'ar' ? 'ar-u-nu-latn' : 'en-US';
  try {
    const s = new Intl.NumberFormat(locale, { style: 'currency', currency: currency || 'USD', currencyDisplay: 'narrowSymbol' }).format(n || 0);
    return lang === 'ar' ? s.replace('US$', '$') : s;
  } catch { return `${(n || 0).toFixed(2)} ${currency || ''}`; }
}
const fmtDate = (iso, time = false) => new Date(iso).toLocaleString(lang === 'ar' ? 'ar-u-nu-latn' : 'en-US', {
  year: 'numeric', month: 'long', day: 'numeric', ...(time ? { hour: '2-digit', minute: '2-digit' } : {}),
});
const currencyOf = (i) => i.currency || data?.meta?.currency || 'USD';
const phoneDigits = () => String(data?.meta?.phone || '').replace(/[^\d+]/g, '').replace(/^\+/, '').replace(/^00/, '');

/** Ordered lines: [{ item, qty }] in list order. */
function orderLines() {
  if (!data) return [];
  return data.items.filter((i) => order[i.id] > 0).map((item) => ({ item, qty: order[item.id] }));
}
function orderSummary() {
  const lines = orderLines();
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const priced = lines.filter((l) => Number(l.item.price) > 0);
  const total = priced.reduce((s, l) => s + l.qty * Number(l.item.price), 0);
  return { lines, count, total, hasPrices: priced.length > 0, currency: lines[0] ? currencyOf(lines[0].item) : 'USD' };
}
function setQty(id, qty) {
  const n = Math.max(0, Math.min(9999, parseInt(qty, 10) || 0));
  if (n) order[id] = n; else delete order[id];
  safeSet(ORDER_KEY, JSON.stringify(order));
  return n;
}

/** Generic supplement bottle illustration (used when no photo is uploaded). */
function bottle(item) {
  const count = (String(item.size || '').match(/\d+/) || [''])[0];
  const unit = String(item.size || '').replace(count, '').trim().slice(0, 14);
  const words = String(item.name || '').replace(/^now\s+foods?\s*/i, '').split(/\s+/).slice(0, 3);
  const gid = `g${String(item.id).replace(/[^\w-]/g, '')}`;
  return `<svg viewBox="0 0 160 220" role="img" aria-label="${esc(item.name)}">
    <defs><linearGradient id="${gid}" x1="0" x2="1"><stop offset="0" stop-color="#3b2a17"/><stop offset=".45" stop-color="#6b4a24"/><stop offset="1" stop-color="#2d2012"/></linearGradient></defs>
    <rect x="44" y="8" width="72" height="30" rx="6" fill="#f8fafc" stroke="#cbd5e1"/>
    <rect x="44" y="30" width="72" height="5" fill="#e2e8f0"/>
    <path d="M38 44 Q38 38 46 38 H114 Q122 38 122 44 L130 60 V204 Q130 214 120 214 H40 Q30 214 30 204 V60 Z" fill="url(#${gid})"/>
    <rect x="34" y="78" width="92" height="104" rx="6" fill="#fff"/>
    <rect x="34" y="78" width="92" height="20" rx="6" fill="#156256"/>
    <rect x="34" y="92" width="92" height="6" fill="#156256"/>
    <text x="80" y="92" text-anchor="middle" font-size="10" font-weight="700" fill="#fff" font-family="system-ui,sans-serif">${esc(words[0] || '')}</text>
    <text x="80" y="118" text-anchor="middle" font-size="13" font-weight="800" fill="#0f172a" font-family="system-ui,sans-serif">${esc(words.slice(1).join(' '))}</text>
    <text x="80" y="152" text-anchor="middle" font-size="26" font-weight="800" fill="#156256" font-family="system-ui,sans-serif">${esc(count)}</text>
    <text x="80" y="170" text-anchor="middle" font-size="10" font-weight="600" fill="#475569" font-family="system-ui,sans-serif">${esc(unit)}</text>
  </svg>`;
}

/* --------------------------------------------------------------- rendering */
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

function card(i) {
  const q = order[i.id] || 0;
  return `<article class="card${q ? ' picked' : ''}" data-id="${esc(i.id)}">
    <div class="media">${i.image ? `<img src="${esc(i.image)}" alt="${esc(i.name)}">` : bottle(i)}</div>
    <div class="body">
      <div class="pname" dir="ltr" style="text-align:start">${esc(i.name)}</div>
      ${i.nameAr ? `<div class="pname-ar" dir="rtl" style="text-align:start">${esc(i.nameAr)}</div>` : ''}
      ${i.size ? `<span class="size" dir="auto">${esc(i.size)}</span>` : ''}
      <div class="buy">
        ${Number(i.price) > 0 ? `<div class="price">${money(i.price, currencyOf(i))}</div>` : `<div class="price on-request">${tr('onRequest')}</div>`}
        <div class="stepper" role="group" aria-label="${tr('qty')}">
          <button type="button" class="minus" aria-label="${tr('less')}">−</button>
          <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" value="${q || ''}" placeholder="0" aria-label="${tr('qty')} — ${esc(i.name)} ${esc(i.size || '')}">
          <button type="button" class="plus" aria-label="${tr('more')}">+</button>
        </div>
      </div>
    </div>
  </article>`;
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
    body = `<p class="state">${tr('error')}<br><br><button type="button" id="retry" class="btn ghost">${tr('retry')}</button></p>`;
  } else if (!data.items.length) {
    body = `<p class="state">${data.unpublished ? tr('unpublished') : tr('empty')}</p>`;
  } else {
    body = `<p class="hint">${tr('hint')}</p><div class="grid">${data.items.map(card).join('')}</div>`;
  }
  const phone = phoneDigits();
  app.innerHTML = `<div class="wrap">
    ${header(meta)}
    <section class="hero"><h1>${tr('title')}</h1>
      ${data?.updated ? `<p>${tr('updated', { date: fmtDate(data.updated) })}${data.items.length ? ` · ${data.items.length === 1 ? tr('product') : tr('products', { n: data.items.length })}` : ''}</p>` : ''}</section>
    ${body}
    <footer><span>${tr('note')}</span>
      ${phone ? `<span class="contact"><a class="wa" href="https://wa.me/${esc(phone)}" target="_blank" rel="noopener">${tr('whatsapp')}</a><a href="tel:+${esc(phone)}">${tr('call')}</a></span>` : ''}
    </footer>
  </div>
  <div class="orderbar" id="orderbar" hidden></div>
  <div class="sheet-backdrop" id="sheet" hidden></div>`;

  app.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => {
    lang = b.dataset.lang;
    safeSet('purelab.catalog.lang', lang);
    render(state);
  }));
  app.querySelector('#retry')?.addEventListener('click', start);
  app.querySelectorAll('.card[data-id]').forEach(wireCard);
  updateBar();
}

/** Quantity stepper — updates the bar without re-rendering (keeps keyboard focus). */
function wireCard(el) {
  const id = el.dataset.id;
  const input = el.querySelector('input');
  const apply = (n) => {
    const v = setQty(id, n);
    if (input.value !== String(v || '')) input.value = v || '';
    el.classList.toggle('picked', v > 0);
    updateBar();
  };
  el.querySelector('.minus').addEventListener('click', () => apply((order[id] || 0) - 1));
  el.querySelector('.plus').addEventListener('click', () => apply((order[id] || 0) + 1));
  input.addEventListener('input', () => {
    const digits = input.value.replace(/\D/g, '').slice(0, 4); // numbers only
    if (digits !== input.value) input.value = digits;
    setQty(id, digits);
    el.classList.toggle('picked', Number(digits) > 0);
    updateBar();
  });
  input.addEventListener('focus', () => input.select());
}

function updateBar() {
  const bar = document.getElementById('orderbar');
  if (!bar) return;
  const s = orderSummary();
  if (!s.count) { bar.hidden = true; document.body.classList.remove('has-order'); return; }
  bar.hidden = false;
  document.body.classList.add('has-order');
  bar.innerHTML = `<div class="orderbar-inner">
    <div><div class="ob-count">${s.count === 1 ? tr('item') : tr('items', { n: s.count })}</div>
      ${s.hasPrices ? `<div class="ob-total">${tr('total')} ${money(s.total, s.currency)}</div>` : ''}</div>
    <button type="button" class="btn primary" id="open-send">${tr('send')} ${lang === 'ar' ? '←' : '→'}</button>
  </div>`;
  bar.querySelector('#open-send').addEventListener('click', openSheet);
}

/* -------------------------------------------------------------- send sheet */
function openSheet() {
  const sheet = document.getElementById('sheet');
  const s = orderSummary();
  const phone = phoneDigits();
  sheet.hidden = false;
  sheet.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${tr('yourOrder')}">
    <div class="sheet-head"><h2>${tr('yourOrder')}</h2><button type="button" class="x" id="close-sheet" aria-label="${tr('close')}">×</button></div>
    <ul class="lines">${s.lines.map(({ item, qty }) => `<li>
      <span class="l-qty">${qty}×</span>
      <span class="l-name"><span dir="ltr">${esc(item.name)}</span>${item.size ? ` <small dir="auto">${esc(item.size)}</small>` : ''}</span>
      <span class="l-amt">${Number(item.price) > 0 ? money(qty * item.price, currencyOf(item)) : `<small>${tr('onRequest')}</small>`}</span>
    </li>`).join('')}</ul>
    <div class="sum"><span>${tr('totalItems')}: <b>${s.count}</b></span>${s.hasPrices ? `<span>${tr('total')}: <b>${money(s.total, s.currency)}</b></span>` : ''}</div>
    <div class="actions">
      <button type="button" class="btn primary" data-send="image">🖼️ ${tr('sendImage')}</button>
      <button type="button" class="btn" data-send="pdf">📄 ${tr('sendPdf')}</button>
      ${phone ? `<a class="btn wa" id="send-text" href="${waTextUrl()}" target="_blank" rel="noopener">💬 ${tr('sendText')}</a>` : ''}
    </div>
    <p class="status" id="send-status" aria-live="polite">${phone ? '' : tr('noPhone')}</p>
    <button type="button" class="btn ghost" id="clear-order">${tr('clear')}</button>
  </div>`;
  const close = () => { sheet.hidden = true; sheet.innerHTML = ''; };
  sheet.addEventListener('click', (e) => { if (e.target === sheet) close(); }, { once: true });
  sheet.querySelector('#close-sheet').addEventListener('click', close);
  sheet.querySelector('#clear-order').addEventListener('click', () => {
    order = {};
    safeSet(ORDER_KEY, '{}');
    close();
    render('ready');
  });
  sheet.querySelectorAll('[data-send]').forEach((b) => b.addEventListener('click', () => send(b.dataset.send, b)));
}

function waTextUrl() {
  const s = orderSummary();
  const lines = [tr('orderFrom', { name: data.meta.name || 'PureLab' }), tr('hello'), ''];
  for (const { item, qty } of s.lines) {
    const price = Number(item.price) > 0 ? ` — ${money(qty * item.price, currencyOf(item))}` : '';
    lines.push(`• ${qty} × ${item.name}${item.size ? ` (${item.size})` : ''}${price}`);
  }
  lines.push('', `${tr('totalItems')}: ${s.count}`);
  if (s.hasPrices) lines.push(`${tr('total')}: ${money(s.total, s.currency)}`);
  const phone = phoneDigits();
  return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

async function send(kind, button) {
  const status = document.getElementById('send-status');
  const label = button.textContent;
  button.disabled = true;
  button.textContent = tr('preparing');
  try {
    const canvas = await drawOrder();
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    const base = `${(data.meta.name || 'Order').replace(/[^\w؀-ۿ-]+/g, '-')}-order-${stamp}`;
    let file;
    if (kind === 'pdf') {
      const { jsPDF } = await import('jspdf');
      const w = 210;
      const h = Math.max(120, (canvas.height / canvas.width) * w);
      const pdf = new jsPDF({ unit: 'mm', format: [w, h] });
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, w, h);
      file = new File([pdf.output('blob')], `${base}.pdf`, { type: 'application/pdf' });
    } else {
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
      file = new File([blob], `${base}.png`, { type: 'image/png' });
    }
    window.__lastOrderFile = { name: file.name, type: file.type, size: file.size }; // for automated checks
    const shareData = { files: [file], title: tr('orderTitle') };
    if (navigator.canShare && navigator.canShare(shareData)) {
      try { await navigator.share(shareData); } catch (err) { if (err?.name !== 'AbortError') throw err; }
    } else {
      // Desktop / no file sharing: save the file, then open WhatsApp to the business.
      const url = URL.createObjectURL(file);
      const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      status.textContent = tr('downloaded');
      if (phoneDigits()) window.open(`https://wa.me/${phoneDigits()}`, '_blank', 'noopener');
    }
  } catch (err) {
    console.error(err);
    status.textContent = String(err?.message || err);
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}

/* ------------------------------------------------------- order image (canvas) */
const loadImg = (src) => new Promise((resolve) => {
  if (!src) { resolve(null); return; }
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = src;
});

/** Wrap text to a max width; returns lines (max `max` lines, last one ellipsised). */
function wrap(ctx, text, width, max = 2) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width <= width || !line) line = test;
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  if (lines.length > max) {
    const cut = lines.slice(0, max);
    let last = cut[max - 1];
    while (ctx.measureText(`${last}…`).width > width && last.length > 1) last = last.slice(0, -1);
    cut[max - 1] = `${last}…`;
    return cut;
  }
  return lines;
}

/** Keep left-to-right text (sizes, phone numbers) in its own order inside Arabic lines. */
const ltr = (str) => (str ? `\u2066${str}\u2069` : str);

async function drawOrder() {
  const s = orderSummary();
  const meta = data.meta || {};
  const rtl = lang === 'ar';
  const W = 1080; const PAD = 56; const ROW = 132; const HEAD = 250; const FOOT = 210;
  const H = HEAD + 70 + s.lines.length * ROW + FOOT;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const font = (size, weight = 400) => `${weight} ${size}px system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans Arabic", Tahoma, sans-serif`;
  const X = (x, w = 0) => (rtl ? W - x - w : x); // mirror positions for Arabic
  const text = (str, x, y, { size = 28, weight = 400, color = '#0f172a', align = 'start', maxW } = {}) => {
    ctx.font = font(size, weight);
    ctx.fillStyle = color;
    ctx.direction = rtl ? 'rtl' : 'ltr';
    ctx.textAlign = align;
    ctx.fillText(str, x, y, maxW);
  };
  const startX = rtl ? W - PAD : PAD;
  const endX = rtl ? PAD : W - PAD;

  // Background + header band
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#156256';
  ctx.fillRect(0, 0, W, 14);
  const [logo, ...photos] = await Promise.all([loadImg(meta.logo || './icon-192.png'), ...s.lines.map((l) => loadImg(l.item.image))]);
  if (logo) {
    const lw = 96;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(X(PAD, lw), 52, lw, lw, 22);
    ctx.clip();
    ctx.drawImage(logo, X(PAD, lw), 52, lw, lw);
    ctx.restore();
  }
  const tx = rtl ? W - PAD - 120 : PAD + 120;
  text(meta.name || 'PureLab', tx, 96, { size: 40, weight: 800 });
  if (meta.tagline) text(meta.tagline, tx, 134, { size: 22, color: '#5b6b7a', maxW: W - PAD * 2 - 120 });
  text(tr('orderTitle'), startX, 214, { size: 46, weight: 800, color: '#156256' });
  text(fmtDate(new Date().toISOString(), true), endX, 214, { size: 24, color: '#5b6b7a', align: 'end' });

  // Column headings
  let y = HEAD + 40;
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(PAD - 16, y - 34, W - PAD * 2 + 32, 50);
  text(tr('qtyCol'), X(PAD + 128 + 60), y, { size: 22, weight: 700, color: '#475569', align: 'center' });
  text(tr('amountCol'), endX, y, { size: 22, weight: 700, color: '#475569', align: 'end' });
  y += 30;

  // Rows
  s.lines.forEach(({ item, qty }, idx) => {
    const top = y + idx * ROW;
    if (idx % 2) { ctx.fillStyle = '#f8fafc'; ctx.fillRect(PAD - 16, top, W - PAD * 2 + 32, ROW); }
    const img = photos[idx];
    const box = 100;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(X(PAD, box), top + 16, box, box);
    if (img) {
      const r = Math.min(box / img.width, box / img.height);
      const w = img.width * r; const h = img.height * r;
      ctx.drawImage(img, X(PAD + (box - w) / 2, w), top + 16 + (box - h) / 2, w, h);
    } else {
      ctx.fillStyle = '#e7f5f1';
      ctx.fillRect(X(PAD, box), top + 16, box, box);
    }
    // Quantity pill
    const qx = X(PAD + 128, 120);
    ctx.fillStyle = '#156256';
    ctx.beginPath();
    ctx.roundRect(qx, top + 38, 120, 56, 28);
    ctx.fill();
    text(`${qty} ×`, qx + 60, top + 77, { size: 30, weight: 800, color: '#ffffff', align: 'center' });
    // Name, Arabic name, size
    const nameX = rtl ? W - PAD - 270 : PAD + 270;
    const amountW = 190;
    const nameW = W - PAD * 2 - 270 - amountW - 20;
    ctx.font = font(27, 700);
    const nameLines = wrap(ctx, item.name, nameW, 2);
    nameLines.forEach((ln, k) => text(ln, nameX, top + 46 + k * 32, { size: 27, weight: 700 }));
    const sub = [rtl ? ltr(item.size) : item.size, item.nameAr].filter(Boolean).join(' · ');
    if (sub) text(sub, nameX, top + 46 + nameLines.length * 32 + 4, { size: 21, color: '#5b6b7a', maxW: nameW });
    // Amount
    if (Number(item.price) > 0) {
      text(money(qty * item.price, currencyOf(item)), endX, top + 62, { size: 28, weight: 800, align: 'end' });
      text(`${qty} × ${money(item.price, currencyOf(item))}`, endX, top + 96, { size: 20, color: '#5b6b7a', align: 'end' });
    } else {
      text(tr('onRequest'), endX, top + 72, { size: 21, weight: 700, color: '#187a69', align: 'end' });
    }
  });

  // Totals + footer
  const fy = y + s.lines.length * ROW + 20;
  ctx.fillStyle = '#156256';
  ctx.fillRect(PAD - 16, fy, W - PAD * 2 + 32, 4);
  text(`${tr('totalItems')}: ${s.count}`, startX, fy + 62, { size: 32, weight: 800 });
  if (s.hasPrices) text(`${tr('total')}: ${money(s.total, s.currency)}`, endX, fy + 62, { size: 36, weight: 800, color: '#156256', align: 'end' });
  text(tr('note'), startX, fy + 130, { size: 20, color: '#5b6b7a' });
  if (meta.phone) text(rtl ? ltr(meta.phone) : meta.phone, endX, fy + 130, { size: 20, color: '#5b6b7a', align: 'end' });
  return canvas;
}

async function start() {
  render('loading');
  try {
    data = await load();
    // Drop quantities for products no longer on the list.
    const ids = new Set(data.items.map((i) => i.id));
    for (const id of Object.keys(order)) if (!ids.has(id)) delete order[id];
    safeSet(ORDER_KEY, JSON.stringify(order));
    render('ready');
  } catch (err) {
    console.error(err);
    data = data || { items: [], meta: {} };
    render('error');
  }
}
start();
