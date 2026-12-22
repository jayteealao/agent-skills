// What a spec may say, and what the data must hold. Each problem is one sentence that names the fix.

import { num, periodOf, toRows, typeOf } from './data.mjs';
import { dateText, decimalsOf, number, toTime } from './text.mjs';

const ALL = ['v', 'kind', 'id', 'title', 'subtitle', 'data', 'source', 'alt', 'unit', 'highlight', 'pattern'];
const SERIES = ['color', 'series'];
const LABELS = ['xLabel', 'yLabel'];
/** For each kind: the columns it must have, and the fields it may have. */
export const KINDS = {
  line: { need: ['x', 'y'], may: [...SERIES, ...LABELS, 'low', 'high', 'notes', 'target', 'min', 'max', 'log'] },
  area: { need: ['x', 'y'], may: [...SERIES, ...LABELS, 'notes', 'target', 'max', 'share'] },
  bar: { need: ['x', 'y'], may: [...SERIES, ...LABELS, 'mode', 'horizontal', 'sort', 'target', 'notes'] },
  dot: { need: ['x', 'y'], may: [...SERIES, ...LABELS, 'size', 'label', 'xUnit', 'log', 'sort', 'target'] },
  strip: { need: ['x', 'y'], may: [...SERIES, ...LABELS, 'sort', 'target', 'log'] },
  histogram: { need: ['x'], may: [...LABELS, 'bins', 'target'] },
  heatmap: { need: ['x', 'y', 'value'], may: [...LABELS, 'middle'] },
  calendar: { need: ['x', 'y'], may: [] },
  waterfall: { need: ['x', 'y'], may: ['totals', 'better', 'horizontal'] },
  funnel: { need: ['x', 'y'], may: [] },
  slope: { need: ['x', 'y', 'color'], may: ['series'] },
  bullet: { need: ['x', 'y', 'goal'], may: ['better', 'free'] },
  range: { need: ['x', 'low', 'high'], may: ['mid', 'sort', 'target'] },
  waffle: { need: ['x', 'y'], may: ['each'] },
  sparkline: { need: ['x', 'y'], may: [...SERIES, 'better'] },
  'small-multiples': { need: ['x', 'y', 'by'], may: [...SERIES, 'of', 'free', 'notes', 'target'] },
  stat: { need: ['x', 'y'], may: ['delta', 'deltaLabel', 'better', 'trend'] },
  table: { need: [], may: ['columns', 'bars', 'sort', 'units', 'limit'] },
  gantt: { need: ['x', 'start', 'end'], may: [...SERIES, 'notes', 'target'] },
};
const ROLES = ['x', 'y', 'color', 'size', 'label', 'low', 'high', 'mid', 'start', 'end', 'goal', 'value', 'by', 'delta', 'trend'];
const NUMBERS = new Set(['y', 'size', 'low', 'high', 'mid', 'goal', 'value', 'delta']);
const ALIAS = { colour: 'color', group: 'color', multiples: 'small-multiples', column: 'bar', scatter: 'dot', stacked: 'bar', grouped: 'bar', dumbbell: 'range', timeline: 'gantt', pie: 'waffle', donut: 'waffle' };

export const list = (a, most = 12) => `${a.slice(0, most).map((x) => `“${x}”`).join(', ')}${a.length > most ? ` and ${a.length - most} more` : ''}`;
function closest(word, words) {
  const near = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
  const w = String(word).toLowerCase().slice(0, 60);
  const best = words.map((x) => [near(w, String(x).toLowerCase()), x]).sort((a, b) => a[0] - b[0])[0];
  return best && best[0] <= Math.max(1, w.length / 3) ? best[1] : null;
}
export const didYouMean = (word, words) => { const c = String(word).length > 1 || words.length === 1 ? closest(word, words) : null; return c ? ` Did you mean “${c}”?` : ''; };

