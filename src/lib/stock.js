/**
 * Stock lots & expiry (first-expiry-first-out).
 *
 * Every stock receipt (opening stock, purchase/restock, customer return, positive count
 * correction) is a lot with its own expiry date. Stock leaving (sales, damage, negative
 * corrections) is taken from the earliest-expiring lots first — how pharmacies rotate
 * stock. The product's displayed expiry is the earliest expiry still on the shelf.
 *
 * Pure functions; works on the stock_movements ledger kept by src/db/repo.js.
 */

/**
 * @param {Array<{qty:number, expiryDate?:string, deleted?:number}>} movements one product's ledger
 * @param {string} [fallbackExpiry] product.expiryDate, used for lots recorded without one
 * @returns {Array<{qty:number, expiryDate:string|null}>} remaining lots, earliest expiry first
 */
export function lotsFor(movements, fallbackExpiry = '') {
  const live = movements.filter((m) => !m.deleted && Number(m.qty));
  const lots = live
    .filter((m) => Number(m.qty) > 0)
    .map((m) => ({ qty: Number(m.qty), expiryDate: m.expiryDate || fallbackExpiry || null }));
  // Undated lots go last: dated stock is what needs to leave first.
  lots.sort((a, b) => (a.expiryDate || '9999').localeCompare(b.expiryDate || '9999'));

  let out = live.filter((m) => Number(m.qty) < 0).reduce((s, m) => s - Number(m.qty), 0);
  for (const lot of lots) {
    if (out <= 0) break;
    const take = Math.min(lot.qty, out);
    lot.qty -= take;
    out -= take;
  }
  // Merge lots that share an expiry date.
  const merged = new Map();
  for (const lot of lots) {
    if (lot.qty <= 0) continue;
    const k = lot.expiryDate || '';
    merged.set(k, (merged.get(k) || 0) + lot.qty);
  }
  return [...merged.entries()]
    .map(([expiryDate, qty]) => ({ qty, expiryDate: expiryDate || null }))
    .sort((a, b) => (a.expiryDate || '9999').localeCompare(b.expiryDate || '9999'));
}

/** Earliest expiry still in stock (or the product's own expiry when nothing is left). */
export function currentExpiry(movements, fallbackExpiry = '') {
  const first = lotsFor(movements, fallbackExpiry).find((l) => l.expiryDate);
  return first ? first.expiryDate : fallbackExpiry || null;
}

/** Movement needed to set stock to an exact count (0 when nothing changes). */
export function correctionFor(current, target) {
  const t = Number(target);
  if (!Number.isFinite(t)) return 0;
  return Math.round((t - Number(current || 0)) * 1000) / 1000;
}

/**
 * Value of the stock on hand.
 *  cost   = Σ qty × cost price (all products in stock)
 *  sale   = Σ qty × selling price (only products that have a selling price)
 *  profit = sale − cost of those same priced products (so unpriced stock doesn't distort it)
 * @param {Array<{id, price, cost}>} products
 * @param {Map<string, number>} stock productId -> quantity on hand
 */
export function stockValue(products, stock) {
  const out = { units: 0, products: 0, cost: 0, sale: 0, pricedCost: 0, unpricedUnits: 0, unpricedProducts: 0 };
  for (const p of products || []) {
    const qty = Number(stock.get(p.id)) || 0;
    if (qty <= 0) continue;
    const cost = qty * (Number(p.cost) || 0);
    out.units += qty;
    out.products += 1;
    out.cost += cost;
    if (Number(p.price) > 0) {
      out.sale += qty * Number(p.price);
      out.pricedCost += cost;
    } else {
      out.unpricedUnits += qty;
      out.unpricedProducts += 1;
    }
  }
  const r2 = (n) => Math.round(n * 100) / 100;
  out.cost = r2(out.cost);
  out.sale = r2(out.sale);
  out.pricedCost = r2(out.pricedCost);
  out.profit = r2(out.sale - out.pricedCost);
  out.margin = out.sale > 0 ? Math.round((out.profit / out.sale) * 1000) / 10 : null;
  return out;
}
