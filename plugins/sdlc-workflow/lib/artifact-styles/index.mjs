// The styles of artifacts: 14 packs, the choices of a person on top, and the CSS of a look.
//
// A pack is data: two sets of colours, two faces, a few numbers, and words of a closed grammar.
// `lookCss` writes the variables and the root attributes; base.css (`baseCss()`) draws plain HTML
// from them; charts, diagrams and films read the same variables. So a page changes its look with no
// change of its HTML.
//
// The order of a value: pack, then the project's design system, then the choices of the look. After
// the merge every text colour is checked on the ground and the surface, and moved when it cannot be
// read. A bad value never throws: it is moved or dropped, and `problems` says so.

import { readFileSync } from 'node:fs';

import { valueProblem } from '../design-tokens.mjs';
import { contrast, distance, inkOn, luminance, mix, parseColour, readable, solveSeries } from './colour.mjs';

const freeze = (o) => { for (const v of Object.values(o)) if (v && typeof v === 'object') freeze(v); return Object.freeze(o); };

/** The words of the grammar. A pack chooses words and invents none, so each style works with each chart and film. */
export const GRAMMAR = freeze({
  rule: ['line', 'gap', 'box', 'band'],
  chart: ['ruled', 'thin', 'solid', 'round', 'segment', 'soft', 'heavy', 'glow', 'pin', 'hatch', 'halftone', 'unit'],
  diagram: ['box', 'plain', 'track', 'cell', 'map', 'lane', 'slab', 'lit', 'plate', 'sketch', 'overlap', 'chunk'],
  pace: ['still', 'measured', 'conveyed', 'crisp', 'stamped', 'cinematic', 'focused', 'hand', 'printed', 'springy'],
  motion: ['off', 'calm', 'full'],
});

const COLOURS = ['ground', 'surface', 'ink', 'quiet', 'line', 'accent', 'onAccent', 'series2', 'series3', 'series1', 'good', 'warn', 'bad'];
const set = (list) => Object.fromEntries(COLOURS.map((k, i) => [k, list[i]]));
const pack = (id, line, use, type, radius, words, light, dark, darkFirst = false) => ({
  id, line, use, layout: id, fonts: { head: type[0], body: type[1] }, weight: type[2], scale: type[3], caps: type[4] === 'caps', radius,
  rule: words[0], chart: words[1], diagram: words[2], pace: words[3], darkFirst, light: set(light), dark: set(dark),
});