/** Read a spec and its rows. Answers a model, or null when nothing can be drawn. Every fault goes to `problems`. */
export function readSpec(given, data, problems) {
  const say = (t) => { if (!problems.includes(t)) problems.push(t); };
  if (!given || typeof given !== 'object' || Array.isArray(given)) { say('The spec is not an object. Write { "kind": "line", "title": …, "data": …, "x": …, "y": … }.'); return null; }
  const spec = { ...given };
  if (spec.series != null && spec.color == null) spec.color = spec.series;
  delete spec.series;
  if (!Object.hasOwn(KINDS, spec.kind)) {
    const names = Object.keys(KINDS);
    const hint = Object.hasOwn(ALIAS, spec.kind) ? ` Use “${ALIAS[spec.kind]}”.` : didYouMean(spec.kind ?? '', names);
    say(`The chart kind “${spec.kind ?? ''}” does not exist.${hint} The kinds are ${names.join(', ')}.`);
    return null;
  }
  const { need, may } = KINDS[spec.kind];
  const allowed = [...ALL, ...need, ...may];
  for (const k of Object.keys(spec)) {
    if (allowed.includes(k)) continue;
    if (/^(y2|right|secondary)/i.test(k)) say(`The field “${k}” asks for a second y axis, and there is none: two scales on one plot show a link that the data does not have. Draw two charts, or index both columns to 100 at the start.`);
    else if (['min', 'max', 'log'].includes(k)) say(`The field “${k}” is not for a ${spec.kind} chart, because its marks start at zero and their length is the value. Remove it, or use kind “dot”.`);
    else say(`The field “${k}” is not known for kind “${spec.kind}”.${Object.hasOwn(ALIAS, k) ? ` Did you mean “${ALIAS[k]}”?` : didYouMean(k, allowed)} It was left out.`);
    delete spec[k];
  }
  if (!String(spec.title ?? '').trim()) say('The chart has no title. Write in `title` what the reader must see, as a full sentence.');
  if (!String(spec.source ?? '').trim()) say('The chart has no source. Write in `source` where the numbers come from and which days they cover.');

  const rows = toRows(data);
  if (!rows) { say('The data is not a list of rows. Give rows as objects, a table with a head row, or CSV text.'); return null; }
  if (!rows.length) { say('The data has no rows, so there is nothing to draw. Check the file and its first line, which holds the column names.'); return null; }
  if (rows.length > 5000) say(`The data has ${number(rows.length, { decimals: 0 })} rows, and a chart draws well up to 5,000. Sum the rows before you draw them, by day or by week for example.`);
  const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const column = (c) => rows.map((r) => (Object.hasOwn(r, c) ? r[c] : null));

  // Several measures in columns are one measure and a name.
  let use = rows;
  if (Array.isArray(spec.y)) {
    const ys = spec.y.filter((c) => columns.includes(c));
    for (const c of spec.y) if (!columns.includes(c)) say(`The column “${c}” of \`y\` is not in the data.${didYouMean(c, columns)} The columns are ${list(columns)}.`);
    if (!ys.length) return null;
    use = rows.flatMap((r) => ys.map((c) => ({ ...r, [' y']: r[c], [' s']: c })));
    if (spec.color) say('`y` has several columns, so `color` was left out: each column is a series already.');
    spec.y = ' y'; spec.color = ' s';
    columns.push(' y', ' s');
  }
  // One text column and one number column need no words.
  const typesOf = Object.fromEntries(columns.map((c) => [c, typeOf(use.map((r) => r[c] ?? null))]));
  for (const role of need) {
    if (spec[role] != null) continue;
    const taken = ROLES.map((r) => spec[r]).filter(Boolean);
    const free = columns.filter((c) => !taken.includes(c) && ((NUMBERS.has(role) && !(role === 'y' && spec.kind === 'heatmap')) || (spec.kind === 'histogram' && role === 'x') ? typesOf[c] === 'number' : role === 'x' ? typesOf[c] !== 'number' : typesOf[c] === 'name'));
    if (free.length === 1) spec[role] = free[0];
    else { say(`The ${spec.kind} chart needs \`${role}\`: the name of a column. The columns are ${list(columns.filter((c) => c[0] !== ' '))}.`); return null; }
  }
  for (const role of ROLES) {
    if (spec[role] == null) continue;
    if (typeof spec[role] === 'string' && columns.includes(spec[role])) continue;
    say(`The column “${typeof spec[role] === 'string' ? spec[role] : JSON.stringify(spec[role])}” of \`${role}\` is not in the data.${didYouMean(spec[role], columns)} The columns are ${list(columns.filter((c) => c[0] !== ' '))}.`);
    if (need.includes(role)) return null;
    delete spec[role];
  }
  for (const role of ROLES) {
    const c = spec[role];
    if (!c || !NUMBERS.has(role) || (role === 'y' && spec.kind === 'heatmap')) continue;
    const wrong = use.map((r, i) => [i, r[c]]).filter(([, v]) => v != null && v !== '' && num(v) == null);
    if (wrong.length) say(`Row ${c === ' y' ? Math.floor(wrong[0][0] / given.y.length) + 1 : wrong[0][0] + 1} has “${String(wrong[0][1]).slice(0, 40)}” in the column “${c === ' y' ? use[wrong[0][0]][' s'] : c}”, which is not a number${wrong.length > 1 ? `, and ${wrong.length - 1} more rows are like it` : ''}. It is drawn as a gap. Write a plain number, or leave the cell empty.`);
  }
  for (const role of ['start', 'end']) {
    if (spec[role] && !['time', 'number'].includes(typesOf[spec[role]])) { say(`The column “${spec[role]}” of \`${role}\` must hold dates as 2026-11-04 or numbers.`); return null; }
  }
  if (spec.kind === 'calendar' && typesOf[spec.x] !== 'time') { say(`The calendar needs dates in “${spec.x}”, written as 2026-11-04.`); return null; }

  const m = { spec, rows: use, raw: rows, columns: columns.filter((c) => c[0] !== ' '), types: typesOf, unit: String(spec.unit ?? '') };
  const x = spec.x;
  m.xType = x ? typesOf[x] : 'name';
  // Whole numbers that look like years are years: 2026, not 2,026.
  m.years = m.xType === 'number' && use.every((r) => { const n = num(r[x]); return n == null || (Number.isInteger(n) && n >= 1500 && n <= 2200); });
  if (m.xType === 'time') m.period = periodOf(use.map((r) => toTime(r[x])).filter((t) => t != null));
  m.xText = (v) => (v == null || v === '' ? 'no name' : m.xType === 'time' ? dateText(typeof v === 'number' ? v : toTime(v), m.period.grain) : m.xType === 'number' ? (m.years ? String(v) : number(num(v), { decimals: 9, unit: spec.xUnit ?? '' }).replace(/(\.\d*?)0+(?=\D|$)/, '$1').replace(/\.(?=\D|$)/, '')) : String(v));
  m.xKey = (v) => (v == null ? '' : String(v));
  m.y = (r) => (spec.y && spec.kind !== 'heatmap' ? num(r[spec.y]) : null);
  const measured = [...(spec.kind === 'heatmap' ? [] : ['y']), 'low', 'high', 'mid', 'goal', 'value'].filter((k) => spec[k]);
  m.values = measured.flatMap((k) => use.map((r) => num(r[spec[k]]))).filter((v) => v != null);
  m.decimals = decimalsOf(m.values);
  // Values that span many sizes keep their own digits: 0.1 beside 0.000004, not 0.100.
  const sizes = m.values.filter((v) => v).map((v) => Math.abs(v));
  const far = sizes.length > 1 && sizes.reduce((a, b) => Math.max(a, b)) / sizes.reduce((a, b) => Math.min(a, b)) >= 1000;
  m.fmt = (v, o = {}) => number(v, { unit: m.unit, decimals: far && v ? decimalsOf([Number(v.toPrecision(3))]) : m.decimals, compact: Math.abs(v) >= 1e6, ...o });
  m.series = spec.color ? [...new Set(use.map((r) => String(r[spec.color] ?? 'no name')))] : [null];
  m.of = (r) => (spec.color ? String(r[spec.color] ?? 'no name') : null);

  const marked = [].concat(spec.highlight ?? []).map(String);
  const names = new Set([...m.series.filter((s) => s != null), ...(x ? use.map((r) => String(r[x])) : []), ...(spec.by ? use.map((r) => String(r[spec.by])) : []), ...(spec.label ? use.map((r) => String(r[spec.label])) : []), ...(spec.kind === 'table' ? rows.flatMap((r) => Object.values(r).filter((v) => v != null).map(String)) : [])]);
  for (const h of marked) if (!names.has(h)) say(`\`highlight\` names “${h}”, which is not in the data.${didYouMean(h, [...names])}`);
  m.marked = new Set(marked.filter((h) => names.has(h)));
  if (m.marked.size > 2) say(`\`highlight\` marks ${m.marked.size} things, and then none stands out. Name the one that the title is about.`);
  m.seriesMarked = m.series.some((s) => m.marked.has(s));
  if (measured.length && !m.values.length) { say(`The column “${spec[measured[0]]}” has no numbers, so there is nothing to draw.`); return null; }
  checkTitle(m, say);
  return m;
}

