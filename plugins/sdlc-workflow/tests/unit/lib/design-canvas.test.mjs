// The rules of the design canvas that need no browser: how a comment names its target, where a
// pin goes, how a dragged place is stored, what a draft keeps, what changed between two states,
// and which screens wait for the person. The canvas script holds them in `WF_CANVAS_LOGIC`; its
// second part returns at once where there is no document.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const pluginRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const source = readFileSync(join(pluginRoot, 'skills', 'wf', 'canvas', 'canvas.js'), 'utf8');
// The rules use one global of a browser that Node has too.
const context = vm.createContext({ URLSearchParams });
vm.runInContext(source, context);
const L = context.WF_CANVAS_LOGIC;
/** A value of the script's own realm as a plain value of this one. */
const plain = (v) => JSON.parse(JSON.stringify(v));

test('the canvas script loads with no document and gives its rules', () => {
  assert.equal(typeof L.targetName, 'function');
  assert.equal(typeof L.diffStates, 'function');
});

test('a comment names its target by what the element is and says', () => {
  assert.equal(L.targetName({ tag: 'BUTTON', text: 'Chrome' }), 'the button "Chrome"');
  assert.equal(L.targetName({ tag: 'A', text: '  Open   the run page ' }), 'the link "Open the run page"');
  assert.equal(L.targetName({ tag: 'DIV', role: 'tab', text: 'Runs' }), 'the tab "Runs"');
  assert.equal(L.targetName({ tag: 'INPUT', type: 'checkbox', name: 'Wi-Fi only' }), 'the checkbox "Wi-Fi only"');
  assert.equal(L.targetName({ tag: 'INPUT', name: 'Search or type URL' }), 'the field "Search or type URL"');
  assert.equal(L.targetName({ tag: 'IMG', name: '' }), 'the image');
  assert.equal(L.targetName({ tag: 'SPAN', text: 'Chrome' }), 'the text "Chrome"');
  assert.equal(L.targetName({ tag: 'DIV', text: 'Custom Tab provider Chrome', block: true }), 'the block "Custom Tab provider Chrome"');
});

test('the accessible name wins over the text, a long text is cut, and nothing known gives the fallback', () => {
  assert.equal(L.targetName({ tag: 'BUTTON', name: 'Close', text: '×' }), 'the button "Close"');
  const long = L.targetName({ tag: 'P', text: 'x'.repeat(80) });
  assert.ok(long.length < 60 && long.endsWith('…"'), long);
  assert.equal(L.targetName(null), 'an element of the screen');
  assert.equal(L.targetName({ tag: 'DIV', text: '   ' }), 'an element of the screen');
});

test('a thread says its state, its viewport and its target, never a CSS path', () => {
  assert.equal(L.whereText({ state: 'empty', viewport: 'phone', selector: 'div > p:nth-of-type(2)' }, 'the button "Chrome"'), 'Empty state, Phone viewport, on the button "Chrome"');
  assert.equal(L.whereText({ selector: 'div > div' }, null), 'Default state, on an element of the screen');
  assert.equal(L.whereText({ state: 'default', x: null, y: null, selector: null }, null), 'Default state, on the whole screen');
  assert.equal(L.whereText({ state: 'default', x: 0.5, y: 0.2, selector: null }, null), 'Default state, at a point of the screen');
});

test('a thread names its target from the live element, else from the name the comment kept, else the fallback', () => {
  const anchor = { selector: 'div > button', label: 'the button "Chrome"' };
  assert.equal(L.threadTarget({ tag: 'BUTTON', text: 'Firefox' }, anchor), 'the button "Firefox"', 'the page as it is now wins');
  assert.equal(L.threadTarget(null, anchor), 'the button "Chrome"', 'the element is gone: the kept name');
  assert.equal(L.threadTarget(null, { selector: 'div' }), 'an element of the screen');
  assert.equal(L.threadTarget(null, { selector: 'div', label: null }), 'an element of the screen');
  assert.equal(L.threadTarget(null, null), 'an element of the screen');
});

test('the name sent with an anchor is one clean line of at most 80 characters, or null', () => {
  assert.equal(L.anchorLabel('the button "Chrome"'), 'the button "Chrome"');
  assert.equal(L.anchorLabel('the text "a\nb\tc"'), 'the text "a b c"');
  assert.equal(L.anchorLabel('x'.repeat(200)).length, 80);
  assert.equal(L.anchorLabel(''), null);
  assert.equal(L.anchorLabel(undefined), null);
  assert.match(source, /label: p\.selector \? L\.anchorLabel\(p\.label\) : null/, 'the canvas sends the name with a new comment');
});

test('a pin sits on its element in every viewport, at the stored point only where that point is still on it', () => {
  const size = { width: 400, height: 800 };
  const rect = { left: 100, top: 200, width: 100, height: 40 };
  // The comment was made in this viewport, and the point is on the element: the exact point.
  assert.deepEqual(plain(L.pinPlace({ x: 0.3, y: 0.26, viewport: 'phone', selector: 'p' }, 'phone', size, rect)), { x: 120, y: 208 });
  // Another viewport: the element places the pin, the stored point does not.
  assert.deepEqual(plain(L.pinPlace({ x: 0.3, y: 0.26, viewport: 'desktop', selector: 'p' }, 'phone', size, rect)), { x: 112, y: 212 });
  // The element moved away from the stored point: the element wins.
  assert.deepEqual(plain(L.pinPlace({ x: 0.9, y: 0.9, viewport: 'phone', selector: 'p' }, 'phone', size, rect)), { x: 112, y: 212 });
});

test('a pin with no element falls back to the stored point in its own viewport, and hides in another', () => {
  const size = { width: 400, height: 800 };
  assert.deepEqual(plain(L.pinPlace({ x: 0.5, y: 0.25, viewport: 'phone', selector: 'p' }, 'phone', size, null)), { x: 200, y: 200 });
  assert.equal(L.pinPlace({ x: 0.5, y: 0.25, viewport: 'desktop', selector: 'p' }, 'phone', size, null), null);
  assert.deepEqual(plain(L.pinPlace({ x: 0.5, y: 0.25, viewport: null }, 'phone', size, null)), { x: 200, y: 200 });
  assert.equal(L.pinPlace({ x: null, y: null, viewport: 'phone' }, 'phone', size, null), null, 'a comment on the whole screen has no pin');
});

test('a dragged place is stored in rows, so it fits the taller cards of another viewport', () => {
  const desktop = L.REF_PITCH;
  const phone = 745;
  const at = { x: 364, y: L.LABEL_H + 2.5 * desktop };
  const stored = L.toStored(at, desktop);
  assert.deepEqual(plain(stored), { x: 364, y: Math.round(at.y) }, 'at the reference viewport the stored place is the place');
  const onPhone = L.fromStored(stored, phone);
  assert.equal(onPhone.x, 364);
  assert.equal(onPhone.y, Math.round(L.LABEL_H + 2.5 * phone), 'row 2.5 stays row 2.5');
  assert.deepEqual(plain(L.toStored(onPhone, phone)), plain(stored), 'a place read and stored again does not drift');
});

test('a press that moves under 4 px is a click, and the reset deletes every dragged place', () => {
  assert.equal(L.isDrag(2, 2), false);
  assert.equal(L.isDrag(0, 3.9), false);
  assert.equal(L.isDrag(4, 0), true);
  assert.equal(L.isDrag(-3, -3), true);
  assert.deepEqual(plain(L.resetBody([{ key: 'a', position: { x: 1, y: 2 } }, { key: 'b', position: null }, { key: 'c', position: { x: 0, y: 0 } }])), { positions: { a: null, c: null } });
});

