// What the server sends for a page of an artifact.
//
// The stored file is what the writer wrote. At serve time the server adds what the page needs to
// live in the viewer: the look (the variables and the sheet of its style), the drawn charts and
// diagrams, the runtime of a film or a deck, and the bridge. So a new look, a better chart or a
// repaired player reaches every old version, and no version ever changes.
//
// Every page runs with no origin, by the header of its answer. It loads the files of its own
// version and of the shared folder, and nothing else: no other project, no route, no network.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { cleanLook, lookCss, styleOf } from './artifact-styles/index.mjs';
import { expand } from './charts/index.mjs';
import { KINDS, fileOf, readHead } from './artifacts.mjs';
import { readTokenModel, surfaceDir } from './design-surface.mjs';
import { readPersonal } from './artifact-personal.mjs';

export const ROOM_DIR = fileURLToPath(new URL('../skills/wf/artifact/', import.meta.url));
const LIB = fileURLToPath(new URL('.', import.meta.url));
/** The shared files that a page may load, by their address below `/artifact/`. */
export const PAGE_ASSETS = Object.freeze({
  'bridge.js': join(ROOM_DIR, 'bridge.js'), 'deck.js': join(ROOM_DIR, 'deck.js'), 'kit.js': join(ROOM_DIR, 'kit.js'), 'kit.css': join(ROOM_DIR, 'kit.css'),
  'film.js': join(LIB, 'film', 'runtime.js'), 'charts.js': join(LIB, 'charts', 'client.js'), 'charts.css': join(LIB, 'charts', 'charts.css'), 'base.css': join(LIB, 'artifact-styles', 'base.css'),
});

/**
 * The headers of a page or a file of an artifact. `origin` is the address that the browser used,
 * `base` the folder of the version. The sources are spelled out, not `'self'`: a page with no
 * origin has no self, and the whole server is more than a page may load.
 * A page may fetch the files of its own version, and nothing else.
 */
export function pageHeaders(origin, base) {
  const from = `${origin}${base} ${origin}/artifact/`;
  return {
    'content-security-policy': `sandbox allow-scripts; default-src 'none'; script-src ${from} 'unsafe-inline' 'wasm-unsafe-eval'; style-src ${from} 'unsafe-inline'; img-src ${from} data: blob:; font-src ${from} data:; media-src ${from} data: blob:; connect-src ${origin}${base}; frame-src 'none'; worker-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'`,
    // A page with no origin reads a font or a module of its own only when the file allows any page.
    // These files hold no secret of the server, and no route sends this header.
    'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin', 'referrer-policy': 'no-referrer',
  };
}

/** The style that a kind starts with when nobody chose one. */
const FIRST_STYLE = { film: 'stage', deck: 'exhibit', dashboard: 'panel', diagram: 'survey', chart: 'newsgraphic', board: 'workshop', diff: 'listing' };

/** The look of the design system of the project, or null when it has none. Read at each call: the tokens can change. */
export function projectModel(root) {
  try { return existsSync(surfaceDir(root)) ? readTokenModel(root) : null; } catch { return null; }
}

/**
 * The look of a version, layer by layer: the style of the kind, the defaults of the person, what
 * the writer chose for this version, what the person chose for this artifact, and what this view
 * tries now. Each layer holds only what it changes.
 */
export function lookOf(head, version, tried = null, personal = readPersonal()) {
  const layers = [{ style: FIRST_STYLE[head.kind] ?? 'ledger' }, personal.look, version?.look, head.look, tried];
  const merged = {};
  for (const l of layers) for (const [k, v] of Object.entries(l ?? {})) if (v !== undefined) merged[k] = v;
  // A style that the person saved holds their choices too: they stand under every later choice.
  const own = personal.styles[merged.style]?.look;
  if (own) for (const [k, v] of Object.entries(own)) if (k !== 'style' && !layers.some((l) => l && Object.hasOwn(l, k) && l[k] !== undefined)) merged[k] = v;
  return cleanLook(merged, { styles: personal.styles });
}

/**
 * The sheet and the attributes of a look: `{ css, attrs, dark, ground, accent, problems }`. With no
 * mode a page follows its reader, but a style that was drawn for the dark stays dark. `scheme` is
 * the one of the reader, for what is drawn around the page.
 */
