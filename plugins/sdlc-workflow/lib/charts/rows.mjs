// Charts with one row for each name: bars, dots, strips, funnel, bullet, range, gantt. Also slope and waterfall.

import { axis, logAxis, num, scale, timeTicks } from './data.mjs';
import { TARGET, key, keyOf, painter, readNotes, readTarget, tickText, timeOrName } from './parts.mjs';
import { ACCENT, CONTEXT, GROUND, INK, LINE, QUIET, SERIES, THIN, inkOn, r1, spread, tint } from './sheet.mjs';
import { dateText, number, toTime } from './text.mjs';
import { barModel, barTip, drawColumns } from './xy.mjs';

const low = (a) => a.reduce((x, y) => Math.min(x, y), Infinity);
const high = (a) => a.reduce((x, y) => Math.max(x, y), -Infinity);
const MOST = 40;

/** The names at the left. On a phone a long name goes above its row, so that the marks keep their room. */
function gutter(c, names) {
  const s = c.fs;
  const widest = high(names.map((n) => c.w(n, s, true)));
  const cap = c.W * (c.phone ? 0.36 : 0.32);
  const above = c.phone && widest > cap * 1.25;
  const max = above ? c.W : cap;
  const lines = names.map((n) => c.wrap(n, max, s, 2, true));
  if (lines.some((l) => l.cut)) c.say(`The name “${names[lines.findIndex((l) => l.cut)]}” is too long for two lines and was cut in the ${c.phone ? 'phone' : 'wide'} layout. Write a shorter one.`);
  return { above, lines, x: above ? 0 : Math.min(cap, high(lines.flat().map((l) => c.w(l, s, true)))) + 14 };
}
/** Draw one name and answer where its marks go: `{ mid, next }`. */
function rowName(c, g, i, y, h, strong, extra = {}) {
  const s = c.fs;
  const n = g.lines[i].length;
  if (g.above) { c.text(0, y + s, g.lines[i], { bold: strong, ...extra }); const top = y + s * (0.5 + 1.22 * n); return { mid: top + h / 2, next: top + h + s * 0.75 }; }
  const tall = Math.max(h, n * s * 1.22 + 6);
  c.text(0, y + tall / 2 + s * 0.35 - ((n - 1) * s * 1.22) / 2, g.lines[i], { bold: strong, ...extra });
  return { mid: y + tall / 2, next: y + tall };
}

/** The order of the rows. Names have no order of their own, so the largest is first. Dates and numbers keep theirs. */
function ordered(c, xs, valueOf) {
  const m = c.model;
  const how = c.spec.sort ?? (m.xType === 'name' ? 'down' : 'x');
  const out = [...xs];
  if (how === 'x') { if (m.xType !== 'name') out.sort((a, b) => a - b); } else if (how === 'name') out.sort((a, b) => String(a).localeCompare(String(b), 'en', { numeric: true }));
  else if (how === 'down' || how === 'up') out.sort((a, b) => ((valueOf(b) ?? -Infinity) - (valueOf(a) ?? -Infinity)) * (how === 'up' ? -1 : 1));
  else if (how !== 'data') c.say(`\`sort\` is “${how}”. Use “down”, “up”, “name”, or “data” for the order of the rows in the data.`);
  if (out.length <= MOST) return out;
  c.say(`There are ${out.length} rows, and the first ${MOST} are drawn. The table has them all. Group the small ones, or filter the data.`);
  const kept = out.slice(0, MOST);
  for (const x of out.slice(MOST)) if (m.marked.has(String(x))) kept.splice(-1, 1, x);
  return kept;
}
const xsOf = (m) => [...new Set(m.rows.map((r) => timeOrName(m, r[m.spec.x])))].filter((v) => v != null);

/** The numbers over a set of rows, with thin lines down through them. */
function topAxis(c, a, x, y0, y1, fmt) {
  const s = c.fs;
  const spot = (t) => { const w = c.w(fmt(t)); return { w, px: Math.max(w / 2, Math.min(c.W - w / 2, x(t))) }; };
  // Every second or third number when all of them do not fit, so that the steps stay equal.
  let every = 1;
  while (every < a.ticks.length && a.ticks.filter((_, i) => i % every === 0).some((t, i, l) => i && spot(t).px - spot(t).w / 2 < spot(l[i - 1]).px + spot(l[i - 1]).w / 2 + 8)) every += 1;
  a.ticks.forEach((t, i) => {
    c.rule(x(t), y0 + s * 1.5, x(t), y1, t === 0 && !a.log ? { stroke: QUIET, 'stroke-width': 1.2 } : {});
    if (i % every === 0) c.text(spot(t).px, y0 + s, fmt(t), { anchor: 'middle', fill: QUIET });
  });
}

/* ───────────── bars ───────────── */

