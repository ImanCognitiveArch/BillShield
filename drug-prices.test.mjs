import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {comparePrice} from './docs/drug-prices.mjs';

test('30 units at 15 cents gives a $4.50 reference and a $40.50 difference', () => {
  const result = comparePrice(.15,30,'45');
  assert.deepEqual(result,{referenceCents:450,paidCents:4500,difference:4050,percent:900});
});
test('the CMS snapshot contains coherent prices and a distinct snapshot date', () => {
  const {updated,drugs} = JSON.parse(readFileSync(new URL('./docs/data/nadac.json',import.meta.url),'utf8'));
  assert.match(updated,/^\d{4}-\d{2}-\d{2}$/);
  assert.ok(new Set(drugs.map(row=>row.generic)).size>=30);
  const atorvastatin = drugs.filter(drug=>drug.generic==='Atorvastatin');
  assert.deepEqual(new Set(atorvastatin.map(drug=>drug.strength)),new Set(['10 mg','20 mg','40 mg']));
  for (const row of drugs) {
    assert.ok(row.nadac_date <= updated && row.nadac_per_unit > 0);
    assert.equal(row.source,'CMS NADAC');
  }
});
