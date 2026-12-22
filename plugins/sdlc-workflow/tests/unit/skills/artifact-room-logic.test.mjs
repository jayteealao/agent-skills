// The rules of the artifact viewer that need no browser: what it says, how it lays out the
// comments, and what it takes from a page that nobody checked.
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('../../../skills/wf/artifact/room-logic.js', import.meta.url), 'utf8');
const L = new Function(`${source}\nreturn WF_ROOM;`)();
const item = (more) => ({ id: 'a', title: 'A', isNew: false, drafts: 0, waiting: 0, asks: false, ...more });
const said = (items, o) => L.saying(items, o).map((x) => `${x.link ?? ''} ${x.text}`.trim()).join(' ');

test('a message of a page keeps its known fields only, and an unknown one is dropped', () => {
  for (const bad of [null, 'x', [], {}, { type: 'ready' }, { wf: 1, type: 'publish' }, { wf: 1, type: 'constructor' }, { wf: 1, type: '__proto__' }, { wf: 2, type: 'ready' }]) assert.equal(L.messageOf(bad), null, JSON.stringify(bad));
  assert.deepEqual(L.messageOf({ wf: 1, type: 'ready', title: 'T', token: 'x' }), { type: 'ready', title: 'T' });
  assert.equal(L.messageOf({ wf: 1, type: 'ready', title: 'x'.repeat(900) }).title.length, 200);
  assert.equal(L.messageOf({ wf: 1, type: 'size', height: Infinity }).height, null);
  assert.equal(L.messageOf({ wf: 1, type: 'hover', rect: { x: 1, y: 2, w: 'wide', h: 3 }, label: 7 }).rect, null);
  assert.deepEqual(L.messageOf({ wf: 1, type: 'film', cuts: [{ id: 'short', title: 'Short', scenes: [] }] }).cuts, [{ id: 'short', label: 'Short' }]);
  assert.equal(L.messageOf({ wf: 1, type: 'found', marks: [{ id: 'c1', status: 'approved' }] }).marks[0].status, 'gone');
});

test('only a web or a mail address is a link that opens', () => {
  assert.equal(L.linkOf('https://example.test/a').hostname, 'example.test');
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'file:///c:/x', 'wf://x', '/a', '']) assert.equal(L.linkOf(bad), null, bad);
});

test('the sentence of the room says what is true: a request waits until an agent reads it', () => {
  assert.match(said([], {}), /Nothing hangs here yet/);
  assert.match(said([], { making: 'waits' }), /waits for the agent/);
  assert.match(said([item()], { making: 'works' }), /is working on/);
  assert.match(said([item({ isNew: true })]), /One artifact is new/);
  assert.match(said([item({ waiting: 2 })]), /comments of yours wait for the agent/);
});

test('the cards of the margin never overlap, and the open one stays level with its place', () => {
  const cards = [{ y: 100, h: 60 }, { y: 110, h: 80, fixed: true }, { y: 120, h: 40 }];
  const top = L.stack(cards);
  assert.equal(top[1], 110);
  const rows = cards.map((c, i) => [top[i], top[i] + c.h]).sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < rows.length; i += 1) assert.ok(rows[i][0] >= rows[i - 1][1], JSON.stringify(rows));
  assert.ok(Math.min(...L.stack([{ y: 5, h: 90 }, { y: 6, h: 50, fixed: true }])) >= 0, 'no card leaves the page at the top');
});

test('a comment says where it stands in words', () => {
  const t = (state, more = {}) => ({ state, resolved: false, answers: [], ...more });
  assert.deepEqual([L.stateText(t('draft')), L.stateText(t('sent')), L.stateText(t('sent'), { listener: 'none' }), L.stateText(t('read')), L.stateText(t('answered', { answers: [{ version: '3-pc' }] })), L.stateText(t('answered', { answers: [{}] }))],
    ['Not sent', 'Sent', 'Waits', 'Seen', 'Answered in v3', 'Answered, no change']);
});

test('the words of two versions differ only where they changed', () => {
  const was = [['Title', 'Build'], ['Row', '21 min'], ['End', 'Done']];
  assert.deepEqual(L.wordChanges(was, was), []);
  const d = L.wordChanges(was, [['Title', 'Build'], ['Row', '12 min'], ['End', 'Done'], ['Note', 'New']]);
  assert.deepEqual(d.map((x) => [x.kind, x.label]), [['changed', 'Row'], ['added', 'Note']]);
  assert.deepEqual([d[0].was, d[0].now], ['21 min', '12 min']);
});
