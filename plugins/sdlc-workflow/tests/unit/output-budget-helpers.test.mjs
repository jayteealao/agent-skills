// The size helpers of every wf read (lib/output-budget.mjs): the exports and what each keeps.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as budget from '../../lib/output-budget.mjs';
import { clip, compact, fitLines, jsonText, lean } from '../../lib/output-budget.mjs';

test('the module exports the six helpers and nothing else', () => {
  assert.deepEqual(Object.keys(budget).sort(), ['clip', 'clipList', 'compact', 'fitLines', 'jsonText', 'lean']);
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

test('clip with a place marks the cut with its size and where the whole text is', () => {
  assert.equal(clip('a\nb', 10, 'the record'), 'a\nb', 'a short text stays as it is, lines and all');
  assert.equal(clip('abcdefghij', 4, 'decide answered --key k'), 'abcd [cut at 4 of 10 characters: decide answered --key k]');
  assert.equal(clip('abcdefghij', 4, 'the log', { fromEnd: true }), '[cut to the last 4 of 10 characters: the log] ghij');
});

test('clipList keeps the first items and counts what it left out', () => {
  const { clipList } = budget;
  assert.deepEqual(clipList([1, 2, 3, 4], 2, 'the store'), { items: [1, 2], cut: '[2 of 4 left out: the store]' });
  assert.deepEqual(clipList([1, 2], 2, 'the store'), { items: [1, 2], cut: null });
  assert.deepEqual(clipList(null, 2, 'x'), { items: [], cut: null });
  assert.deepEqual(clipList([1, 2, 3], 1, 'the log', { fromEnd: true }), { items: [3], cut: '[2 of 3 left out: the log]' });
});

test('fitLines keeps the lines that fit, from the start or from the end, and counts the rest', () => {
  const lines = ['aaaa', 'bbbb', 'cccc'];
  assert.deepEqual(fitLines(lines, 10), { lines: ['aaaa', 'bbbb'], more: 1 });
  assert.deepEqual(fitLines(lines, 10, { fromEnd: true }), { lines: ['bbbb', 'cccc'], more: 1 });
  assert.deepEqual(fitLines(lines, 100), { lines, more: 0 });
  assert.deepEqual(fitLines(lines, 3), { lines: [], more: 3 });
  assert.deepEqual(lines, ['aaaa', 'bbbb', 'cccc'], 'the input is not changed');
});