test('a long group takes more columns', () => {
  assert.equal(L.columnsFor(1, 6), 1);
  assert.equal(L.columnsFor(6, 6), 1);
  assert.equal(L.columnsFor(7, 6), 2);
  assert.equal(L.columnsFor(76, 6), 13);
});

test('a draft stays through a new store of the same storage, and an empty text clears it', () => {
  const held = new Map();
  const storage = { getItem: (k) => held.get(k) ?? null, setItem: (k, v) => held.set(k, v) };
  const a = L.createDrafts(storage, 'drafts:shop');
  assert.equal(a.get('pay|new'), '');
  assert.equal(a.any(), false);
  a.set('pay|new', 'The total is hard to read');
  a.set('pay|t1', 'Agreed');
  assert.equal(a.any(), true);
  // A reload of the canvas makes a new store over the same storage.
  const b = L.createDrafts(storage, 'drafts:shop');
  assert.equal(b.get('pay|new'), 'The total is hard to read');
  assert.deepEqual(plain(b.keys()).sort(), ['pay|new', 'pay|t1']);
  b.clear('pay|new');
  b.set('pay|t1', '');
  assert.equal(L.createDrafts(storage, 'drafts:shop').any(), false);
});

test('the drafts work with no storage, with a storage that throws, and with a broken value', () => {
  const none = L.createDrafts(null);
  none.set('a', 'text');
  assert.equal(none.get('a'), 'text');
  const throwing = L.createDrafts({ getItem() { throw new Error('private'); }, setItem() { throw new Error('full'); } });
  throwing.set('a', 'text');
  assert.equal(throwing.get('a'), 'text');
  assert.equal(L.createDrafts({ getItem: () => '[1,2', setItem() {} }).any(), false);
  assert.equal(L.createDrafts({ getItem: () => '"text"', setItem() {} }).get('a'), '');
  assert.equal(L.createDrafts(null).any(), false);
  const blank = L.createDrafts(null);
  blank.set('a', '   ');
  assert.equal(blank.any(), false, 'white space is no draft');
});

test('two changes that wait name every page and part of both', () => {
  const one = { all: false, pages: ['a'], parts: ['explore/x.html'] };
  assert.deepEqual(plain(L.mergeChange(null, one)), one);
  assert.deepEqual(plain(L.mergeChange(one, { all: false, pages: ['b', 'a'], parts: [] })), { all: false, assets: false, catchUp: false, pages: ['a', 'b'], parts: ['explore/x.html'] });
  assert.equal(L.mergeChange(one, { all: true, assets: true, pages: [], parts: [] }).assets, true);
  assert.equal(L.mergeChange(one, { all: true, pages: [], parts: [] }).all, true);
  assert.equal(L.mergeChange({ catchUp: true, pages: [], parts: [] }, one).catchUp, true);
});

test('a canvas that was away reloads only the screens whose page differs', () => {
  const old = { tokens: [{ name: '--ink', value: '#111' }], explore: [], components: [], references: [], screens: [{ key: 'a', fingerprint: '1' }, { key: 'b', fingerprint: '2' }, { key: 'gone', fingerprint: '3' }] };
  const next = { ...old, screens: [{ key: 'a', fingerprint: '1' }, { key: 'b', fingerprint: '9' }, { key: 'new', fingerprint: '4' }] };
  assert.deepEqual(plain(L.diffStates(old, next)), { pages: ['b', 'new'], removed: ['gone'], all: false, lanes: false });
  assert.deepEqual(plain(L.diffStates(old, old)), { pages: [], removed: [], all: false, lanes: false });
});

test('a changed token sheet touches every screen, and a changed component touches the lanes', () => {
  const old = { tokens: [{ name: '--ink', value: '#111' }], explore: [], components: [{ key: 'fab' }], references: [], screens: [{ key: 'a', fingerprint: '1' }] };
  assert.equal(L.diffStates(old, { ...old, tokens: [{ name: '--ink', value: '#222' }] }).all, true);
  const lanes = L.diffStates(old, { ...old, components: [{ key: 'fab' }, { key: 'row' }] });
  assert.equal(lanes.lanes, true);
  assert.equal(lanes.all, false);
  assert.deepEqual(plain(L.diffStates(null, old).pages), ['a'], 'with no state before, every screen is new');
});

test('a new fingerprint of the sheets touches every screen, on a reconnect and on a change', () => {
  const old = { tokens: [], explore: [], components: [], references: [], sheets: { fingerprint: 'aaaaaaaaaaaaaaaa' }, screens: [{ key: 'a', fingerprint: '1' }] };
  assert.equal(L.diffStates(old, { ...old, sheets: { fingerprint: 'bbbbbbbbbbbbbbbb' } }).all, true);
  assert.equal(L.diffStates(old, { ...old, sheets: { fingerprint: 'aaaaaaaaaaaaaaaa' } }).all, false);
  assert.equal(L.diffStates({ ...old, sheets: undefined }, { ...old, sheets: undefined }).all, false, 'a state with no sheets field changes nothing');
  assert.match(source, /const sheetsNew = Boolean\(before && \(before\.sheets\?\.fingerprint \?\? null\) !== \(data\.sheets\?\.fingerprint \?\? null\)\);/, 'a change event checks the sheets too');
  assert.match(source, /const n = all \|\| sheets \? 'every screen' :/);
});

test('the event stream opens again with a longer wait each time, at most a minute', () => {
  assert.equal(L.reopenDelay(0), 5000);
  assert.equal(L.reopenDelay(1), 10000);
  assert.equal(L.reopenDelay(2), 20000);
  assert.equal(L.reopenDelay(9), 60000);
  assert.equal(L.reopenDelay(1000), 60000);
});

test('the canvas compares the ETag whole, shows the reason and the fix of a refused write, and sets no referrer policy', () => {
  assert.match(source, /got\.etag === stateEtag/);
  assert.doesNotMatch(source, /etag\.(split|slice|match|replace)|referrerPolicy/);
  assert.match(source, /e\.fix = typeof j\.fix\?\.do === 'string' \? j\.fix\.do : null;/);
  assert.match(source, /const lost = data\.recordsCommit\?\.failed/);
});

test('a screen waits for a decision with a draft round or with no approval', () => {
  assert.equal(L.needsDecision({ approvals: [] }, null), true);
  assert.equal(L.needsDecision({}, null), true);
  assert.equal(L.needsDecision({ approvals: [{ commit: 'a' }] }, null), false);
  assert.equal(L.needsDecision({ approvals: [{ commit: 'a' }] }, { id: 'v2-r1' }), true);
  assert.equal(L.needsDecision({ approvals: [], exists: false }, null), false, 'a screen with no file has nothing to decide');
});

test('one wording for a count of failing checks', () => {
  assert.equal(L.failText(1), '1 check fails');
  assert.equal(L.failText(2), '2 checks fail');
});

test('the screen view fits its panes to the room, never above 100 %', () => {
  assert.equal(L.fitScale({ availW: 2000, availH: 2000, widths: [375], height: 812 }), 1);
  assert.equal(L.fitScale({ availW: 640, availH: 2000, widths: [1280], height: 800 }), 0.5);
  assert.equal(L.fitScale({ availW: 2000, availH: 400, widths: [1280], height: 800 }), 0.5, 'the height of the room bounds the fit too');
  assert.equal(L.fitScale({ availW: 1024, widths: [500, 500], height: 800, gap: 24 }), 1);
  assert.equal(L.fitScale({ availW: 524, widths: [500, 500], height: 800, gap: 24 }), 0.5);
  assert.ok(L.fitScale({ availW: -50, widths: [1280], height: 800 }) > 0, 'a room of no width still gives a scale');
});