/* ───────────── the title against the data ───────────── */

const SKIP_BEFORE = /(?:^|[\s(])(?:last|past|first|top|next|release|version|v|week|day|step|phase|stage|figure|chart|sprint|quarter|within|under|over|above|below|q|p|no\.?|#|since|until|in|before|after|node|http|port|wave|level)\s*$/i;
/** The numbers that a sentence claims: `[{ text, value, half, percent, times }]`. Years, versions and names such as p95 are not claims. */
export function claims(sentence) {
  const out = [];
  const re = /(?<![\p{L}\d.,_/-])([+−-]?)([£$€¥]?)(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(\s?(?:%|percent\b|per cent\b|k\b|K\b|M\b|m\b(?= )|B\b|bn\b|million\b|billion\b|thousand\b|times\b|x\b|×|-fold\b))?(?![\d.:/-]*\d)(?!(?:st|nd|rd|th)\b)/gu;
  const s = String(sentence ?? '');
  for (const f of s.matchAll(re)) {
    const before = s.slice(0, f.index);
    const after = s.slice(f.index + f[0].length);
    const u = (f[5] ?? '').trim();
    const digits = Number(f[3].replace(/,/g, '') + (f[4] ?? ''));
    if (/^\p{L}/u.test(after) && !u && !/^(s|ms|min|h|d|kb|mb|gb|tb|kg|g|km|cm|mm|pt|px|wk)\b/i.test(after)) continue;
    if (!u && !f[2] && !f[4] && !f[3].includes(',') && digits >= 1500 && digits <= 2200) continue;
    if (/(?:Jan|Feb|Mar|Apr|May|June?|July?|Aug|Sept?|Oct|Nov|Dec)[a-z]*\.?\s*$/.test(before) || /^\s*(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/.test(after)) continue;
    if (!f[2] && !u && SKIP_BEFORE.test(before)) continue;
    const times = /^(times|x|×|-fold)$/.test(u);
    const by = /^k$/i.test(u) || u === 'thousand' ? 1e3 : u === 'M' || u === 'm' || u === 'million' ? 1e6 : /^(B|bn|billion)$/.test(u) ? 1e9 : 1;
    const step = f[4] ? 10 ** -(f[4].length - 1) : f[3].includes(',') || by === 1 ? (digits >= 1000 && digits % 100 === 0 ? 100 : 1) : 1;
    out.push({ text: f[0].trim(), value: digits * by, step: step * by, percent: /^(%|per)/.test(u), times, more: /\b(over|above|more than|at least|past)\s*$/i.test(before), less: /\b(under|below|less than|almost|nearly|close to|up to|at most)\s*$/i.test(before) });
  }
  return out;
}

function checkTitle(m, say) {
  const { spec } = m;
  const title = String(spec.title ?? '');
  if (!title || !m.values.length) return;
  const cols = [...(spec.kind === 'heatmap' ? [] : ['y']), 'low', 'high', 'mid', 'goal', 'value', 'delta', 'size'].map((k) => spec[k]).filter(Boolean);
  if (spec.kind === 'histogram') cols.push(spec.x);
  const plain = new Set(cols.flatMap((c) => m.rows.map((r) => num(r[c]))).filter((v) => v != null));
  const direct = [...plain];
  const pct = new Set(m.unit === '%' ? direct : direct.filter((v) => Math.abs(v) <= 1).map((v) => v * 100));
  const times = new Set();
  const add = (set, v) => { if (Number.isFinite(v)) set.add(v); };
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const pair = (a, b) => { add(plain, Math.abs(a - b)); if (a) { add(pct, Math.abs((b - a) / a) * 100); add(pct, Math.abs(b / a) * 100); add(times, Math.abs(b / a)); } if (b) { add(times, Math.abs(a / b)); add(pct, Math.abs((a - b) / b) * 100); } };
  const all = m.rows.map((r) => ({ x: spec.x ? String(r[spec.x]) : '', s: m.of(r), by: spec.by ? String(r[spec.by]) : '', v: spec.kind === 'histogram' ? num(r[spec.x]) : m.y(r) ?? num(r[spec.value]) })).filter((r) => r.v != null);
  const total = sum(all.map((r) => r.v));
  add(plain, total);
  for (const k of ['s', 'x', 'by']) {
    const groups = new Map();
    for (const r of all) groups.set(r[k], [...(groups.get(r[k]) ?? []), r.v]);
    add(plain, groups.size);
    const sums = [...groups.values()].map(sum).sort((a, b) => b - a);
    let run = 0;
    for (const t of sums) { run += t; add(plain, t); add(plain, run); if (total) { add(pct, (t / total) * 100); add(pct, (run / total) * 100); } }
    for (const g of groups.values()) {
      const top = sum(g);
      pair(g[0], g.at(-1)); pair(Math.min(...g.slice(0, 9999)), Math.max(...g.slice(0, 9999)));
      if (g.length <= 60) for (let i = 1; i < g.length; i++) pair(g[i - 1], g[i]);
      add(plain, top / g.length);
      if (top) for (const v of g) add(pct, (v / top) * 100);
      const sorted = [...g].sort((a, b) => a - b); add(plain, (sorted[(g.length - 1) >> 1] + sorted[g.length >> 1]) / 2);
    }
  }
  if (spec.low && spec.high) for (const r of m.rows) add(plain, num(r[spec.high]) - num(r[spec.low]));
  if (spec.goal) for (const r of m.rows) pair(num(r[spec.goal]) ?? 0, m.y(r) ?? 0);
  add(plain, m.rows.length); add(plain, all.length);
  if (spec.target != null) add(plain, num(spec.target?.y ?? spec.target));
  // Dates and names of the data can hold numbers too: "Group 4 is slow" claims nothing.
  const words = new Set(m.raw.flatMap((r) => Object.values(r)).filter((v) => typeof v === 'string' && v.length < 80).flatMap((v) => v.match(/\d+(?:\.\d+)?/g) ?? []));
  for (const c of claims(title)) {
    const set = c.percent ? pct : c.times ? times : plain;
    // A rounded number is right. A number that was cut is right only after a word such as “over”.
    const ok = [...set].some((v) => { const d = Math.abs(v) - c.value; return Math.abs(d) <= c.step * 0.5000001 || (c.more && d > 0 && d < c.step) || (c.less && d < 0 && -d < c.step); });
    if (ok || words.has(String(c.value))) continue;
    const near = (c.percent ? [...pct] : c.times ? [...times] : direct).sort((a, b) => Math.abs(Math.abs(a) - c.value) - Math.abs(Math.abs(b) - c.value))[0];
    say(`The title says ${c.text}, but no value, total, change or share in the data is ${c.text}.${near == null ? '' : ` The nearest is ${number(Math.abs(near), { decimals: c.step < 1 ? 2 : 1, unit: c.percent ? '%' : c.times ? '×' : m.unit })}.`} Correct the title or the data.`);
  }
  if (['line', 'area'].includes(spec.kind) || (spec.kind === 'bar' && m.xType === 'time')) {
    const named = m.series.filter((s) => m.marked.has(s));
    const who = named.length === 1 ? named[0] : m.series.length === 1 ? m.series[0] : undefined;
    const down = /\b(fell|falls|dropped|drops|declined|declines|decreased|shrank|sank)\b/i.exec(title);
    const up = /\b(rose|rises|grew|grows|climbed|climbs|increased|increases|doubled|tripled)\b/i.exec(title);
    if (who !== undefined && !!down !== !!up) {
      const v = all.filter((r) => r.s === who).map((r) => ({ ...r, t: m.xType === 'time' ? toTime(r.x) : num(r.x) ?? 0 })).sort((a, b) => a.t - b.t).map((r) => r.v);
      const change = v.at(-1) - v[0];
      if (v.length > 1 && (down ? change > 0 : change < 0)) say(`The title says “${(down ?? up)[0]}”, but ${who ?? 'the line'} goes from ${m.fmt(v[0])} to ${m.fmt(v.at(-1))}. Correct the title, or say which part of the chart it is about.`);
    }
  }
}
