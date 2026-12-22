// The styles of artifacts: the packs, the CSS of a look, the guides, the faces, the lint and the import of a brand.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { styleFromCss, styleFromTokens } from '../../../lib/artifact-styles/brand.mjs';
import { contrast, distance, parseColour, solveSeries } from '../../../lib/artifact-styles/colour.mjs';
import { FONTS, GRAMMAR, STYLES, baseCss, cleanLook, guideOf, lookCss, seriesGap, styleOf } from '../../../lib/artifact-styles/index.mjs';
import { lookProblems, pageShape } from '../../../lib/artifact-styles/lint.mjs';

const FONT_DIR = join(import.meta.dirname, '../../../skills/wf/artifact/fonts');
const varsOf = (css) => Object.fromEntries([...css.slice(css.indexOf(':root')).split('}')[0].matchAll(/(--[\w-]+): ([^;]+);/g)].map((m) => [m[1], m[2]]));

test('there are 14 packs, frozen, each with words of the grammar', () => {
  assert.deepEqual(STYLES.map((s) => s.id), ['ledger', 'monograph', 'newsgraphic', 'exhibit', 'timetable', 'panel', 'survey', 'listing', 'poster', 'stage', 'specimen', 'workshop', 'overprint', 'blocks']);
  for (const s of STYLES) {
    assert.ok(Object.isFrozen(s) && Object.isFrozen(s.light));
    for (const key of ['rule', 'chart', 'diagram', 'pace']) assert.ok(GRAMMAR[key].includes(s[key]), `${s.id} ${key}`);
  }
});

test('every pack can be read in both schemes and with every accent, and needs no repair', () => {
  for (const s of STYLES) for (const mode of ['light', 'dark']) for (const accent of [0, 1, 2, 3]) {
    const r = lookCss({ style: s.id, mode, accent });
    assert.deepEqual(r.problems, []);
    const v = varsOf(r.css);
    const at = `${s.id} ${mode} ${accent}`;
    for (const on of ['--ground', '--surface']) {
      for (const c of ['--ink', '--quiet', '--accent', '--good', '--warn', '--bad']) assert.ok(contrast(v[c], v[on]) >= 4.5, `${at}: ${c} on ${on}`);
      for (const c of ['--series-1', '--series-2', '--series-3']) assert.ok(contrast(v[c], v[on]) >= 3, `${at}: ${c} on ${on}`);
    }
    assert.ok(contrast(v['--on-accent'], v['--accent']) >= 4.5, `${at}: on-accent`);
  }
});

test('the three series colours stay apart, for colour-blind eyes too', () => {
  for (const s of STYLES) for (const mode of ['light', 'dark']) {
    const gap = seriesGap(s[mode]);
    assert.ok(gap.normal >= 15 && gap.blind >= 8, `${s.id} ${mode} ${JSON.stringify(gap)}`);
  }
  const solved = solveSeries('#ffcc00', '#ffffff', '#f4f4f4', false);
  assert.ok(solved.every((c) => contrast(c, '#ffffff') >= 3));
  assert.ok(distance(solved[0], solved[1]).blind >= 8);
});