test('the address of an open screen reads back, so Back closes the view and a link opens one screen', () => {
  const hash = L.hashOf({ key: 'home-search', viewport: 'phone', state: 'empty' });
  assert.equal(hash, '#screen=home-search&viewport=phone&state=empty');
  assert.deepEqual(plain(L.parseHash(hash)), { key: 'home-search', viewport: 'phone', state: 'empty' });
  assert.deepEqual(plain(L.parseHash('#screen=pay')), { key: 'pay', viewport: null, state: null });
  assert.equal(L.parseHash(''), null);
  assert.equal(L.parseHash('#other=1'), null);
});

test('a viewport of another form gives the default size, not an error', () => {
  assert.deepEqual(plain(L.parseSize('375x812')), { width: 375, height: 812 });
  assert.deepEqual(plain(L.parseSize('390×844')), { width: 390, height: 844 });
  assert.deepEqual(plain(L.parseSize('wide')), { width: 1280, height: 800 });
  assert.deepEqual(plain(L.parseSize(undefined)), { width: 1280, height: 800 });
  assert.deepEqual(plain(L.parseSize('0x0')), { width: 1280, height: 800 });
});

// The parts of the canvas that only a browser runs: these lines guard what a draw must not lose.
test('the canvas sends the write token, retries a refused write once, and never reloads over a draft', () => {
  assert.match(source, /'x-wf-canvas': token/);
  assert.match(source, /if \(r\.status === 403\) \{ await refreshToken\(\); r = await go\(\); \}/);
  assert.match(source, /if \(hello\.writeToken \|\| hello\.token\) token = hello\.writeToken \|\| hello\.token;/);
  assert.match(source, /if \(drafts\.any\(\) \|\| ui\.dragging\) notice\('restart'/);
  assert.doesNotMatch(source, /window\.prompt|innerHTML/);
});

test('the canvas holds no message listener: the pages share its origin and it reads them directly', () => {
  assert.doesNotMatch(source, /postMessage|addEventListener\(\s*['"]message['"]/);
});

test('the Tokens lane groups the tokens by kind in a fixed order, and a legacy sheet gets its kind from the name', () => {
  const groups = plain(L.tokenGroups([
    { name: '--space-2', kind: 'space' }, { name: '--accent', kind: 'color' }, { name: '--ink', kind: 'color' },
    { name: '--font-body', kind: 'font' }, { name: '--odd', kind: 'mystery' }, { name: '--radius-md' }, { name: '--plain' },
  ]));
  assert.deepEqual(groups.map((g) => [g.kind, g.tokens.map((t) => t.name)]), [
    ['color', ['--accent', '--ink']], ['font', ['--font-body']], ['space', ['--space-2']], ['radius', ['--radius-md']], ['other', ['--odd', '--plain']],
  ]);
  assert.deepEqual(plain(L.TOKEN_KIND_ORDER), ['color', 'font', 'type', 'weight', 'leading', 'space', 'size', 'radius', 'shadow', 'motion', 'layer', 'other']);
  assert.deepEqual(plain(L.tokenGroups([])), []);
});

test('a colour shows its value in each theme of the model, in the order of the themes', () => {
  const themes = [{ name: 'light' }, { name: 'dark' }];
  assert.deepEqual(plain(L.themeValues({ value: '#fff', values: { dark: '#000', light: '#fff' } }, themes)), [{ theme: 'light', value: '#fff' }, { theme: 'dark', value: '#000' }]);
  assert.deepEqual(plain(L.themeValues({ value: '#fff', values: {} }, themes)), [{ theme: null, value: '#fff' }]);
});

test('a component is marked by what its spec lacks', () => {
  assert.equal(L.specMark({ problems: [] }), null);
  assert.equal(L.specMark({}), null);
  assert.equal(L.specMark({ problems: [{ cause: 'no-spec' }] }), 'No spec');
  assert.equal(L.specMark({ problems: [{ cause: 'variant:tone=ghost' }, { cause: 'theme:dark' }] }), '2 gaps');
});

// ---- the shell and the board

test('a card shows one status: the most urgent thing of its screen', () => {
  const all = { failing: 4, comments: 2, fresh: 'changed', draft: true, approved: true };
  assert.deepEqual(plain(L.statusOf(all)), { kind: 'failing', text: '4 failing' });
  assert.deepEqual(plain(L.statusOf({ ...all, failing: 0 })), { kind: 'comments', text: '2 comments' });
  assert.deepEqual(plain(L.statusOf({ comments: 1, approved: true })), { kind: 'comments', text: '1 comment' });
  assert.deepEqual(plain(L.statusOf({ ...all, failing: 0, comments: 0 })), { kind: 'changed', text: 'Changed' });
  assert.deepEqual(plain(L.statusOf({ fresh: 'new' })), { kind: 'changed', text: 'New' });
  assert.deepEqual(plain(L.statusOf({ draft: true, approved: true })), { kind: 'draft', text: 'Draft' });
  assert.deepEqual(plain(L.statusOf({ approved: false })), { kind: 'draft', text: 'Not approved' });
  assert.deepEqual(plain(L.statusOf({ approved: true })), { kind: 'approved', text: 'Approved' });
  // A screen with no file says so before anything else.
  assert.deepEqual(plain(L.statusOf({ ...all, exists: false })), { kind: 'failing', text: 'No file' });
  assert.deepEqual(plain(L.statusOf(null)), { kind: 'draft', text: 'Not approved' });
});

test('the review queue holds the screens that changed, fail a check or have an open comment, in the order given', () => {
  const rows = [
    { key: 'a', approved: true },
    { key: 'b', fresh: 'changed' },
    { key: 'c', failing: 2 },
    { key: 'd', waiting: true },
    { key: 'e', comments: 1 },
    { key: 'f', fresh: 'new', failing: 1, comments: 3 },
    { key: 'gone', exists: false, failing: 1 },
  ];
  assert.deepEqual(plain(L.reviewQueue(rows)), ['b', 'c', 'e', 'f']);
  assert.deepEqual(plain(L.reviewQueue([])), []);
  assert.deepEqual(plain(L.reviewQueue(null)), []);
  // A missing approval alone is a decision, not a look.
  assert.equal(L.waitsForLook({ waiting: true, draft: true }), false);
  assert.equal(L.waitReasons({ fresh: 'new', failing: 1, comments: 3 }), 'New · 1 check fails · 3 open comments');
  assert.equal(L.waitReasons({ fresh: 'changed' }), 'Changed');
});

test('each filter chip counts its screens', () => {
  const rows = [
    { key: 'a', fresh: 'changed', failing: 2, waiting: true },
    { key: 'b', comments: 1 },
    { key: 'c', fresh: 'new', comments: 2, waiting: true },
    { key: 'd' },
  ];
  assert.deepEqual(plain(L.filterCounts(rows)), { all: 4, fresh: 2, failing: 1, open: 2, waiting: 2 });
  assert.deepEqual(plain(L.filterCounts([])), { all: 0, fresh: 0, failing: 0, open: 0, waiting: 0 });
});

test('the time of the last check reads in words, and a screen names its step of the flow', () => {
  const now = Date.parse('2026-01-02T12:00:00Z');
  assert.equal(L.agoText('2026-01-02T11:59:40Z', now), 'just now');
  assert.equal(L.agoText('2026-01-02T11:56:00Z', now), '4 min ago');
  assert.equal(L.agoText('2026-01-02T09:00:00Z', now), '3 h ago');
  assert.equal(L.agoText('2025-12-31T12:00:00Z', now), '2 d ago');
  assert.equal(L.agoText('2026-01-02T13:00:00Z', now), 'just now', 'a clock that is ahead');
  assert.equal(L.agoText('not a time', now), '');
  assert.equal(L.agoText(null, now), '');
  assert.equal(L.stepText(0, 5), 'entry');
  assert.equal(L.stepText(1, 5), '2 of 5');
  assert.equal(L.stepText(0, 1), '');
  assert.equal(L.stepText(-1, 5), '');
});

test('a name above a screen keeps its size while the board zooms, and never leaves its place', () => {
  assert.equal(L.nameScale(1) * 1, 1);
  assert.ok(Math.abs(L.nameScale(0.42) * 0.42 - 1) < 0.01, 'at 42 % a name reads at the size it has at 100 %');
  assert.equal(L.nameScale(0.15), 2.4);
  // One line of 14 px has 19 px and 5 px under it. The place above a frame is 64 px, and the gap between two rows is 32 px.
  assert.ok((19 + 5) * 2.4 <= 64);
  assert.ok((19 + 16 + 5) * L.nameScale(L.LINE_ZOOM) <= 64 + 32, 'two lines stay under the row above');
  // The scale is in the rules of one sheet, written only when the zoom changes; the board takes no property that the mounted pages inherit.
  const place = source.slice(source.indexOf('function placeNow()'), source.indexOf('const clampZoom'));
  assert.match(place, /if \(ui\.zoom === namesAt\) return;\n\s*sizeNames\(ui\.zoom\);/);
  assert.doesNotMatch(place, /setProperty/);
  assert.match(source, /const mid = CAPTION_H \+ M\.frameH \/ 2;/, 'a line meets the middle of the frame, under the name');
});

test('a link that most screens have is shared, and the flow view does not draw it', () => {
  const s = (key, ...links) => ({ key, links });
  const tabs = [s('home', 'a', 'log'), s('a', 'home', 'b', 'log'), s('b', 'home', 'log', 'log'), s('c', 'home', 'log', 'gone'), s('log', 'home')];
  assert.deepEqual([...L.sharedTargets(tabs)].sort(), ['home', 'log']);
  assert.deepEqual([...L.sharedTargets([s('a', 'b'), s('b', 'c'), s('c')])], [], 'a short flow keeps its lines');
  assert.deepEqual([...L.sharedTargets([s('a', 'a'), s('b'), s('c'), s('d')])], [], 'a link to itself counts for nothing');
});

test('the address names a view of the navigation, and nothing else', () => {
  assert.equal(L.parseView('#view=review'), 'review');
  assert.equal(L.parseView('#view=sketches'), 'sketches');
  assert.equal(L.parseView('view=library'), 'library');
  assert.equal(L.parseView('#view=other'), null);
  assert.equal(L.parseView('#screen=pay'), null);
  assert.equal(L.parseView(''), null);
});

test('the page has the navigation of a wide and of a narrow window, the chips, and no floating strip', () => {
  const dir = join(pluginRoot, 'skills', 'wf', 'canvas');
  const page = readFileSync(join(dir, 'index.html'), 'utf8');
  const shell = readFileSync(join(dir, 'canvas-shell.css'), 'utf8');
  assert.match(page, /<link rel="stylesheet" href="\/canvas\/canvas-shell\.css">/);
  assert.ok(page.indexOf('/canvas/canvas.css') < page.indexOf('/canvas/canvas-shell.css'), 'the shell sheet loads after the base sheet');
  // The four views are real links in both navigations, and one of each is the current one.
  for (const nav of ['<nav id="side"', '<nav id="tabs"']) {
    const at = page.indexOf(nav);
    assert.ok(at > 0, nav);
    const part = page.slice(at, page.indexOf('</nav>', at));
    for (const view of ['screens', 'library', 'tokens', 'review']) assert.match(part, new RegExp(`<a href="#view=${view}" data-view="${view}"`), `${nav} ${view}`);
    assert.equal((part.match(/aria-current="page"/g) ?? []).length, 1);
  }
  assert.match(page, /<a href="#view=sketches" data-view="sketches">/);
  assert.match(page, /<a href="#view=references" data-view="references">/);
  for (const chip of ['', 'fresh', 'failing', 'open', 'waiting']) assert.match(page, new RegExp(`data-chip="${chip}"`));
  for (const view of ['grid', 'flow', 'slice']) assert.match(page, new RegExp(`<button type="button" data-view="${view}"`));
  for (const id of ['stage', 'library', 'review', 'before']) assert.match(page, new RegExp(`<(?:main|section) id="${id}"[^>]* aria-label="`), `${id} is a landmark`);
  assert.doesNotMatch(page, /class="dock"|id="health"|id="filters"/);
  // The canvas loads nothing from another server.
  assert.doesNotMatch(page + shell, /https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
});

test('one list holds the commands: the keys, the search and the shortcut sheet read it', () => {
  const key = (k, more = {}) => L.keyName({ key: k, ...more });
  assert.equal(key('n'), 'N');
  assert.equal(key('N', { shiftKey: true }), 'Shift N');
  assert.equal(key('N'), 'N', 'Caps Lock is no Shift');
  assert.equal(key('!', { shiftKey: true, code: 'Digit1' }), 'Shift 1', 'the place of the key counts, not the sign that the keyboard gives it');
  assert.equal(key('"', { shiftKey: true, code: 'Digit2' }), 'Shift 2');
  assert.equal(key('k', { metaKey: true }), 'Ctrl K');
  assert.equal(key('='), '+');
  assert.equal(key('+', { shiftKey: true, code: 'Equal' }), '+');
  assert.equal(key('?', { shiftKey: true, code: 'Slash' }), '?');
  assert.equal(key('n', { altKey: true }), '');
  assert.equal(key('+', { ctrlKey: true }), 'Ctrl +', 'the zoom of the browser stays with the browser');
  const list = source.slice(source.indexOf('const COMMANDS = ['), source.indexOf('const canRun = (c)'));
  const keys = [...list.matchAll(/keys: \[([^\]]*(?:'\]')?)\]/g)].flatMap((m) => [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]));
  assert.equal(new Set(keys).size, keys.length, 'no key has two commands');
  for (const k of ['Ctrl K', '?', '/', 'N', 'Shift N', 'Shift 1', 'Shift 2', '+', '-', '0', 'Ctrl .']) assert.ok(keys.includes(k), k);
  const items = [{ name: 'Zoom in' }, { name: 'Today at the cove', words: 'today' }, { name: 'In the water', words: 'swim' }];
  assert.deepEqual(plain(L.findItems(items, 'in')).map((x) => x.name), ['In the water', 'Zoom in']);
  assert.deepEqual(plain(L.findItems(items, 'water swim')).map((x) => x.name), ['In the water']);
  assert.equal(L.findItems(items, '').length, 3);
});

test('the full size takes the viewport nearest to the window, and the history walks its trail', () => {
  const views = { phone: '390x844', tablet: '820x1180', desktop: '1440x900' };
  for (const [width, name] of [[360, 'phone'], [430, 'phone'], [673, 'tablet'], [1024, 'tablet'], [1280, 'desktop'], [2560, 'desktop']]) assert.equal(L.nearestViewport(views, width), name, String(width));
  assert.equal(L.nearestViewport({}, 400), null);
  assert.match(source, /history\.pushState\(\{ wfScreen: true, wfSolo: soloStep\(\) \+ 1 \}/, 'each link is a step of the history');
  assert.match(source, /const soloBtn = SNAP \? null/, 'a snapshot file has no full size');
});

test('two versions compare by their texts: added, removed and changed, in the order of the new page', () => {
  const d = (a, b) => plain(L.textDiff(a, b)).map((x) => [x.kind, x.was, x.now, x.at]);
  assert.deepEqual(d(['Today', '14 degrees', 'Start'], ['Today', '15 degrees', 'Start']), [['changed', '14 degrees', '15 degrees', 1]]);
  assert.deepEqual(d(['Today', 'Start'], ['Today', 'New', 'Start']), [['added', null, 'New', 1]]);
  assert.deepEqual(d(['Today', 'Old', 'Start'], ['Today', 'Start']), [['removed', 'Old', null, 1]]);
  assert.deepEqual(d(['a', 'b', 'c', 'd'], ['x', 'b', 'd', 'e']), [['changed', 'a', 'x', 0], ['removed', 'c', null, 2], ['added', null, 'e', 3]]);
  assert.deepEqual(d(['a'], ['a']), []);
  assert.deepEqual(d(['a'], []), [['removed', 'a', null, 0]]);
  const many = Array.from({ length: 1200 }, (_, i) => `row ${i}`);
  assert.deepEqual(d(['old', ...many, 'x'], ['new', ...many.toReversed(), 'y']).map((x) => x[0]), ['changed', 'removed', 'added'], 'two very long pages compare by their sets of texts');
});

/** An element of a page for `lookDiff`: its tag, its class, its box, its style by kind, its own text and its children. */
function look(tag, name, [x, y, width, height], { css = {}, text = '', pic = '' } = {}, ...kids) {
  const words = [text, ...kids.map((k) => k.words)].filter(Boolean).join(' ');
  return { tag, name, text, words, pic, css: { colour: {}, type: {}, spacing: {}, shape: {}, layout: {}, ...css }, box: { x, y, width, height }, kids };
}
const lookRows = (a, b) => {
  const number = (n, next = { i: 0 }) => { n.i = next.i++; n.kids.forEach((k) => number(k, next)); return n; };
  return plain(L.lookDiff(number(a), number(b))).map((r) => [r.kind, r.parts, r.was, r.now]);
};

test('two versions compare by their look: a changed colour, space or size names its cause, and the same change is one row', () => {
  const row = (y, pad, height) => look('li', 'row', [0, y, 300, height], { css: { spacing: { padding: pad } }, text: `row ${y > 0 ? 2 : 1}` });
  const list = (pad, h1, below) => look('body', '', [0, 0, 300, 800], {}, row(0, pad, h1), row(h1, pad, h1), look('p', 'foot', [0, h1 * 2, 300, 20], { text: 'below' }, ...below));
  assert.deepEqual(lookRows(list('12px', 40, []), list('12px', 40, [])), [], 'two equal pages have no difference');
  assert.deepEqual(lookRows(list('12px', 40, []), list('16px', 48, [])), [['spacing', [['padding', '12px', '16px']], [1, 2], [1, 2]]], 'what moved down because of it is no difference');
  const hero = (height, colour) => look('body', '', [0, 0, 300, 800], {}, look('div', 'hero', [0, 0, 300, height]), look('a', 'btn', [0, height, 100, 40], { css: { colour: { background: colour } }, text: 'Go' }));
  assert.deepEqual(lookRows(hero(100, '#111111'), hero(140, '#222222')), [['size', [['height', '100px', '140px']], [1], [1]], ['colour', [['background', '#111111', '#222222']], [2], [2]]]);
});

test('a comparison pairs the parts that stay, and names the added, the removed and the moved ones', () => {
  const item = (y, text) => look('li', 'row', [0, y, 300, 40], { text });
  const icon = (pic) => look('svg', 'icon', [0, 0, 20, 20], { pic });
  const page = (...kids) => look('body', '', [0, 0, 300, 800], {}, ...kids);
  assert.deepEqual(lookRows(page(item(0, 'a'), item(40, 'c')), page(item(0, 'a'), item(40, 'b'), item(80, 'c'))), [], 'a new row with words is in the list of the texts');
  assert.deepEqual(lookRows(page(item(20, 'a')), page(icon('x'), item(20, 'a'))), [['added', [], [], [1]]]);
  assert.deepEqual(lookRows(page(icon('x'), item(20, 'a')), page(item(20, 'a'))), [['removed', [], [1], []]]);
  assert.deepEqual(lookRows(page(icon('x')), page(icon('y'))), [['picture', [], [1], [1]]]);
  assert.deepEqual(lookRows(page(look('a', 'btn', [0, 0, 80, 40], { text: 'Go' })), page(look('a', 'btn', [12, 0, 80, 40], { text: 'Go' }))), [['layout', [['place', null, '12px right']], [1], [1]]]);
  const turning = (x) => Object.assign(look('i', 'ring', [x, 0, 14, 14]), { moves: true });
  assert.deepEqual(lookRows(page(turning(0)), page(turning(5))), [], 'an animation is no difference');
  // A row that a neighbour stretched, and a column that a neighbour squeezed, did not change.
  const grid = (h, w) => page(look('div', 'grid', [0, 0, 300, h], {}, look('div', 'a', [0, 0, w, h], { css: { spacing: { padding: `${h}px` } } }), look('div', 'b', [w, 0, 300 - w, h])));
  assert.deepEqual(lookRows(grid(40, 100), grid(60, 120)).map((r) => [r[0], r[3]]), [['spacing', [2]]]);
  assert.equal(L.plainValue('rgb(255, 0, 16) 1.256px rgba(0, 0, 0, 0.5)'), '#ff0010 1.3px #000000 50%');
  assert.equal(L.plainValue('rgba(0, 0, 0, 0)'), 'none');
});

test('a move of a card goes back and again, and never over the move of somebody else', () => {
  const step = { a: [null, { x: 1, y: 2 }], b: [{ x: 5, y: 5 }, { x: 6, y: 6 }] };
  const at = (places) => (key) => places[key];
  assert.deepEqual(plain(L.undoPlaces(step, false, at({ a: { x: 1, y: 2 }, b: { x: 6, y: 6 } }))), { a: null, b: { x: 5, y: 5 } });
  assert.deepEqual(plain(L.undoPlaces(step, true, at({ a: null, b: { x: 5, y: 5 } }))), { a: { x: 1, y: 2 }, b: { x: 6, y: 6 } });
  assert.deepEqual(plain(L.undoPlaces(step, false, at({ a: { x: 9, y: 9 }, b: { x: 6, y: 6 } }))), { b: { x: 5, y: 5 } }, 'a card that moved since keeps its place');
  assert.equal(L.undoPlaces(step, false, at({ a: null })), null, 'a screen that is gone has no place');
});

test('a device that is half open says where its fold is, and the sheets keep every control off it', () => {
  const part = (left, top, right, bottom) => ({ left, top, right, bottom });
  assert.equal(L.foldOf(undefined), null);
  assert.equal(L.foldOf([part(0, 0, 800, 900)]), null, 'a flat device has one part');
  assert.deepEqual(plain(L.foldOf([part(420, 0, 820, 900), part(0, 0, 400, 900)])), { axis: 'x', from: 400, to: 420 });
  assert.deepEqual(plain(L.foldOf([part(0, 0, 400, 440), part(0, 440, 400, 880)])), { axis: 'y', from: 440, to: 440 });
  const dir = join(pluginRoot, 'skills', 'wf', 'canvas');
  const sheets = ['canvas-shell.css', 'canvas-screen.css'].map((n) => readFileSync(join(dir, n), 'utf8')).join('\n');
  for (const part of ['.side, #chips', '.bar-tools', '#panel', '.dialog', '.wide > .sv-dock', '.wide .sv-lead']) assert.ok(sheets.split('\n').some((l) => l.includes('[data-fold="x"]') && l.includes(part)), part);
});

test('a comment of somebody else that is newer than the last one seen is unread', () => {
  const threads = [{ id: 't1', comments: [{ id: 'a', at: '2026-12-01T10:00:00Z', author: 'Ada' }, { id: 'b', at: '2026-12-03T10:00:00Z', author: 'Sam' }] }, { id: 't2', comments: [{ id: 'c', at: '2026-12-02T10:00:00Z', author: 'Ada' }] }, { id: 't3' }];
  const ids = (mark, me) => plain(L.unreadComments(threads, mark, me)).map((c) => c.id);
  assert.equal(L.newestComment(threads), '2026-12-03T10:00:00Z');
  assert.equal(L.newestComment(undefined), '');
  assert.deepEqual(ids('2026-12-01T10:00:00Z', 'Sam'), ['c']);
  assert.deepEqual(ids('2026-12-01T10:00:00Z', ''), ['b', 'c'], 'with no name set, each comment can be of somebody else');
  assert.deepEqual(ids('', 'Sam'), ['a', 'c'], 'a screen that came later has no mark');
  assert.deepEqual(ids('2026-12-03T10:00:00Z', 'Ada'), []);
  // The first visit takes every comment as seen, as it does with the pages.
  assert.match(source, /read = Object\.fromEntries\(data\.screens\.map\(\(s\) => \[s\.key, L\.newestComment\(s\.threads\)\]\)\);/);
});

test('a hidden tab holds no connection, and catches up when it shows again', () => {
  const rest = source.slice(source.indexOf('function rest()'), source.indexOf('function reloadFrame('));
  assert.match(rest, /if \(!document\.hidden\) \{ if \(!es\) listen\(\); return; \}/);
  assert.match(rest, /clearTimeout\(downTimer\);[^]*es\?\.close\(\);\n {4}es = null;/, 'the line "Not connected" does not come from a tab that rests');
  assert.match(source, /if \(document\.hidden\) return;\n {4}listen\.tries/, 'a tab that opens in the background waits');
  assert.match(source, /addEventListener\('visibilitychange', rest\)/);
});

test('one question decides between the list and the board, in the script and in every sheet', () => {
  const dir = join(pluginRoot, 'skills', 'wf', 'canvas');
  const list = /const LIST_QUERY = '([^']+)';/.exec(source)[1];
  assert.equal(list, '(width < 600px), (height < 480px)');
  assert.match(source, /const phone = \(\) => matchMedia\(LIST_QUERY\)\.matches;/);
  assert.match(source, /const mid = \(\) => !phone\(\) && \(Boolean\(fold\) \|\| matchMedia\('\(width < 900px\)'\)\.matches\);/);
  const board = '(width >= 600px) and (height >= 480px)';
  const allowed = new Set([list, board, `(pointer: coarse) and ${board}`, '(width < 900px)', '(600px <= width < 900px)', '(600px <= width < 900px) and (height >= 480px)', '(width < 1280px)', '(600px <= width < 1280px) and (height >= 480px)']);
  const used = new Set();
  for (const name of ['canvas.css', 'canvas-shell.css', 'canvas-screen.css', 'canvas-library.css']) {
    for (const [, query] of readFileSync(join(dir, name), 'utf8').matchAll(/@media ([^{]*(?:width|height)[^{]*?) *\{/g)) {
      assert.ok(allowed.has(query), `${name}: @media ${query}`);
      used.add(query);
    }
  }
  assert.ok(used.has(list) && used.has(board));
  // Every size of a window has one of the two layouts.
  for (const [w, h, phone] of [[390, 844, true], [844, 390, true], [599, 900, true], [600, 480, false], [600, 479, true], [820, 1180, false], [1440, 900, false]]) {
    assert.equal(w < 600 || h < 480, phone, `${w}x${h}`);
    assert.equal(!(w >= 600 && h >= 480), phone, `${w}x${h}`);
  }
});

test('the room of the board is what the panels that show leave free', () => {
  const stage = { left: 0, top: 0, right: 1440, bottom: 900 };
  const side = { right: 244 };
  assert.deepEqual(plain(L.freeRoom(stage, { left: side, top: [{ bottom: 68 }, { bottom: 110 }], right: null, bottom: { top: 848 } })), { left: 244, top: 110, width: 1196, height: 738 });
  assert.deepEqual(plain(L.freeRoom(stage, { left: side, top: [{ bottom: 68 }, null], right: { left: 1008 }, bottom: null })), { left: 244, top: 68, width: 764, height: 832 });
  assert.deepEqual(plain(L.freeRoom(stage, { left: null, top: [null, null], right: null, bottom: null })), { left: 0, top: 0, width: 1440, height: 900 }, 'a hidden interface leaves it all');
  // Each fit and each jump reads it, and none measures the stage on its own.
  for (const name of ['fit', 'readFrom', 'zoomBy', 'reveal']) assert.match(source.slice(source.indexOf(`function ${name}(`)), /^[^]{0,320}freeArea\(\)/, name);
});

test('a window that folds keeps the page, the text and the place of the open screen', () => {
  const view = source.slice(source.indexOf('function drawFocus()'), source.indexOf('function keepPickInView()'));
  assert.match(view, /const liveKey = \[s\.key, ui\.version, f\.viewport, f\.play\]\.join\('\|'\);/, 'the layout is no reason to load the page again');
  assert.match(view, /const grown = scrolls\.scale \? scale \/ scrolls\.scale : 1;/);
  assert.match(source, /if \(focusState && \(turned \|\| \(!typing\(\)/, 'a turn draws also while the person writes');
});

test('the canvas hands the queue of a review to the screen view, and a phone row loads no page', () => {
  assert.match(source, /reviewQueue: \(\) => \(data \? reviewQueue\(\) : \[\]\),/);
  assert.match(source, /reviewing: \(\) => Boolean\(ui\.review\),/);
  assert.match(source, /if \(M\?\.phone\) drawList\(list, shown\);/);
  const list = source.slice(source.indexOf('function drawList('), source.indexOf('function drawReview('));
  assert.doesNotMatch(list, /iframe|frameFor\(/);
  assert.match(source, /const view = data \? L\.parseView\(location\.hash\) : null;/);
});

// ---- the screen view

const SCREENS = [
  { key: 'tree', area: 'workspace', flow: 'find', order: 10 }, { key: 'tabs', area: 'workspace', flow: 'find', order: 20 },
  { key: 'chat', area: 'agent', flow: 'act', order: 10 }, { key: 'composer', area: 'agent', flow: 'act', order: 20 }, { key: 'cards', area: 'agent', flow: 'act', order: 30 },
  { key: 'files', area: 'panels' }, { key: 'git', area: 'panels' }, { key: 'about' },
];
const keysOf = (list) => plain(list).map((s) => s.key);

test('Previous and Next walk the flow of the open screen, and go on to the nearest screen past its ends', () => {
  const mid = L.neighbours(SCREENS, 'composer');
  assert.equal(mid.kind, 'flow');
  assert.equal(mid.name, 'Act flow');
  assert.deepEqual(keysOf(mid.list), ['chat', 'composer', 'cards']);
  assert.equal(mid.at, 1);
  assert.equal(mid.prev.key, 'chat');
  assert.equal(mid.next.key, 'cards');
  const last = L.neighbours(SCREENS, 'cards');
  assert.equal(last.next.key, 'files');
  assert.equal(L.neighbours(SCREENS, 'chat').prev.key, 'tabs');
  // The flow order wins over the order of the board.
  const shuffled = [SCREENS[4], SCREENS[2], SCREENS[3]];
  assert.deepEqual(keysOf(L.neighbours(shuffled, 'chat').list), ['chat', 'composer', 'cards']);
});

test('a screen with no flow walks its area, a screen with neither walks the board, and one screen alone has no neighbour', () => {
  const area = L.neighbours(SCREENS, 'git');
  assert.equal(area.kind, 'area');
  assert.equal(area.name, 'Panels');
  assert.deepEqual(keysOf(area.list), ['files', 'git']);
  assert.equal(area.prev.key, 'files');
  assert.equal(area.next.key, 'about');
  const none = L.neighbours(SCREENS, 'about');
  assert.equal(none.kind, 'board');
  assert.equal(none.list.length, SCREENS.length);
  assert.equal(none.next.key, 'tree');
  const alone = L.neighbours([{ key: 'one', flow: 'solo' }], 'one');
  assert.equal(alone.prev, null);
  assert.equal(alone.next, null);
  assert.equal(L.neighbours(SCREENS, 'gone').kind, 'none');
  // A flow that is the whole board turns around at its ends.
  assert.equal(L.neighbours(SCREENS.slice(2, 5), 'cards').next.key, 'chat');
});

test('a screen opened from the review queue walks the queue, and the queue stops at its ends', () => {
  const q = L.neighbours(SCREENS, 'git', ['cards', 'git', 'tree', 'gone']);
  assert.equal(q.kind, 'queue');
  assert.deepEqual(keysOf(q.list), ['cards', 'git', 'tree']);
  assert.equal(q.prev.key, 'cards');
  assert.equal(q.next.key, 'tree');
  assert.equal(L.neighbours(SCREENS, 'tree', ['cards', 'git', 'tree']).next, null);
  assert.equal(L.neighbours(SCREENS, 'cards', ['cards', 'git', 'tree']).prev, null);
  // A screen that the queue does not hold walks its flow.
  assert.equal(L.neighbours(SCREENS, 'chat', ['git']).kind, 'flow');
  assert.equal(L.neighbours(SCREENS, 'chat', []).kind, 'flow');
});

test('the line under the title names the area, the flow and the place, and in a mode says what the mode does', () => {
  assert.equal(L.subLine({ area: 'agent', flow: 'chat', at: 0, total: 6 }), 'Agent · chat flow · 1 of 6');
  assert.equal(L.subLine({ area: 'panels', at: 1, total: 2 }), 'Panels · 2 of 2');
  assert.equal(L.subLine({ area: 'panels', at: 0, total: 1 }), 'Panels');
  assert.equal(L.subLine({ flow: 'pair', at: 0, total: 1 }), 'pair flow');
  assert.equal(L.subLine({}), '');
  assert.equal(L.subLine({ area: 'agent', flow: 'chat', at: 2, total: 5, queue: true }), 'Review queue · 3 of 5');
  assert.equal(L.subLine({ area: 'agent', mode: 'inspect', touch: true }), 'Inspecting · tap any element');
  assert.equal(L.subLine({ mode: 'inspect' }), 'Inspecting · select any element');
  assert.equal(L.subLine({ mode: 'comment', touch: true }), 'Commenting · tap an element');
  assert.equal(L.subLine({ mode: 'comments', open: 2 }), '2 open comments');
  assert.equal(L.subLine({ mode: 'comments' }), 'Comments');
  assert.equal(L.subLine({ mode: 'checks', failing: 28 }), 'Checks · 28 failing');
  assert.equal(L.subLine({ mode: 'checks' }), 'Checks · none fails');
});

test('a failing check starts a comment for the agent: its name, its message as one sentence, and the repair', () => {
  assert.equal(L.findingComment('Target size', 'The target is 32 px high', 'Give the control a height of --size-touch.'),
    'Target size: The target is 32 px high. Give the control a height of --size-touch.');
  assert.equal(L.findingComment('Contrast', ' The text has 3.9:1;\n it needs 4.5:1. '), 'Contrast: The text has 3.9:1; it needs 4.5:1.');
});

test('the screen view has one top bar, the modes in one control, a dock with four tabs, and no mark over the screen until the person asks', () => {
  const view = source.slice(source.indexOf('function drawFocus()'), source.indexOf('function keepPickInView()'));
  assert.match(view, /class: 'sv-top'/);
  assert.match(view, /modeBtn\('view', 'View'\), past \? null : modeBtn\('comment', 'Comment', openThreads\.length\), inspect \? modeBtn\('inspect', 'Inspect'\) : null/);
  for (const tab of ['inspect', 'comments', 'checks', 'why']) assert.match(view, new RegExp(`tabBtn\\('${tab}'`), tab);
  assert.match(view, /h\('footer', \{ class: 'sv-bottom' \}, stepBtn\(-1\), modeSeg, stepBtn\(1\)\)/);
  assert.match(view, /class: 'sv-float', role: 'toolbar'/);
  // The old tools row, its zoom row and the full-size mode of a phone are gone.
  assert.doesNotMatch(view, /class: 'tools'|class: 'stepper'|moreTools\(|f\.full = true|'Full size'/);
  assert.match(source, /checks: false, audit: false, commenting: false,/);
  assert.match(view, /if \(past \|\| \(!f\.commenting && !f\.checks\) \|\| \(!f\.all && !t\.open\)\) return;/);
  assert.match(view, /'Show marks on the screen'/);
  // A finding becomes a comment in one press, and nothing posts until the person sends it.
  assert.match(view, /agentComment\(here \? find\(loaded\(\), first\?\.selector\) : null, L\.findingComment\(/);
  assert.match(view, /comment: data\.writable && !past \? agentComment : null/);
  const agent = view.slice(view.indexOf('const agentComment ='), view.indexOf('const drawMarks ='));
  assert.doesNotMatch(agent, /post\(|send\(/);
});

test('the keys of the screen view: Escape leaves the menu, the mode, then the view, and the arrows and the brackets walk the screens', () => {
  assert.match(source, /keys: \['ArrowRight', '\]'\], hidden: true, when: inScreen, run: \(\) => stepTo\(1\)/);
  assert.match(source, /keys: \['ArrowLeft', '\['\], hidden: true, when: inScreen, run: \(\) => stepTo\(-1\)/);
  assert.match(source, /if \(at\.closest\?\.\('input, textarea, select, \[contenteditable\]'\) \|\| \$\('dialog\[open\]'\)\) return false;/, 'a field keeps its keys');
  const esc = source.slice(source.indexOf('// Escape closes the menu, then the mode and its sheet, then the view.'));
  assert.ok(esc.indexOf('focusState.open.tools') < esc.indexOf('leaveMode()') && esc.indexOf('leaveMode()') < esc.indexOf('else closeFocus();'));
  assert.match(source, /if \(!opts\.queue && !window\.WF_CANVAS\?\.reviewing\?\.\(\)\) return null;/);
});

test('the page loads the sheet of the screen view after the sheet of the canvas, and the sheet loads nothing', () => {
  const page = readFileSync(join(pluginRoot, 'skills', 'wf', 'canvas', 'index.html'), 'utf8');
  assert.ok(page.indexOf('/canvas/canvas.css') > 0 && page.indexOf('/canvas/canvas.css') < page.indexOf('/canvas/canvas-screen.css'));
  const css = readFileSync(join(pluginRoot, 'skills', 'wf', 'canvas', 'canvas-screen.css'), 'utf8');
  assert.doesNotMatch(css, /@import|url\((?!"data:)/);
  assert.match(css, /#focus :focus-visible \{ outline: 2px solid var\(--accent\)/);
});

test('the two sides of the screen view close: the list of screens and the dock', () => {
  const dir = join(pluginRoot, 'skills', 'wf', 'canvas');
  const page = readFileSync(join(dir, 'index.html'), 'utf8');
  const source = readFileSync(join(dir, 'canvas.js'), 'utf8');
  const screen = readFileSync(join(dir, 'canvas-screen.css'), 'utf8');
  const shell = readFileSync(join(dir, 'canvas-shell.css'), 'utf8');
  // The navigation is a small island, as wide as what it holds: it has nothing to close.
  assert.doesNotMatch(page + source + shell, /side-toggle|\.mini\b/);
  // The screen view: a button for each side in the top bar, and a class of the sheet for each closed side.
  assert.match(source, /railBtn\('list', 'the list of screens'\)/);
  assert.match(source, /railBtn\('dock', 'the inspector'\)/);
  assert.match(source, /`wide\$\{small \? ' mid' : ''\}\$\{rails\.list \|\| !walks \? ' list-off' : ''\}\$\{dockOff \? ' dock-off' : ''\}`/);
  // A closed side stays in the page: the inspector keeps the place that it draws into.
  assert.match(screen, /\.sheet\.wide\.list-off > \.sv-list, \.sheet\.wide\.dock-off > \.sv-dock \{ display: none; \}/);
  // A mode, a tab and a finding open the dock again.
  for (const opener of ["opener();\n      setRail('dock', false);", "const setTab = (t) => {\n      setRail('dock', false);", "const showIn = (t, id, rowSel) => { setRail('dock', false);"]) {
    assert.ok(source.replace(/\r\n/g, '\n').includes(opener), opener);
  }
  // The choice stays in the browser, and a value that is not `true` means open.
  assert.match(source, /rails\[k\] = kept\[k\] === true/);
});

test('a wide window with little room shows the search box as an icon, and draws the list of a select itself', () => {
  const dir = join(pluginRoot, 'skills', 'wf', 'canvas');
  const source = readFileSync(join(dir, 'canvas.js'), 'utf8');
  const shell = readFileSync(join(dir, 'canvas-shell.css'), 'utf8').replace(/\r\n/g, '\n');
  // The icon shows on the screens only.
  assert.match(shell, /@media \(600px <= width < 1280px\) and \(height >= 480px\) \{\n {2}body\[data-view="screens"\] #search-btn \{ display: grid; \}/);
  // The key of the filter opens the box wherever the icon shows, not only on a phone.
  assert.match(source, /const icon = getComputedStyle\(\$\('#search-btn'\)\)\.display !== 'none';/);
  // The list of a select: only where the browser can draw it, and not on a phone.
  assert.match(shell, /@supports \(appearance: base-select\) \{\n {2}@media \(width >= 600px\) and \(height >= 480px\) \{\n {4}select, ::picker\(select\) \{ appearance: base-select; \}/);
});

test('in a wide window no control spans the window: each one is an island as wide as what it holds', () => {
  const dir = join(pluginRoot, 'skills', 'wf', 'canvas');
  const shell = readFileSync(join(dir, 'canvas-shell.css'), 'utf8').replace(/\r\n/g, '\n');
  const screen = readFileSync(join(dir, 'canvas-screen.css'), 'utf8').replace(/\r\n/g, '\n');
  // The board: the bar draws nothing, and the stage has the whole window.
  assert.match(shell, /\n {2}\.bar \{ display: contents; \}/);
  assert.match(shell, /\n {2}body\[data-view="screens"\] #stage \{ position: absolute; inset: 0; \}/);
  // The screen view: the screen has the whole window, and the list and the inspector are as tall as what they hold.
  assert.match(screen, /#focus \.wide > \.view \{ position: absolute; inset: 0 0 var\(--kb\);/);
  for (const name of ['.sv-list', '.wide > .sv-dock']) assert.match(screen.split('\n').find((l) => l.startsWith(`${name} {`)), /max-height: calc\(100% - /, name);
  // The room of the board counts each island at its edge.
  assert.match(source, /top: \[rect\('#side'\), rect\('#bar-tools'\)\], right: rect\('#panel'\), bottom: \[rect\('#chips'\), rect\('#zoom'\)\]/);
});

test('a review row names the checks that fail, the most frequent first, three at most', () => {
  assert.equal(L.failCauses({ layout: 7, token: 12, component: 9 }), 'token 12 · component 9 · layout 7');
  assert.equal(L.failCauses({ layout: 7, token: 12, component: 9, contrast: 2, states: 1 }), 'token 12 · component 9 · layout 7 · +2 more');
  assert.equal(L.failCauses({ token: 3, contrast: 3, layout: 3, a11y: 3 }), 'a11y 3 · contrast 3 · layout 3 · +1 more', 'the same count goes by name');
  assert.equal(L.failCauses({ token: 1 }), 'token 1');
  assert.equal(L.failCauses({ token: 4, layout: 2 }, 1), 'token 4 · +1 more');
  assert.equal(L.failCauses({ token: 0 }), '', 'a check with no failure is no cause');
  assert.equal(L.failCauses(null), '');
  // A snapshot carries the failures, not their counts.
  assert.deepEqual(plain(L.checkCounts([{ check: 'token' }, { check: 'layout' }, { check: 'token' }, { message: 'no check' }, null])), { token: 2, layout: 1 });
  assert.equal(L.failCauses(L.checkCounts([{ check: 'token' }, { check: 'layout' }, { check: 'token' }])), 'token 2 · layout 1');
  assert.deepEqual(plain(L.checkCounts(undefined)), {});
});

test('a reference that is a picture file shows as a picture, whatever its kind', () => {
  assert.equal(L.refShape({ kind: 'image', file: 'a.bin' }), 'picture');
  assert.equal(L.refShape({ kind: 'screen', file: '.ai/design/references/current-list.png' }), 'picture', 'a capture of a screen is a picture: a frame would cut it');
  assert.equal(L.refShape({ kind: 'canvas', file: 'board.JPG' }), 'picture');
  assert.equal(L.refShape({ kind: 'screen', file: 'old/list.html' }), 'page');
  assert.equal(L.refShape({ kind: 'page', file: null }), 'page');
  assert.equal(L.refShape({ kind: 'other', file: 'notes.md' }), 'file');
  assert.equal(L.refShape(null), 'file');
});

test('the canvas asks the mount for no page that the data says must stay in a frame', () => {
  assert.deepEqual([...L.framedKeys([{ key: 'a', framed: true }, { key: 'b' }, { key: 'c', framed: false }, { key: 'd', framed: 'yes' }])], ['a']);
  assert.equal(L.framedKeys(undefined).size, 0, 'data with no such word frames nothing: the mount is tried');
  assert.match(source, /if \(mustFrame\(key, at\)\) return iframeFor\(key, state, at, \{ play, why: FRAMED_WHY \}\);/);
  assert.match(source, /if \(at \|\| !data\) return false;/, 'the word is about the page as it is now, not about an older version');
  assert.match(source, /if \(!p \|\| !MOUNT \|\| SNAP \|\| mustFrame\(p\.key, p\.at\)\) \{ reloadFrame\(el\); return; \}/);
  assert.match(source, /\.then\(\(r\) => \{ if \(r\.fallback\) inFrame\(host, r\); \}\);/, 'the mount still says when it cannot draw a page');
});

test('the list of a phone keeps its rows between draws, and a search hides rows', () => {
  const list = source.slice(source.indexOf('function drawList('), source.indexOf('function drawReview('));
  assert.match(list, /if \(kept\?\.words === words\) return kept\.el;/);
  assert.match(list, /if \(el\.hidden !== hide\) el\.hidden = hide;/);
  assert.doesNotMatch(list, /box\.replaceChildren\(/, 'the list is not built again for each letter');
});

test('the canvas reads the pages together and draws them one at a time', () => {
  assert.match(source, /const drawInTurn = \(url, draw\) => MOUNT\.load\(url\)\.catch\(\(\) => null\)\.then\(\(\) => inTurn\(draw, Boolean\(focusState\)\)\);/, 'a page of the screen view goes first');
  assert.match(source, /drawInTurn\(pageUrl\(key, at\), \(\) => MOUNT\.mount\(/);
  assert.match(source, /drawInTurn\(pageUrl\(p\.key, p\.at\), \(\) => el\.wfView\.reload\(/, 'a change of a sheet draws the pages one at a time too');
  assert.match(source, /if \(turns\.length && now - from \+ \(now - before\) >= TURN_MS\) \{ await breath\(\); from = performance\.now\(\); \}/, 'the browser gets a turn before the pages take too long');
});
