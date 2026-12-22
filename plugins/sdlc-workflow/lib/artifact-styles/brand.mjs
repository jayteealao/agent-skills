// A style from a brand: the design tokens of a project or a tool, or the sheet of a site.
//
// What comes in is data from outside. Only colours, font names and corners are taken, each through a
// strict grammar, and the pack is built by `cleanStyle`, which checks that its text can be read. The
// layout is one of the built-in ones: a brand has colours and a face, not a page.

import { valueProblem } from '../design-tokens.mjs';
import { readDtcg } from '../design-dtcg.mjs';
import { contrast, inkOn, luminance, mix, parseColour, readable, solveSeries } from './colour.mjs';
import { STYLES, cleanStyle, familiesOf, readProject, styleOf } from './index.mjs';

const MAX = 1_000_000;
const isObject = (o) => Boolean(o) && typeof o === 'object' && !Array.isArray(o);
const slug = (s) => { const v = String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '').slice(0, 40).replace(/-+$/, ''); return v && !STYLES.some((p) => p.id === v) ? v : v ? `${v.slice(0, 35)}-own` : 'brand'; };

/** The colours of one scheme, from the few that a brand names. */
function schemeOf(found, dark, base) {
  const ground = found.ground ?? base.ground;
  const ink = found.ink ?? readable(base.ink, [ground], dark, 9);
  const surface = found.surface ?? (found.ground ? mix(ink, ground, 0.045) : base.surface);
  const accent = readable(found.accent ?? base.accent, [ground, surface], dark);
  const [series1, series2, series3] = found.series1 && found.series2 && found.series3 ? [found.series1, found.series2, found.series3] : solveSeries(accent, ground, surface, dark);
  return {
    ground, surface, ink, quiet: found.quiet ?? readable(mix(ink, ground, 0.62), [ground, surface], dark, 4.7), line: found.line ?? mix(ink, ground, 0.16),
    accent, onAccent: found.onAccent && contrast(found.onAccent, accent) >= 4.5 ? found.onAccent : inkOn(accent), series1, series2, series3,
    good: found.good ?? base.good, warn: found.warn ?? base.warn, bad: found.bad ?? base.bad,
  };
}
/** The other scheme of a brand that has one: its hue in the ground, and its accent moved until it reads. */
function turned(found, dark) {
  const tone = found.accent ?? found.ink ?? '#5a6068';
  return { ground: dark ? mix(tone, '#101214', 0.08) : mix(tone, '#ffffff', 0.03), accent: found.accent };
}

/** A pack from what was read: `{ schemes, fonts, radius, problems }`. */
function build(read, { id, name, layout }) {
  const problems = [...read.problems];
  const base = styleOf(typeof layout === 'string' ? layout : 'ledger') ?? STYLES[0];
  if (layout !== undefined && base.id !== layout) problems.push(`there is no layout "${String(layout).slice(0, 40)}", so it is ${base.id}`);
  const { light, dark } = read.schemes;
  if (!light?.accent && !dark?.accent && !light?.ground && !dark?.ground) return { style: null, problems: [...problems, 'no accent and no ground was found, so there is no style to make'] };
  if (!light?.accent && !dark?.accent) problems.push('no accent was found, so it is the one of the layout');
  if (!light || !dark) problems.push(`only ${light ? 'light' : 'dark'} colours were found, so the ${light ? 'dark' : 'light'} ones are made from them`);
  const made = cleanStyle({
    id: slug(id ?? name), line: typeof name === 'string' && name.trim() ? `The look of ${name}` : 'The look of the brand', use: base.use, layout: base.id,
    fonts: { head: read.fonts.head ?? read.fonts.body ?? base.fonts.head, body: read.fonts.body ?? base.fonts.body },
    // The size and the capitals of the layout are tuned to its own face.
    ...(read.fonts.head || read.fonts.body ? { weight: 700, scale: 1, caps: false } : {}),
    ...(read.radius === null ? {} : { radius: read.radius }), darkFirst: !light && Boolean(dark),
    light: schemeOf(light ?? turned(dark, false), false, base.light), dark: schemeOf(dark ?? turned(light, true), true, base.dark),
  });
  return { style: made.style, problems: [...problems, ...made.problems] };
}

/**
 * A pack from design tokens: the model of `readTokenModel`, one DTCG document, or DTCG documents by
 * theme (`{ light: {…}, dark: {…} }`). Returns `{ style, problems }`; `style` is null when no colour
 * was found. Save it as `{ [style.id]: style }` and give it to `lookCss` in `styles`.
 */
