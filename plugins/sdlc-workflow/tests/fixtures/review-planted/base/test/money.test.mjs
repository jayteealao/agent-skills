import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAmount } from '../src/money.mjs';

test('an amount with cents', () => {
  assert.equal(parseAmount('12.50'), 1250);
});

test('an amount with no cents', () => {
  assert.equal(parseAmount('7'), 700);
});