/** The 14 packs. Three series colours each: a fourth series is named beside its line, or goes into "Other". */
export const STYLES = freeze([
  pack('ledger', 'Every fact has a row', 'reports, reviews, audits', ['Libre Franklin', 'Libre Franklin', 700, 0.92], 0, ['line', 'ruled', 'box', 'still'],
    ['#f8fbf9', '#f2f4f2', '#161c17', '#656f66', '#d3d7d4', '#17653c', '#ffffff', '#2566a9', '#cc7200', '#05653a', '#047e39', '#906606', '#bd413f'],
    ['#111814', '#1c221e', '#e7ede9', '#839088', '#2e3531', '#72d699', '#0e1310', '#3e7fc3', '#847921', '#2bb16e', '#4ac06c', '#d49807', '#f97770']),
  pack('monograph', 'One argument, read slowly', 'proposals, research, long explanations', ['Literata', 'Literata', 600, 1], 2, ['gap', 'thin', 'plain', 'still'],
    ['#f4f7fb', '#ffffff', '#141b23', '#646d76', '#d0d3d6', '#264a8e', '#ffffff', '#8d7922', '#ab5a8f', '#2f4f98', '#00823a', '#946900', '#bd413f'],
    ['#15181e', '#1f2329', '#e8ebf1', '#868d97', '#32363c', '#9ebef8', '#0f1216', '#816e10', '#cc825b', '#7596d8', '#4ac06c', '#d49807', '#f97770']),
  pack('newsgraphic', 'The chart is the story', 'findings, results, post-mortems', ['Schibsted Grotesk', 'Newsreader', 800, 1.12], 0, ['line', 'solid', 'box', 'measured'],
    ['#fcfcfa', '#f4f3f0', '#1c1a15', '#706c60', '#d9d7d3', '#be222a', '#ffffff', '#06978d', '#986d1e', '#aa1624', '#047e39', '#906606', '#bd413f'],
    ['#1c1a19', '#272523', '#efeae6', '#988d84', '#3a3735', '#ff7f71', '#16100f', '#0281ce', '#996f20', '#e46d68', '#4ac06c', '#d49807', '#f97770']),
  pack('exhibit', 'A claim, its proof, its source', 'decision papers, options, business cases', ['Aleo', 'Public Sans', 600, 0.95], 0, ['band', 'ruled', 'box', 'measured'],
    ['#ffffff', '#f1f4f6', '#181b1d', '#636d76', '#d7dbde', '#09466f', '#ffffff', '#b26326', '#3d8ece', '#11588a', '#047e39', '#906606', '#bd413f'],
    ['#111921', '#1b242c', '#e7ecf0', '#838e97', '#2d373f', '#87c6f2', '#0e1216', '#aa5b1d', '#a6992d', '#539fd1', '#4ac06c', '#d49807', '#f97770']),
  pack('timetable', 'Find your place, then go', 'roadmaps, processes, migrations', ['Overpass', 'Overpass', 800, 1], 99, ['gap', 'round', 'track', 'conveyed'],
    ['#ffffff', '#f2f4f6', '#191b1d', '#656d76', '#d8dbdf', '#0e4ec8', '#ffffff', '#ab800e', '#0e98ab', '#1a4cd0', '#047e39', '#906606', '#bd413f'],
    ['#10141a', '#1a1e25', '#e8ebf1', '#838994', '#2c3038', '#6dadff', '#0f1216', '#bb8f29', '#29aaae', '#4490fe', '#4ac06c', '#d49807', '#f97770'], true),
  pack('panel', 'Read at arm’s length', 'monitoring, live runs', ['B612', 'B612', 700, 0.74], 2, ['box', 'segment', 'cell', 'crisp'],
    ['#e9ebee', '#f2f4f5', '#151c21', '#5d6870', '#c4c8cb', '#056070', '#ffffff', '#3b953f', '#895906', '#0688a7', '#017b37', '#8c6306', '#ba3e3c'],
    ['#0c1013', '#161a1d', '#e7ecf0', '#7d8890', '#282c2f', '#54e2e9', '#0c1313', '#1cb52f', '#996f20', '#29aaae', '#4ac06c', '#d49807', '#f97770'], true),
  pack('survey', 'The system as terrain', 'architecture, code base tours', ['Alegreya Sans', 'Alegreya Sans', 700, 1.1], 14, ['gap', 'soft', 'map', 'measured'],
    ['#f1f5ee', '#fbfcf9', '#171d10', '#686e63', '#cdd1ca', '#9d381f', '#ffffff', '#2f88b4', '#437d44', '#952803', '#047e39', '#906606', '#bd413f'],
    ['#14201c', '#1f2b26', '#e6edea', '#889690', '#313e39', '#f59569', '#16100e', '#2b85b1', '#6da86c', '#eb6c0e', '#4ac06c', '#d49807', '#f97770']),
  pack('listing', 'The code is the text', 'code walks, changes, protocols', ['Roboto Serif', 'Roboto Serif', 600, 1], 4, ['line', 'solid', 'lane', 'crisp'],
    ['#f8f8fb', '#ffffff', '#191a21', '#6c6e79', '#d3d4d8', '#623bab', '#ffffff', '#05724d', '#cc7200', '#6138b0', '#00823a', '#946900', '#bd413f'],
    ['#15151c', '#202027', '#eaeaf0', '#8b8b97', '#32323a', '#c3b0fd', '#121116', '#52ab83', '#d87d1c', '#9a8ad2', '#4ac06c', '#d49807', '#f97770']),
  pack('poster', 'One sentence a screen', 'talks, launches, announcements', ['Big Shoulders Display', 'Archivo', 800, 1.75, 'caps'], 0, ['band', 'heavy', 'slab', 'stamped'],
    ['#fadc7d', '#f4e6b9', '#201a09', '#615d52', '#d6b858', '#940308', '#ffffff', '#2d5bca', '#298144', '#952519', '#007132', '#815b04', '#af3433'],
    ['#22110e', '#2d1b18', '#f0e9e8', '#978886', '#412d2a', '#f0c13e', '#13110d', '#c63a2a', '#339978', '#b59228', '#4ac06c', '#d49807', '#f97770']),
  pack('stage', 'One lit object', 'films, reveals, a product shown', ['Red Hat Display', 'Red Hat Text', 800, 1.1], 10, ['gap', 'glow', 'lit', 'cinematic'],
    ['#eae7e5', '#f1f0ef', '#201914', '#6b6159', '#c7c3c0', '#873d02', '#ffffff', '#1982bc', '#1b9247', '#8d3d00', '#057836', '#896105', '#b63b39'],
    ['#080706', '#12100f', '#efeae6', '#8f847c', '#24211f', '#ffb161', '#15110d', '#16a1e9', '#58ac6d', '#d48101', '#4ac06c', '#d49807', '#f97770'], true),
  pack('specimen', 'One thing, closely', 'a component, an API object, a term', ['EB Garamond', 'Hanken Grotesk', 600, 1.2], 3, ['line', 'pin', 'plate', 'focused'],
    ['#f2f6f6', '#fcfefe', '#131d1d', '#606f70', '#cdd2d2', '#055959', '#ffffff', '#9b4796', '#6d8018', '#029b9f', '#00823a', '#946900', '#bd413f'],
    ['#151c1c', '#202726', '#e5edec', '#839391', '#323a39', '#7ecfc9', '#0d1313', '#bc3db5', '#839a0d', '#2caba7', '#4ac06c', '#d49807', '#f97770']),
  pack('workshop', 'Still open to change', 'brainstorms, early options', ['Shantell Sans', 'Shantell Sans', 700, 0.96], 10, ['gap', 'hatch', 'sketch', 'hand'],
    ['#fcfcfa', '#f4f3f0', '#1c1b14', '#6e6c60', '#d8d8d3', '#005bb3', '#ffffff', '#87276b', '#1d783c', '#1c59ae', '#047e39', '#906606', '#bd413f'],
    ['#1c2023', '#272a2e', '#e7ecf0', '#8d96a0', '#3a3d41', '#7cbdff', '#0e1216', '#8f7b24', '#18b456', '#5a9ae1', '#4ac06c', '#d49807', '#f97770']),
  pack('overprint', 'Two inks and what they make', 'culture, events, a zine', ['Familjen Grotesk', 'Familjen Grotesk', 700, 1.25], 0, ['band', 'halftone', 'overlap', 'printed'],
    ['#f6f3ee', '#fdfbf9', '#201a0f', '#716b60', '#d2cfca', '#3d3cc1', '#ffffff', '#db2a36', '#258e6e', '#3e36c4', '#047e39', '#906606', '#bd413f'],
    ['#1e1d2d', '#282839', '#eaeaf0', '#9494a0', '#3b3b4d', '#b0b7ff', '#111116', '#d14052', '#3cae7f', '#8c8ed6', '#4ac06c', '#d49807', '#f97770']),
  pack('blocks', 'Learn by moving things', 'quizzes, teaching, calculators', ['Fredoka', 'Nunito Sans', 600, 1.05], 18, ['box', 'unit', 'chunk', 'springy'],
    ['#ecf9fe', '#ffffff', '#081e24', '#616e73', '#c8d5d9', '#1957d2', '#ffffff', '#b5811c', '#1d783c', '#1e51d5', '#00823a', '#946900', '#bd413f'],
    ['#1c263d', '#263149', '#e8ebf1', '#999eaa', '#39455e', '#7dcffe', '#0d1215', '#ad7a0d', '#58ac6d', '#32a2d8', '#4ac06c', '#d49807', '#f97770']),
]);
const BUILT_IN = new Map(STYLES.map((p) => [p.id, p]));
const DEFAULT = STYLES[0];