export function styleFromTokens(model, options = {}) {
  let m = model;
  const problems = [];
  if (isObject(model) && !Array.isArray(model.tokens)) {
    const themed = Object.entries(model).filter(([k, v]) => /^(?:light|dark)$/i.test(k) && isObject(v) && !('$value' in v));
    const docs = themed.length ? themed.map(([k, v]) => [k.toLowerCase(), v]) : [['default', model]];
    const tokens = new Map();
    for (const [theme, doc] of docs) {
      let rows = [];
      try { rows = readDtcg(doc); } catch { problems.push(`the ${theme} tokens could not be read`); }
      for (const t of rows.slice(0, 2000)) {
        // A reference names a token by its path; its last part is the role.
        const value = typeof t.value === 'string' && /^\{[^{}]+\}$/.test(t.value) ? `var(--${t.value.slice(1, -1).split('.').at(-1).replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/[^A-Za-z0-9]+/g, '-').toLowerCase()})` : t.value;
        if (value == null || valueProblem(t.kind, value)) continue;
        const row = tokens.get(t.role) ?? { role: t.role, kind: t.kind, value, values: {} };
        row.values[theme] = value;
        tokens.set(t.role, row);
      }
    }
    m = { themes: docs.map(([name]) => ({ name, scheme: name === 'default' ? null : name })), tokens: [...tokens.values()] };
  }
  const read = readProject(m);
  read.problems.unshift(...problems);
  return build(read, isObject(options) ? options : {});
}

/** The value of a declaration with its variables put in, or null. */
function resolved(value, vars) {
  let v = String(value).trim();
  for (let n = 0; n < 8; n += 1) {
    const next = v.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\))?[^()]*))?\)/g, (_, name, fallback) => vars.get(name) ?? fallback ?? '');
    if (next === v) break;
    v = next.slice(0, 2000);
  }
  return v.includes('var(') ? null : v.trim();
}

/**
 * A pack from the CSS text of a site. It reads the custom properties of the root, and what `body`,
 * the headings, links and buttons wear. Nothing is loaded. Returns `{ style, problems }`.
 */
