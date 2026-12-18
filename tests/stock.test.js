import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lotsFor, currentExpiry, correctionFor } from '../src/lib/stock.js';

const m = (qty, expiryDate, extra = {}) => ({ qty, expiryDate, ...extra });

test('restock adds a second lot; earliest expiry is shown', () => {
  const ledger = [m(10, '2027-03-31'), m(20, '2028-01-31')];
  assert.deepEqual(lotsFor(ledger), [{ qty: 10, expiryDate: '2027-03-31' }, { qty: 20, expiryDate: '2028-01-31' }]);
  assert.equal(currentExpiry(ledger), '2027-03-31');
});

test('sales take the earliest-expiring stock first', () => {
  const ledger = [m(20, '2028-01-31'), m(10, '2027-03-31'), m(-12)];
  assert.deepEqual(lotsFor(ledger), [{ qty: 18, expiryDate: '2028-01-31' }]);
  assert.equal(currentExpiry(ledger), '2028-01-31');
});

test('old movements without an expiry use the product expiry; deleted ones are ignored', () => {
  const ledger = [m(5), m(5, '2026-12-31'), m(-100, null, { deleted: 1 })];
  assert.equal(currentExpiry(ledger, '2027-06-30'), '2026-12-31');
  assert.equal(lotsFor(ledger, '2027-06-30').reduce((s, l) => s + l.qty, 0), 10);
});

test('sold out / negative stock leaves no lots', () => {
  assert.deepEqual(lotsFor([m(3, '2027-01-01'), m(-5)]), []);
  assert.equal(currentExpiry([m(3, '2027-01-01'), m(-5)], '2027-01-01'), '2027-01-01');
});

test('stock edit correction', () => {
  assert.equal(correctionFor(30, 25), -5);
  assert.equal(correctionFor(0, '12'), 12);
  assert.equal(correctionFor(7, 7), 0);
  assert.equal(correctionFor(7, ''), -7);
});

import { stockValue } from '../src/lib/stock.js';

test('stock value at cost and at selling price', () => {
  const products = [
    { id: 'a', cost: 6.6, price: 12 }, // 34 in stock
    { id: 'b', cost: 3.06, price: 0 }, // 24 in stock, no selling price yet
    { id: 'c', cost: 5, price: 9 }, // sold out
  ];
  const v = stockValue(products, new Map([['a', 34], ['b', 24], ['c', 0]]));
  assert.equal(v.units, 58);
  assert.equal(v.products, 2);
  assert.equal(v.cost, 297.84); // 34×6.6 + 24×3.06
  assert.equal(v.sale, 408); // 34×12 (b has no price)
  assert.equal(v.profit, 183.6); // 408 − 224.4
  assert.equal(v.margin, 45);
  assert.equal(v.unpricedProducts, 1);
  assert.equal(v.unpricedUnits, 24);
});
