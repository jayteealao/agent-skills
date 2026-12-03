import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageOf } from '../src/paging.mjs';

test('the first page', () => {
  assert.deepEqual(pageOf([1, 2, 3, 4, 5], 0, 2), [1, 2]);
});
