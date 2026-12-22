// Charts on two axes: line, area, columns, dots, histogram, and the small multiples of them.

import { axis, isHole, logAxis, num, periodOf, scale, slots } from './data.mjs';
import { TARGET, key, keyOf, notesAbove, painter, readNotes, readTarget, tickText, timeOrName, xAxis, xScale, yAxis, yRoom } from './parts.mjs';
import { ACCENT, CONTEXT, GROUND, INK, QUIET, SERIES, THIN, inkOn, r1, spread } from './sheet.mjs';
import { decimalsOf, number, toTime } from './text.mjs';

const low = (a) => a.reduce((x, y) => Math.min(x, y), Infinity);
const high = (a) => a.reduce((x, y) => Math.max(x, y), -Infinity);
const isPlain = (unit) => /^[%£$€¥]$/.test(unit);

/** The points of each series in the order of x, with a null where a period has no value. */
function lines(m) {
  const { spec } = m;
  const all = m.rows.map((r) => ({ x: timeOrName(m, r[spec.x]), v: m.y(r), s: m.of(r), lo: spec.low ? num(r[spec.low]) : null, hi: spec.high ? num(r[spec.high]) : null })).filter((p) => p.x != null);
  const xs = [...new Set(all.map((p) => p.x))];
  if (m.xType !== 'name') xs.sort((a, b) => a - b);
  const list = m.series.map((s) => {
    const own = all.filter((p) => p.s === s);
    const pts = [];
    if (m.xType === 'name') { const by = new Map(own.map((p) => [p.x, p])); for (const x of xs) pts.push(by.get(x) ?? { x, v: null, s }); }
    else {
      own.sort((a, b) => a.x - b.x);
      const p = m.xType === 'time' ? periodOf(own.map((q) => q.x)) : null;
      for (const q of own) { if (p && pts.length && isHole(pts.at(-1).x, q.x, p, xs)) pts.push({ x: (pts.at(-1).x + q.x) / 2, v: null, s }); pts.push(q); }
    }
    return { s, pts, own };
  }).filter((l) => l.pts.some((p) => p.v != null));
  return { list, xs, all };
}

/** Runs of points without a gap. */
function runs(pts, ok = (p) => p.v != null) {
  const out = [];
  let run = [];
  for (const p of pts) { if (!ok(p)) { if (run.length) out.push(run); run = []; } else run.push(p); }
  if (run.length) out.push(run);
  return out;
}