test('a look with no mode holds both schemes, and one with a mode holds one', () => {
  const both = lookCss({ style: 'panel' });
  assert.equal(both.dark, true);
  assert.equal(both.ground, '#0c1013');
  assert.match(both.css, /@media \(prefers-color-scheme: light\) \{\s*:root \{\s*color-scheme: light;/);
  const one = lookCss({ style: 'panel', mode: 'light' });
  assert.equal(one.dark, false);
  assert.doesNotMatch(one.css, /prefers-color-scheme/);
});

test('the choices of a person reach the variables and the attributes', () => {
  const r = lookCss({ style: 'ledger', space: 2, text: 0, corners: 8, motion: 0, from: { colours: 'poster', layout: 'timetable', motion: 'stage' } });
  const v = varsOf(r.css);
  assert.equal(v['--space-scale'], '1.35');
  assert.equal(v['--text-scale'], '0.9');
  assert.equal(v['--radius'], '8px');
  assert.equal(v['--ground'], '#fadc7d');
  assert.match(v['--font-head'], /^"Big Shoulders Display"/);
  assert.deepEqual(r.attrs, { 'data-style': 'timetable', 'data-rule': 'gap', 'data-chart': 'round', 'data-diagram': 'track', 'data-motion': 'off', 'data-pace': 'cinematic' });
});

test('a bad look is moved or dropped, and said, and never throws', () => {
  const { look, problems } = cleanLook({ style: '__proto__', mode: 'sepia', accent: 9, space: 'x', text: 1.4, corners: -3, motion: null, from: { colours: 'nope', layout: 'panel' }, more: 1 });
  assert.deepEqual(look, { style: 'ledger', accent: 3, space: 1, text: 1, corners: 0, motion: 1, from: { layout: 'panel' } });
  assert.equal(problems.length, 8);
  for (const bad of [null, undefined, 4, 'x', [], { style: {} }, { from: [] }]) assert.equal(cleanLook(bad).look.style, 'ledger');
  assert.equal(cleanLook({ project: false }).look.project, false);
  assert.deepEqual(cleanLook({ project: false }).problems, []);
});

test('only the faces of the look are named, and a strange font address is refused', () => {
  const r = lookCss({ style: 'exhibit' }, { fontBase: '/artifact/fonts' });
  assert.deepEqual([...new Set(r.fonts.map((f) => f.family))], ['Aleo', 'Public Sans']);
  assert.match(r.css, /src: url\("\/artifact\/fonts\/aleo-600\.woff2"\)/);
  const bad = lookCss({ style: 'exhibit' }, { fontBase: '/x") } body { display: none } a { b: url("' });
  assert.doesNotMatch(bad.css, /@font-face|display: none/);
  assert.equal(bad.problems.length, 1);
});

test('the design system of the project wins, and is moved when it cannot be read', () => {
  const token = (role, kind, light, dark) => ({ name: `--${role}`, role, kind, value: light, values: { light, ...(dark ? { dark } : {}) } });
  const project = { themes: [{ name: 'light', scheme: 'light' }, { name: 'dark', scheme: 'dark' }], tokens: [
    token('background', 'color', '#fff8e8', 'oklch(0.2 0.02 80)'), token('primary', 'color', '#ffcc00'), token('text', 'color', 'var(--night)', '#ffffff'), token('night', 'color', '#101820'),
    token('font-body', 'font', 'Inter, sans-serif'), token('radius-md', 'radius', '0.75rem')] };
  const r = lookCss({ style: 'poster', mode: 'light' }, { project });
  const v = varsOf(r.css);
  assert.equal(v['--ground'], '#fff8e8');
  assert.equal(v['--ink'], '#101820');
  assert.ok(contrast(v['--accent'], v['--ground']) >= 4.5 && v['--accent'] !== '#ffcc00');
  assert.ok(r.problems.some((p) => p.includes('#ffcc00')));
  assert.equal(v['--font-head'], '"Inter", sans-serif');
  assert.equal(v['--head-case'], 'none');
  assert.equal(v['--radius'], '12px');
  assert.equal(r.attrs['data-style'], 'poster');
  assert.equal(varsOf(lookCss({ style: 'poster', mode: 'dark' }, { project }).css)['--accent'], '#ffcc00');
  assert.equal(varsOf(lookCss({ corners: 3 }, { project }).css)['--radius'], '3px');
});

test('values from outside bring no CSS into the sheet', () => {
  const evil = 'red;} body{display:none} @import url(https://x.example/a.css);';
  const styles = { mine: { layout: 'survey', line: evil, fonts: { head: `x", y} ${evil}`, body: 'url(https://x.example)' }, radius: evil, pace: evil, light: { ground: evil, accent: '#123456' }, dark: { ink: '</style><script>' } } };
  const project = { themes: [{ name: 'light', scheme: 'light' }], tokens: [{ role: 'accent', kind: 'color', value: evil }, { role: 'font-body', kind: 'font', value: evil }, { role: 'radius', kind: 'radius', value: evil }] };
  const r = lookCss({ style: 'mine' }, { styles, project });
  assert.doesNotMatch(r.css, /[^-]display:|import|script|x\.example/);
  assert.equal(r.attrs['data-style'], 'survey');
  assert.ok(r.problems.length >= 6);
  assert.equal(styleOf('mine', styles).light.accent, '#123456');
  assert.equal(styleOf('constructor', styles), null);
});

test('the page sheet loads nothing, knows every style, and uses no colour of its own', () => {
  const css = baseCss().replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(css, /url\(|@import|#[0-9a-f]{3,8}\b(?!\w)/i);
  for (const s of STYLES) assert.ok(css.includes(`[data-style="${s.id}"]`), s.id);
  assert.equal(css.split('{').length, css.split('}').length);
});

test('each guide is short and names the HTML that the sheet draws', () => {
  for (const s of STYLES) {
    const g = guideOf(s.id);
    assert.ok(g.startsWith(`# ${s.id}`) && g.includes('class="stats"'));
    assert.ok(Buffer.byteLength(g) <= 2560, `${s.id}: ${Buffer.byteLength(g)} bytes`);
  }
  assert.equal(guideOf('nope'), '');
});

test('every face has its files and its licence, and no file is left over', () => {
  const wanted = new Set();
  for (const [family, f] of Object.entries(FONTS)) {
    assert.match(readFileSync(join(FONT_DIR, f.licence), 'utf8'), /SIL OPEN FONT LICENSE Version 1\.1/, family);
    wanted.add(f.licence);
    for (const { file } of f.files) { assert.equal(readFileSync(join(FONT_DIR, file)).toString('latin1', 0, 4), 'wOF2', file); wanted.add(file); }
  }
  for (const s of STYLES) assert.ok(FONTS[s.fonts.head] && FONTS[s.fonts.body], s.id);
  assert.deepEqual(readdirSync(FONT_DIR).filter((f) => !wanted.has(f)), []);
  assert.ok([...wanted].filter((f) => f.endsWith('.woff2')).reduce((n, f) => n + statSync(join(FONT_DIR, f)).size, 0) < 1_600_000);
  assert.ok(existsSync(join(FONT_DIR, '../CREDITS.md')));
});

test('the colour reader knows the CSS forms', () => {
  assert.deepEqual(parseColour('#abc'), { hex: '#aabbcc', alpha: 1 });
  assert.equal(parseColour('hsl(0 100% 50%)').hex, '#ff0000');
  assert.equal(parseColour('oklch(62.8% 0.2577 29.23)').hex, '#ff0000');
  assert.equal(parseColour('lab(54.29 80.8 69.89)').hex, '#ff0000');
  assert.equal(parseColour('rgb(255 0 0 / 50%)').alpha, 0.5);
  for (const bad of ['', 'constructor', '#12345', 'rgb(1,2)', 'rgb(url(x))', 'white at 30%']) assert.equal(parseColour(bad), null, bad);
});

test('the lint finds the generic signs, and is quiet on a plain page', () => {
  const plain = '<h1>Payment is charged once</h1><p>Lead.</p><table><tr><td>1</td></tr></table><h2>Why</h2><p>x</p><style>.a{color:var(--accent);background:color-mix(in oklab,var(--ink) 4%,#fff)}</style>';
  assert.deepEqual(lookProblems(plain), []);
  const page = `<style>.c{border-left:4px solid #7c3aed;padding:8px}.k{text-transform:uppercase}h1{background:linear-gradient(90deg,#7c3aed,#ec4899);background-clip:text}@media (min-width:1px){body{font-family:Inter}}</style>
    <h1>🚀 Fast</h1><div>${'<div class="card"><h3>A</h3><p>b</p></div>'.repeat(3)}</div>${'<p class="k">Why</p><h2>01 Reason</h2><p>x</p>'.repeat(3)}`;
  const ids = lookProblems(page).map((p) => p.id);
  for (const id of ['raw-colour', 'own-face', 'gradient-text', 'side-stripe', 'purple-gradient', 'equal-cards', 'small-labels', 'numbered-headings', 'emoji-heading']) assert.ok(ids.includes(id), id);
  assert.ok(lookProblems(page).every((p) => p.message && p.fix && p.blocks === false));
});

test('the lint sees the same skeleton again, whatever the words', () => {
  const page = (w) => `<h1>${w}</h1><p>${w}</p><table><tr><td>${w}</td></tr></table>${`<section><h2>${w}</h2><p>${w} ${w}</p><figure></figure></section>`.repeat(3)}`;
  const hit = lookProblems(page('one'), { recent: ['<p>x</p>', { title: 'Release 4', shape: pageShape(page('two words')) }] }).find((p) => p.id === 'same-skeleton');
  assert.match(hit.message, /100%.*“Release 4”/);
  assert.equal(lookProblems(page('one'), { recent: ['<h1>a</h1><ul><li>b</li></ul><pre>c</pre><aside>d</aside><p>e</p><h2>f</h2>'] }).length, 0);
});

test('the lint and the import stay fast on broken input', () => {
  const start = Date.now();
  for (const s of ['<a ', '<style', '<div>', '{', 'a{', '"', '<p "', 'rgb(', '/*']) { lookProblems(s.repeat(40_000)); styleFromCss(s.repeat(40_000)); lookProblems(`<style>${s.repeat(40_000)}`); }
  for (const bad of [null, undefined, 4, {}, []]) { lookProblems(bad); styleFromCss(bad); styleFromTokens(bad); }
  assert.ok(Date.now() - start < 6000);
});

test('a site sheet becomes a pack that can be read', () => {
  const { style, problems } = styleFromCss(':root{--background:0 0% 100%;--foreground:222 47% 11%;--primary:262 83% 58%;--accent:210 40% 96%;--accent-foreground:222 47% 11%;--radius:.5rem;--font-sans:"Acme Sans",sans-serif}.dark{--background:222 84% 5%;--foreground:210 40% 98%}@media print{:root{--background:0 100% 50%}}', { name: 'Acme', layout: 'exhibit' });
  assert.deepEqual(problems, []);
  assert.equal(style.id, 'acme');
  assert.equal(style.layout, 'exhibit');
  assert.equal(style.light.ground, '#ffffff');
  assert.equal(style.dark.ground, '#020817');
  assert.equal(style.radius, 8);
  assert.ok(contrast(style.dark.accent, style.dark.ground) >= 4.5);
  assert.deepEqual(lookCss({ style: 'acme' }, { styles: { acme: style } }).problems, []);
  assert.equal(styleFromCss('p{margin:0}').style, null);
});

test('DTCG tokens become a pack, with their references', () => {
  const doc = (ground, text) => ({ color: { $type: 'color', ground: { $value: ground }, brand: { $value: { hex: '#ff5500' } }, text: { $value: '{color.pure}' }, pure: { $value: text } }, font: { body: { $type: 'fontFamily', $value: ['Foo Bar', 'serif'] } } });
  const { style } = styleFromTokens({ light: doc('#ffffff', '#111111'), dark: doc('#101010', '#fafafa') }, { name: 'ledger' });
  assert.equal(style.id, 'ledger-own');
  assert.equal(style.light.ink, '#111111');
  assert.equal(style.dark.ink, '#fafafa');
  assert.equal(style.fonts.body, '"Foo Bar", serif');
  assert.ok(contrast(style.light.accent, '#ffffff') >= 4.5);
});
