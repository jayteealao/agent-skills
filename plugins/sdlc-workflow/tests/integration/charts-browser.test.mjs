// The charts in a real browser: labels with true letters, and what the script of the page does.
// With no Chromium on the computer these tests skip.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

import { expand } from '../../lib/charts/index.mjs';
import { openBrowser } from '../../lib/design-check.mjs';
import { CHARTS, DIAGRAMS } from '../helpers/chart-figures.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const lib = (f) => readFileSync(join(ROOT, 'lib', 'charts', f), 'utf8');
const LOOK = ':root{--ground:#fff;--surface:#f4f4f2;--ink:#111;--quiet:#5a5a55;--line:#d5d5d0;--accent:#a01020;--on-accent:#fff;--series-1:#0072b2;--series-2:#b06a00;--series-3:#2a7a4a;--good:#1d7a3a;--warn:#946000;--bad:#b0241c;--font-head:Arial,sans-serif;--font-body:Arial,sans-serif;--font-mono:monospace;--radius:4px}body{margin:20px;background:var(--ground);color:var(--ink);font:16px/1.5 var(--font-body)}main{max-width:900px;margin:auto}';
const HOSTILE = 'Labs <img src=x onerror="window.hit=1">';
let b = null;
let dir;
let url;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'wf-charts-'));
  const figure = (id, s, name) => `<script type="application/json" ${name}>${JSON.stringify({ ...s, id }).replace(/</g, '\\u003c')}</script>`;
  const bar = { ...CHARTS.bar, data: CHARTS.bar.data.map((r) => (r.team === 'Labs' ? { ...r, team: HOSTILE, d: 3 } : r)) };
  const body = [...Object.entries({ ...CHARTS, bar }).map(([k, s]) => figure(k, s, 'data-chart')), ...Object.entries(DIAGRAMS).map(([k, s]) => figure(k, s, 'data-diagram'))].join('\n');
  writeFileSync(join(dir, 'index.html'), `<!doctype html><html data-motion="full"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${LOOK}${lib('charts.css')}</style><main>${expand(body).html}</main><script>${lib('client.js')}</script></html>`);
  url = pathToFileURL(join(dir, 'index.html')).href;
  b = await openBrowser(ROOT);
});
after(async () => { await b?.close(); rmSync(dir, { recursive: true, force: true }); });

const seen = (id) => `[...document.querySelectorAll('#${id} svg[role=img]')].find((s) => s.getClientRects().length)`;
const over = (q) => `(() => { const e = ${q}; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`;
const settle = () => b.evaluate('new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(true))))');
async function mouse(type, q) { const [x, y] = await b.evaluate(over(q)); await settle(); const at = { x, y, button: type === 'move' ? 'none' : 'left', clickCount: 1 }; await b.send('Input.dispatchMouseEvent', { ...at, type: 'mouseMoved' }); if (type === 'click') for (const t of ['mousePressed', 'mouseReleased']) await b.send('Input.dispatchMouseEvent', { ...at, type: t }); await settle(); }
const press = async (key) => { for (const type of ['keyDown', 'keyUp']) await b.send('Input.dispatchKeyEvent', { type, key, code: key }); await settle(); };

for (const width of [1100, 390]) test(`at ${width} px no label is cut or on another, and the page does not scroll sideways`, async (t) => {
  if (!b) { t.skip('no browser'); return; }
  await b.open(url, { width, height: 1000 });
  const faults = await b.evaluate(`(() => { const out = []; for (const f of document.querySelectorAll('.wf-chart')) { const svg = [...f.querySelectorAll('svg[role=img]')].find((s) => s.getClientRects().length); if (!svg) continue; const s = svg.getBoundingClientRect(); const t = [...svg.querySelectorAll('text')].flatMap((e) => (e.children.length > 1 ? [...e.children] : [e])).map((e) => { const r = e.getBoundingClientRect(); return { s: e.textContent, x: r.left, r: r.right, y: r.top + r.height * .22, b: r.bottom - r.height * .22 }; }); t.forEach((a, i) => { if (a.x < s.left - 2 || a.r > s.right + 2 || a.y < s.top - 2 || a.b > s.bottom + 2) out.push(f.id + ': cut: ' + a.s); for (const c of t.slice(i + 1)) if (Math.min(a.r, c.r) - Math.max(a.x, c.x) > 1 && Math.min(a.b, c.b) - Math.max(a.y, c.y) > 1) out.push(f.id + ': ' + a.s + ' on ' + c.s); }); } if (document.documentElement.scrollWidth > innerWidth) out.push('the page scrolls sideways'); return out; })()`);
  assert.deepEqual(faults, []);
  assert.deepEqual(b.errors(), []);
});

