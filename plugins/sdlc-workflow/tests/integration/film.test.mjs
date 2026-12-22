// Films in a real browser: the layout that a plain scene gets, the promise that the picture at t does
// not depend on the way to it, the checks, and the files of an export. Skips with no Chromium.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { checkBrowser } from '../../lib/design-check.mjs';
import { checkFilm, problemLines } from '../../lib/film/checks.mjs';
import { exportFilm } from '../../lib/film/export.mjs';
import { readBoxes } from '../../lib/film/mp4.mjs';
import { filmBrowser, openFilm, shot, sizePage, spread, withRuntime } from '../../lib/film/page.mjs';
import { decodePng } from '../../lib/film/png.mjs';

const skip = checkBrowser(process.cwd()) ? false : 'no Chromium on this computer';
const LIB = fileURLToPath(new URL('../../lib/', import.meta.url));
const RUNTIME = pathToFileURL(join(LIB, 'film', 'runtime.js')).href;
let dir;
let browser;
const save = (name, html) => { const file = join(dir, name); writeFileSync(file, withRuntime(html, RUNTIME)); return pathToFileURL(file).href; };
const page = (body, { head = '', attrs = '' } = {}) => `<!doctype html><html lang="en"${attrs}><head>${head}<title>f</title></head><body>${body}</body></html>`;

// Every way to move a thing: cues, words, a count, a drawn line with a follower, a CSS animation, a hook with random numbers.
const MOVING = page(`<main data-film="640x360" data-fps="30">
<section data-scene="one" data-dur="2" data-sfx="pop@.5"><h2 data-in="rise@-.3/.6" data-split="word" data-stagger=".1">Three words here</h2><p data-in="blur@.4/.6" data-out="fade@end-.4/.3">A second line</p>
<svg viewBox="0 0 640 360"><path id="way" d="M40 300C200 200 400 340 600 260" fill="none" stroke="#fa6" stroke-width="6" stroke-linecap="round" data-draw=".2/1.4"/><circle r="9" fill="#fff" data-follow="#way"/></svg></section>
<section data-scene="two" data-dur="2" data-enter="push/.6"><b data-count="1,200@.2/1.2">41</b><i class="spin" style="width:50px;height:50px;background:#4af"></i></section>
<section data-scene="three" data-dur="2" data-enter="wipe/.6"><svg viewBox="0 0 640 360"><rect x="200" y="100" width="90" height="90" fill="#5a6" transform="rotate(20 245 145)" data-in="pop@.3/.7"/></svg><canvas width="640" height="360"></canvas></section>
<section data-scene="four" data-dur="2" data-enter="iris/.6"><h2 data-in="wipe@.2/.6">Four</h2></section>
<section data-scene="five" data-dur="2" data-enter="fade/.6"><h2 data-in="left@.1/.6">The end of it</h2></section></main>
<script>film.at('three', (t, { el }) => { const c = el.querySelector('canvas').getContext('2d'); c.clearRect(0, 0, 640, 360); for (let i = 0; i < 20; i += 1) { c.fillStyle = '#fa6'; c.fillRect(Math.random() * 640, Math.random() * 360, 6, 6); } });</script>`,
{ head: '<style>@keyframes spin{to{transform:rotate(1turn)}}.spin{animation:spin 1.3s linear infinite}</style>' });

before(async () => { if (skip) return; dir = mkdtempSync(join(tmpdir(), 'film-test-')); browser = await filmBrowser(process.cwd(), { pages: 3 }); });
after(async () => { await browser?.close(); if (dir) rmSync(dir, { recursive: true, force: true }); });

test('a scene with plain content gets a margin, a left edge and the middle of the frame, over the page sheet of a style', { skip }, async () => {
  const sheet = `<style>@layer wf;@import url("${pathToFileURL(join(LIB, 'artifact-styles', 'base.css')).href}") layer(wf);</style>`;
  const url = save('plain.html', page('<main data-film="1920x1080"><section data-scene="problem" data-dur="4"><h1 data-in="rise@.1/.6">The build takes 41 minutes.</h1><p>Most of it is one step.</p></section><section data-scene="drawn" data-dur="3"><svg viewBox="0 0 1920 1080"><rect width="1920" height="1080"/></svg><canvas></canvas></section></main>', { head: sheet }));
  const facts = await openFilm(browser, url);
  await sizePage(browser, facts);
  await browser.evaluate('film.seek(2)');
  const box = (q) => browser.evaluate(`(() => { const r = document.querySelector('${q}').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, size: parseFloat(getComputedStyle(document.querySelector('${q}')).fontSize) }; })()`);
  const [h1, p] = [await box('h1'), await box('p')];
  assert.ok(Math.abs(h1.x - 1920 * 0.07) < 1 && Math.abs(p.x - h1.x) < 1, `both start at the margin: ${h1.x}, ${p.x}`);
  assert.ok(Math.abs((h1.y + p.y + p.h) / 2 - 540) < 2, 'the stack stands in the middle');
  assert.ok(p.y - h1.y - h1.h > 20, 'there is a gap');
  assert.ok(h1.size > 100 && p.size > 40, `the type is large: ${h1.size}, ${p.size}`);
  for (const q of ['svg', 'canvas']) { const r = await box(`[data-scene=drawn] > ${q}`); assert.deepEqual([r.x, r.y, r.w, r.h], [0, 0, 1920, 1080], `${q} fills the frame`); }
});

