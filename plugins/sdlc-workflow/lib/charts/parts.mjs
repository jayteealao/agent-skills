// The parts that several charts share: paint, the key, the axes, notes and the goal line.

import { num, scale, timeTicks } from './data.mjs';
import { ACCENT, CONTEXT, GROUND, INK, LINE, QUIET, SERIES, THIN, hit, r1 } from './sheet.mjs';
import { decimalsOf, number, toTime } from './text.mjs';

const DASH = [null, '7 4', '2 4'];

/** The paint of each series. The colour follows the name, never the rank. There are three colours; what is marked takes the accent and the rest steps back. */
export function painter(c, names, series = c.model.series) {
  const m = c.model;
  const marked = names.some((n) => m.marked.has(n));
  const map = new Map(names.map((n, i) => {
    const at = series.includes(n) ? series.indexOf(n) : i;
    if (marked) return [n, m.marked.has(n) ? { colour: ACCENT, strong: true, i: 0 } : { colour: CONTEXT, strong: false, i: 9 }];
    return [n, at < 3 ? { colour: SERIES[at], strong: true, i: at } : { colour: CONTEXT, strong: false, i: 9 }];
  }));
  for (const p of map.values()) { p.dash = c.spec.pattern ? DASH[p.i] ?? null : null; p.line = p.strong ? p.colour : THIN; p.fill = c.spec.pattern && (p.i === 1 || p.i === 2) ? hatch(c, p) : p.colour; }
  return (n) => map.get(n) ?? { colour: CONTEXT, line: THIN, fill: CONTEXT, strong: false, dash: null };
}
function hatch(c, p) {
  const id = `${c.id.replace(/[^\w-]/g, '_')}-${c.phone ? 'p' : 'w'}-h${p.i}`;
  c.defs.set(id, `<pattern id="${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(${p.i === 1 ? 45 : 135})"><rect width="6" height="6" fill="${p.colour}"/><path d="M0 1.5H6" stroke="${GROUND}" stroke-width="1.6"/></pattern>`);
  return `url(#${id})`;
}

/** The names of the series with their colour, in rows. Answers the height. */
export function key(c, items, { shape = 'box', x = 0, y = 0 } = {}) {
  const s = c.fs;
  let cx = x;
  let cy = y + s;
  for (const it of items) {
    const name = c.cut(it.name, c.W - x - 24, s);
    const w = 20 + c.w(name, s) + 18;
    if (cx > x && cx + w - 18 > c.W) { cx = x; cy += s * 1.6; }
    if (shape === 'line') c.path(`M${r1(cx)} ${r1(cy - s * 0.34)}h14`, { stroke: it.line ?? it.colour, 'stroke-width': 3, 'stroke-dasharray': it.dash });
    else if (shape === 'dot') c.el('circle', { cx: cx + 7, cy: cy - s * 0.34, r: 4.5, fill: it.line ?? it.colour });
    else c.rect(cx, cy - s * 0.76, 13, s * 0.8, it.fill ?? it.colour);
    c.text(cx + 20, cy, name, { 'data-pick': it.pick ?? null });
    cx += w;
  }
  return items.length ? cy - y + s * 0.85 : 0;
}

/** The number at a tick. One axis has one style: with 20,000 at the top the ticks are 0, 10K and 20K. */
export function tickText(a, t, unit = '') {
  const u = /^[%£$€¥]$/.test(unit) ? unit : '';
  if (a.log) return number(t, { decimals: 0, compact: t >= 1e4, unit: u });
  const top = Math.max(Math.abs(a.lo), Math.abs(a.hi));
  const [by, tail] = top >= 1e15 ? [1, ''] : [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e4, 'K']].find(([n]) => top >= n) ?? [1, ''];
  if (!tail || t === 0) return number(t, { decimals: Math.min(a.decimals, 9), compact: top >= 1e15, unit: u });
  const text = number(t / (by === 1e4 ? 1e3 : by), { decimals: 3 }).replace(/\.?0+$/, (z) => (z.startsWith('.') ? '' : z)).replace(/(\.\d*?)0+$/, '$1');
  return u === '%' ? `${text}${tail}%` : u ? text.replace(/^(−?)/, `$1${u}`) + tail : text + tail;
}
/** The grid and the numbers of the y axis. The unit is on the top number only. Answers the scale. */
export function yAxis(c, a, box, { unit = '', bare = false } = {}) {
  const y = scale(a, box.y + box.h, box.y);
  for (const t of a.ticks) {
    const zero = t === 0 && !a.log;
    c.rule(box.x, y(t), box.x + box.w, y(t), zero ? { stroke: QUIET, 'stroke-width': 1.2 } : {});
    if (!bare) c.text(box.x - 8, y(t) + c.fs * 0.34, tickText(a, t, unit), { anchor: 'end', fill: QUIET });
  }
  return y;
}
export function yRoom(c, a, unit = '') {
  return Math.max(...a.ticks.map((t) => c.w(tickText(a, t, unit)))) + 10;
}