export function wearLook(root, look, personal = readPersonal(), scheme = null) {
  const mode = look.mode ?? (styleOf(look.style, personal.styles)?.darkFirst ? 'dark' : scheme);
  return lookCss(mode ? { ...look, mode } : look, { fontBase: '/artifact/fonts/', project: look.project === false ? null : projectModel(root), styles: personal.styles });
}

const attr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const FILM_RE = /\bdata-film\b/i;
const DECK_RE = /\bdata-slide\b/i;
const KIT_RE = /<wf-[a-z]|\bdata-(?:step|open|edit)\b/i;

/**
 * The page as the browser gets it. `read(name)` gives the text of a file of the version, for the
 * data of a chart. Returns `{ html, problems }`: the problems are of the charts and the look.
 */
export function composePage(html, { kind = 'page', worn, read = () => null, bridge = true, text = 1 } = {}) {
  const drawn = expand(String(html), { read, text });
  let out = drawn.html;
  const film = FILM_RE.test(out);
  const deck = !film && (kind === 'deck' || DECK_RE.test(out));
  const plain = /<html\b[^>]*\bdata-look\s*=\s*["']?own/i.test(out);
  const script = (name) => `<script src="/artifact/${name}"></script>`;
  const head = [
    /<meta\b[^>]*charset/i.test(out) ? '' : '<meta charset="utf-8">',
    /<meta\b[^>]*name\s*=\s*["']?viewport/i.test(out) ? '' : '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<script>for(const [k,v] of ${JSON.stringify(Object.entries(worn.attrs ?? {})).replace(/</g, '\\u003c')})v!==null&&document.documentElement.setAttribute(k,v)</script>`,
    bridge ? script('bridge.js') : '',
    // The sheet of the style stands in a layer: any rule of the page itself is stronger.
    plain ? '' : `<style>@layer wf;@import url("/artifact/base.css") layer(wf);</style>`,
    drawn.charts ? '<link rel="stylesheet" href="/artifact/charts.css">' : '',
    KIT_RE.test(out) ? '<link rel="stylesheet" href="/artifact/kit.css">' : '',
    `<style id="wf-look">${worn.css}</style>`,
    film ? script('film.js') : '', deck ? script('deck.js') : '',
  ].join('');
  const foot = [drawn.charts ? script('charts.js') : '', KIT_RE.test(out) ? script('kit.js') : ''].join('');
  const at = /<head\b[^>]*>/i.exec(out);
  const doc = /^\s*(?:<!--[\s\S]*?-->\s*)*<!doctype[^>]*>/i.exec(out);
  if (at) out = out.slice(0, at.index + at[0].length) + head + out.slice(at.index + at[0].length);
  else { const cut = doc ? doc[0].length : 0; const open = /^\s*<html\b[^>]*>/i.exec(out.slice(cut)); const n = cut + (open ? open[0].length : 0); out = `${doc ? '' : '<!doctype html>'}${out.slice(0, n)}${head}${out.slice(n)}`; }
  if (foot) { const end = out.toLowerCase().lastIndexOf('</body>'); out = end < 0 ? out + foot : out.slice(0, end) + foot + out.slice(end); }
  return { html: out, problems: drawn.problems };
}

/** The page of a version in a look, ready to send. `tried` is the look of this view only. */
export function versionPage(root, id, version, { path = 'index.html', tried = null, bridge = true } = {}) {
  const head = readHead(root, id);
  const abs = fileOf(root, id, version, path);
  if (!head || !abs) return null;
  const { look, problems } = lookOf(head, version, tried);
  const worn = wearLook(root, look);
  const read = (name) => { const f = fileOf(root, id, version, String(name)); return f ? readFileSync(f, 'utf8') : null; };
  const page = composePage(readFileSync(abs, 'utf8'), { kind: head.kind, worn, read, bridge, text: look.text === 2 ? 1.14 : 1 });
  return { html: page.html, look, worn, problems: [...problems, ...(worn.problems ?? []), ...page.problems] };
}

/** The shape of the frame of an artifact on the wall, width by height. */
export const FRAME = Object.freeze({ page: 0.78, chart: 1.45, diagram: 1.45, dashboard: 1.5, diff: 1.1, tool: 1, film: 16 / 9, deck: 16 / 9, board: 1.5, checklist: 0.8, sheet: 1.5 });
export const lineOf = (kind) => KINDS[kind]?.line ?? 'versions';
export { attr as escapeAttr };
