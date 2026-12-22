// The logic of the parts of an artifact page. kit.js is a script for a browser: with no document
// it only sets out its logic, and these tests read that.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { runInThisContext } from 'node:vm';

const ROOM = new URL('../../../skills/wf/artifact/', import.meta.url);
runInThisContext(readFileSync(new URL('kit.js', ROOM), 'utf8'), { filename: 'kit.js' });
const K = globalThis.wfKitLogic;

/** The kept side of a list: it merges fields as the server does. */
function far(items = {}) {
  const data = new Map(Object.entries(items)); const calls = []; const f = { data, calls, error: null };
  const go = (fn) => async (...a) => { await null; if (f.error) throw f.error; return fn(...a); };
  f.api = { list: go(() => [...data].map(([id, value]) => ({ id, value }))), put: go((_, id, v) => { calls.push([id, v]); data.set(id, Object.fromEntries(Object.entries({ ...data.get(id), ...v }).filter(([, x]) => x !== null))); }), remove: go((_, id) => { calls.push([id, 'remove']); data.delete(id); }) };
  return f;
}
const settle = async () => { for (let i = 0; i < 40; i += 1) await null; };
const store = (f, seeds = []) => { const later = []; const s = new K.Store('k', seeds, f.api, { wait: (fn, ms) => later.push([fn, ms]) }); return Object.assign(s, { later }); };

test('a store lays what is kept over what the page brings, and sends only the changed field', async () => {
  const f = far({ a: { done: true }, z: { text: 'from the agent' } }); const s = store(f, [['a', { at: 1000 }], ['b', { at: 2000 }]]); await s.load();
  assert.deepEqual(s.all(), [['a', { at: 1000, done: true }], ['b', { at: 2000 }], ['z', { text: 'from the agent' }]]);
  s.put('b', { done: true }); assert.deepEqual(s.get('b'), { at: 2000, done: true }, 'it shows before it is kept'); await settle(); assert.deepEqual(f.calls, [['b', { done: true }]]); assert.equal(s.open.size, 0);
  s.remove('b'); s.remove('z'); await settle(); assert.deepEqual(f.calls.slice(1), [['b', { gone: true }], ['z', 'remove']]); assert.deepEqual(s.all().map(([id]) => id), ['a']);
});

test('two writers of one item keep both changes', async () => {
  const f = far({ a: { x: 1, text: 'old' } }); const s = store(f); await s.load(); s.put('a', { x: 5 }); f.data.set('a', { x: 1, text: 'new' }); await settle(); await s.load(); assert.deepEqual(s.get('a'), { x: 5, text: 'new' });
});

test('a change of an item that someone removed does not bring back half of it', async () => {
  const f = far({ a: { x: 1, type: 'note' } }); const s = store(f); await s.load(); s.busy = true; s.put('a', { x: 2 }); f.data.delete('a'); s.take([]); assert.equal(s.get('a'), null); assert.equal(s.open.size, 0);
});

test('a call that fails keeps the change on the page, says why, and tries again only when that can help', async () => {
  const f = far(); const s = store(f); await s.load(); f.error = new Error('no answer'); s.put('a', { x: 1 }); await settle(); assert.equal(s.why, '', 'one missed answer is no news');
  s.later.shift()[0](); await settle(); assert.equal(s.why, 'later'); f.error = null; s.later.shift()[0](); await settle(); assert.equal(s.why, ''); assert.deepEqual(f.data.get('a'), { x: 1 });
  for (const code of ['not_granted', 'read_only', 'alone']) { const g = far(); g.error = Object.assign(new Error('x'), { code }); const t = store(g); await t.load(); t.put('a', { x: 1 }); await settle(); assert.equal(t.why, code); assert.deepEqual(t.get('a'), { x: 1 }); assert.equal(t.later.length, 0); assert.match(K.WHY[code], /not kept|stay here only/); }
  // One change that is too large does not hold up the others.
  const g = far(); const t = store(g); await t.load(); g.error = Object.assign(new Error('x'), { code: 'too_large' }); t.put('big', { x: 1 }); t.put('small', { x: 2 }); await settle(); g.error = null; t.later.shift()[0](); await settle(); assert.deepEqual([...g.data.keys()], ['small']); assert.deepEqual(t.get('big'), { x: 1 });
});