/** The x positions of a chart: time and numbers to scale, names at equal steps. */
export function xScale(c, xs, box, inset = 0) {
  const m = c.model;
  const a = box.x + inset;
  const b = box.x + box.w - inset;
  if (m.xType === 'name') { const n = xs.length; return { at: (v) => (n < 2 ? (a + b) / 2 : a + (xs.indexOf(v) / (n - 1)) * (b - a)), xs }; }
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  return { at: (v) => (hi === lo ? (a + b) / 2 : a + ((v - lo) / (hi - lo)) * (b - a)), lo, hi, xs };
}

/** The numbers, dates or names under the plot. A label that has no room is left out, never turned. Answers the height. */
export function xAxis(c, sx, box, { label = '' } = {}) {
  const m = c.model;
  const y = box.y + box.h;
  const base = y + c.fs * 1.5;
  let sub = false;
  let ticks;
  if (m.xType === 'time') {
    const count = Math.max(2, Math.floor(box.w / (c.fs * 4.6)));
    ticks = timeTicks(sx.lo, sx.hi, count).map((t) => ({ at: sx.at(t.t), text: t.text, sub: t.sub }));
    if (ticks.length < 2) ticks = [...new Set([sx.lo, sx.hi])].map((t) => ({ at: sx.at(t), text: m.xText(t), sub: '' }));
  } else if (m.xType === 'number') {
    const wide = Math.max(c.w(m.xText(sx.lo)), c.w(m.xText(sx.hi))) + 26;
    ticks = sx.ticks ? sx.ticks.map((t) => ({ at: sx.at(t), text: m.years ? String(t) : sx.axis ? tickText(sx.axis, t) : number(t, { decimals: sx.decimals }) }))
      : numberTicks(sx.lo, sx.hi, Math.max(2, Math.floor(box.w / wide)), m.years).map((t) => ({ at: sx.at(t), text: m.years ? String(t) : number(t, { decimals: 6 }).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '') }));
  } else {
    const n = sx.xs.length;
    const widest = Math.min(90, Math.max(...sx.xs.slice(0, 200).map((v) => c.w(String(v)))));
    const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(box.w / (widest + 14)))));
    ticks = sx.xs.map((v, i) => ({ v, i })).filter(({ i }) => i % every === 0).map(({ v }) => ({ at: sx.at(v), text: c.cut(v, Math.max(60, (box.w / n) * every - 8)) }));
  }
  let edge = -Infinity;
  for (const t of ticks) {
    const w = Math.max(c.w(t.text), c.w(t.sub ?? ''));
    let x = t.at;
    let anchor = 'middle';
    if (x - w / 2 < 0) { x = 0; anchor = 'start'; } else if (x + w / 2 > c.W) { x = c.W; anchor = 'end'; }
    const left = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
    if (left < edge + 8) continue;
    edge = left + w;
    c.rule(t.at, y, t.at, y + 4, { stroke: QUIET });
    c.text(x, base, t.text, { anchor, fill: QUIET });
    if (t.sub) { sub = true; c.text(x, base + c.fs * 1.2, t.sub, { anchor, fill: QUIET }); }
  }
  let h = c.fs * (sub ? 3.1 : 1.95);
  if (label) { c.text(box.x + box.w, y + h + c.fs * 0.8, `${label} →`, { anchor: 'end', fill: QUIET }); h += c.fs * 1.4; }
  return h;
}
function numberTicks(lo, hi, count, whole) {
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw || 1));
  let step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw * 0.999) ?? (raw || 1);
  if (whole) step = Math.max(1, Math.round(step));
  const out = [];
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + step * 1e-9; k++) out.push(Number((k * step).toPrecision(12)));
  return out.length ? out : [lo];
}