test('the tooltip says the value as text, by mouse and by keyboard', async (t) => {
  if (!b) { t.skip('no browser'); return; }
  await b.open(url, { width: 1100, height: 1000 });
  const tip = `(() => { const e = document.querySelector('.wf-tip'); return e && !e.hidden ? e.textContent : null; })()`;
  await mouse('move', `[...${seen('bar')}.querySelectorAll('[data-tip]')].find((m) => m.dataset.tip.includes('Labs'))`);
  assert.match(await b.evaluate(tip), /3\.0%.*Labs <img/);
  assert.equal(await b.evaluate('window.hit ?? null'), null);
  await b.evaluate(`${seen('line')}.scrollIntoView({ block: 'center' }), ${seen('line')}.focus(), true`);
  await settle();
  await press('ArrowRight');
  assert.match(await b.evaluate(tip), /main|release/);
  await press('Escape');
  assert.equal(await b.evaluate(tip), null);
});

test('a click on a name filters the page, and the chip shows it and takes it away', async (t) => {
  if (!b) { t.skip('no browser'); return; }
  await b.open(url, { width: 1100, height: 1000 });
  await mouse('click', `${seen('strip')}.querySelector('[data-pick="Web"]')`);
  assert.match(await b.evaluate(`document.querySelector('.wf-chips').textContent`), /team: Web.*figures do not have this column/);
  assert.equal(await b.evaluate(`[...${seen('strip')}.querySelectorAll('[data-mark]')].every((m) => m.classList.contains('wf-off') === !m.dataset.mark.includes('Web'))`), true);
  assert.equal(await b.evaluate(`${seen('line')}.querySelectorAll('.wf-off').length`), 0, 'a chart without the column stays as it is');
  assert.equal(await b.evaluate(`[...document.querySelectorAll('#strip tbody tr')].some((r) => r.classList.contains('wf-gone'))`), true);
  await mouse('click', `document.querySelector('.wf-chips button')`);
  assert.equal(await b.evaluate(`document.querySelectorAll('.wf-off, .wf-gone, .wf-chips button').length`), 0);
});

test('a node lights what it is connected to, and the steps build the picture', async (t) => {
  if (!b) { t.skip('no browser'); return; }
  await b.open(url, { width: 1100, height: 1000 });
  await mouse('move', `${seen('flow')}.querySelector('[data-ref="hold"]')`);
  const dim = (ref) => b.evaluate(`${seen('flow')}.querySelector('[data-ref="${ref}"]').classList.contains('wf-dim')`);
  assert.equal(await dim('bank'), true);
  assert.equal(await dim('api'), false);
  const waits = `${seen('flow')}.querySelector('[data-ref="bank"]').classList.contains('wf-wait')`;
  assert.equal(await b.evaluate(waits), false);
  await mouse('click', `[...document.querySelectorAll('#flow .wf-play button')].find((x) => x.textContent === 'Play')`);
  assert.equal(await b.evaluate(waits), true);
  await mouse('click', `[...document.querySelectorAll('#flow .wf-play button')].find((x) => x.textContent === 'Next')`);
  assert.equal(await b.evaluate(waits), false);
  assert.match(await b.evaluate(`document.querySelector('#flow .wf-play').textContent`), /2 of 2.*The bank answers/);
  assert.deepEqual(b.errors(), []);
});