/* ───────────────────────── the faces ───────────────────────── */

const face = (slug, serif, ...files) => ({ serif, licence: `${slug}.OFL.txt`, files: files.map(([weight, tail = '', style = 'normal']) => ({ file: `${slug}${tail}.woff2`, weight, style })) });
/** The faces that ship with the plugin: the files of each family and its licence. */
export const FONTS = freeze({
  'Libre Franklin': face('libre-franklin', false, ['400 800'], ['400 800', '-italic', 'italic']),
  Literata: face('literata', true, ['400 700'], ['400 700', '-italic', 'italic']),
  'Schibsted Grotesk': face('schibsted-grotesk', false, ['400 900']),
  Newsreader: face('newsreader', true, ['400 700'], ['400 700', '-italic', 'italic']),
  Aleo: face('aleo', true, ['600', '-600']),
  'Public Sans': face('public-sans', false, ['400 700'], ['400 700', '-italic', 'italic']),
  Overpass: face('overpass', false, ['400 900']),
  B612: face('b612', false, ['400', '-400'], ['700', '-700']),
  'Alegreya Sans': face('alegreya-sans', false, ['400', '-400'], ['700', '-700'], ['400', '-400-italic', 'italic']),
  'Roboto Serif': face('roboto-serif', true, ['400 700'], ['400 700', '-italic', 'italic']),
  'Big Shoulders Display': face('big-shoulders-display', false, ['600 900']),
  Archivo: face('archivo', false, ['400 700']),
  'Red Hat Display': face('red-hat-display', false, ['500 900']),
  'Red Hat Text': face('red-hat-text', false, ['400 700']),
  'EB Garamond': face('eb-garamond', true, ['400 700'], ['400 700', '-italic', 'italic']),
  'Hanken Grotesk': face('hanken-grotesk', false, ['400 700']),
  'Shantell Sans': face('shantell-sans', false, ['400 800']),
  'Familjen Grotesk': face('familjen-grotesk', false, ['400 700']),
  Fredoka: face('fredoka', false, ['400 700']),
  'Nunito Sans': face('nunito-sans', false, ['400 800']),
});
const MONO = 'ui-monospace, "Cascadia Mono", "SF Mono", Menlo, Consolas, monospace';
const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';
const GENERIC = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded', 'math', 'emoji']);