export function drawBar(c) {
  const m = c.model;
  const { spec } = c;
  const upright = spec.horizontal == null ? m.xType !== 'name' : !spec.horizontal;
  if (upright) {
    const n = xsOf(m).length;
    if (m.xType === 'name' && spec.horizontal === false && c.W / n < 44) c.say(`${n} names do not fit under upright bars in the ${c.phone ? 'phone' : 'wide'} layout, so the bars lie. Remove "horizontal": false.`);
    else return drawColumns(c);
  }
  if (spec.notes) c.say('Notes are drawn on upright bars only. Put this fact in the subtitle.');
  const s = c.fs;
  const all = xsOf(m);
  const b0 = barModel(c, all);
  const valueOf = new Map(b0.bars.map((q) => [q.x, q.any ? (b0.mode === 'share' ? q.parts[0].d : q.sum) : null]));
  const xs = ordered(c, all, (x) => valueOf.get(x));
  const by = new Map(b0.bars.map((q) => [q.x, q]));
  const bars = xs.map((x) => by.get(x));
  const names = xs.map((x) => m.xText(x));
  const g = gutter(c, names);
  let y = 0;
  if (!b0.solo) y = key(c, b0.names.map((n) => ({ name: n, ...b0.paint(n), pick: n }))) + s * 0.3;
  const target = readTarget(c);
  if (target) y += s * 1.5;
  const text = (v) => m.fmt(v, { unit: b0.mode === 'share' ? '%' : m.unit });
  // The number stands past the end of the bar, so each side keeps room for its widest number.
  const ends = b0.stacked ? bars.map((q) => [q.up, q.sum, q.down]) : bars.flatMap((q) => q.parts.filter((p) => p.v != null).map((p) => [p.d, p.v, p.d]));
  const totals = b0.mode !== 'share';
  const roomR = totals ? high([0, ...ends.filter(([d]) => d >= 0 || b0.stacked).map(([, v]) => c.w(text(v), s, true))]) + 8 : 0;
  const negative = ends.some(([, , d]) => d < 0);
  const roomL = negative ? (b0.stacked ? 0 : high(ends.filter(([d]) => d < 0).map(([, v]) => c.w(text(v), s, true)))) + 8 : 0;
  const vals = [0, target?.y ?? 0, ...bars.flatMap((q) => [q.up, q.down, ...q.parts.flatMap((p) => (b0.stacked ? [] : [p.lo, p.hi]))])];
  const x = scale({ lo: low(vals), hi: high(vals) || (negative ? 0 : 1) }, g.x + roomL, c.W - roomR);
  const n = b0.stacked || b0.solo ? 1 : b0.names.length;
  const many = xs.length > 16;
  const thick = (n === 1 ? (many ? 14 : c.phone ? 20 : 24) : c.phone ? 13 : 15) * c.k;
  const pad = (n === 1 ? (many ? 5 : 9) : 14) * c.k;
  const top = y;
  const beside = [];
  for (const [i, q] of bars.entries()) {
    const strong = m.marked.has(String(xs[i]));
    const at = rowName(c, g, i, y, n * thick + (n - 1) * 2, strong, { 'data-pick': String(xs[i]) });
    let py = at.mid - (n * thick + (n - 1) * 2) / 2;
    beside.push([py, py + n * thick + (n - 1) * 2]);
    for (const p of q.parts) {
      if (p.v == null) {
        if (!b0.stacked) { c.text(x(0) + 7, py + thick / 2 + s * 0.35, 'no data', { fill: QUIET, ...c.mark(p.n, keyOf(m, q.x), `${p.n ? `${p.n}, ` : ''}${names[i]}: no data`) }); py += thick + 2; }
        continue;
      }
      const pt = b0.colour(p, q.x);
      const [a, z] = [x(p.lo), x(p.hi)];
      const inner = b0.stacked && p.lo !== 0 && p.hi !== 0;
      c.rect(a + (inner && p.v >= 0 ? 1.5 : 0), py, p.v === 0 ? 0 : Math.max(1, z - a - (inner ? 1.5 : 0)), thick, pt.fill, c.mark(p.n, keyOf(m, q.x), barTip(m, b0, q, p), { class: `wf-bar ${b0.stacked ? 'wf-b0' : p.v < 0 ? 'wf-bl' : 'wf-br'}` }));
      if (b0.stacked) {
        const inside = b0.mode === 'share' ? number(p.d, { decimals: 0, unit: '%' }) : m.fmt(p.v, { unit: '' });
        if (z - a > c.w(inside, s, true) + 12 && thick >= s * 1.1) c.text((a + z) / 2, py + thick / 2 + s * 0.35, inside, { 'data-for': `${p.n}|${keyOf(m, q.x)}`, anchor: 'middle', fill: inkOn(pt.colour) });
      } else {
        const loud = pt.strong && m.marked.size > 0;
        c.text(p.v < 0 ? a - 7 : z + 7, py + thick / 2 + s * 0.35, text(p.v), { 'data-for': `${p.n ?? ''}|${keyOf(m, q.x)}`, anchor: p.v < 0 ? 'end' : 'start', bold: loud, fill: loud || !m.marked.size ? INK : QUIET });
        py += thick + 2;
      }
    }
    if (b0.stacked && totals && q.any) c.text(x(q.up) + 7, at.mid + s * 0.35, text(q.sum), { bold: true });
    if (b0.stacked && !q.any) c.text(x(0) + 7, at.mid + s * 0.35, 'no data', { fill: QUIET });
    y = at.next + (g.above ? 0 : pad);
  }
  y -= g.above ? s * 0.75 : pad;
  // With the names over the bars, one long line would strike the names through.
  if (g.above) for (const [a, z] of beside) c.rule(x(0), a - 2, x(0), z + 2, { stroke: QUIET, 'stroke-width': 1.2 });
  else c.rule(x(0), top - 3, x(0), y + 3, { stroke: QUIET, 'stroke-width': 1.2 });
  if (target) {
    c.rule(x(target.y), top - 4, x(target.y), y + 3, TARGET);
    c.place([{ x: x(target.y), y: top - 9, anchor: 'middle' }, { x: c.W, y: top - 9, anchor: 'end' }, { x: 0, y: top - 9 }], target.text, { must: true, bold: true });
  }
  return y + 6;
}

/* ───────────── dots and strips in rows ───────────── */