test('undo takes back the step and keeps what others did later', async () => {
  const f = far({ a: { x: 0, text: 'old' }, b: { x: 9 } }); const s = store(f); await s.load(); const h = new K.History(s);
  h.make({ a: { x: 5, text: 'mine' } }); await settle(); f.data.set('a', { x: 5, text: 'theirs' }); await s.load(); assert.equal(h.undo(), 1, 'one field stays'); await settle(); assert.deepEqual(s.get('a'), { x: 0, text: 'theirs' });
  h.redo(); assert.deepEqual(s.get('a'), { x: 5, text: 'theirs' });
  h.make({ b: null }); assert.equal(s.get('b'), null); h.undo(); assert.deepEqual(s.get('b'), { x: 9 }); await settle(); assert.deepEqual(f.data.get('b'), { x: 9 });
  h.make({ n: { text: 'new' } }); await settle(); f.data.set('n', { text: 'new', tone: '2' }); await s.load(); assert.equal(h.undo(), 1); assert.deepEqual(s.get('n'), { text: 'new', tone: '2' }, 'a new part that someone worked on stays');
  assert.equal(h.make({ a: { x: 5 } }), false, 'no change, no step'); const seeded = store(far(), [['p', { at: 1 }]]); await seeded.load(); const g = new K.History(seeded); g.make({ p: null }); assert.equal(seeded.get('p'), null); g.undo(); await settle(); assert.deepEqual(seeded.get('p'), { at: 1 });
});

const sheet = (rows, types = rows[0].map(() => '')) => { const at = K.calc({ rows: rows.length, types, raw: (r, c) => rows[r][c] ?? '' }); return (a) => { const m = /^([A-Z]+)(\d+)$/.exec(a); const x = at(Number(m[2]) - 1, K.column(m[1])); return x.err ?? x.v; }; };
const one = (f, ...cells) => sheet([[f, ...cells]])('A1');

test('formulas: order of the signs, functions, text, ranges', () => {
  for (const [f, want] of [['=1+2*3', 7], ['=(1+2)*3', 9], ['=-2^2', 4], ['=2^3^2', 64], ['=10-4-3', 3], ['=50%*8', 4], ['="a"&1&"b"', 'a1b'], ['=1<2', true], ['="a"="A"', true], ['=IF(1>2,"x","y")', 'y'], ['=IF(B1=0,0,1/B1)', 0], ['=ROUND(2.345,2)', 2.35], ['=ROUND(1234,-2)', 1200], ['=sum(1;2;3)', 6], ['=AND(1,0)', false], ['=NOT(FALSE)', true], ['=ABS(-3)', 3], ['=MIN(B1:C1)', 0]]) assert.equal(one(f, '', ''), want, f);
  const s = sheet([['1', '=A1*2', '=SUM(A:A)'], ['2', '=$A$2*2', '=AVERAGE(A1:A3)'], ['x', '=SUM(A1:B2)', '=COUNT(A1:A3)'], ['', '=MAX(B1:B3)', '=B9']]); assert.deepEqual(['B1', 'B2', 'B3', 'B4', 'C1', 'C2', 'C3', 'C4'].map(s), [2, 4, 9, 9, 3, 1.5, 2, null]);
});

test('formulas: a fault names itself, and nothing runs as code', () => {
  for (const [f, want] of [['=1/0', '#DIV/0'], ['=A1', '#CYCLE'], ['=FOO(1)', '#NAME'], ['=foo', '#NAME'], ['=1+', '#ERR'], ['=(1', '#ERR'], ['="x"*2', '#VALUE'], ['=Z1', '#REF'], ['=constructor("x")', '#NAME'], ['=__proto__', '#ERR'], ['=B1:C1', '#VALUE'], [`=${'('.repeat(200)}1${')'.repeat(200)}`, '#ERR'], ['=9^999', '#NUM']]) assert.equal(one(f, '', ''), want, f);
  const s = sheet([['=B1', '=C1', '=A1', '=SUM(A1:C1)']]); assert.deepEqual(['A1', 'B1', 'C1', 'D1'].map(s), ['#CYCLE', '#CYCLE', '#CYCLE', '#CYCLE']);
  const run = Array.from({ length: 1000 }, (_, i) => [i ? `=A${i}+1` : '1']); assert.equal(sheet(run)('A1000'), 1000, 'a running total over the whole sheet'); const up = Array.from({ length: 1000 }, (_, i) => [i < 999 ? `=A${i + 2}+1` : '1']); assert.ok([1000, '#ERR'].includes(sheet(up)('A1')), 'a chain from below ends, whatever its length');
});

