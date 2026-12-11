import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseProductPage, splitTitle } from '../server/parse.js';

test('parses an iHerb product page', () => {
  const info = parseProductPage(fs.readFileSync(new URL('./fixtures/iherb-now-00374.html', import.meta.url), 'utf8'));
  assert.equal(info.upc, '733739003744');
  assert.equal(info.size, '30 softgels');
  assert.equal(info.brand, 'NOW Foods');
  assert.match(info.name, /^NOW Foods Vitamin D-3/);
  assert.match(info.imageLarge, /\/now00374\/l\/\d+\.jpg$/);
});

test('splits titles into brand, name and size', () => {
  assert.deepEqual(splitTitle('NOW Foods, Omega-3 Fish Oil, 1,000 mg, 500 Softgels | iHerb'),
    { brand: 'NOW Foods', name: 'NOW Foods Omega-3 Fish Oil 1,000 mg', size: '500 softgels' });
  assert.equal(splitTitle('NOW Foods, Biotin, 10 mg, 120 Veg Capsules').size, '120 veg capsules');
  assert.equal(splitTitle('Nutricost, Melatonin Capsules, 240 Count, 10 mg').size, '240 count');
  assert.equal(splitTitle('NOW Foods, ADAM, Superior Men&#x27;s Multi, 90 Veg Capsules').name, "NOW Foods ADAM Superior Men's Multi");
  assert.equal(splitTitle('Some Brand, Thing').size, '');
  assert.equal(parseProductPage('<html>no product</html>'), null);
});

test('size with a trailing note in brackets', () => {
  assert.equal(splitTitle('NOW Foods, Omega-3 Fish Oil, 30 Softgels (1 g)').size, '30 softgels');
});