export function drawDotRows(c) {
  const m = c.model;
  const { spec } = c;
  const s = c.fs;
  for (const k of ['size', 'label']) if (spec[k]) c.say(`\`${k}\` needs numbers on both axes. The column “${spec.x}” holds names, so \`${k}\` was left out.`);
  const cell = new Map(m.rows.map((r) => [`${timeOrName(m, r[spec.x])}|${m.of(r)}`, m.y(r)]));
  const lead = m.series.find((q) => m.marked.has(q)) ?? m.series.at(-1);
  const xs = ordered(c, xsOf(m), (x) => cell.get(`${x}|${lead}`));
  const target = readTarget(c);
  const vals = [...m.values, ...(target ? [target.y] : [])];
  const log = spec.log === true && low(vals) > 0;
  const paint = painter(c, m.series);
  const pointed = !m.seriesMarked && m.marked.size > 0;
  const g = gutter(c, xs.map((x) => m.xText(x)));
  let y = m.series.length > 1 ? key(c, m.series.map((n) => ({ name: n, ...paint(n), pick: n })), { shape: 'dot' }) : 0;
  const a = log ? logAxis(vals) : axis(vals, { count: c.phone ? 3 : 6 });
  const x = scale(a, g.x + 8, c.W - 14);
  const top = y;
  y += s * 2.4 + (target ? s * 1.4 : 0);
  const rowH = (xs.length > 20 ? 20 : 27) * c.k;
  const ink = [];
  for (const [i, n] of xs.entries()) {
    const at = rowName(c, g, i, y, g.above ? rowH * 0.6 : rowH, m.marked.has(String(n)), { 'data-pick': String(n) });
    ink.push({ n, mid: at.mid });
    y = at.next;
  }
  topAxis(c, a, x, top, y, (t) => (/^[%£$€¥]?$/.test(m.unit) ? tickText(a, t, m.unit) : `${tickText(a, t)}\u00a0${m.unit}`));
  if (target) { c.rule(x(target.y), top + s * 1.6, x(target.y), y, TARGET); c.place([{ x: x(target.y) + 6, y: top + s * 2.7 }, { x: x(target.y) - 6, y: top + s * 2.7, anchor: 'end' }], target.text, { must: true, bold: true }); }
  for (const { n, mid } of ink) {
    const pts = m.series.map((q) => ({ q, v: cell.get(`${n}|${q}`) })).filter((p) => p.v != null && (!log || p.v > 0));
    c.rule(g.x, mid, c.W, mid);
    if (pts.length > 1) c.rule(x(low(pts.map((p) => p.v))), mid, x(high(pts.map((p) => p.v))), mid, { stroke: CONTEXT, 'stroke-width': 3 });
    if (!pts.length) c.text(g.x + 8, mid + s * 0.35, 'no data', { fill: QUIET, halo: true });
    for (const p of pts) {
      const col = pointed ? (m.marked.has(String(n)) ? ACCENT : THIN) : paint(p.q).line;
      c.el('circle', { cx: x(p.v), cy: mid, r: 5.5, fill: col, stroke: GROUND, 'stroke-width': 1.5, ...c.mark(p.q, keyOf(m, n), `${p.q ? `${p.q}, ` : ''}${m.xText(n)}: ${m.fmt(p.v)}`) });
    }
  }
  return y + 4;
}

export function drawStrip(c) {
  const m = c.model;
  const { spec } = c;
  const s = c.fs;
  const rows = new Map();
  for (const r of m.rows) { const v = m.y(r); const k = timeOrName(m, r[spec.x]); if (v != null && k != null) rows.set(k, [...(rows.get(k) ?? []), { v, s: m.of(r) }]); }
  const median = (a) => { const t = a.map((p) => p.v).sort((p, q) => p - q); return (t[(t.length - 1) >> 1] + t[t.length >> 1]) / 2; };
  const xs = ordered(c, [...rows.keys()], (x) => median(rows.get(x)));
  const target = readTarget(c);
  const vals = [...m.values, ...(target ? [target.y] : [])];
  const log = spec.log === true && low(vals) > 0;
  if (!log && low(vals) > 0 && high(vals) / low(vals) > 1000) c.say(`The values go from ${m.fmt(low(vals))} to ${m.fmt(high(vals))}, so most dots lie together at the left. Add "log": true.`);
  const paint = painter(c, m.series);
  const g = gutter(c, xs.map((x) => m.xText(x)));
  const a = log ? logAxis(vals) : axis(vals, { count: c.phone ? 3 : 6 });
  const x = scale(a, g.x + 10, c.W - 14);
  let y = m.series.length > 1 ? key(c, m.series.slice(0, 4).map((n) => ({ name: n, ...paint(n), pick: n })), { shape: 'dot' }) : 0;
  const top = y;
  y += s * 2.4 + (target ? s * 1.4 : 0);
  const pointed = !m.seriesMarked && m.marked.size > 0;
  const plan = xs.map((n) => {
    const pts = [...rows.get(n)].sort((p, q) => p.v - q.v);
    const r = pts.length > 80 ? 2.4 : 3.6;
    // Dots that would lie on each other move up or down, so that each one can be counted.
    const done = [];
    let reach = 0;
    for (const p of pts) {
      const px = x(p.v);
      const near = done.filter((d) => px - d.px < 2 * r);
      let dy = 0;
      for (let k = 0; k < 60; k++) { dy = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * r * 0.9; if (near.every((d) => Math.hypot(d.px - px, d.dy - dy) >= 2 * r * 0.96)) break; }
      reach = Math.max(reach, Math.abs(dy));
      done.push({ ...p, px, dy });
    }
    const squeeze = Math.min(1, 34 / Math.max(1, reach));
    return { n, r, done: done.map((d) => ({ ...d, dy: d.dy * squeeze })), reach: reach * squeeze, med: median(pts) };
  });
  const marks = [];
  for (const [i, p] of plan.entries()) {
    const h = Math.max(28 * c.k, 2 * (p.reach + p.r) + 12);
    const at = rowName(c, g, i, y, h, m.marked.has(String(p.n)), { 'data-pick': String(p.n) });
    marks.push({ p, mid: at.mid, h });
    y = at.next + (g.above ? 0 : 4);
  }
  topAxis(c, a, x, top, y, (t) => (/^[%£$€¥]?$/.test(m.unit) ? tickText(a, t, m.unit) : `${tickText(a, t)}\u00a0${m.unit}`));
  if (target) { c.rule(x(target.y), top + s * 1.6, x(target.y), y, TARGET); c.place([{ x: x(target.y) + 6, y: top + s * 2.7 }, { x: x(target.y) - 6, y: top + s * 2.7, anchor: 'end' }], target.text, { must: true, bold: true }); }
  for (const { p, mid, h } of marks) {
    for (const d of p.done) {
      const col = pointed ? (m.marked.has(String(p.n)) ? ACCENT : THIN) : paint(d.s).line;
      c.el('circle', { cx: d.px, cy: mid + d.dy, r: p.r, fill: col, 'fill-opacity': 0.75, ...c.mark(d.s, keyOf(m, p.n), `${d.s ? `${d.s}, ` : ''}${m.xText(p.n)}: ${m.fmt(d.v)}`) });
    }
    c.rule(x(p.med), mid - h / 2 + 2, x(p.med), mid + h / 2 - 2, { stroke: GROUND, 'stroke-width': 4 });
    c.rule(x(p.med), mid - h / 2 + 2, x(p.med), mid + h / 2 - 2, { stroke: INK, 'stroke-width': 2, ...c.mark('median', keyOf(m, p.n), `median, ${m.xText(p.n)}: ${m.fmt(p.med)}`) });
  }
  c.rule(0, y + s * 0.6, 0, y + s * 1.5, { stroke: INK, 'stroke-width': 2, transform: 'translate(1 0)' });
  c.text(8, y + s * 1.4, 'the middle value of a row', { fill: QUIET });
  return y + s * 2;
}