/** The names of a font list, or null when one of them is no plain family name. */
export function familiesOf(value) {
  if (typeof value !== 'string' || valueProblem('font', value)) return null;
  const names = value.split(',').map((n) => n.trim().replace(/^(["'])(.*)\1$/, '$2').trim());
  return names.length <= 12 && names.every((n) => /^[A-Za-z0-9][A-Za-z0-9 _.-]{0,59}$|^-apple-system$/.test(n)) ? names : null;
}
/** A font list as CSS: each name in quotes, with a generic family at the end. */
function stackOf(value) {
  const names = familiesOf(value) ?? ['system-ui'];
  const out = names.map((n) => (GENERIC.has(n) || n === '-apple-system' ? n : `"${n}"`));
  if (!GENERIC.has(names.at(-1))) out.push(...(FONTS[names[0]]?.serif ? ['Georgia', 'serif'] : ['system-ui', 'sans-serif']));
  return out.join(', ');
}

/* ───────────────────────── a pack that a person or an import made ───────────────────────── */

const isObject = (o) => Boolean(o) && typeof o === 'object' && !Array.isArray(o);
const isId = (id) => typeof id === 'string' && /^[a-z][a-z0-9-]{0,40}$/.test(id);
const own = (o, k) => (isObject(o) && Object.hasOwn(o, k) ? o[k] : undefined);
const short = (v) => { let s; try { s = typeof v === 'string' ? v : JSON.stringify(v); } catch { s = typeof v; } return String(s).replace(/\s+/g, ' ').slice(0, 40); };

/** A number inside its range; a value that is none gives the default. Says what it changed. */
function inRange(value, lo, hi, fallback, name, problems, whole = true) {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value)) { problems.push(`${name}: "${short(value)}" is no number, so it is ${fallback ?? 'the one of the style'}`); return fallback; }
  const n = Math.min(hi, Math.max(lo, whole ? Math.round(value) : value));
  if (n !== value) problems.push(`${name}: ${value} is not in ${lo} to ${hi}${whole ? ' as a whole number' : ''}, so it is ${n}`);
  return n;
}

/** One scheme of a pack whose text can be read: each colour that fails moves, and `problems` says so. */
function settle(c, name, problems) {
  const out = { ...c };
  const dark = luminance(out.ground) < 0.18;
  if ((luminance(out.surface) < 0.18) !== dark) { out.surface = mix(dark ? '#ffffff' : '#000000', out.ground, 0.05); problems.push(`${name}: the surface is on the other side of the ground, so it is ${out.surface}`); }
  const on = [out.ground, out.surface];
  const move = (key, min, word) => {
    if (on.every((g) => contrast(out[key], g) >= min)) return;
    const to = readable(out[key], on, dark, min + 0.1);
    problems.push(`${name}: ${word} ${out[key]} cannot be read on the ground or the surface, so it is ${to}`);
    out[key] = to;
  };
  move('ink', 4.5, 'the text');
  move('quiet', 4.5, 'the quiet text');
  move('accent', 4.5, 'the accent');
  for (const k of ['good', 'warn', 'bad']) move(k, 4.5, `the colour "${k}"`);
  for (const k of ['series1', 'series2', 'series3']) move(k, 3, `the series colour ${k.slice(-1)}`);
  if (contrast(out.onAccent, out.accent) < 4.5) { out.onAccent = inkOn(out.accent); problems.push(`${name}: the text on the accent could not be read, so it is ${out.onAccent}`); }
  return out;
}

/** A pack from outside this file, with every value through a strict grammar. Returns `{ style, problems }`; a value that fails comes from `ledger` or from the layout it names. */
export function cleanStyle(raw, id = raw?.id) {
  const problems = [];
  if (!isObject(raw)) return { style: null, problems: [`the style "${short(id)}" is no object`] };
  if (!isId(id)) return { style: null, problems: [`"${short(id)}" is no style name: use small letters, digits and -`] };
  const base = BUILT_IN.get(raw.layout) ?? DEFAULT;
  if (raw.layout !== undefined && !BUILT_IN.has(raw.layout)) problems.push(`${id}: there is no layout "${short(raw.layout)}", so it is ${base.id}`);
  const text = (v, fallback) => (typeof v === 'string' && v.trim() ? v.replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 120) : fallback);
  const word = (key) => { const v = raw[key]; if (v === undefined || GRAMMAR[key].includes(v)) return v ?? base[key]; problems.push(`${id}: "${short(v)}" is no word for ${key}, so it is ${base[key]}`); return base[key]; };
  const font = (key) => { const v = own(raw.fonts, key); if (v === undefined) return base.fonts[key]; if (familiesOf(v)) return v; problems.push(`${id}: the ${key} font "${short(v)}" is no font list, so it is ${base.fonts[key]}`); return base.fonts[key]; };
  const scheme = (name) => {
    const out = {};
    for (const key of COLOURS) {
      const v = own(raw[name], key);
      const c = v === undefined ? null : parseColour(v);
      if (v !== undefined && !c) problems.push(`${id}: "${short(v)}" is no colour for ${key} (${name})`);
      out[key] = c ? (c.alpha < 1 ? mix(c.hex, parseColour(own(raw[name], 'ground'))?.hex ?? base[name].ground, c.alpha) : c.hex) : base[name][key];
    }
    return settle(out, `${id} ${name}`, problems);
  };
  const style = freeze({
    id, line: text(raw.line, base.line), use: text(raw.use, base.use), layout: base.id, fonts: { head: font('head'), body: font('body') },
    weight: inRange(raw.weight, 400, 900, base.weight, `${id}: the weight of the headings`, problems), scale: inRange(raw.scale, 0.7, 1.8, base.scale, `${id}: the size of the headings`, problems, false),
    caps: typeof raw.caps === 'boolean' ? raw.caps : base.caps, radius: inRange(raw.radius, 0, 99, base.radius, `${id}: the corners`, problems),
    rule: word('rule'), chart: word('chart'), diagram: word('diagram'), pace: word('pace'), darkFirst: raw.darkFirst === true, light: scheme('light'), dark: scheme('dark'),
  });
  return { style, problems };
}

/** The pack with this id: a built-in one, or one of `extra` (`{ <id>: pack }`), or null. */
export function styleOf(id, extra = {}) {
  if (typeof id !== 'string') return null;
  return BUILT_IN.get(id) ?? cleanStyle(own(extra, id), id).style;
}

/* ───────────────────────── the look ───────────────────────── */

/** The choices of a person as a whole, legal look. Returns `{ look, problems }`. `styles` holds the packs of the person, by id. `project: false` stays in the look: the page then leaves the design system of the project out. */
export function cleanLook(look, { styles = {} } = {}) {
  const problems = [];
  if (look !== undefined && look !== null && !isObject(look)) problems.push('the look is no object, so it is the default one');
  const raw = isObject(look) ? look : {};
  const known = (id) => BUILT_IN.has(id) || (isId(id) && isObject(own(styles, id)));
  const out = { style: DEFAULT.id };
  if (known(raw.style)) out.style = raw.style;
  else if (raw.style !== undefined) problems.push(`there is no style "${short(raw.style)}", so it is ${DEFAULT.id}`);
  if (raw.mode === 'light' || raw.mode === 'dark') out.mode = raw.mode;
  else if (raw.mode !== undefined && raw.mode !== null) problems.push(`mode: "${short(raw.mode)}" is not light or dark, so the page follows the reader`);
  out.accent = inRange(raw.accent, 0, 3, 0, 'accent', problems);
  out.space = inRange(raw.space, 0, 2, 1, 'space', problems);
  out.text = inRange(raw.text, 0, 2, 1, 'text', problems);
  out.corners = inRange(raw.corners, 0, 24, null, 'corners', problems);
  out.motion = inRange(raw.motion, 0, 2, 1, 'motion', problems);
  if (raw.from !== undefined && raw.from !== null) {
    const from = {};
    if (!isObject(raw.from)) problems.push('from: a mix names a style for colours, layout or motion');
    else for (const key of ['colours', 'layout', 'motion']) {
      if (raw.from[key] === undefined || raw.from[key] === null) continue;
      if (known(raw.from[key])) from[key] = raw.from[key];
      else problems.push(`from.${key}: there is no style "${short(raw.from[key])}", so it stays with ${out.style}`);
    }
    if (Object.keys(from).length) out.from = from;
  }
  if (raw.project === false) out.project = false;
  const extra = Object.keys(raw).filter((k) => !['style', 'mode', 'accent', 'space', 'text', 'corners', 'motion', 'from', 'project'].includes(k));
  if (extra.length) problems.push(`a look has no ${extra.slice(0, 5).map((k) => `"${short(k)}"`).join(', ')}`);
  return { look: out, problems };
}

/* ───────────────────────── the design system of the project ───────────────────────── */

// The names that design systems use for each colour, the best name first.
const ROLE_NAMES = {
  ground: ['ground', 'background', 'bg', 'canvas', 'page', 'paper', 'base', 'surface-0'],
  surface: ['surface', 'card', 'panel', 'surface-1', 'surface-raised', 'bg-surface', 'background-secondary', 'surface-container'],
  ink: ['ink', 'text', 'foreground', 'fg', 'text-primary', 'on-background', 'on-surface', 'body', 'text-default'],
  quiet: ['quiet', 'text-quiet', 'ink-quiet', 'muted-foreground', 'text-muted', 'text-secondary', 'on-surface-variant', 'fg-muted', 'muted'],
  line: ['line', 'border', 'outline-variant', 'divider', 'hairline', 'rule', 'outline'],
  accent: ['accent', 'brand', 'primary', 'action', 'link'],
  onAccent: ['on-accent', 'accent-text', 'on-brand', 'on-primary', 'primary-foreground'],
  good: ['good', 'success', 'positive', 'ok'], warn: ['warn', 'warning', 'caution'], bad: ['bad', 'danger', 'error', 'negative', 'destructive', 'critical'],
  series1: ['series-1', 'chart-1'], series2: ['series-2', 'chart-2'], series3: ['series-3', 'chart-3'],
};

/** What a token model says about a look: `{ schemes: { light?, dark? }, fonts, radius, problems }`. Each colour is a checked hex. */
export function readProject(model) {
  const out = { schemes: {}, fonts: {}, radius: null, problems: [] };
  if (!isObject(model) || !Array.isArray(model.tokens)) return out;
  const tokens = model.tokens.filter((t) => isObject(t) && typeof t.role === 'string');
  const byName = new Map(tokens.flatMap((t) => [[`--${t.role}`, t], ...(typeof t.alias === 'string' ? [[t.alias, t]] : [])]));
  const valueIn = (t, theme) => {
    let v = own(t.values, theme) ?? t.value;
    for (let n = 0; n < 6; n += 1) { const m = /^var\(\s*(--[\w-]+)\s*(?:,[^()]*)?\)$/.exec(String(v ?? '')); if (!m) break; const next = byName.get(m[1]); if (!next) return null; v = own(next.values, theme) ?? next.value; }
    return v;
  };
  const colours = new Map(tokens.filter((t) => t.kind === 'color').map((t) => [t.role.toLowerCase().replace(/^(?:colou?r|clr|c|sys|md-sys-color)-/, ''), t]));
  // In a shadcn sheet `accent` is a soft hover ground and `primary` is the accent.
  const names = colours.has('accent-foreground') ? { ...ROLE_NAMES, accent: ['primary', 'brand', 'accent'], onAccent: ['primary-foreground', 'on-primary'] } : ROLE_NAMES;
  const themes = Array.isArray(model.themes) && model.themes.length ? model.themes.filter(isObject) : [{ name: 'default', scheme: null }];
  for (const theme of themes) {
    const found = {};
    for (const [key, list] of Object.entries(names)) {
      const t = list.map((n) => colours.get(n)).find(Boolean);
      if (!t) continue;
      const v = valueIn(t, theme.name);
      const c = parseColour(v);
      if (c) found[key] = c; else out.problems.push(`project: ${t.role} is "${short(v)}", a colour that cannot be read here, so the style gives this one`);
    }
    if (!Object.keys(found).length) continue;
    const under = found.ground?.hex ?? (theme.scheme === 'dark' ? '#000000' : '#ffffff');
    const flat = Object.fromEntries(Object.entries(found).map(([k, c]) => [k, c.alpha < 1 ? mix(c.hex, under, c.alpha) : c.hex]));
    const actual = flat.ground ? (luminance(flat.ground) < 0.18 ? 'dark' : 'light') : null;
    if (theme.scheme && actual && theme.scheme !== actual) out.problems.push(`project: the theme ${short(theme.name)} says ${theme.scheme}, but its ground is ${actual}, so it counts as ${actual}`);
    out.schemes[actual ?? theme.scheme ?? 'light'] ??= flat;
  }
  const font = (want) => { const t = tokens.filter((x) => x.kind === 'font').find((x) => want.test(x.role)); return t ? valueIn(t, themes[0].name) : undefined; };
  for (const [key, value] of [['head', font(/display|head|title|serif$/i)], ['body', font(/body|text|sans|base|^font$/i)]]) {
    if (value === undefined) continue;
    if (familiesOf(value)) out.fonts[key] = value; else out.problems.push(`project: "${short(value)}" is no font list, so the style gives the ${key} font`);
  }
  // One face for the whole project: it is the face of the headings too.
  if (out.fonts.body && !out.fonts.head) out.fonts.head = out.fonts.body;
  const px = (v) => { const m = /^(\d+\.?\d*|\.\d+)(px|rem|em|dp)?$/.exec(String(v ?? '').trim()); return m ? Number(m[1]) * (/em/.test(m[2] ?? '') ? 16 : 1) : null; };
  const radii = tokens.filter((t) => t.kind === 'radius').map((t) => ({ role: t.role, px: px(valueIn(t, themes[0].name)) })).filter((r) => r.px !== null && r.px < 100);
  const radius = radii.find((r) => /^(?:radius|radius-(?:md|card|base|default|surface))$/.test(r.role)) ?? radii.sort((a, b) => a.px - b.px)[Math.floor(radii.length / 2)];
  if (radius) out.radius = Math.min(24, Math.round(radius.px));
  return out;
}

/** The colours of one scheme: the pack, with the project's on top. */
function withProject(base, project, scheme, problems) {
  const mine = project.schemes[scheme];
  const other = project.schemes[scheme === 'dark' ? 'light' : 'dark'];
  if (!mine && !other) return base;
  const out = { ...base, ...mine };
  if (!mine) {
    if (!other.accent) return base;
    out.accent = other.accent;
    problems.push(`project: it has no ${scheme} colours, so the ones of the style are used with the project's accent`);
  } else if (mine.ground) {
    // A new ground needs the colours that sit on it: the ones that the project does not name are mixed from its own.
    if (!mine.ink) out.ink = readable(base.ink, [out.ground], scheme === 'dark', 7);
    if (!mine.surface) out.surface = mix(out.ink, out.ground, 0.05);
    if (!mine.quiet) out.quiet = mix(out.ink, out.ground, 0.65);
    if (!mine.line) out.line = mix(out.ink, out.ground, 0.17);
  }
  const accent = mine?.accent ?? other?.accent;
  if (accent && !mine?.onAccent) out.onAccent = inkOn(out.accent);
  if (accent && !(mine?.series1 && mine?.series2 && mine?.series3)) [out.series1, out.series2, out.series3] = solveSeries(accent, out.ground, out.surface, scheme === 'dark');
  return settle(out, `project ${scheme}`, problems);
}

/** The accent that a person chose: one of the series colours, moved until it is safe as text. */
function withAccent(c, n, dark) {
  if (!n) return c;
  const accent = readable(c[['series2', 'series3', 'series1'][n - 1]], [c.ground, c.surface], dark);
  return { ...c, accent, onAccent: inkOn(accent) };
}

/* ───────────────────────── the CSS ───────────────────────── */

const colourLines = (c, dark) => [
  `color-scheme: ${dark ? 'dark' : 'light'}`,
  ...[['ground'], ['surface'], ['ink'], ['quiet'], ['line'], ['accent'], ['on-accent', 'onAccent'], ['series-1', 'series1'], ['series-2', 'series2'], ['series-3', 'series3'], ['good'], ['warn'], ['bad']].map(([name, key = name]) => `--${name}: ${c[key]}`),
  // Two inks darken each other on paper and light up on a dark ground.
  `--overlap: ${dark ? 'screen' : 'multiply'}`,
];
const block = (selector, lines, pad = '') => `${pad}${selector} {\n${lines.map((l) => `${pad}  ${l};`).join('\n')}\n${pad}}`;

/**
 * The CSS and the root attributes of a look. `css` holds the faces and the variables; put it before
 * `baseCss()` and before the page's own sheet. With no `mode` it holds both schemes. `dark`,
 * `ground` and `accent` describe the default scheme, for what is drawn around the page. `fonts`
 * lists the files in use with their licences, for an export. Never throws.
 */
export function lookCss(look, { fontBase = '', project = null, styles = {} } = {}) {
  const cleaned = cleanLook(look, { styles });
  const problems = cleaned.problems;
  const k = cleaned.look;
  const get = (id) => {
    if (BUILT_IN.has(id)) return BUILT_IN.get(id);
    const r = cleanStyle(own(styles, id), id);
    for (const p of r.problems) if (!problems.includes(p)) problems.push(p);
    return r.style ?? DEFAULT;
  };
  const main = get(k.style);
  // Colours and type move as one: a face is drawn for its weight and size. The layout brings the rules, the marks and the corners.
  const skin = k.from?.colours ? get(k.from.colours) : main;
  const frame = k.from?.layout ? get(k.from.layout) : main;
  const pace = (k.from?.motion ? get(k.from.motion) : main).pace;

  const brand = readProject(project);
  problems.push(...brand.problems);
  const colours = {};
  for (const scheme of ['light', 'dark']) colours[scheme] = withAccent(withProject(skin[scheme], brand, scheme, problems), k.accent, scheme === 'dark');

  const fonts = { head: brand.fonts.head ?? skin.fonts.head, body: brand.fonts.body ?? skin.fonts.body };
  // The size and the capitals of a pack belong to its own face, not to the face of the project.
  const ownHead = !brand.fonts.head;
  const radius = k.corners ?? brand.radius ?? frame.radius;

  const used = [...new Set([fonts.head, fonts.body].flatMap((f) => familiesOf(f) ?? []))].filter((n) => Object.hasOwn(FONTS, n));
  let base = typeof fontBase === 'string' ? fontBase : '';
  if (!/^[A-Za-z0-9_\-./:%?=&~@+]*$/.test(base)) { problems.push('fontBase holds a character that no plain address has, so the page uses system fonts'); base = null; }
  if (base && !base.endsWith('/')) base += '/';
  const files = base === null ? [] : used.flatMap((family) => FONTS[family].files.map((f) => ({ family, licence: FONTS[family].licence, ...f })));
  const faces = files.map((f) => `@font-face { font-family: "${f.family}"; font-style: ${f.style}; font-weight: ${f.weight}; font-display: swap; src: url("${base}${f.file}") format("woff2"); unicode-range: ${LATIN}; }`);

  const dark = k.mode ? k.mode === 'dark' : main.darkFirst;
  const now = dark ? 'dark' : 'light';
  const then = dark ? 'light' : 'dark';
  const shape = [
    `--font-head: ${stackOf(fonts.head)}`, `--font-body: ${stackOf(fonts.body)}`, `--font-mono: ${MONO}`,
    `--head-weight: ${ownHead ? skin.weight : 700}`, `--head-scale: ${ownHead ? skin.scale : 1}`, `--head-case: ${ownHead && skin.caps ? 'uppercase' : 'none'}`,
    `--text-scale: ${[0.9, 1, 1.14][k.text]}`, `--space-scale: ${[0.7, 1, 1.35][k.space]}`, `--radius: ${radius}px`,
  ];
  const parts = [...faces, block(':root', [...colourLines(colours[now], dark), ...shape])];
  if (!k.mode) parts.push(`@media (prefers-color-scheme: ${then}) {\n${block(':root', colourLines(colours[then], !dark), '  ')}\n}`);
  // Paper is white, whatever the screen shows.
  parts.push(`@media print {\n${block(':root', colourLines({ ...colours.light, ground: '#ffffff' }, false), '  ')}\n}`);
  return {
    css: `${parts.join('\n')}\n`,
    attrs: { 'data-style': frame.layout, 'data-rule': frame.rule, 'data-chart': frame.chart, 'data-diagram': frame.diagram, 'data-motion': GRAMMAR.motion[k.motion], 'data-pace': pace },
    dark, ground: colours[now].ground, accent: colours[now].accent, problems, fonts: files,
  };
}

let sheet = null;
/** The page sheet for plain HTML. It is the same for every style: the variables and the root attributes make the look. */
export function baseCss() {
  sheet ??= readFileSync(new URL('./base.css', import.meta.url), 'utf8');
  return sheet;
}

// What the sheet draws in every style. A guide holds only what is its own.
const HTML_PARTS = `
## The HTML

Write plain HTML: \`header\`, \`section\`, \`h1\`-\`h3\`, \`p\`, lists, \`table\`, \`figure\` with \`figcaption\`, \`pre\`, \`aside\`, \`blockquote\`, \`details\`. The paragraph after the \`h1\` is the lead. Set no width, font, margin or colour on them.
- Numbers in a row: \`<ul class="stats"><li class="hot"><strong>63 s</strong>on details</li>…\`, one \`hot\`.
- Cells: \`class="num"\` on numbers, \`class="hot"\` on the one row that matters.
- \`<aside data-tone="good|warn|bad">\` for a state. Side by side: \`class="cols"\`. Text over the whole page: \`class="wide"\`.
- In \`pre\`: \`b\` keyword, \`i\` comment, \`u\` string, \`mark\` the line in question, \`ins\` and \`del\` a change.
- Your own parts use \`var(--ink) --quiet --line --surface --accent --series-1..3 --radius --font-head\` only.
`;

/** What a writer has to know of a style before the first line: its idea, its layout moves, its voice, and the HTML that the sheet draws. Empty for an unknown one. */
export function guideOf(id, extra = {}) {
  const style = styleOf(id, extra);
  if (!style) return '';
  const text = readFileSync(new URL(`./guides/${style.layout}.md`, import.meta.url), 'utf8');
  return `${style.id === style.layout ? '' : `The style ${style.id} has its own colours and type on this layout.\n\n`}${text.trim()}\n${HTML_PARTS}`;
}

/** The smallest distance between two of the three series colours of a scheme. */
export function seriesGap(c) {
  const pairs = [[c.series1, c.series2], [c.series1, c.series3], [c.series2, c.series3]].map(([a, b]) => distance(a, b));
  return { normal: Math.min(...pairs.map((p) => p.normal)), blind: Math.min(...pairs.map((p) => p.blind)) };
}
