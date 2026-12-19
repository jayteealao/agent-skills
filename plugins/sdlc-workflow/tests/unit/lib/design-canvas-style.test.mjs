// The style of the canvas: one palette, one scale of text sizes, one scale of corners, and a theme
// that changes the interface and never a design.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { CANVAS_FILE_RE } from '../../../lib/design-server.mjs';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'skills', 'wf', 'canvas');
const read = (name) => readFileSync(join(DIR, name), 'utf8').replace(/\r\n/g, '\n');
const bare = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const base = bare(read('canvas.css'));
const rootAt = base.indexOf(':root {');
const root = base.slice(rootAt, base.indexOf('\n}', rootAt));
const SHEETS = { 'canvas.css': base.replace(root, ''), ...Object.fromEntries(['canvas-screen.css', 'canvas-library.css', 'canvas-shell.css'].map((n) => [n, bare(read(n))])) };

test('a colour, a text size and a corner come from the names of canvas.css', () => {
  for (const [name, css] of Object.entries(SHEETS)) {
    for (const [, body] of css.replace(/url\("[^"]*"\)/g, 'url()').matchAll(/\{([^{}]*)\}/g)) {
      for (const line of body.split(';').map((x) => x.trim()).filter(Boolean)) {
        assert.doesNotMatch(line, /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(|:\s*(?:white|black)\b/i, `${name}: ${line}`);
        if (/^(?:font|font-size):/.test(line)) assert.doesNotMatch(line.replace(/\/[\d.]+/, ''), /[1-9][\d.]*(?:px|rem|em|pt)/, `${name}: ${line}`);
        if (/^border(?:-[a-z]+)*-radius:/.test(line)) assert.doesNotMatch(line, /[1-9][\d.]*(?:px|%|rem|em)/, `${name}: ${line}`);
      }
    }
  }
  const all = Object.values(SHEETS).join('\n') + root;
  const named = new Set([...all.matchAll(/(--[a-z0-9-]+):/g)].map((m) => m[1]));
  for (const [, name, value] of root.matchAll(/(--[a-z0-9-]+):([^;]*);/g)) assert.ok(!value.includes(`var(${name})`), `${name} is not its own value`);
  for (const [, name, fallback] of all.matchAll(/var\((--[a-z0-9-]+)(,)?/g)) assert.ok(named.has(name) || fallback, `${name} has a value`);
  assert.deepEqual([...root.matchAll(/--fs-(\d+): (\d+)px/g)].map((m) => [m[1], m[2]]).filter(([a, b]) => a !== b), []);
});

/** The light and the dark value of each colour name that is one plain hex or one `light-dark()` of two. */
const colours = Object.fromEntries([...root.matchAll(/(--[a-z0-9-]+): (?:light-dark\((#[0-9a-f]{6}), (#[0-9a-f]{6})\)|(#[0-9a-f]{6}));/g)].map((m) => [m[1], [m[2] ?? m[4], m[3] ?? m[4]]]));
const light = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('the text of the interface has a contrast of 4.5 or more in both themes', () => {
  const pairs = [...['--ink', '--pencil'].flatMap((t) => ['--surface', '--sunk', '--field', '--ground'].map((g) => [t, g])),
    ['--ink', '--raised'], ['--focus', '--surface'], ['--accent-ink', '--accent-soft'], ['--on-accent', '--accent-fill'], ['--on-accent', '--alert'], ['--surface', '--ink'],
    ['--ok-ink', '--ok-bg'], ['--ok-ink', '--surface'], ['--new-ink', '--new-bg'], ['--fail-ink', '--fail-bg'], ['--fail-ink', '--surface'], ['--note-fg', '--note-bg'], ['--note-ink', '--note']];
  for (const [text, ground] of pairs) for (const i of [0, 1]) {
    const c = contrast(colours[text][i], colours[ground][i]);
    assert.ok(c >= 4.5, `${text} on ${ground}, ${i ? 'dark' : 'light'}: ${c.toFixed(2)}`);
  }
});

test('the theme changes the interface only: a page in a frame follows the system, and a mounted page starts anew', () => {
  assert.match(root, /color-scheme: light dark;/);
  assert.match(base, /:root\[data-ui-theme="light"\] \{ color-scheme: light; \}\n:root\[data-ui-theme="dark"\] \{ color-scheme: dark; \}/);
  assert.match(base, /iframe, img \{ color-scheme: light; \}\n@media \(prefers-color-scheme: dark\) \{ iframe, img \{ color-scheme: dark; \} \}/);
  // That is the one question to the system: a colour has both of its values in one place.
  assert.equal((base + Object.values(SHEETS).slice(1).join('')).split('prefers-color-scheme').length - 1, 1);
  assert.match(read('canvas-mount.js'), /:host\{all:initial;/);
  assert.match(read('index.html'), /<select id="ui-theme">/);
});

test('the font of the canvas has a name of its own, its licence, and comes from the server', () => {
  assert.match(base, /@font-face \{ font-family: "Canvas UI"; src: url\("canvas-ui\.woff2"\)/);
  assert.doesNotMatch(Object.values(SHEETS).join('\n') + root, /\bInter\b/);
  assert.ok(existsSync(join(DIR, 'canvas-ui.woff2')));
  assert.match(read('canvas-ui-font-license.txt'), /SIL OPEN FONT LICENSE Version 1\.1/);
  assert.ok(CANVAS_FILE_RE.test('canvas-ui.woff2'));
  assert.ok(!CANVAS_FILE_RE.test('canvas-ui-font-license.txt'));
});
