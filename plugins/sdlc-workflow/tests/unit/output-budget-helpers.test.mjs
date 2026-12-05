// The size helpers of every wf read (lib/output-budget.mjs): the exports and what each keeps.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as budget from '../../lib/output-budget.mjs';
import { clip, compact, fitLines, jsonText, lean } from '../../lib/output-budget.mjs';

test('the module exports the five helpers and nothing else', () => {
  assert.deepEqual(Object.keys(budget).sort(), ['clip', 'compact', 'fitLines', 'jsonText', 'lean']);
  for (const name of Object.keys(budget)) assert.equal(typeof budget[name], 'function', name);
});

test('compact drops every empty field at every depth; lean keeps empty arrays and objects', () => {
  const at = new Date(0);
  const v = { a: 1, b: null, c: undefined, d: '', e: [], f: {}, g: { h: null, i: { j: '' } }, k: [{ l: null, m: 0 }], n: false, at };
  assert.deepEqual(compact({ ...v, at: undefined }), { a: 1, k: [{ m: 0 }], n: false });
  assert.equal(compact(at), at, 'a date on its own is kept');
  assert.deepEqual(lean(v), { a: 1, e: [], f: {}, g: { i: {} }, k: [{ m: 0 }], n: false, at });
  assert.equal(compact(null), null);
  assert.equal(lean('x'), 'x');
  assert.deepEqual(lean([null, { a: null }]), [null, {}], 'an array keeps its places');
});

test('jsonText is the lean JSON on one line', () => {
  assert.equal(jsonText({ a: null, b: [], c: { d: '' }, e: 'x\ny' }), '{"b":[],"c":{},"e":"x\\ny"}');
});

test('clip folds whitespace and cuts with an ellipsis inside the limit', () => {
  assert.equal(clip('  a\n\n b  ', 10), 'a b');
  assert.equal(clip('abcdefghij', 10), 'abcdefghij');
  const cut = clip('abcdef ghijkl', 8);
  assert.equal(cut, 'abcdef…');
  assert.ok(cut.length <= 8);
  assert.equal(clip(null, 5), '');
});

test('fitLines keeps the lines that fit, from the start or from the end, and counts the rest', () => {
  const lines = ['aaaa', 'bbbb', 'cccc'];
  assert.deepEqual(fitLines(lines, 10), { lines: ['aaaa', 'bbbb'], more: 1 });
  assert.deepEqual(fitLines(lines, 10, { fromEnd: true }), { lines: ['bbbb', 'cccc'], more: 1 });
  assert.deepEqual(fitLines(lines, 100), { lines, more: 0 });
  assert.deepEqual(fitLines(lines, 3), { lines: [], more: 3 });
  assert.deepEqual(lines, ['aaaa', 'bbbb', 'cccc'], 'the input is not changed');
});