/** Line, and area with one series. `o` is for a panel of small multiples. */
export function drawLine(c, o = {}) {
  const m = c.model;
  const { spec } = c;
  const isArea = (o.kind ?? spec.kind) === 'area';
  if (isArea && m.series.length > 1) return drawStack(c, o);
  const d = lines(m);
  const twice = d.list.find((l) => new Set(l.own.map((p) => p.x)).size < l.own.length);
  if (twice) c.say(`The line${twice.s ? ` “${twice.s}”` : ''} has more than one value for the same ${spec.x}. Sum the rows first, or name the column that splits them in \`color\`.`);
  const target = o.panel ? null : readTarget(c);
  const vals = d.list.flatMap((l) => l.pts.flatMap((p) => [p.v, p.lo, p.hi])).filter((v) => v != null);
  if (target) vals.push(target.y);
  const lim = { min: num(spec.min), max: num(spec.max) };
  const [lo, hi] = [low(vals), high(vals)];
  if (lim.min != null && lo < lim.min) { c.say(`\`min\` is ${m.fmt(lim.min)}, but the data goes down to ${m.fmt(lo)}. The axis was not cut. Lower \`min\` or remove it.`); lim.min = null; }
  if (lim.max != null && hi > lim.max) { c.say(`\`max\` is ${m.fmt(lim.max)}, but the data goes up to ${m.fmt(hi)}. The axis was not cut. Raise \`max\` or remove it.`); lim.max = null; }
  let useLog = spec.log === true && !isArea;
  if (useLog && lo <= 0) { c.say('A log axis cannot show zero or less, so the axis is linear. Remove `log`, or remove these rows.'); useLog = false; }
  if (!useLog && !isArea && !o.panel && lo > 0 && hi / lo > 1000) c.say(`The values go from ${m.fmt(lo)} to ${m.fmt(hi)}, so the small ones lie flat on the axis. Add "log": true, or draw small multiples with "free": true.`);
  const a = o.axis ?? (useLog ? logAxis(vals) : axis(vals, { count: o.panel ? 2 : c.phone ? 4 : 5, zero: isArea, ...lim }));

  const paint = painter(c, m.series);
  const many = d.list.length > 1;
  if (many && !o.panel && !m.seriesMarked && m.series.length > 4) c.say(`The chart has ${m.series.length} lines and three colours. Name the line that matters in \`highlight\`, or use kind “small-multiples”.`);
  const s = c.fs;
  const step = s * 1.22;
  // The label at the end of each line: its name and its last value.
  const ends = d.list.map((l) => ({ l, p: l.pts.filter((q) => q.v != null).at(-1) }));
  const cap = c.W * (c.phone ? 0.34 : 0.27);
  const labelled = ends.length > 14 ? ends.filter((e, i) => (m.seriesMarked ? paint(e.l.s).strong : i < 14)) : ends;
  const oneLine = (e) => c.w(`${e.l.s} ${m.fmt(e.p.v)}`, s, paint(e.l.s).strong) <= cap;
  // With many lines a long name is cut to one line: the key and the tooltip have all of it.
  const crowded = labelled.length > 6;
  const endLines = (e) => { const v = m.fmt(e.p.v); const strong = paint(e.l.s).strong; return !many ? [v] : oneLine(e) ? [`${e.l.s} ${v}`] : crowded ? [`${c.cut(e.l.s, cap - c.w(` ${v}`, s, strong), s, strong)} ${v}`] : [...c.wrap(e.l.s, cap, s, 2, strong), v]; };
  const right = o.panel ? 6 : Math.max(...labelled.map((e) => Math.max(...endLines(e).map((t) => c.w(t, s, paint(e.l.s).strong))))) + (many ? 20 : 12);
  const left = o.left ?? yRoom(c, a, m.unit);
  let top = o.panel ? s * 0.6 : s * 0.9;
  if (many && !o.panel && (spec.pattern || ends.some((e) => !oneLine(e) && (crowded || c.wrap(e.l.s, cap, s, 2, true).cut)))) top += key(c, d.list.map((l) => ({ name: l.s, pick: l.s, ...paint(l.s) })), { shape: 'line' });
  const label = o.panel ? '' : spec.yLabel ?? (isPlain(m.unit) ? '' : m.unit);
  const plot = { x: left, w: c.W - left - right };
  const sx = o.sx ?? xScale(c, d.xs, plot, m.xType === 'name' && !isArea ? Math.min(18, plot.w / 12) : 0);
  const notes = o.panel ? [] : readNotes(c, sx);
  const above = notesAbove(c, notes, sx.at, left, c.W);
  // The name of the axis stands right over it, beside the notes when it is as short as a unit.
  const beside = label && c.w(label) < left && above.height > s * 1.3;
  plot.y = top + above.height + (label && !beside ? s * 1.3 : 0);
  if (label) c.text(0, plot.y - s * (beside ? 0.85 : 1.3), label, { fill: QUIET });
  plot.h = o.h ?? Math.round((c.phone ? 200 : 270) * c.k);
  const y = yAxis(c, a, plot, { unit: m.unit, bare: o.bare });
  above.draw(plot.y - above.height, plot.y + plot.h);
  const xy = (p, v = p.v) => `${r1(sx.at(p.x))} ${r1(y(v))}`;

  if (spec.low && spec.high) {
    for (const l of d.list) for (const run of runs(l.pts, (p) => p.lo != null && p.hi != null)) {
      if (run.length > 1) c.path(`M${run.map((p) => xy(p, p.hi)).join('L')}L${[...run].reverse().map((p) => xy(p, p.lo)).join('L')}Z`, { fill: paint(l.s).colour, 'fill-opacity': 0.14 });
    }
  }
  // What steps back is drawn first, so that the marked line lies on top.
  for (const l of [...d.list].sort((p, q) => Number(paint(p.s).strong) - Number(paint(q.s).strong))) {
    const own = paint(l.s);
    const p = o.colour ? { colour: o.colour === CONTEXT ? THIN : o.colour, strong: o.colour !== CONTEXT } : { ...own, colour: own.line };
    c.open({ class: 'wf-line' });
    for (const run of runs(l.pts)) {
      const pts = run.map((q) => xy(q)).join('L');
      if (isArea) c.path(`M${pts}L${xy(run.at(-1), 0)}L${xy(run[0], 0)}Z`, { fill: p.colour, 'fill-opacity': 0.16 });
      if (run.length > 1) c.path(`M${pts}`, { class: p.strong ? 'wf-line wf-strong' : 'wf-line', stroke: p.colour, 'stroke-width': p.strong ? 2.4 : 1.6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': p.dash });
      // A point with a gap on both sides would be invisible as a line.
      else c.el('circle', { cx: sx.at(run[0].x), cy: y(run[0].v), r: 3, fill: p.colour });
    }
    const real = l.pts.filter((q) => q.v != null);
    const dots = !o.panel && real.length <= 12 && d.list.length <= 3;
    for (const q of real) {
      const tip = `${l.s ? `${l.s}, ` : ''}${m.xText(q.x)}: ${m.fmt(q.v)}`;
      c.el('circle', { cx: sx.at(q.x), cy: y(q.v), r: dots ? 3.2 : 5, fill: p.colour, ...c.mark(l.s, keyOf(m, q.x), tip, dots ? {} : { class: 'wf-pt', opacity: 0 }) });
    }
    c.close();
    if (!o.panel && real.length < 400) for (let i = 0; i < real.length - 1; i++) {
      const [x1, x2, y1, y2] = [sx.at(real[i].x), sx.at(real[i + 1].x), y(real[i].v), y(real[i + 1].v)];
      const n = Math.min(24, Math.ceil(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) / 8));
      for (let k = 0; k <= n; k++) c.walls.push({ x: x1 + ((x2 - x1) * k) / n - 2, y: y1 + ((y2 - y1) * k) / n - 2, w: 4, h: 4 });
    }
  }
  if (target) c.rule(plot.x, y(target.y), plot.x + plot.w, y(target.y), { ...TARGET, ...c.mark('goal', '', target.text) });
  for (const n of notes) {
    const want = n.series ?? (m.seriesMarked ? m.series.find((k) => m.marked.has(k)) : d.list.length === 1 ? d.list[0].s : undefined);
    const who = d.list.find((l) => l.s === want);
    const p = who?.pts.find((q) => q.x === n.v && q.v != null);
    if (p) c.el('circle', { cx: sx.at(p.x), cy: y(p.v), r: 5, fill: GROUND, stroke: paint(who.s).colour, 'stroke-width': 2.4 });
  }
  if (!o.panel) {
    // End labels, moved apart, with a leader when a label had to move.
    const at = spread(labelled.map((e) => ({ y: y(e.p.v), h: endLines(e).length * step + 1 })), plot.y - s * 0.6, plot.y + plot.h + s * 0.6);
    const x1 = plot.x + plot.w;
    const moved = many && labelled.some((e, i) => Math.abs(at[i] - y(e.p.v)) > 4 || x1 - sx.at(e.p.x) > 3);
    for (const [i, e] of labelled.entries()) {
      const p = paint(e.l.s);
      const t = endLines(e);
      const [x0, y0] = [sx.at(e.p.x), y(e.p.v)];
      const lead = many && (Math.abs(at[i] - y0) > 4 || x1 - x0 > 3);
      c.el('circle', { cx: x0, cy: y0, r: 4, fill: p.line, stroke: GROUND, 'stroke-width': 2, 'data-for': `${e.l.s}|${keyOf(m, e.p.x)}` });
      if (lead) c.path(`M${r1(x0 + 5)} ${r1(y0)}${x1 - x0 > 3 ? `H${r1(x1 + 3)}` : ''}L${r1(x1 + 12)} ${r1(at[i])}`, { stroke: p.strong ? p.colour : QUIET, 'stroke-width': 0.9, 'stroke-dasharray': x1 - x0 > 12 ? '1.5 3' : null });
      c.text(x1 + (moved ? 15 : 9), at[i] - ((t.length - 1) * step) / 2 + s * 0.35, t, { bold: p.strong, fill: p.strong ? INK : QUIET, 'data-pick': e.l.s });
    }
    if (labelled.length < ends.length) c.say(`${ends.length - labelled.length} of ${ends.length} lines have no name beside them, because there is no room. Use kind “small-multiples”, or fewer lines.`);
    if (target) c.place([plot.x + 6, plot.x + plot.w - 6].flatMap((x, i) => [-6, s + 5].map((dy) => ({ x, y: y(target.y) + dy, anchor: i ? 'end' : 'start' }))), target.text, { must: true, bold: true });
    // One line alone: say where it turned, when that is not the end.
    if (!many) {
      const real = d.list[0].pts.filter((q) => q.v != null);
      const last = real.at(-1);
      const far = real.reduce((b, q) => (Math.abs(q.v - last.v) > Math.abs(b.v - last.v) ? q : b), last);
      if (real.length > 3 && Math.abs(y(far.v) - y(last.v)) > s * 1.5) {
        const up = far.v > last.v;
        const [fx, fy] = [sx.at(far.x), y(far.v)];
        c.el('circle', { cx: fx, cy: fy, r: 4, fill: paint(d.list[0].s).colour, stroke: GROUND, 'stroke-width': 2 });
        c.place([{ x: fx, y: up ? fy - 9 : fy + s + 7, anchor: 'middle' }, { x: fx + 9, y: up ? fy - 3 : fy + s * 0.9, anchor: 'start' }, { x: fx - 9, y: up ? fy - 3 : fy + s * 0.9, anchor: 'end' }], m.fmt(far.v), { frame: { x: plot.x, y: Math.max(-2, plot.y - s * 1.4), w: plot.w + 8, h: plot.h + s * 1.4 } });
      }
    }
  }
  return plot.y + plot.h + xAxis(c, sx, plot, { label: o.panel ? '' : spec.xLabel ?? '' });
}

/** The parts that a stack can show: four, or three and the rest as “Other”. */
function folded(c, names, totalOf) {
  const m = c.model;
  if (names.length <= 4) return { names, of: (s) => s };
  // The three largest stay, in the order of the data, and a marked one is always among them.
  const keep = [...names].sort((a, b) => Number(m.marked.has(b)) - Number(m.marked.has(a)) || totalOf(b) - totalOf(a)).slice(0, 3);
  const rest = names.filter((n) => !keep.includes(n));
  c.say(`The stack has ${names.length} parts and three colours, so ${rest.length} parts are drawn as “Other (${rest.length})”. The table has them all. To show each one, use kind “small-multiples”.`);
  const other = `Other (${rest.length})`;
  return { names: [...names.filter((n) => keep.includes(n)), other], of: (s) => (keep.includes(s) ? s : other) };
}

/** Areas on each other. A hole in one series is a hole in the whole stack, because the sum is not known there. */
function drawStack(c, o) {
  const m = c.model;
  const { spec } = c;
  const s = c.fs;
  const d = lines(m);
  if (d.all.some((p) => p.v < 0)) { c.say('A stacked area cannot hold a negative value, because the areas would lie on each other. It is drawn as lines. Use kind “line” or “bar”.'); return drawLine(c, { ...o, kind: 'line' }); }
  const f = folded(c, m.series, (n) => d.all.filter((p) => p.s === n).reduce((t, p) => t + (p.v ?? 0), 0));
  const xs = m.xType === 'time' ? slots(d.xs).slots : d.xs;
  const at = new Map();
  for (const p of d.all) if (p.v != null) at.set(`${p.x}|${p.s}`, (at.get(`${p.x}|${p.s}`) ?? 0) + p.v);
  const cols = xs.map((x) => {
    const parts = f.names.map((n) => { const own = m.series.filter((q) => f.of(q) === n).map((q) => at.get(`${x}|${q}`)); return own.some((v) => v == null) ? null : own.reduce((a, b) => a + b, 0); });
    const known = parts.every((v) => v != null);
    const sum = known ? parts.reduce((a, b) => a + b, 0) : 0;
    let run = 0;
    return { x, known, parts: parts.map((v) => { const share = spec.share ? (sum ? (v / sum) * 100 : 0) : v; const lo = run; run += share ?? 0; return { lo, hi: run, v, share }; }) };
  });
  const holes = cols.filter((q) => !q.known).length;
  const last = [...cols].reverse().find((q) => q.known);
  if (!last) { c.say('No period has a value for each part, so the stack cannot be drawn. Fill the empty cells.'); return 0; }
  if (holes) c.say(`${holes} of ${cols.length} periods lack a value for one part, so the stack has a gap there. Write 0 where nothing happened.`);
  const unit = spec.share ? '%' : m.unit;
  const target = readTarget(c);
  const top100 = spec.share ? 100 : null;
  const a = axis([0, target?.y ?? 0, ...cols.map((q) => q.parts.at(-1).hi)], { count: c.phone ? 4 : 5, zero: true, max: top100 });
  const paint = painter(c, f.names, f.names);
  const left = yRoom(c, a, unit);
  const value = (p) => (spec.share ? number(p.share, { decimals: 0, unit: '%' }) : m.fmt(p.v));
  const cap = c.W * (c.phone ? 0.34 : 0.27);
  const label = f.names.map((n, i) => { const v = value(last.parts[i]); return c.w(`${n} ${v}`, s, true) <= cap ? [`${n} ${v}`] : [...c.wrap(n, cap, s, 2, true), v]; });
  const right = Math.max(...label.flat().map((t) => c.w(t, s, true))) + 20;
  let top = s * 0.9;
  if (spec.pattern) top += key(c, f.names.map((n) => ({ name: n, pick: n, ...paint(n) })));
  const yl = spec.yLabel ?? (isPlain(unit) ? '' : unit);
  if (yl) { c.text(0, top, yl, { fill: QUIET }); top += s * 1.3; }
  const plot = { x: left, w: c.W - left - right, h: Math.round((c.phone ? 210 : 280) * c.k) };
  const sx = xScale(c, xs, plot);
  const notes = notesAbove(c, readNotes(c, sx), sx.at, left, c.W);
  plot.y = top + notes.height;
  const y = yAxis(c, a, plot, { unit });
  for (const [i, n] of f.names.entries()) {
    for (const run of runs(cols, (q) => q.known)) {
      const [hiAt, loAt] = [(q) => `${r1(sx.at(q.x))} ${r1(y(q.parts[i].hi))}`, (q) => `${r1(sx.at(q.x))} ${r1(y(q.parts[i].lo))}`];
      if (run.length > 1) c.path(`M${run.map(hiAt).join('L')}L${[...run].reverse().map(loAt).join('L')}Z`, { fill: paint(n).fill, stroke: GROUND, 'stroke-width': 1.5, 'stroke-linejoin': 'round' });
      else c.rect(sx.at(run[0].x) - 2, y(run[0].parts[i].hi), 4, y(run[0].parts[i].lo) - y(run[0].parts[i].hi), paint(n).fill);
    }
  }
  for (const q of cols) if (q.known) for (const [i, n] of f.names.entries()) c.el('circle', { cx: sx.at(q.x), cy: y((q.parts[i].hi + q.parts[i].lo) / 2), r: 4, fill: INK, ...c.mark(n, keyOf(m, q.x), `${n}, ${m.xText(q.x)}: ${value(q.parts[i])}`, { class: 'wf-pt', opacity: 0 }) });
  c.rule(plot.x, y(0), plot.x + plot.w, y(0), { stroke: QUIET, 'stroke-width': 1.2 });
  if (target) { c.rule(plot.x, y(target.y), plot.x + plot.w, y(target.y), TARGET); c.place([{ x: plot.x + 6, y: y(target.y) - 6 }], target.text, { must: true, bold: true }); }
  notes.draw(top, plot.y + plot.h);
  const mid = (i) => y((last.parts[i].hi + last.parts[i].lo) / 2);
  const pos = spread(f.names.map((_, i) => ({ y: mid(i), h: label[i].length * s * 1.22 + 2 })), plot.y - s * 0.6, plot.y + plot.h + s * 0.6);
  const x1 = plot.x + plot.w;
  for (const [i, n] of f.names.entries()) {
    c.path(`M${r1(x1 + 1)} ${r1(mid(i))}L${r1(x1 + 13)} ${r1(pos[i])}`, { stroke: paint(n).colour, 'stroke-width': 2.4 });
    c.text(x1 + 18, pos[i] - ((label[i].length - 1) * s * 1.22) / 2 + s * 0.35, label[i], { bold: paint(n).strong, 'data-pick': n });
  }
  return plot.y + plot.h + xAxis(c, sx, plot, { label: spec.xLabel ?? '' });
}

/* ───────────── columns ───────────── */

/** The bars of a chart as numbers: for each x its parts, each with the range it covers. Upright and lying bars share it. */
export function barModel(c, xs) {
  const m = c.model;
  const { spec } = c;
  let mode = m.series.length > 1 ? spec.mode ?? 'grouped' : 'single';
  if (!['grouped', 'stacked', 'share', 'single'].includes(mode)) { c.say(`The mode “${mode}” does not exist. Use “grouped”, “stacked” or “share”.`); mode = 'grouped'; }
  const cell = new Map();
  for (const r of m.rows) {
    const v = m.y(r);
    const k = `${timeOrName(m, r[spec.x])}|${m.of(r)}`;
    if (v == null) continue;
    if (cell.has(k)) c.say(`“${m.xText(r[spec.x])}” has more than one value, and the bar shows their sum. Sum the rows first, or name the column that splits them in \`color\`.`);
    cell.set(k, (cell.get(k) ?? 0) + v);
  }
  if (mode === 'share' && [...cell.values()].some((v) => v < 0)) { c.say('A share needs values of zero or more. The bars are stacked with their values. Use "mode": "grouped" for negative values.'); mode = 'stacked'; }
  const stacked = mode === 'stacked' || mode === 'share';
  const f = stacked ? folded(c, m.series, (n) => xs.reduce((t, x) => t + Math.abs(cell.get(`${x}|${n}`) ?? 0), 0)) : { names: m.series, of: (n) => n };
  const bars = xs.map((x) => {
    const parts = f.names.map((n) => { const v = m.series.filter((q) => f.of(q) === n).map((q) => cell.get(`${x}|${q}`)).filter((q) => q != null); return { n, v: v.length ? v.reduce((a, b) => a + b, 0) : null }; });
    const all = parts.reduce((t, p) => t + Math.abs(p.v ?? 0), 0);
    let up = 0;
    let down = 0;
    for (const p of parts) {
      const v = mode === 'share' ? (all ? ((p.v ?? 0) / all) * 100 : 0) : p.v ?? 0;
      p.d = v;
      if (!stacked) { p.lo = Math.min(0, v); p.hi = Math.max(0, v); } else if (v >= 0) { p.lo = up; up += v; p.hi = up; } else { p.hi = down; down += v; p.lo = down; }
    }
    return { x, parts, up, down, sum: parts.reduce((t, p) => t + (p.v ?? 0), 0), any: parts.some((p) => p.v != null) };
  });
  const solo = mode === 'single';
  const paint = painter(c, f.names, stacked ? f.names : m.series);
  const pointed = solo && xs.some((x) => m.marked.has(rawText(m, x)));
  const colour = (p, x) => {
    if (!solo) return paint(p.n);
    if (!pointed) return { colour: SERIES[0], fill: SERIES[0], strong: true };
    return m.marked.has(rawText(m, x)) ? { colour: ACCENT, fill: ACCENT, strong: true } : { colour: CONTEXT, fill: CONTEXT, strong: false };
  };
  return { mode, stacked, solo, names: f.names, bars, paint, colour, unit: mode === 'share' ? '%' : m.unit };
}
function rawText(m, x) { return m.xType === 'time' ? String(m.rows.find((r) => toTime(r[m.spec.x]) === x)?.[m.spec.x] ?? '') : String(x); }
export const barTip = (m, b, q, p) => `${p.n != null ? `${p.n}, ` : ''}${m.xText(q.x)}: ${m.fmt(p.v)}${b.mode === 'share' ? `, ${number(p.d, { decimals: 0, unit: '%' })}` : ''}`;

/** Upright bars, for time and for a few short names. */
export function drawColumns(c, o = {}) {
  const m = c.model;
  const { spec } = c;
  const s = c.fs;
  const own = [...new Set(m.rows.map((r) => timeOrName(m, r[spec.x])))].filter((v) => v != null);
  if (m.xType !== 'name') own.sort((a, b) => a - b);
  const xs = o.xs ?? (m.xType === 'time' ? slots(own).slots : own);
  const b = barModel(c, xs);
  const target = o.panel ? null : readTarget(c);
  const vals = [0, target?.y ?? 0, ...b.bars.flatMap((q) => q.parts.flatMap((p) => [p.lo, p.hi]))];
  const a = o.axis ?? axis(vals, { count: o.panel ? 2 : c.phone ? 4 : 5, zero: true, max: b.mode === 'share' ? 100 : null });

  // Numbers on the bars replace the axis when every bar has room for one.
  const probe = c.W / xs.length;
  const show = (v) => m.fmt(v, { unit: b.mode === 'share' ? '%' : isPlain(m.unit) ? m.unit : '', compact: Math.abs(v) >= 1e4 });
  const caps = !o.panel && (b.solo ? b.bars.every((q) => q.parts[0].v == null || c.w(show(q.parts[0].v), s, true) <= probe - 4) : b.mode === 'stacked' && b.bars.every((q) => q.down === 0 && c.w(show(q.sum), s, true) <= probe - 4));
  const left = caps ? 0 : o.left ?? yRoom(c, a, b.unit);
  let top = caps ? s * 0.5 : s * 0.9;
  if (!b.solo && !o.panel) top += key(c, b.names.map((n) => ({ name: n, ...b.paint(n), pick: n })));
  const label = o.panel ? '' : spec.yLabel ?? (isPlain(b.unit) ? '' : b.unit);
  if (label) { c.text(0, top + (caps ? s * 0.4 : 0), label, { fill: QUIET }); top += s * 1.3; }
  const plot = { x: left, w: c.W - left - (o.panel ? 6 : 0), h: o.h ?? Math.round((c.phone ? 200 : 250) * c.k) };
  const band = plot.w / xs.length;
  const at = (x) => plot.x + (xs.indexOf(x) + 0.5) * band;
  const sx = { at, xs, lo: xs[0], hi: xs.at(-1) };
  const notes = o.panel ? null : notesAbove(c, readNotes(c, sx), at, left, c.W);
  plot.y = top + (notes?.height ?? 0) + (caps ? s * 1.3 : 0);
  let y;
  if (caps) {
    y = scale({ lo: low(vals), hi: high(vals) || (low(vals) < 0 ? 0 : 1) }, plot.y + plot.h - (low(vals) < 0 ? s * 1.4 : 0), plot.y);
    c.rule(plot.x, y(0), plot.x + plot.w, y(0), { stroke: QUIET, 'stroke-width': 1.2 });
  } else y = yAxis(c, a, plot, { unit: b.unit, bare: o.bare });
  if (notes) notes.draw(top, plot.y + plot.h);
  const n = b.stacked || b.solo ? 1 : b.names.length;
  const wide = Math.max(1, Math.min((n === 1 ? 46 : 24) * c.k, (band * (band < 6 ? 0.82 : 0.74) - (n - 1) * 2) / n));
  const insideOf = (p) => show(b.mode === 'share' ? p.d : p.v);
  // Numbers in some columns and not in others would read as an error, so it is all or none.
  const inner = b.stacked && !o.panel && b.bars.every((q) => q.parts.every((p) => p.v == null || y(p.lo) - y(p.hi) <= s * 1.5 || c.w(insideOf(p), s, true) < wide - 6));
  for (const q of b.bars) {
    for (const [i, p] of q.parts.entries()) {
      if (p.v == null) continue;
      const x = at(q.x) + (n === 1 ? -wide / 2 : i * (wide + 2) - (n * wide + (n - 1) * 2) / 2);
      const pt = o.colour ? { colour: o.colour, fill: o.colour, strong: true } : b.colour(p, q.x);
      const [y0, y1] = [y(p.hi), y(p.lo)];
      // Parts of a stack keep a gap in the colour of the ground, on the side away from zero of the part before.
      const gap = b.stacked && p.lo !== 0 && p.hi !== 0 ? 1.5 : 0;
      c.rect(x, y0 + (p.v < 0 ? gap : 0), wide, p.v === 0 ? 0 : Math.max(1, y1 - y0 - gap), pt.fill, c.mark(p.n, keyOf(m, q.x), barTip(m, b, q, p), { class: `wf-bar ${b.stacked ? 'wf-b0' : p.v < 0 ? 'wf-bd' : 'wf-bu'}` }));
      if (inner && y1 - y0 > s * 1.5) c.text(x + wide / 2, (y0 + y1) / 2 + s * 0.36, insideOf(p), { 'data-for': `${p.n}|${keyOf(m, q.x)}`, anchor: 'middle', fill: inkOn(pt.colour) });
      if (caps && b.solo) c.text(at(q.x), p.v < 0 ? y1 + s * 1.05 : y0 - 6, show(p.v), { 'data-for': `|${keyOf(m, q.x)}`, anchor: 'middle', bold: pt.strong && m.marked.size > 0, fill: pt.strong ? INK : QUIET });
    }
    if (caps && b.stacked && q.any) c.text(at(q.x), y(q.up) - 6, show(q.sum), { anchor: 'middle', bold: true });
    if (!q.any && !o.panel) c.path(`M${r1(at(q.x) - Math.min(8, band / 3))} ${r1(y(0) - 4)}h${r1(Math.min(16, band / 1.5))}`, { stroke: QUIET, 'stroke-width': 1.4, 'stroke-dasharray': '2 3', ...c.mark(null, keyOf(m, q.x), `${m.xText(q.x)}: no data`) });
  }
  if (target) {
    c.rule(plot.x, y(target.y), plot.x + plot.w, y(target.y), TARGET);
    for (const q of b.bars) for (const p of q.parts) if (p.v != null) c.walls.push({ x: at(q.x) - band * 0.37, y: y(p.hi), w: band * 0.74, h: y(p.lo) - y(p.hi) });
    c.place([{ x: plot.x + plot.w - 2, y: y(target.y) - 6, anchor: 'end' }, { x: plot.x + 4, y: y(target.y) - 6 }, ...xs.map((x) => ({ x: at(x), y: y(target.y) - 6, anchor: 'middle' }))], target.text, { must: true, bold: true });
  }
  // Names wrap inside their band. Dates and numbers thin out.
  const base = plot.y + plot.h;
  if (m.xType === 'name' && band > 40) {
    const names = xs.map((x) => c.wrap(x, band - 8, s, 3, m.marked.has(x)));
    if (names.some((t) => t.cut)) c.say(`Some names of “${spec.x}” do not fit under the bars. Remove "horizontal": false, or shorten the names.`);
    xs.forEach((x, i) => c.text(at(x), base + s * 1.5, names[i], { anchor: 'middle', bold: m.marked.has(x) }));
    return base + s * (0.9 + 1.22 * high(names.map((t) => t.length)));
  }
  return base + columnTicks(c, xs, at, band, plot) + (o.panel || !spec.xLabel ? 0 : (c.text(plot.x + plot.w, base + s * 4, `${spec.xLabel} →`, { anchor: 'end', fill: QUIET }), s * 1.6));
}
/** The dates under columns: a label sits under its own bar, not at a point of a time axis. */
function columnTicks(c, xs, at, band, plot) {
  const m = c.model;
  const s = c.fs;
  const thin = (w) => Math.max(1, Math.ceil((w + 12) / band));
  if (m.xType === 'number') { const every = thin(high(xs.map((x) => c.w(m.xText(x))))); return xAxis(c, { at, xs, lo: xs[0], hi: xs.at(-1), ticks: xs.filter((_, i) => i % every === 0), decimals: decimalsOf(xs) }, plot); }
  if (m.xType === 'name') return xAxis(c, { at, xs }, plot);
  const { grain } = m.period;
  const parts = xs.map((x) => { const full = m.xText(x); return grain === 'year' ? [full, ''] : grain === 'time' ? full.split(', ').reverse() : [full.replace(/ \d{4}$/, ''), full.match(/\d{4}$/)[0]]; });
  const every = thin(high(parts.map((p) => c.w(p[0]))));
  let sub = false;
  let last = null;
  let edge = -Infinity;
  xs.forEach((x, i) => {
    if (i % every) return;
    const [t, y2] = parts[i];
    const inFrame = (w) => Math.max(w / 2, Math.min(c.W - w / 2, at(x)));
    c.text(inFrame(c.w(t)), plot.y + plot.h + s * 1.5, t, { anchor: 'middle', fill: QUIET });
    const w2 = c.w(y2);
    if (!y2 || y2 === last || inFrame(w2) - w2 / 2 < edge) return;
    c.text(inFrame(w2), plot.y + plot.h + s * 2.7, y2, { anchor: 'middle', fill: QUIET });
    edge = inFrame(w2) + w2 / 2 + 6; sub = true; last = y2;
  });
  return s * (sub ? 3.1 : 1.95);
}

/* ───────────── dots ───────────── */

export function drawDots(c, o = {}) {
  const m = c.model;
  const { spec } = c;
  const s = c.fs;
  const pts = m.rows.map((r) => ({ x: num(r[spec.x]), v: m.y(r), s: m.of(r), z: spec.size ? num(r[spec.size]) : null, t: spec.label ? String(r[spec.label] ?? '') : '' })).filter((p) => p.x != null && p.v != null);
  if (!pts.length) { c.say('No row has a number in both columns, so there is no dot to draw.'); return 0; }
  const target = o.panel ? null : readTarget(c);
  const vals = [...pts.map((p) => p.v), ...(target ? [target.y] : [])];
  const xv = pts.map((p) => p.x);
  const useLog = spec.log === true && low(vals) > 0 && low(xv) > 0;
  if (spec.log === true && !useLog) c.say('A log axis cannot show zero or less, so the axes are linear. Remove `log`, or remove these rows.');
  const ay = o.axis ?? (useLog ? logAxis(vals) : axis(vals, { count: o.panel ? 2 : 5 }));
  const left = o.left ?? yRoom(c, ay, m.unit);
  const plot = { x: left, w: c.W - left - 8 };
  const probe = axis(xv, { count: 4 });
  const xw = high(probe.ticks.map((t) => c.w(tickText(probe, t)))) + 22;
  const ax = o.xAxis ?? (useLog ? logAxis(xv) : axis(xv, { count: Math.max(2, Math.min(8, Math.floor(plot.w / xw))) }));
  const paint = painter(c, m.series);
  let top = s * 0.9;
  const pointed = pts.some((p) => m.marked.has(p.t));
  if (m.series.length > 1 && !o.panel) {
    if (m.series.length > 4 && !m.seriesMarked) c.say(`The dots have ${m.series.length} groups and three colours. Name the group that matters in \`highlight\`, or use kind “small-multiples”.`);
    const shown = m.series.filter((n) => paint(n).strong);
    const rest = m.series.filter((n) => !paint(n).strong);
    top += key(c, [...shown.map((n) => ({ name: n, ...paint(n), pick: n })), ...(rest.length ? [{ name: rest.length === 1 ? rest[0] : `${rest.length} others`, colour: THIN, pick: rest.length === 1 ? rest[0] : null }] : [])], { shape: 'dot' });
  }
  if (!o.panel) { c.text(0, top, c.cut(`↑ ${spec.yLabel ?? `${spec.y}${m.unit ? ` (${m.unit})` : ''}`}`, c.W), { fill: QUIET }); top += s * 1.4; }
  plot.y = top;
  plot.h = o.h ?? Math.round(c.phone ? Math.min(300 * c.k, plot.w) : 380 * c.k);
  const y = yAxis(c, ay, plot, { unit: m.unit, bare: o.bare });
  const x = scale(ax, plot.x, plot.x + plot.w);
  const zMax = Math.max(1e-12, high(pts.map((p) => Math.abs(p.z ?? 0))));
  if (pts.some((p) => p.z < 0)) c.say('`size` has a negative value, and an area cannot show it. The dot has the size of the plain number; the table has the sign.');
  const crowd = pts.length > 150;
  const rOf = (p) => (p.z != null ? Math.max(2.5, Math.sqrt(Math.abs(p.z) / zMax) * (c.phone ? 16 : 24) * c.k) : o.panel ? 3 : crowd ? 3.2 : 4.6);
  if (target) c.rule(plot.x, y(target.y), plot.x + plot.w, y(target.y), TARGET);
  const strong = (p) => (pointed ? m.marked.has(p.t) : paint(p.s).strong);
  for (const p of [...pts].sort((a, b) => Number(strong(a)) - Number(strong(b)) || rOf(b) - rOf(a))) {
    const col = o.colour ?? (pointed ? (m.marked.has(p.t) ? ACCENT : THIN) : paint(p.s).line);
    const r = rOf(p);
    const tip = `${p.t || p.s ? `${p.t || p.s}, ` : ''}${m.xText(p.x)}: ${m.fmt(p.v)}${p.z != null ? `, ${spec.size} ${number(p.z)}` : ''}`;
    c.el('circle', { cx: x(p.x), cy: y(p.v), r, fill: col, 'fill-opacity': crowd ? 0.55 : p.z != null ? 0.72 : null, stroke: crowd ? null : GROUND, 'stroke-width': crowd ? null : 1.5, ...c.mark(p.s, p.t || p.x, tip) });
    p.wall = { x: x(p.x) - r, y: y(p.v) - r, w: 2 * r, h: 2 * r, hard: true };
    c.walls.push(p.wall);
  }
  if (target) c.place([{ x: plot.x + plot.w - 4, y: y(target.y) - 6, anchor: 'end' }, { x: plot.x + 4, y: y(target.y) - 6 }, { x: plot.x + plot.w - 4, y: y(target.y) + s + 5, anchor: 'end' }], target.text, { must: true, bold: true });
  // Names: the marked ones first, then as many as find a free place.
  if (spec.label && !o.panel) {
    const want = pts.filter((p) => p.t).sort((a, b) => Number(strong(b)) - Number(strong(a)) || rOf(b) - rOf(a));
    let lost = 0;
    for (const p of want) {
      const must = m.marked.has(p.t);
      if (!must && pts.length > 60) continue;
      const [cx, cy, r] = [x(p.x), y(p.v), rOf(p)];
      const near = [{ x: cx + r + 4, y: cy + s * 0.35, anchor: 'start' }, { x: cx - r - 4, y: cy + s * 0.35, anchor: 'end' }, { x: cx, y: cy - r - 5, anchor: 'middle' }, { x: cx, y: cy + r + s, anchor: 'middle' }];
      const led = [[1, -1], [1, 1], [-1, -1], [-1, 1]].flatMap(([dx, dy]) => [18, 32, 48].map((k) => { const [lx, ly] = [cx + dx * (r + k), cy + dy * (r * 0.6 + k * 0.8)]; return { x: lx + dx * 3, y: ly + s * 0.35, anchor: dx > 0 ? 'start' : 'end', own: p.wall, lead: [cx + dx * r * 0.75, cy + dy * r * 0.75, lx, ly] }; }));
      if (!c.place([...near, ...led], c.cut(p.t, 170 * c.k), { must, bold: must, frame: { x: plot.x, y: plot.y - s, w: plot.w + 8, h: plot.h + s } })) lost += 1;
    }
    if (lost && !c.phone && m.marked.size === 0) c.say(`${lost} of ${want.length} names found no free place and are only in the tooltip and the table. Name the dots that matter in \`highlight\`.`);
  }
  return plot.y + plot.h + xAxis(c, { at: x, xs: xv, lo: ax.lo, hi: ax.hi, ticks: ax.ticks, axis: ax }, plot, { label: o.panel ? '' : c.cut(spec.xLabel ?? `${spec.x}${spec.xUnit ? ` (${spec.xUnit})` : ''}`, plot.w - 20) });
}

/* ───────────── histogram ───────────── */

export function drawHistogram(c) {
  const m = c.model;
  const { spec } = c;
  const s = c.fs;
  const v = m.rows.map((r) => num(r[spec.x])).filter((q) => q != null).sort((a, b) => a - b);
  if (v.length < 2) { c.say('A histogram needs more than one number. Use kind “stat” for one.'); return 0; }
  const at = (p) => { const k = (v.length - 1) * p; return v[Math.floor(k)] + (v[Math.ceil(k)] - v[Math.floor(k)]) * (k % 1); };
  if (v.length < 20) c.say(`The histogram has ${v.length} values, and its form is chance below about 20. Use kind “strip”, which shows each value.`);
  // The width of a bin follows the middle half of the data, so one far value does not flatten the rest.
  const iqr = at(0.75) - at(0.25);
  const span = v.at(-1) - v[0] || Math.abs(v[0]) || 1;
  const wish = num(spec.bins) ?? Math.max(5, Math.min(c.phone ? 24 : 40, iqr > 0 ? Math.ceil(span / (2 * iqr * v.length ** (-1 / 3))) : Math.ceil(Math.log2(v.length)) + 1));
  const { step } = axis([v[0], v.at(-1)], { count: Math.max(1, Math.min(200, wish)) });
  const lo = Math.floor(v[0] / step + 1e-9) * step;
  const n = Math.max(1, Math.floor((v.at(-1) - lo) / step + 1e-9) + 1);
  const bins = Array.from({ length: n }, (_, i) => ({ lo: Number((lo + i * step).toPrecision(10)), hi: Number((lo + (i + 1) * step).toPrecision(10)), n: 0 }));
  for (const q of v) bins[Math.max(0, Math.min(n - 1, Math.floor((q - lo) / step + 1e-9)))].n += 1;
  const ay = axis([0, ...bins.map((b) => b.n)], { count: 4, zero: true });
  const left = yRoom(c, ay);
  const d = decimalsOf(bins.map((b) => b.lo));
  const plot = { x: left, w: c.W - left - 8, h: Math.round((c.phone ? 190 : 240) * c.k) };
  let top = s * 0.9;
  c.text(0, top, spec.yLabel ?? 'how many', { fill: QUIET });
  top += s * 0.6;
  const med = at(0.5);
  const medText = `half are under ${number(med, { unit: m.unit, decimals: Math.max(d, decimalsOf([Number(med.toPrecision(3))])) })}`;
  plot.y = top + s * 1.7;
  const y = yAxis(c, { ...ay, decimals: 0 }, plot);
  const box = { lo: bins[0].lo, hi: bins.at(-1).hi };
  const x = scale(box, plot.x, plot.x + plot.w);
  for (const b of bins) if (b.n) c.rect(x(b.lo) + 0.75, y(b.n), Math.max(1, x(b.hi) - x(b.lo) - 1.5), y(0) - y(b.n), SERIES[0], c.mark(null, b.lo, `${number(b.lo, { decimals: d })} to ${number(b.hi, { decimals: d, unit: m.unit })}: ${b.n} of ${v.length}`, { class: 'wf-bar wf-b0' }));
  const mx = x(med);
  c.rule(mx, top + s * 0.3, mx, plot.y + plot.h, { stroke: INK, 'stroke-width': 1.5 });
  const flip = mx + 6 + c.w(medText, s, true) > c.W;
  c.text(mx + (flip ? -6 : 6), top + s, medText, { bold: true, anchor: flip ? 'end' : 'start', halo: true });
  const target = readTarget(c);
  if (target && target.y >= box.lo && target.y <= box.hi) {
    c.rule(x(target.y), plot.y, x(target.y), plot.y + plot.h, TARGET);
    for (const b of bins) c.walls.push({ x: x(b.lo), y: y(b.n), w: x(b.hi) - x(b.lo), h: y(0) - y(b.n) });
    c.place([0, 1, 2].flatMap((k) => [{ x: x(target.y) + 6, y: plot.y + s * (1 + 1.4 * k) }, { x: x(target.y) - 6, y: plot.y + s * (1 + 1.4 * k), anchor: 'end' }]), target.text, { must: true, bold: true });
  }
  const count = Math.max(2, Math.floor(plot.w / (c.w(number(box.hi, { decimals: d })) + 24)));
  const xt = axis([box.lo, box.hi], { count, loose: false });
  return plot.y + plot.h + xAxis(c, { at: x, xs: v, ...box, ticks: xt.ticks.filter((t) => t >= box.lo - 1e-9 && t <= box.hi + 1e-9), decimals: xt.decimals }, plot, { label: spec.xLabel ?? `${spec.x}${m.unit ? ` (${m.unit})` : ''}` });
}

/* ───────────── small multiples ───────────── */

export function drawMultiples(c) {
  const m = c.model;
  const { spec } = c;
  const s = c.fs;
  const names = [...new Set(m.rows.map((r) => String(r[spec.by] ?? 'no name')))];
  let kind = spec.of ?? (m.xType === 'name' ? 'bar' : 'line');
  if (!['line', 'area', 'bar', 'dot'].includes(kind)) { c.say(`\`of\` is “${kind}”. Small multiples can hold line, area, bar or dot.`); kind = 'line'; }
  if (kind === 'dot' && m.xType !== 'number') { c.say('Small multiples of dots need numbers on both axes. They are drawn as lines.'); kind = 'line'; }
  if (kind === 'area' && m.series.length > 1) { c.say('A panel of small multiples holds one area. The series are drawn as lines.'); kind = 'line'; }
  if (kind === 'bar' && m.series.length > 3) c.say('Each panel has more than three bars side by side. Use fewer series.');
  if (names.length > 36) c.say(`There are ${names.length} panels, and the first 36 are drawn. Filter the data, or use kind “heatmap”.`);
  const show = names.slice(0, 36);
  const per = c.phone ? 2 : show.length <= 4 ? show.length : show.length <= 6 ? 3 : 4;
  const gap = c.phone ? 16 : 24;
  const sub = (n) => { const rows = m.rows.filter((r) => String(r[spec.by] ?? 'no name') === n); return { ...m, rows, values: rows.map((r) => m.y(r)).filter((v) => v != null), spec: { ...spec, kind }, marked: spec.color ? m.marked : new Set() }; };
  const zero = kind === 'area' || kind === 'bar';
  const shared = spec.free ? null : axis(m.values, { count: 2, zero });
  const xsAll = [...new Set(m.rows.map((r) => timeOrName(m, r[spec.x])))].filter((v) => v != null);
  if (m.xType !== 'name') xsAll.sort((a, b) => a - b);
  const left = shared ? yRoom(c, shared, m.unit) : Math.max(...show.map((n) => yRoom(c, axis(sub(n).values, { count: 2, zero }), m.unit)));
  const w = (c.W - gap * (per - 1) - (shared ? left : 0)) / per;
  let top;
  const say = shared ? `The same scale in each panel${m.unit ? `, in ${m.unit}` : ''}` : 'Each panel has its own scale';
  c.text(0, s, say, { fill: QUIET });
  top = s * 2.1;
  if (spec.color && m.series.length > 1) top += key(c, m.series.slice(0, 4).map((n) => ({ name: n, pick: n, ...painter(c, m.series)(n) })), { shape: kind === 'bar' ? 'box' : 'line', y: top - s * 0.4 });
  const h = Math.round((c.phone ? 74 : 96) * c.k);
  let y = top;
  for (let i = 0; i < show.length; i += per) {
    const row = show.slice(i, i + per);
    const titles = row.map((n) => c.wrap(n, w - 8, s, 2, true));
    const tl = Math.max(...titles.map((t) => t.length)) * s * 1.22;
    let bottom = 0;
    row.forEach((n, j) => {
      // With one scale only the first panel of a row has the numbers.
      const lx = shared && j > 0 ? 6 : left;
      const cw = shared ? w + lx : w;
      const x0 = shared ? (j === 0 ? 0 : left + j * (w + gap) - 6) : j * (w + gap);
      const mm = sub(n);
      const hot = !spec.color && m.marked.has(n);
      const colour = spec.color ? null : m.marked.size && !hot ? CONTEXT : hot ? ACCENT : SERIES[0];
      const q = c.child(cw, { model: mm, spec: mm.spec, prefix: `${n}/` });
      let used = h;
      if (!mm.values.length) q.text(lx, h / 2, 'no data', { fill: QUIET });
      else {
        const opt = { panel: true, h, left: lx, axis: shared, bare: shared && j > 0, colour, kind };
        used = kind === 'bar' ? drawColumns(q, { ...opt, xs: m.xType === 'time' ? slots(xsAll).slots : xsAll })
          : kind === 'dot' ? drawDots(q, { ...opt, xAxis: spec.free ? null : axis(m.rows.map((r) => num(r[spec.x])).filter((v) => v != null), { count: 2 }) })
            : drawLine(q, { ...opt, sx: xScale(q, xsAll, { x: lx, w: cw - lx - 6 }) });
      }
      c.text(x0 + lx, y + s, titles[j], { bold: true });
      c.adopt(q, x0, y + tl + 2);
      bottom = Math.max(bottom, used);
    });
    y += bottom + tl + s * 1.3;
  }
  return y - s;
}