test('cells: numbers as people write them, types, totals', () => {
  for (const [t, want] of [['1,200.50', 1200.5], ['1.200,50', 1200.5], ['1,5', 1.5], ['12%', 0.12], ['€ 30', 30], ['-4', -4], ['12 apples', null], ['', null], ['1,2,3', null]]) assert.equal(K.numberOf(t), want, t);
  assert.deepEqual(K.valueOf('12', 'percent'), { v: 0.12 }); assert.deepEqual(K.valueOf('soon', 'date'), { v: 'soon', bad: true }); assert.equal(K.dayOf('2026-02-30'), null); assert.equal(sheet([['2026-03-09', '2026-03-01', '=A1-B1']], ['date', 'date', ''])('C1'), 8);
  assert.equal(K.shown({ v: 1234.5 }, { type: 'money', unit: 'EUR' }), '€1,234.50'); assert.equal(K.shown({ v: 0.125 }, { type: 'percent' }), '12.5%'); assert.equal(K.shown({ v: 20521 }, { type: 'date' }), 'Mar 9, 2026'); assert.equal(K.shown({ v: 8 }, { type: 'number', unit: 'min' }), '8 min');
  const cells = [{ v: 1 }, { v: 'x' }, { v: 3 }, { v: null }]; assert.deepEqual(['sum', 'average', 'min', 'max', 'count'].map((k) => K.total(k, cells).v), [4, 2, 1, 3, 3]); assert.equal(K.total('sum', [{ v: null, err: '#REF' }]).err, '#REF');
});

test('copied formulas point as far away as before, and tables come in with their quotes', () => {
  assert.equal(K.shift('=A1+$B$2+C$3+SUM(A1:B2)+"A1"', 1, 1), '=B2+$B$2+D$3+SUM(B2:C3)+"A1"'); assert.equal(K.shift('=A1', -1, 0), '=#REF'); assert.equal(K.shift('A1', 1, 1), 'A1'); assert.equal(K.shift('=SUM(B:B)', 3, 1), '=SUM(C:C)');
  const rows = [['a', 'line 1\nline 2'], ['say "hi"', ''], ['', 'x']]; assert.deepEqual(K.parseTsv(K.toTsv(rows)), rows); assert.deepEqual(K.parseTsv('1\t2\r\n3\t4\r\n'), [['1', '2'], ['3', '4']]); assert.deepEqual(['A', 'Z', 'AA', 'AZ'].map(K.column), [0, 25, 26, 51]); assert.equal(K.letter(51), 'AZ');
});