/* ───────────── funnel ───────────── */

export function drawFunnel(c) {
  const m = c.model;
  const s = c.fs;
  const steps = m.rows.map((r) => ({ n: String(r[m.spec.x] ?? 'no name'), v: m.y(r) }));
  if (steps.some((p) => p.v == null || p.v < 0) || !(steps[0].v > 0)) { c.say('A funnel needs a value of zero or more in each step, and more than zero in the first. Correct these rows.'); return 0; }
  steps.forEach((p, i) => { if (i && p.v > steps[i - 1].v) c.say(`The funnel grows from “${steps[i - 1].n}” to “${p.n}”, so they are not steps of one path. Correct the order, or use kind “bar”.`); });
  const g = gutter(c, steps.map((p) => p.n));
  const share = steps.map((p) => number((p.v / steps[0].v) * 100, { decimals: p.v / steps[0].v < 0.1 ? 1 : 0, unit: '%' }));
  const val = steps.map((p) => m.fmt(p.v));
  const wv = high(val.map((t) => c.w(t, s, true))) + 10;
  const ws = high(share.map((t) => c.w(t, s))) + 10;
  const x = scale({ lo: 0, hi: high(steps.map((p) => p.v)) }, g.x, c.W - wv - ws);
  let worst = 1;
  steps.forEach((p, i) => { if (i && steps[i - 1].v - p.v > steps[worst - 1].v - steps[worst].v) worst = i; });
  const thick = (c.phone ? 22 : 28) * c.k;
  const drop = s * 1.75;
  let y = 0;
  const pointed = steps.some((p) => m.marked.has(p.n));
  steps.forEach((p, i) => {
    const hot = pointed ? m.marked.has(p.n) : false;
    const at = rowName(c, g, i, y, thick, hot);
    const top = at.mid - thick / 2;
    if (i) {
      const q = steps[i - 1];
      const lost = q.v - p.v;
      const big = i === worst && lost > 0;
      if (lost > 0) c.text(g.x + 8, y - drop / 2 + s * 0.36 + (g.above ? -s * 0.35 : 0), `−${m.fmt(lost, { unit: '' })} (${number((lost / (q.v || 1)) * 100, { decimals: 0, unit: '%' })})${c.phone || !big ? '' : ' leave here, the largest drop'}`, { fill: big ? INK : QUIET, bold: big });
    }
    c.rect(g.x, top, Math.max(1.5, x(p.v) - g.x), thick, pointed ? (hot ? ACCENT : CONTEXT) : SERIES[0], c.mark(null, p.n, `${p.n}: ${val[i]}, ${share[i]} of the first step`, { class: 'wf-bar wf-br' }));
    c.text(x(p.v) + 8, at.mid + s * 0.35, val[i], { bold: true });
    c.text(x(p.v) + 8 + c.w(val[i], s, true) + 8, at.mid + s * 0.35, share[i], { fill: QUIET });
    y = Math.max(at.next, at.mid + thick / 2) + drop;
  });
  return y - drop + 4;
}

/* ───────────── bullet ───────────── */