test('the picture at t is the same forwards, backwards, at random and in another page, at each size', { skip }, async () => {
  const url = save('moving.html', MOVING);
  let facts;
  for (const p of browser.pages) facts = await openFilm(p, url);
  assert.deepEqual(facts.problems.filter((p) => p.kind !== 'pace'), []);
  const sum = (s) => createHash('sha1').update(s).digest('hex');
  // A fixed shuffle: a failure can be run again.
  const mix = (times) => times.map((t, i) => [t, (i * 37) % 53]).sort((a, b) => a[1] - b[1]).map(([t]) => t);
  for (const scale of [1, 0.5]) {
    // A browser scales a canvas in two ways, so an export draws a film with a canvas at its own size.
    const times = Array.from({ length: 50 }, (_, i) => i / 5).filter((t) => scale === 1 || t < 4 || t > 6.7), mixed = mix(times);
    for (const p of browser.pages) await sizePage(p, facts, scale);
    const first = new Map();
    for (const t of times) first.set(t, sum(await shot(browser, t)));
    assert.ok(new Set(first.values()).size > 20, `the film moves: ${new Set(first.values()).size} pictures`);
    for (const [name, order, pages] of [['backwards', [...times].reverse(), [browser]], ['at random', mixed, [browser]], ['three pages at once', mixed, browser.pages]]) {
      const other = [];
      await spread(pages, order.length, async (p, i) => { if (sum(await shot(p, order[i])) !== first.get(order[i])) other.push(order[i]); });
      assert.deepEqual(other, [], `${name}, at ${scale}`);
    }
  }
});

test('the checks name the line, the cue and the fix, and a flash writes no file', { skip }, async () => {
  const bad = save('bad.html', page(`<main data-film="640x360" data-knobs='[{"id":"dead","min":0,"max":1,"value":0}]'>
<section data-scene="a" data-dur="1.6"><h2 data-in="rise@1/.9">This line has far too many words for the short time that it gets here</h2></section>
<section data-scene="b" data-dur="6"><p style="font-size:7px">tiny words</p><p style="position:absolute;left:560px;top:20px;white-space:nowrap">out of the frame</p></section>
<section data-scene="c" data-dur="3"><i style="position:absolute;inset:0"></i></section>
<section data-scene="d" data-dur="2"><h2 data-in="zoom@0/.5">Bye</h2></section></main>
<script>film.at('c', (t, { el }) => { el.firstElementChild.style.background = Math.floor(t * 10) % 2 ? '#fff' : '#000'; });</script>`));
  const { problems } = await checkFilm(browser, { url: bad });
  const by = (kind) => problems.filter((p) => p.kind === kind);
  for (const kind of ['cue', 'unread', 'small', 'frame', 'still', 'blank', 'flash', 'knob']) assert.ok(by(kind).length, `finds "${kind}": ${problemLines(problems).join('\n')}`);
  assert.ok(problems[0].kind === 'flash' && problems.every((p) => p.blocks === (p.kind === 'flash')), 'only the flash blocks, and it comes first');
  assert.ok(problems.every((p) => p.message && p.fix), 'each has a fix');
  assert.match(by('cue').find((p) => p.scene === 'a').message, /data-in="rise@1\/\.9" on <h2> .* ends at 1\.9 s/);
  assert.equal(by('cue').find((p) => p.scene === 'a').line, 2);
  assert.equal(by('small')[0].line, 3);
  await assert.rejects(exportFilm({ url: bad, out: join(dir, 'bad.mp4'), browsers: 1 }), (e) => e.code === 'film-flash' && /flashes in one second/.test(e.message));
  assert.ok(!existsSync(join(dir, 'bad.mp4')), 'no file is left');
});

test('an export gives an MP4 with picture and sound, a GIF, a still, a sheet and the words', { skip }, async () => {
  const url = save('moving.html', MOVING), out = (name) => join(dir, name);
  const film = await exportFilm({ url, out: out('f.mp4'), to: 2, browsers: 1 });
  assert.deepEqual([film.frames, film.width, film.height, film.seconds], [60, 640, 360, 2]);
  const tree = readBoxes(readFileSync(out('f.mp4')));
  assert.deepEqual(tree.map((b) => b.type), ['ftyp', 'moov', 'mdat']);
  assert.equal(tree[1].children.filter((b) => b.type === 'trak').length, film.sound ? 2 : 1);
  await browser.open(url, { width: 640, height: 360 });
  assert.deepEqual(await browser.evaluate(`(async () => { const v = document.createElement('video'); v.muted = true; v.src = 'f.mp4'; await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error(v.error.message)); }); return [v.duration, v.videoWidth, v.videoHeight]; })()`), [2, 640, 360]);
  const gif = await exportFilm({ url, out: out('f.gif'), kind: 'gif', to: 2, width: 320 });
  assert.equal(readFileSync(out('f.gif')).toString('latin1', 0, 6), 'GIF89a');
  assert.deepEqual([gif.width, gif.height], [320, 180]);
  await exportFilm({ url, out: out('f.png'), kind: 'png', from: 1 });
  assert.equal(decodePng(readFileSync(out('f.png'))).width, 640);
  const sheet = await exportFilm({ url, out: out('s.png'), kind: 'sheet' });
  assert.deepEqual([sheet.moments.scenes.length, sheet.moments.cuts.length, sheet.frames], [5, 4, 25]);
  await exportFilm({ url, out: out('f.txt'), kind: 'transcript' });
  assert.match(readFileSync(out('f.txt'), 'utf8'), /Three words here[\s\S]*A second line[\s\S]*41/);
});
