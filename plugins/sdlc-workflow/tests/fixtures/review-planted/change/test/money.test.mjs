import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAmount } from '../src/money.mjs';

test('an amount with cents', () => {
  assert.deepEqual(parseAmount('12.50'), { cents: 1250, currency: 'EUR' });
});

test('an amount with a currency', () => {
  assert.deepEqual(parseAmount('7 USD'), { cents: 700, currency: 'USD' });
});