export function drawBullet(c) {
  const m = c.model;
  const { spec } = c;
  const s = c.fs;
  const rows = m.rows.map((r) => ({ n: String(r[spec.x] ?? 'no name'), v: m.y(r), g: num(r[spec.goal]) }));
  const better = spec.better === 'down' ? 'down' : 'up';
  if (spec.better != null && !['up', 'down'].includes(spec.better)) c.say('`better` is “up” or “down”: say which direction is good.');
  if (!spec.free) { const g = rows.map((p) => Math.abs(p.g ?? 0)).filter(Boolean); if (g.length > 1 && high(g) / low(g) > 50) c.say('The goals differ by more than 50 times, so the small rows cannot be read. Add "free": true to give each row its own scale.'); }
  const g = gutter(c, rows.map((p) => p.n));
  const text = (p) => `${m.fmt(p.v)} of ${m.fmt(p.g)}`;
  const room = high(rows.map((p) => c.w(text(p), s, true))) + 26;
  const thick = (c.phone ? 16 : 18) * c.k;
  const hiAll = high(rows.flatMap((p) => [p.v ?? 0, p.g ?? 0, 0]));
  const loAll = low(rows.flatMap((p) => [p.v ?? 0, p.g ?? 0, 0]));
  let y = 2;
  rows.forEach((p, i) => {
    const at = rowName(c, g, i, y, thick + 8, m.marked.has(p.n));
    const x = scale(spec.free ? { lo: Math.min(0, p.v ?? 0, p.g ?? 0), hi: Math.max(p.v ?? 0, p.g ?? 0, 0) || 1 } : { lo: loAll, hi: hiAll || 1 }, g.x + 2, c.W - room);
    if (p.v == null) c.text(g.x + 6, at.mid + s * 0.35, 'no data', { fill: QUIET });
    const ok = p.v == null || p.g == null ? null : better === 'up' ? p.v >= p.g : p.v <= p.g;
    c.rect(g.x + 2, at.mid - thick / 2, c.W - room - g.x - 2, thick, tint(QUIET, 14));
    if (p.v != null) c.rect(Math.min(x(0), x(p.v)), at.mid - thick / 4, Math.max(1, Math.abs(x(p.v) - x(0))), thick / 2, m.marked.has(p.n) ? ACCENT : SERIES[0], c.mark(null, p.n, `${p.n}: ${text(p)}${ok == null ? '' : ok ? ', goal met' : ', goal missed'}`, { class: 'wf-bar wf-b0' }));
    if (p.g != null) c.rule(x(p.g), at.mid - thick / 2 - 3, x(p.g), at.mid + thick / 2 + 3, { stroke: INK, 'stroke-width': 3 });
    if (p.v != null) {
      const tx = c.W - room + 12;
      // A sign and a colour: the sign alone is enough for a reader who does not see the colour.
      if (ok != null) c.path(ok ? `M${r1(tx)} ${r1(at.mid)}l3.5 4l6-8` : `M${r1(tx + 1)} ${r1(at.mid - 4)}l8 8m0-8l-8 8`, { stroke: ok ? 'var(--good)' : 'var(--bad)', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      c.text(tx + 14, at.mid + s * 0.35, text(p), { bold: ok === false });
    }
    y = at.next + (g.above ? 0 : 8);
  });
  c.rule(1.5, y + s * 0.5, 1.5, y + s * 1.6, { stroke: INK, 'stroke-width': 3 });
  c.text(10, y + s * 1.4, `the goal${better === 'down' ? '; less is better' : ''}${spec.free ? '; each row has its own scale' : ''}`, { fill: QUIET });
  return y + s * 2;
}

/* ───────────── range ───────────── */

export function drawRange(c) {
  const m = c.model;
  const { spec } = c;
  const s = c.fs;
  const cell = new Map();
  for (const r of m.rows) { const k = timeOrName(m, r[spec.x]); if (k != null) cell.set(k, { lo: num(r[spec.low]), hi: num(r[spec.high]), mid: spec.mid ? num(r[spec.mid]) : null }); }
  const bad = [...cell].find(([, p]) => p.lo != null && p.hi != null && p.lo > p.hi);
  if (bad) c.say(`In “${m.xText(bad[0])}” the low value ${m.fmt(bad[1].lo)} is over the high value ${m.fmt(bad[1].hi)}. Exchange the two columns, or correct the row.`);
  for (const p of cell.values()) if (p.lo != null && p.hi != null && p.lo > p.hi) [p.lo, p.hi] = [p.hi, p.lo];
  const xs = ordered(c, [...cell.keys()], (x) => { const p = cell.get(x); return p.lo == null || p.hi == null ? null : p.hi - p.lo; });
  const target = readTarget(c);
  const vals = [...m.values, ...(target ? [target.y] : [])];
  const g = gutter(c, xs.map((x) => m.xText(x)));
  const t = (v) => m.fmt(v, { unit: isTight(m.unit) ? m.unit : '' });
  const room = high(m.values.map((v) => c.w(t(v), s))) + 14;
  const x = scale({ lo: low(vals), hi: high(vals) === low(vals) ? low(vals) + 1 : high(vals) }, g.x + room, c.W - room);
  let y = s * (m.unit && !isTight(m.unit) ? 1.8 : 0.2) + (target ? s * 1.5 : 0);
  if (m.unit && !isTight(m.unit)) c.text(g.above ? 0 : g.x, s, `${spec.low} to ${spec.high}, in ${m.unit}`, { fill: QUIET });
  const top = y;
  const rowH = (xs.length > 20 ? 21 : 28) * c.k;
  xs.forEach((n, i) => {
    const p = cell.get(n);
    const hot = m.marked.has(String(n));
    const at = rowName(c, g, i, y, g.above ? rowH * 0.65 : rowH, hot, { 'data-pick': String(n) });
    const col = m.marked.size ? (hot ? ACCENT : CONTEXT) : SERIES[0];
    const both = p.lo != null && p.hi != null;
    if (!both) c.text(x(low(vals)), at.mid + s * 0.35, c.cut(p.lo == null && p.hi == null ? 'no data' : `only ${t(p.lo ?? p.hi)} is known`, c.W - x(low(vals))), { fill: QUIET });
    else {
      const wide = 9 * c.k;
      c.rect(x(p.lo) - wide / 2, at.mid - wide / 2, x(p.hi) - x(p.lo) + wide, wide, col, { rx: wide / 2, ...c.mark(null, keyOf(m, n), `${m.xText(n)}: ${t(p.lo)} to ${m.fmt(p.hi)}${p.mid != null ? `, ${spec.mid} ${t(p.mid)}` : ''}`) });
      if (p.mid != null) c.el('circle', { cx: x(p.mid), cy: at.mid, r: wide * 0.62, fill: GROUND, stroke: INK, 'stroke-width': 2 });
      c.text(x(p.lo) - wide / 2 - 6, at.mid + s * 0.35, t(p.lo), { 'data-for': `|${keyOf(m, n)}`, anchor: 'end', fill: hot || !m.marked.size ? INK : QUIET });
      c.text(x(p.hi) + wide / 2 + 6, at.mid + s * 0.35, t(p.hi), { 'data-for': `|${keyOf(m, n)}`, fill: hot || !m.marked.size ? INK : QUIET });
    }
    y = at.next;
  });
  if (target) { c.rule(x(target.y), top - 2, x(target.y), y, TARGET); c.place([{ x: x(target.y), y: top - 7, anchor: 'middle' }, { x: c.W, y: top - 7, anchor: 'end' }], target.text, { must: true, bold: true }); }
  if (spec.mid) { c.el('circle', { cx: 6, cy: y + s * 1.05, r: 5, fill: GROUND, stroke: INK, 'stroke-width': 2 }); c.text(17, y + s * 1.4, spec.mid, { fill: QUIET }); y += s * 1.7; }
  return y + 4;
}
const isTight = (u) => /^([%£$€¥°]|°[CF])$/.test(u);

/* ───────────── slope ───────────── */

export function drawSlope(c) {
  const m = c.model;
  const { spec } = c;
  const s = c.fs;
  const xs = xsOf(m);
  if (m.xType !== 'name') xs.sort((a, b) => a - b);
  if (xs.length !== 2) { c.say(`A slope compares two moments, and “${spec.x}” has ${xs.length}. Keep two of them, or use kind “line”.`); if (xs.length < 2) return 0; }
  const [a, z] = [xs[0], xs.at(-1)];
  const cell = new Map(m.rows.map((r) => [`${timeOrName(m, r[spec.x])}|${m.of(r)}`, m.y(r)]));
  const pairs = m.series.map((n) => ({ n, a: cell.get(`${a}|${n}`) ?? null, z: cell.get(`${z}|${n}`) ?? null }));
  const both = pairs.filter((p) => p.a != null && p.z != null);
  for (const p of pairs) if (!both.includes(p)) c.say(`“${p.n}” has a value at one of the two moments only, so it has no line. The table has it.`);
  if (!both.length) return 0;
  const vals = both.flatMap((p) => [p.a, p.z]);
  if (both.length > 14 && !m.seriesMarked) c.say(`The slope has ${both.length} lines. Name the one that matters in \`highlight\`, or show fewer.`);
  const paint = painter(c, m.series);
  const strong = (n) => (m.seriesMarked || m.series.length <= 3) && paint(n).strong;
  const cap = c.W * (c.phone ? 0.3 : 0.34);
  const step = s * 1.22;
  const leftText = (p) => [`${c.phone ? '' : `${p.n} `}${m.fmt(p.a)}`];
  const rightText = (p) => { const one = `${m.fmt(p.z)} ${p.n}`; return c.w(one, s, true) <= cap ? [one] : [m.fmt(p.z), ...c.wrap(p.n, cap, s, 3, true)]; };
  const fitsLeft = !c.phone && both.every((p) => c.w(leftText(p)[0], s, true) <= cap);
  const lt = (p) => (fitsLeft ? leftText(p) : [m.fmt(p.a)]);
  const roomL = high(both.map((p) => c.w(lt(p)[0], s, true))) + 22;
  const roomR = high(both.flatMap((p) => rightText(p).map((t) => c.w(t, s, true)))) + 22;
  const plotW = Math.min(c.W - roomL - roomR, 460 * c.k);
  const [x0, x1] = [roomL, roomL + plotW];
  const need = high([both.reduce((t, p) => t + rightText(p).length * step + 2, 0), (c.phone ? 200 : 260) * c.k]);
  const top = s * 2.6;
  const y = scale({ lo: low(vals), hi: high(vals) === low(vals) ? low(vals) + 1 : high(vals) }, top + need - s, top + s * 0.6);
  c.text(x0, s, m.xText(a), { anchor: 'middle', bold: true });
  c.text(x1, s, m.xText(z), { anchor: 'middle', bold: true });
  for (const x of [x0, x1]) c.rule(x, s * 1.6, x, top + need, { stroke: LINE });
  const la = spread(both.map((p) => ({ y: y(p.a), h: step + 1 })), top - s * 0.5, top + need);
  const lz = spread(both.map((p) => ({ y: y(p.z), h: rightText(p).length * step + 2 })), top - s * 0.5, top + need);
  for (const [i, p] of [...both.entries()].sort((u, v) => Number(strong(u[1].n)) - Number(strong(v[1].n)))) {
    const hot = strong(p.n);
    const col = m.series.length > 3 && !m.seriesMarked ? SERIES[0] : paint(p.n).line;
    c.path(`M${r1(x0)} ${r1(y(p.a))}L${r1(x1)} ${r1(y(p.z))}`, { stroke: col, 'stroke-width': hot ? 2.8 : 1.8, 'stroke-dasharray': paint(p.n).dash });
    const by = p.a ? `, ${number(((p.z - p.a) / Math.abs(p.a)) * 100, { decimals: 0, unit: '%', sign: true })}` : '';
    for (const [x, v, k] of [[x0, p.a, a], [x1, p.z, z]]) c.el('circle', { cx: x, cy: y(v), r: 4.5, fill: col, stroke: GROUND, 'stroke-width': 1.5, ...c.mark(p.n, keyOf(m, k), `${p.n}, ${m.xText(k)}: ${m.fmt(v)}${k === z ? by : ''}`) });
    if (Math.abs(la[i] - y(p.a)) > 3) c.rule(x0 - 6, y(p.a), x0 - 13, la[i], { stroke: QUIET, 'stroke-width': 0.8 });
    if (Math.abs(lz[i] - y(p.z)) > 3) c.rule(x1 + 6, y(p.z), x1 + 13, lz[i], { stroke: QUIET, 'stroke-width': 0.8 });
    const t = rightText(p);
    const fill = hot || !m.seriesMarked ? INK : QUIET;
    c.text(x0 - 16, la[i] + s * 0.35, lt(p), { anchor: 'end', bold: hot, fill });
    c.text(x1 + 16, lz[i] - ((t.length - 1) * step) / 2 + s * 0.35, t, { bold: hot, fill, 'data-pick': p.n });
  }
  return top + need + 4;
}

/* ───────────── waterfall ───────────── */

export function drawWaterfall(c) {
  const m = c.model;
  const { spec } = c;
  const s = c.fs;
  const given = spec.totals === undefined ? null : [].concat(spec.totals).map(String);
  const names = m.rows.map((r) => String(r[spec.x] ?? 'no name'));
  for (const t of given ?? []) if (!names.includes(t)) c.say(`\`totals\` names “${t}”, which is not a row. The rows are ${names.slice(0, 12).map((n) => `“${n}”`).join(', ')}.`);
  let run = 0;
  const steps = m.rows.map((r, i) => {
    const v = m.y(r) ?? 0;
    // The first row starts the sum, whether it is named as a total or not.
    const total = given ? given.includes(names[i]) : i === 0;
    if (!total) { const p = { n: names[i], v, lo: Math.min(run, run + v), hi: Math.max(run, run + v), total, from: run }; run += v; return { ...p, to: run }; }
    if (i && Math.abs(v - run) > Math.max(1e-9, Math.abs(run) * 0.001)) c.say(`The total “${names[i]}” is ${m.fmt(v)}, but the steps before it add up to ${m.fmt(run)}. Add the missing step of ${m.fmt(v - run, { sign: true })}, or correct the total.`);
    run = v;
    return { n: names[i], v, lo: Math.min(0, v), hi: Math.max(0, v), total, from: 0, to: v };
  });
  if (!steps.at(-1).total && steps.length > 1) steps.push({ n: 'Total', v: run, lo: Math.min(0, run), hi: Math.max(0, run), total: true, from: 0, to: run, made: true });
  const good = spec.better === 'down' ? -1 : spec.better === 'up' ? 1 : 0;
  const col = (p) => (m.marked.has(p.n) ? ACCENT : p.total ? CONTEXT : good ? (Math.sign(p.v) === good ? 'var(--good)' : 'var(--bad)') : p.v >= 0 ? SERIES[0] : SERIES[1]);
  const text = (p) => m.fmt(p.v, { sign: !p.total });
  const tip = (p) => `${p.n}: ${text(p)}${p.total ? '' : `, which makes ${m.fmt(p.to)}`}`;
  const vals = [0, ...steps.flatMap((p) => [p.lo, p.hi])];
  const band0 = c.W / steps.length;
  const flat = spec.horizontal ?? (c.phone || steps.some((p) => c.wrap(p.n, band0 - 10, s, 3).cut || c.w(text(p), s, true) > band0 - 4));
  if (flat) {
    const g = gutter(c, steps.map((p) => p.n));
    const room = high(steps.map((p) => c.w(text(p), s, true))) + 9;
    const neg = low(vals) < 0;
    const x = scale({ lo: low(vals), hi: high(vals) || 1 }, g.x + (neg ? room : 0), c.W - room);
    const thick = (c.phone ? 18 : 22) * c.k;
    let y = 0;
    const mids = [];
    const first = c.out.length;
    steps.forEach((p, i) => {
      const at = rowName(c, g, i, y, thick + 8, p.total);
      mids.push(at.mid);
      if (i) c.rule(x(steps[i - 1].to), mids[i - 1] + thick / 2, x(steps[i - 1].to), at.mid - thick / 2, { stroke: QUIET });
      c.rect(x(p.lo), at.mid - thick / 2, Math.max(1.5, x(p.hi) - x(p.lo)), thick, col(p), c.mark(null, p.n, tip(p), { class: 'wf-bar wf-b0' }));
      const left = p.v < 0 && !p.total && x(p.lo) - room > g.x;
      c.text(left ? x(p.lo) - 7 : x(p.hi) + 7, at.mid + s * 0.35, text(p), { anchor: left ? 'end' : 'start', bold: p.total, halo: true });
      y = at.next + (g.above ? 0 : 4);
    });
    // The zero line lies under the numbers, so that a halo keeps them readable.
    if (!g.above) { c.rule(x(0), 0, x(0), y, { stroke: QUIET, 'stroke-width': 1.2 }); c.out.splice(first, 0, c.out.pop()); }
    return y + 4;
  }
  const h = 260 * c.k;
  const y = scale({ lo: low(vals), hi: high(vals) || 1 }, s * 1.6 + h, s * 1.6);
  const wide = Math.min(band0 * 0.68, 70 * c.k);
  c.rule(0, y(0), c.W, y(0), { stroke: QUIET, 'stroke-width': 1.2 });
  const at = (i) => (i + 0.5) * band0;
  steps.forEach((p, i) => {
    if (i) c.rule(at(i - 1) + wide / 2, y(steps[i - 1].to), at(i) - wide / 2, y(steps[i - 1].to), { stroke: QUIET });
    c.rect(at(i) - wide / 2, y(p.hi), wide, Math.max(1.5, y(p.lo) - y(p.hi)), col(p), c.mark(null, p.n, tip(p), { class: 'wf-bar wf-b0' }));
    const under = p.v < 0;
    c.text(at(i), under ? y(p.lo) + s * 1.15 : y(p.hi) - 6, text(p), { anchor: 'middle', bold: p.total, halo: true });
  });
  const base = Math.max(s * 1.6 + h, y(0)) + (low(vals) < 0 ? s * 1.4 : 0);
  const lines = steps.map((p) => c.wrap(p.n, band0 - 10, s, 3, p.total));
  lines.forEach((l, i) => c.text(at(i), base + s * 1.5, l, { anchor: 'middle', bold: steps[i].total }));
  return base + s * (0.9 + 1.22 * high(lines.map((l) => l.length)));
}

/* ───────────── gantt ───────────── */

export function drawGantt(c) {
  const m = c.model;
  const { spec } = c;
  const s = c.fs;
  const time = m.types[spec.start] === 'time';
  const read = (v) => (time ? toTime(v) : num(v));
  const grain = time && m.rows.some((r) => (read(r[spec.start]) ?? 0) % 864e5) ? 'time' : 'day';
  // A task that ends on a day fills that day. A task with no end still runs.
  const whole = time && grain === 'day' ? 864e5 : 0;
  const bars = m.rows.map((r) => { const a = read(r[spec.start]); const e = r[spec.end] == null || r[spec.end] === '' ? null : read(r[spec.end]); return { n: String(r[spec.x] ?? 'no name'), s: m.of(r), a, e, z: e == null ? null : e + whole }; });
  for (const b of bars) if (b.a != null && b.z != null && b.z < b.a) c.say(`“${b.n}” ends before it starts. Correct the row.`);
  const good = bars.filter((b) => b.a != null && (b.z == null || b.z >= b.a));
  if (!good.length) { c.say(`No row has a date in “${spec.start}”, so there is nothing to draw.`); return 0; }
  const lo = low(good.map((b) => b.a));
  const line = spec.target == null ? null : typeof spec.target === 'object' ? { at: read(spec.target.at ?? spec.target.x ?? spec.target.y), text: String(spec.target.text ?? '') } : { at: read(spec.target), text: '' };
  if (line && line.at == null) c.say('`target` of a gantt is a moment, as in "target": { "at": "2026-12-01", "text": "release" }.');
  const hi = high([...good.map((b) => b.z ?? b.a), ...(line?.at != null ? [line.at] : [])]);
  const open = good.filter((b) => b.z == null);
  for (const b of open) b.z = hi;
  if (open.length) c.say(`“${open[0].n}”${open.length > 1 ? ` and ${open.length - 1} more` : ''} has no end, so its bar is open and goes to the last date of the chart. Write an end when it is known.`);
  const names = [...new Set(good.map((b) => b.n))];
  const g = gutter(c, names);
  const paint = painter(c, m.series);
  let y = m.series.length > 1 ? key(c, m.series.map((n) => ({ name: n, ...paint(n), pick: n }))) : 0;
  const x = scale({ lo, hi: hi === lo ? lo + 1 : hi }, g.x, c.W - 4);
  const show = (v) => (time ? dateText(v, grain) : m.fmt(v));
  const top = y + (line?.text ? s * 1.5 : 0);
  const room = c.W - g.x;
  // One date alone gives no scale, so a finer step is tried.
  const dates = (n) => { const t = timeTicks(lo, hi, n); return t.length > 1 || n > 12 ? t : dates(n + 1); };
  const a = time ? dates(Math.max(2, Math.floor(room / (s * 4.4)))).map((t) => ({ v: t.t, text: t.text, sub: t.sub })) : axis([lo, hi], { count: Math.max(2, Math.floor(room / 80)), loose: false }).ticks.map((t) => ({ v: t, text: number(t, { decimals: 2, unit: '' }) }));
  const thick = (c.phone ? 15 : 17) * c.k;
  y = top + s * (a.some((t) => t.sub) ? 3 : 2);
  const y0 = y;
  // Tasks of one name that run at the same time get lanes of their own.
  const lanes = names.map((n) => { const ends = []; const own = good.filter((b) => b.n === n).sort((p, q) => p.a - q.a); for (const b of own) { let k = ends.findIndex((e) => e <= b.a + 1e-6 * (hi - lo)); if (k < 0) k = ends.length; ends[k] = b.z; b.lane = k; } return { own, n: ends.length }; });
  const later = [];
  names.forEach((n, i) => {
    const h = lanes[i].n * (thick + 2) + 8;
    const at = rowName(c, g, i, y, h, m.marked.has(n), { 'data-pick': n });
    later.push(() => {
      for (const b of lanes[i].own) {
        const col = m.marked.has(n) && !m.seriesMarked ? { colour: ACCENT, fill: ACCENT } : m.marked.size && !m.seriesMarked ? { colour: CONTEXT, fill: CONTEXT } : paint(b.s);
        const by = at.mid - (lanes[i].n * (thick + 2) - 2) / 2 + b.lane * (thick + 2);
        const w = x(b.z) - x(b.a);
        const isOpen = open.includes(b);
        const tip = `${b.n}${b.s ? `, ${b.s}` : ''}: ${show(b.a)} to ${isOpen ? 'now, no end yet' : show(b.e)}`;
        if (w < 3 && b.z === b.a) c.path(`M${r1(x(b.a))} ${r1(by)}l${r1(thick / 2)} ${r1(thick / 2)}l${r1(-thick / 2)} ${r1(thick / 2)}l${r1(-thick / 2)} ${r1(-thick / 2)}Z`, { fill: col.colour, ...c.mark(b.s, n, tip) });
        else c.rect(x(b.a) + 0.75, by, Math.max(2, w - 1.5), thick, col.fill, c.mark(b.s, n, tip, { class: `wf-bar ${isOpen ? 'wf-bl' : 'wf-b0'}`, ...(isOpen ? { 'fill-opacity': 0.55 } : {}) }));
      }
    });
    y = at.next + (g.above ? 0 : 3);
    if (i < names.length - 1 && !g.above) c.rule(0, y - 1.5, c.W, y - 1.5);
  });
  let edge = -Infinity;
  for (const t of a) {
    const w = Math.max(c.w(t.text), c.w(t.sub ?? ''));
    c.rule(x(t.v), y0 - 5, x(t.v), y);
    const px = Math.max(g.above ? 0 : g.x - 4, Math.min(c.W - w, x(t.v) - 1));
    const struck = line?.at != null && x(line.at) > px - 3 && x(line.at) < px + w + 3;
    if (px < edge + 8 || (struck && t !== a[0])) continue;
    if (t.sub) c.text(px, top + s, t.sub, { fill: QUIET });
    c.text(px, y0 - 9, t.text, { fill: QUIET });
    edge = px + w;
  }
  for (const f of later) f();
  if (line?.at != null && line.at >= lo) {
    c.rule(x(line.at), top + (line.text ? 0 : s), x(line.at), y, { stroke: INK, 'stroke-width': 1.5 });
    if (line.text) c.place([{ x: x(line.at), y: top - 5, anchor: 'middle' }, { x: c.W, y: top - 5, anchor: 'end' }, { x: 0, y: top - 5 }], line.text, { must: true, bold: true });
  }
  if (spec.notes) for (const n of readNotes({ ...c, model: { ...m, xType: time ? 'time' : 'number', xText: show }, spec, say: (t) => c.say(t) }, { lo, hi, xs: [lo, hi] })) { c.rule(x(n.v), y0 - 5, x(n.v), y + s * 0.4, { stroke: QUIET, 'stroke-dasharray': '2 3' }); c.place([0, 1, 2, 3].flatMap((k) => [{ x: x(n.v) + 5, y: y + s * (1.1 + 1.3 * k) }, { x: x(n.v) - 5, y: y + s * (1.1 + 1.3 * k), anchor: 'end' }]), c.wrap(n.text, 170 * c.k, s, 2), { must: true }); }
  const under = c.texts.reduce((b, t) => Math.max(b, t.y + t.h), y);
  return Math.max(y, under) + 6;
}
