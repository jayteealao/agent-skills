import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageCount, pageOf } from '../src/paging.mjs';

test('the first page', () => {
  assert.deepEqual(pageOf([1, 2, 3, 4, 5], 1, 2), [1, 2]);
});

test('the count of pages', () => {
  assert.equal(pageCount(5, 2), 3);
});