/** Read `notes` of a spec against the x column. */
export function readNotes(c, sx) {
  const m = c.model;
  const out = [];
  for (const n of [].concat(c.spec.notes ?? [])) {
    if (!n || typeof n !== 'object' || n.at == null || !String(n.text ?? '').trim()) { c.say('A note needs `at` (a value of the x column) and `text`.'); continue; }
    const v = m.xType === 'time' ? toTime(String(n.at)) : m.xType === 'number' ? num(n.at) : String(n.at);
    const inside = v != null && (m.xType === 'name' ? sx.xs.includes(v) : v >= sx.lo && v <= sx.hi);
    if (!inside) { c.say(`The note “${n.text}” is at “${n.at}”, which is not on the x axis. The axis goes from ${m.xText(sx.xs[0])} to ${m.xText(sx.xs.at(-1))}.`); continue; }
    out.push({ v, text: String(n.text), series: n.series == null ? null : String(n.series) });
  }
  return out;
}
/** Plan the notes above a plot: each gets a row of its own when two would touch. Answers the height they need and a function that draws them. */
export function notesAbove(c, notes, at, left, right) {
  const s = c.fs;
  const placed = [];
  for (const n of [...notes].sort((a, b) => at(a.v) - at(b.v))) {
    const lines = c.wrap(n.text, (c.phone ? 130 : 190) * c.k, s, c.phone ? 4 : 3);
    if (lines.cut) c.say(`The note “${n.text}” is too long and was cut. Write a few words, and put the rest in the text of the page.`);
    const w = Math.max(...lines.map((l) => c.w(l, s)));
    const x = at(n.v);
    const end = x + 5 + w > right && x - 5 - w >= left;
    const b = { x: end ? x - 5 - w : Math.min(x + 5, right - w), w, h: lines.length * s * 1.22 + 6, y: 0 };
    // A row is free when no label is on it, and when no line of another note goes through it.
    for (;;) {
      const o = placed.find((p) => hit({ ...b, x: b.x - 4, w: w + 8 }, p.b) || (p.x > b.x - 3 && p.x < b.x + w + 3 && p.b.y < b.y + b.h));
      if (!o || b.y > 200) break;
      b.y = Math.max(b.y + 4, o.b.y + o.b.h);
    }
    placed.push({ n, lines, b, x, end });
  }
  const height = placed.length ? Math.max(...placed.map((p) => p.b.y + p.b.h)) : 0;
  return { height, draw(top, bottom) {
    for (const p of placed) {
      c.rule(p.x, top + p.b.y, p.x, bottom, { stroke: QUIET, 'stroke-width': 1 });
      c.text(p.end ? p.x - 5 : p.b.x, top + p.b.y + s * 0.85, p.lines, { anchor: p.end ? 'end' : 'start' });
    }
  } };
}

/** The goal line: `target` is a number or `{ y, text }`. */
export function readTarget(c) {
  const t = c.spec.target;
  if (t == null) return null;
  const y = num(typeof t === 'object' ? t.y : t);
  if (y == null) { c.say('`target` needs a number, as in "target": { "y": 8, "text": "goal" }.'); return null; }
  return { y, text: `${String((typeof t === 'object' && t.text) || 'goal')} ${c.model.fmt(y, { decimals: Math.min(c.model.decimals, decimalsOf([y])) })}` };
}
export const TARGET = { stroke: INK, 'stroke-width': 1.5, 'stroke-dasharray': '6 4' };

export function timeOrName(m, v) { return m.xType === 'time' ? toTime(v) : m.xType === 'number' ? num(v) : String(v ?? 'no name'); }
/** The x of a mark as the data writes it, so that a key holds when the chart changes size. */
export const keyOf = (m, x) => (m.xType === 'time' ? new Date(x).toISOString().replace(/T00:00:00\.000Z$/, '').replace(/\.000Z$/, 'Z') : x);
export { LINE };