export function styleFromCss(text, options = {}) {
  const css = String(text ?? '').slice(0, MAX).replace(/\/\*[\s\S]*?(?:\*\/|$)/g, '');
  const rules = [];
  // A small reader: it keeps for each rule its selector and whether it stands in a dark media query.
  const stack = [];
  let from = 0;
  let quote = null;
  for (let i = 0; i < css.length; i += 1) {
    const c = css[i];
    if (quote) { if (c === '\\') i += 1; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === '{') { if (stack.length < 40) stack.push({ head: css.slice(from, i).split(';').at(-1).trim(), from: i + 1 }); from = i + 1; } else if (c === '}') {
      const r = stack.pop();
      if (r && !r.head.startsWith('@')) rules.push({ selector: r.head, body: css.slice(Math.max(r.from, from), i), dark: stack.some((s) => /prefers-color-scheme\s*:\s*dark/i.test(s.head)), other: stack.some((s) => /@media/i.test(s.head) && !/prefers-color-scheme/i.test(s.head)) });
      from = i + 1;
    }
  }
  const decls = (body) => body.split(';').map((d) => { const at = d.indexOf(':'); return at < 0 ? null : [d.slice(0, at).trim().toLowerCase(), d.slice(at + 1).replace(/!important/i, '').trim()]; }).filter((d) => d && d[1] && d[1].length < 600);
  const isRoot = (s) => /^(?::root|html|body|:host)$/i.test(s);
  const isDark = (s) => /^(?::root|html|body)?(?:\.dark|\.theme-dark|\[data-(?:theme|mode|color-scheme|bs-theme)=["']?dark["']?\])(?:\s*body)?$/i.test(s);
  const vars = { light: new Map(), dark: new Map() };
  const worn = { light: {}, dark: {} };
  const place = (s) => (/^(?:html|body|:root)$/i.test(s) ? 'body' : /^h[1-3]$/i.test(s) ? 'head' : /^a(?::link)?$/i.test(s) ? 'link' : /^(?:button|\.btn-primary|\.button-primary|\.button--primary|\.btn--primary|button\.primary)$/i.test(s) ? 'button' : null);
  for (const r of rules) {
    if (r.other) continue;
    for (const s of r.selector.split(',').map((x) => x.trim())) {
      const scheme = r.dark || isDark(s) ? 'dark' : 'light';
      const where = place(s);
      if (!isRoot(s) && !isDark(s) && !where) continue;
      for (const [name, value] of decls(r.body)) {
        if (name.startsWith('--')) { if (isRoot(s) || isDark(s)) vars[scheme].set(name, value); } else if (where || isDark(s)) (worn[scheme][where ?? 'body'] ??= {})[name] = value;
      }
    }
  }
  const all = { light: vars.light, dark: new Map([...vars.light, ...vars.dark]) };
  const tokens = [];
  for (const name of new Set([...vars.light.keys(), ...vars.dark.keys()])) {
    const values = {};
    for (const scheme of ['light', 'dark']) {
      if (!all[scheme].has(name)) continue;
      let v = resolved(all[scheme].get(name), all[scheme]);
      // Some sheets hold only the numbers of a colour: `222 47% 11%` for hsl(), `17 24 39` for rgb().
      if (v && /^\d[\d.]*(?:deg)?\s+[\d.]+%\s+[\d.]+%$/.test(v)) v = `hsl(${v})`;
      else if (v && /^\d{1,3}[\s,]+\d{1,3}[\s,]+\d{1,3}$/.test(v)) v = `rgb(${v})`;
      if (v) values[scheme] = v;
    }
    const value = values.light ?? values.dark;
    if (!value) continue;
    const kind = parseColour(value) ? 'color' : /radius|rounded|corner/.test(name) ? 'radius' : /font|family|typeface/.test(name) && familiesOf(value) && !/size|weight/.test(name) ? 'font' : null;
    if (kind && !valueProblem(kind, value)) tokens.push({ role: name.slice(2).toLowerCase(), kind, value, values });
    if (tokens.length >= 2000) break;
  }
  const hasDark = vars.dark.size > 0 || Object.keys(worn.dark).length > 0;
  const read = readProject({ themes: [{ name: 'light', scheme: null }, ...(hasDark ? [{ name: 'dark', scheme: 'dark' }] : [])], tokens });

  // What the page wears fills the gaps that its variables leave.
  const colourIn = (value, scheme) => {
    const v = value === undefined ? null : resolved(value, all[scheme]);
    if (!v) return null;
    for (const part of [v, ...(v.match(/#[0-9a-f]{3,8}\b|(?:rgb|hsl|oklch|oklab|lab|lch)a?\([^()]*\)|\b[a-z]+\b/gi) ?? [])]) { const c = parseColour(part); if (c && c.alpha > 0.5) return c.hex; }
    return null;
  };
  for (const at of hasDark ? ['light', 'dark'] : ['light']) {
    const w = worn[at];
    const seen = {
      ground: colourIn(w.body?.['background-color'] ?? w.body?.background, at), ink: colourIn(w.body?.color, at),
      accent: colourIn(w.button?.['background-color'] ?? w.button?.background, at) ?? colourIn(w.link?.color, at), onAccent: colourIn(w.button?.color, at),
    };
    // An accent without a hue is a grey button: the link says more.
    const grey = (h) => { const n = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return Math.max(...n) - Math.min(...n) < 20; };
    if (seen.accent && grey(seen.accent)) seen.accent = colourIn(w.link?.color, at) ?? seen.accent;
    const ground = read.schemes[at]?.ground ?? seen.ground;
    const scheme = ground ? (luminance(ground) < 0.18 ? 'dark' : 'light') : at;
    const known = Object.fromEntries(Object.entries(seen).filter(([, v]) => v));
    if (Object.keys(known).length) read.schemes[scheme] = { ...known, ...read.schemes[scheme] };
  }
  const fontOf = (w) => { const v = w?.['font-family'] ?? /(?:^|\s|\d)(?:["'][^"']+["']|[A-Za-z][\w -]*)(?:\s*,.*)?$/.exec(w?.font ?? '')?.[0]; const r = v ? resolved(v, all.light) : null; return r && familiesOf(r) ? r : null; };
  read.fonts.body ??= fontOf(worn.light.body) ?? undefined;
  read.fonts.head ??= fontOf(worn.light.head) ?? undefined;
  if (read.radius === null && worn.light.button?.['border-radius']) { const m = /^(\d+\.?\d*)(px|rem|em)?$/.exec(resolved(worn.light.button['border-radius'], all.light) ?? ''); if (m) read.radius = Math.min(24, Math.round(Number(m[1]) * (/em/.test(m[2] ?? '') ? 16 : 1))); }
  return build(read, isObject(options) ? options : {});
}
