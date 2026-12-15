import test from 'node:test';
import assert from 'node:assert/strict';
import {sample, cents, review, deadline, states, medicalLetter, depositLetter} from './docs/core.mjs';

test('the sample compares patient balances and prompts for review', () => {
  const result = review(sample, cents('180.00'), cents('120.00'), true);
  assert.equal(result.difference,6000);
  assert.equal(result.codes.length,3);
  assert.equal(result.questions.length,4);
  assert.match(medicalLetter(result.questions),/\$60\.00 above/);
});
test('different line amounts and missing totals do not imply duplicates or a mismatch', () => {
  const result = review('99213 Office visit $99.00\n99213 Office visit $120.00',null,0,false);
  assert.equal(result.difference,null);
  assert.deepEqual(result.questions,[]);
});
test('amount validation accepts zero and avoids floating-point display artifacts', () => {
  assert.equal(cents('0'),0);
  assert.equal(cents('26.99'),2699);
  for (const amount of ['', '-1', '1e4', '0.999', '123456789']) assert.equal(cents(amount),null);
});
test('day calculation crosses month and year boundaries', () => {
  assert.equal(deadline('2026-12-20',21),'2027-01-10');
  assert.equal(deadline('2028-02-16',14),'2028-03-01');
  assert.equal(deadline('2026-02-30',14),null);
  assert.match(depositLetter('New York','2026-12-15',100000),/\$1,000\.00/);
  assert.equal(states.length,51);
});