test('a board finds places for parts that have none', () => {
  const box = (more = {}) => ({ type: 'box', ...more }); const at = K.placeSeeds([['a', box()], ['b', box()], ['c', box()], ['n', { type: 'note' }], ['1', { type: 'arrow', from: 'a', to: 'b' }], ['2', { type: 'arrow', from: 'b', to: 'c' }]]);
  assert.ok(at.a.x < at.b.x && at.b.x < at.c.x); assert.ok(at.n.y > at.a.y); assert.deepEqual(K.placeSeeds([['a', box({ x: 1, y: 2 })]]), {});
  const ring = K.placeSeeds([['a', box()], ['b', box()], ['1', { type: 'arrow', from: 'a', to: 'b' }], ['2', { type: 'arrow', from: 'b', to: 'a' }]]); assert.ok(Object.values(ring).every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
  const many = Object.values(K.placeSeeds(Array.from({ length: 9 }, (_, i) => [`n${i}`, { type: 'note' }]))); assert.equal(new Set(many.map((p) => `${p.x},${p.y}`)).size, 9);
});

test('a drawn line loses points and keeps its shape', () => {
  const line = Array.from({ length: 200 }, (_, i) => [i, i < 100 ? 0 : i - 100]); const t = K.thin(line, 1); assert.ok(t.length <= 4); assert.deepEqual(t[0], [0, 0]); assert.deepEqual(t.at(-1), [199, 99]); assert.deepEqual(K.toPoints(K.fromPoints([[1.234, 5], [-2, 0]])), [[1.2, 5], [-2, 0]]); assert.deepEqual(K.toPoints('1,2 x,3 4'), [[1, 2]]); assert.equal(K.inkPath([]), '');
  const e = K.edge({ x: 0, y: 0, w: 100, h: 50 }, { x: 500, y: 25 }, 0); assert.deepEqual(e, { x: 100, y: 25 }); assert.equal(K.meets({ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }, [{ x: 40, y: -5, w: 10, h: 10 }]), true); assert.equal(K.meets({ x: 0, y: 0 }, { x: 50, y: -200 }, { x: 100, y: 0 }, [{ x: 40, y: -5, w: 10, h: 10 }]), false);
});

test('a live view: fields, tests, order, and text that stays text', () => {
  const row = { slug: 'a', n: 3, done: false, deep: { x: 'y' }, after: ['b', 'c'], html: '<b>{{slug}}</b>' }; assert.equal(K.fill('{{slug}} {{ deep.x }} {{after}} {{gone}} {{constructor}} {{html}}', row), 'a y b, c   <b>{{slug}}</b>'); assert.equal(K.fill('{{after|count}} {{n|number}} {{at|ago}}', { ...row, at: new Date(Date.now() - 3 * 3600e3).toISOString() }), '2 3 3 h ago');
  for (const [c, want] of [['slug=a', true], ['slug=b|a', true], ['slug!=a', false], ['n>2', true], ['n<=2', false], ['!done', true], ['after', true], ['deep.x=y', true]]) assert.equal(K.test(row, c), want, c);
  const rows = [{ s: 'open', n: 2 }, { s: 'done', n: 10 }, { s: 'open', n: 1 }]; assert.deepEqual(K.rowsOf(rows, { where: 's=open', sort: 'n' }).map((r) => r.n), [1, 2]); assert.deepEqual(K.rowsOf({ list: rows }, { each: 'list', sort: '-n', limit: 1 }).map((r) => r.n), [10]); assert.deepEqual(K.rowsOf(null), []);
});

test('an answer is one readable sentence', () => {
  assert.equal(K.sentence('choice', 'Storage', 'Postgres'), 'Storage: Postgres'); assert.equal(K.sentence('many', 'In', ['A', 'B', 'C']), 'In: A, B and C'); assert.equal(K.sentence('many', 'In', []), 'In: none of these'); assert.equal(K.sentence('rank', 'Order', ['A', 'B']), 'Order: 1. A, 2. B'); assert.equal(K.sentence('scale', 'Sure', { value: 4, max: 5, word: '' }), 'Sure: 4 of 5');
  assert.equal(K.sentence('review', 'Screens', [{ name: 'Home', verdict: 'keep' }, { name: 'Pay', verdict: 'keep' }, { name: 'Map', verdict: 'change', note: 'too small' }, { name: 'Intro', verdict: 'drop' }]), 'Screens: keep Home and Pay; change Map (too small); drop Intro.');
});

test('the files of the kit keep the rules of a page', () => {
  const kit = readFileSync(new URL('kit.js', ROOM), 'utf8'); const deck = readFileSync(new URL('deck.js', ROOM), 'utf8'); const css = readFileSync(new URL('kit.css', ROOM), 'utf8');
  for (const [name, text] of [['kit.js', kit], ['deck.js', deck]]) assert.doesNotMatch(text, /innerHTML|outerHTML|insertAdjacentHTML|\beval\(|new Function|localStorage|sessionStorage|document\.cookie|fetch\(|XMLHttpRequest|(?:^|\s)import[\s(]|postMessage\(/m, name);
  // The only fixed colours are shadows and the shade behind a dialog.
  assert.deepEqual((css.match(/#[0-9a-f]{3,8}\b/gi) ?? []), []); assert.doesNotMatch(css, /rgb\((?!0 0 0 \/)/); assert.match(css, /pointer: coarse[\s\S]*44px/); assert.match(css, /prefers-reduced-motion: reduce/);
});

test('each kind has a short guide and a starter that uses only what exists', () => {
  const dir = new URL('kinds/', ROOM); const names = readdirSync(dir); const kinds = ['page', 'dashboard', 'deck', 'diagram', 'chart', 'diff', 'board', 'checklist', 'sheet', 'tool', 'film']; const tags = new Set(['wf-check', 'wf-lanes', 'wf-board', 'wf-sheet', 'wf-ask', 'wf-tune', 'wf-live']);
  for (const k of kinds) {
    assert.ok(names.includes(`${k}.md`) && names.includes(`${k}.html`), k); const guide = readFileSync(new URL(`${k}.md`, dir), 'utf8'); const start = readFileSync(new URL(`${k}.html`, dir), 'utf8'); assert.ok(Buffer.byteLength(guide) <= 4096, `${k}.md has ${Buffer.byteLength(guide)} bytes`);
    for (const m of `${guide}\n${start}`.matchAll(/<(wf-[a-z]+)/g)) assert.ok(tags.has(m[1]), `${k}: ${m[1]}`); assert.match(start, /<title>[^<]+<\/title>/, k); assert.doesNotMatch(start, /https?:\/\/|<form\b/, k);
    const keys = [...start.matchAll(/\bdata-key="([^"]+)"/g)].map((m) => m[1]); assert.equal(new Set(keys).size, keys.length, `${k}: a data-key stands twice`);
    for (const m of start.matchAll(/<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => JSON.parse(m[1]), k);
  }
});
