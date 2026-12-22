// Charts made of cells and numbers: heatmap, calendar, waffle, sparkline, stat, table.

import { num, periodOf, typeOf } from './data.mjs';
import { keyOf, painter, timeOrName } from './parts.mjs';
import { ACCENT, CONTEXT, GROUND, INK, QUIET, SERIES, THIN, inkOn, r1, tint } from './sheet.mjs';
import { DAY, MONTHS, dateText, decimalsOf, esc, number, toTime } from './text.mjs';

const low = (a) => a.reduce((x, y) => Math.min(x, y), Infinity);
const high = (a) => a.reduce((x, y) => Math.max(x, y), -Infinity);

/* ───────────── heatmap ───────────── */

export function drawHeatmap(c) {
  const m = c.model;
  const { spec } = c;
  const s = c.fs;
  const xs = [...new Set(m.rows.map((r) => timeOrName(m, r[spec.x])))].filter((v) => v != null);
  if (m.xType !== 'name') xs.sort((a, b) => a - b);
  const yType = m.types[spec.y];
  const ys = [...new Set(m.rows.map((r) => String(r[spec.y] ?? 'no name')))];
  if (yType === 'number') ys.sort((a, b) => a - b); else if (yType === 'time') ys.sort();
  const cell = new Map();
  for (const r of m.rows) { const k = `${timeOrName(m, r[spec.x])}|${String(r[spec.y] ?? 'no name')}`; const v = num(r[spec.value]); if (v == null) continue; if (cell.has(k)) c.say(`The cell “${m.xText(r[spec.x])}”, “${r[spec.y]}” has more than one value, and the last one is drawn. Sum the rows first.`); cell.set(k, v); }
  if (xs.length > (c.phone ? 31 : 80) && !c.phone) c.say(`The heatmap has ${xs.length} columns, and the cells get thin. Sum “${spec.x}” by week or month.`);
  const [lo, hi] = [low([...cell.values()]), high([...cell.values()])];
  // Two directions need a middle: zero when the data crosses it, or the middle that the spec names.
  const middle = num(spec.middle) ?? (lo < 0 && hi > 0 ? 0 : null);
  const reach = middle == null ? 0 : Math.max(Math.abs(hi - middle), Math.abs(lo - middle)) || 1;
  const fill = (v) => (middle == null ? tint(SERIES[0], hi === lo ? 60 : 8 + 92 * ((v - lo) / (hi - lo))) : v === middle ? tint(QUIET, 10) : tint(v > middle ? SERIES[0] : SERIES[1], 8 + 92 * (Math.abs(v - middle) / reach)));
  const cap = c.W * (c.phone ? 0.3 : 0.28);
  const names = ys.map((n) => c.wrap(n, cap, s, 2));
  if (names.some((n) => n.cut)) c.say(`The name “${ys[names.findIndex((n) => n.cut)]}” is too long for the ${c.phone ? 'phone' : 'wide'} layout and was cut. Write a shorter one.`);
  const left = Math.min(cap, high(names.flat().map((l) => c.w(l)))) + 12;
  const w = Math.min((c.W - left) / xs.length, 92 * c.k);
  const h = Math.max(c.phone ? 26 : 30, Math.min(w * 0.8, 40)) * c.k;
  const text = (v) => m.fmt(v, { unit: '', compact: Math.abs(v) >= 1e4 });
  const size = [s, s * 0.88].find((z) => [...cell.values()].every((v) => c.w(text(v), z) <= w - 7));
  const heads = xs.map((x) => { const t = m.xType === 'time' ? m.xText(x).replace(/ \d{4}$/, '') : m.xText(x); return t; });
  const wrapped = heads.map((t) => c.wrap(t, w - 5, s, 2));
  const thin = wrapped.some((t) => t.cut || t.broken) || w < 24 ? Math.ceil((high(heads.map((t) => c.w(c.cut(t, 90)))) + 8) / w) : 1;
  const top = thin > 1 ? s * 1.6 : s * 0.4 + high(wrapped.map((t) => t.length)) * s * 1.22 + 2;
  let edge = -Infinity;
  xs.forEach((x, i) => {
    const px = left + (i + 0.5) * w;
    if (thin === 1) { c.text(px, s + (high(wrapped.map((t) => t.length)) - wrapped[i].length) * s * 1.22, wrapped[i], { anchor: 'middle', fill: QUIET }); return; }
    if (i % thin) return;
    const t = c.cut(heads[i], 90);
    const p = Math.min(left + i * w + 1, c.W - c.w(t));
    if (p > edge + 6) { c.text(p, s, t, { fill: QUIET }); edge = p + c.w(t); }
  });
  let missing = 0;
  ys.forEach((n, j) => {
    const y = top + j * h;
    c.text(left - 10, y + h / 2 + s * 0.35 - ((names[j].length - 1) * s * 1.22) / 2, names[j], { anchor: 'end', bold: m.marked.has(n), 'data-pick': n });
    xs.forEach((x, i) => {
      const v = cell.get(`${x}|${n}`);
      const px = left + i * w;
      if (v == null) { missing += 1; const k = Math.min(w, h) * 0.16; c.path(`M${r1(px + w / 2 - k)} ${r1(y + h / 2)}h${r1(2 * k)}`, { stroke: QUIET, 'stroke-width': 1.2, ...c.mark(n, keyOf(m, x), `${n}, ${m.xText(x)}: no data`) }); return; }
      const f = fill(v);
      c.rect(px + 1, y + 1, Math.max(1, w - 2), h - 2, f, c.mark(n, keyOf(m, x), `${n}, ${m.xText(x)}: ${m.fmt(v)}`, { class: 'wf-cell' }));
      if (size) c.text(px + w / 2, y + h / 2 + size * 0.36, text(v), { 'data-for': `${n}|${keyOf(m, x)}`, anchor: 'middle', size, fill: inkOn(f) });
    });
  });
  let y = top + ys.length * h + s * 1.2;
  // The scale: five steps with its ends in numbers.
  const steps = middle == null ? (hi === lo ? [hi] : [0, 0.25, 0.5, 0.75, 1].map((k) => lo + k * (hi - lo))) : [-1, -0.5, 0, 0.5, 1].map((k) => middle + k * reach);
  const a = m.fmt(steps[0], { compact: Math.abs(steps[0]) >= 1e4 });
  const z = m.fmt(steps.at(-1), { compact: Math.abs(steps.at(-1)) >= 1e4 });
  const from = Math.max(0, Math.min(left, c.W - c.w(a) - c.w(z) - 21 * steps.length - 18));
  c.text(from, y + s * 0.8, a, { fill: QUIET });
  let px = from + c.w(a) + 8;
  for (const v of steps) { c.rect(px, y, 20, s * 0.95, fill(v)); px += 21; }
  if (steps.length > 1) c.text(px + 8, y + s * 0.8, z, { fill: QUIET });
  px += 8 + c.w(z) + 20;
  if (missing) { const t = '– no data'; if (px + c.w(t) > c.W) { y += s * 1.5; px = from; } c.text(px, y + s * 0.8, t, { fill: QUIET }); }
  return y + s * 1.3;
}

/* ───────────── calendar ───────────── */

export function drawCalendar(c) {
  const m = c.model;
  const s = c.fs;
  const day = new Map();
  for (const r of m.rows) { const t = toTime(r[m.spec.x]); if (t == null) continue; const d = Math.floor(t / DAY) * DAY; const v = m.y(r); if (v == null) continue; day.set(d, (day.get(d) ?? 0) + v); }
  const known = [...day.values()];
  if (known.some((v) => v < 0)) c.say('A calendar shows amounts, and the size of a dot cannot be negative. A value below zero is drawn as an open ring. Use kind “bar” to show the sign.');
  const top = high(known.map(Math.abs)) || 1;
  const days = [...day.keys()].sort((a, b) => a - b);
  const years = [...new Set(days.map((d) => new Date(d).getUTCFullYear()))];
  if (years.length > 5) c.say(`The calendar has ${years.length} years, and the last five are drawn. Use kind “line” with sums by month.`);
  const blocks = years.slice(-5).flatMap((y) => {
    // Under three months the calendar shows these months only, larger.
    const own = days.filter((d) => new Date(d).getUTCFullYear() === y);
    const [a, z] = [new Date(own[0]).getUTCMonth(), new Date(own.at(-1)).getUTCMonth()];
    const [from, to] = z - a < 6 ? [a, z] : [0, 11];
    return c.phone && to - from > 5 ? [[y, from, from + 5], [y, from + 6, to]] : [[y, from, to]];
  });
  const left = c.w('Mon') + 10;
  let y0 = 0;
  const weeks = blocks.map(([y, a, b]) => { const st = Date.UTC(y, a, 1); const en = Date.UTC(y, b + 1, 0); const mon = st - ((new Date(st).getUTCDay() + 6) % 7) * DAY; return Math.floor((en - mon) / (7 * DAY)) + 1; });
  const step = Math.min((c.W - left) / high(weeks), 24 * c.k);
  let seen = null;
  blocks.forEach(([y, a, b], i) => {
    const st = Date.UTC(y, a, 1);
    const mon = st - ((new Date(st).getUTCDay() + 6) % 7) * DAY;
    if (seen !== y) { c.text(0, y0 + s, String(y), { bold: true }); seen = y; y0 += s * 1.5; }
    for (let k = a; k <= b; k++) { const first = Date.UTC(y, k, 1); const w = k === a ? 0 : Math.ceil((first - mon) / (7 * DAY)); c.text(left + w * step, y0 + s, MONTHS[k], { fill: QUIET }); }
    const top0 = y0 + s * 1.6;
    ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].forEach((t, k) => { if (t && (step * 2 > s * 1.1)) c.text(0, top0 + (k + 0.5) * step + s * 0.35, t, { fill: QUIET }); });
    for (let d = st; d <= Date.UTC(y, b + 1, 0); d += DAY) {
      const v = day.get(d);
      const cx = left + (Math.floor((d - mon) / (7 * DAY)) + 0.5) * step;
      const cy = top0 + (((new Date(d).getUTCDay() + 6) % 7) + 0.5) * step;
      const name = dateText(d, 'day');
      const id = new Date(d).toISOString().slice(0, 10);
      // No row and zero are not the same: no row is a thin dash, zero is a small dot.
      if (v == null) { if (d >= days[0] && d <= days.at(-1)) c.path(`M${r1(cx - step * 0.13)} ${r1(cy)}h${r1(step * 0.26)}`, { stroke: QUIET, 'stroke-width': 1, 'stroke-opacity': 0.6 }); continue; }
      const r = v === 0 ? Math.max(1.1, step * 0.08) : step * (0.14 + 0.33 * Math.sqrt(Math.abs(v) / top));
      const mark = c.mark(null, id, `${name}: ${m.fmt(v)}`);
      if (v === 0) c.el('circle', { cx, cy, r, fill: QUIET, ...mark });
      else if (v < 0) c.el('circle', { cx, cy, r, fill: 'none', stroke: SERIES[1], 'stroke-width': 1.5, ...mark });
      else c.el('circle', { cx, cy, r, fill: m.marked.has(id) ? ACCENT : tint(SERIES[0], 45 + 55 * (v / top)), ...mark });
    }
    y0 = top0 + 7 * step + (i < blocks.length - 1 ? s * 1.1 : 0);
  });
  y0 += s * 0.9;
  let px = left;
  for (const v of [...new Set([top / 4, top].map((q) => (m.decimals === 0 ? Math.max(1, Math.round(q)) : q)))]) {
    const r = step * (0.14 + 0.33 * Math.sqrt(v / top));
    c.el('circle', { cx: px + r, cy: y0 + s * 0.5, r, fill: tint(SERIES[0], 45 + 55 * (v / top)) });
    const t = m.fmt(v);
    c.text(px + 2 * r + 6, y0 + s * 0.85, t, { fill: QUIET });
    px += 2 * r + 6 + c.w(t) + 18;
  }
  if (known.includes(0)) { c.el('circle', { cx: px + 2, cy: y0 + s * 0.5, r: 1.6, fill: QUIET }); c.text(px + 10, y0 + s * 0.85, 'none', { fill: QUIET }); px += 10 + c.w('none') + 18; }
  if (days.length < Math.round((days.at(-1) - days[0]) / DAY) + 1) c.text(px, y0 + s * 0.85, '– no data', { fill: QUIET });
  return y0 + s * 1.5;
}

/* ───────────── waffle ───────────── */

export function drawWaffle(c) {
  const m = c.model;
  const { spec } = c;
  const s = c.fs;
  let parts = m.rows.map((r) => ({ n: String(r[spec.x] ?? 'no name'), v: m.y(r) })).filter((p) => p.v != null);
  if (parts.some((p) => p.v < 0)) { c.say('A waffle shows the parts of one whole, and a part cannot be negative. Use kind “bar”.'); return 0; }
  const total = parts.reduce((t, p) => t + p.v, 0);
  if (!(total > 0)) { c.say('The parts add up to zero, so there is no whole to show. Check the values.'); return 0; }
  const all = parts;
  if (parts.length > 4) {
    const keep = [...parts].sort((a, b) => Number(m.marked.has(b.n)) - Number(m.marked.has(a.n)) || b.v - a.v).slice(0, 3);
    c.say(`The waffle has ${parts.length} parts and three colours, so ${parts.length - 3} parts are drawn as “Other (${parts.length - 3})”. Use kind “bar” to show each one.`);
    parts = [...parts.filter((p) => keep.includes(p)), { n: `Other (${parts.length - 3})`, v: all.filter((p) => !keep.includes(p)).reduce((t, p) => t + p.v, 0) }];
  }
  // With few things one square is one thing. Otherwise one square is one percent.
  const count = m.values.every(Number.isInteger) && total <= 200;
  const each = num(spec.each) > 0 ? num(spec.each) : count ? 1 : null;
  const n = each ? Math.round(total / each) : 100;
  if (n > 1000 || n < 1) { c.say(`With one square for ${each} there are ${n} squares. Choose \`each\` so that there are between 20 and 200.`); return 0; }
  // Largest remainder: the squares add up to the whole.
  const raw = parts.map((p) => (p.v / total) * n);
  const cells = raw.map(Math.floor);
  const order = raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; cells.reduce((a, b) => a + b, 0) < n; k++) cells[order[k % order.length][1]] += 1;
  m.series = parts.map((p) => p.n);
  const paint = painter(c, m.series);
  const share = (p) => number((p.v / total) * 100, { decimals: p.v / total < 0.01 ? 1 : 0, unit: '%' });
  const lines = parts.map((p) => [`${p.n}`, m.unit === '%' ? share(p) : `${m.fmt(p.v)}, ${share(p)}`]);
  const legendW = c.phone ? c.W : 250 * c.k;
  // The number of columns that leaves the fullest last row: one square alone in a row looks like a mistake.
  const usual = c.phone ? (n <= 100 ? 10 : 20) : n <= 100 ? 20 : 25;
  const fill = (k) => ((n - 1) % k + 1) / k;
  const per = n <= usual ? n : [0, -1, 1, -2, 2, -3, 3].map((k) => usual + k).reduce((a, k) => (fill(a) < 0.5 && fill(k) > fill(a) ? k : a));
  const size = Math.min((c.phone ? Math.min(c.W, 300 * c.k) : c.W - legendW - 40) / per, 25 * c.k);
  let i = 0;
  parts.forEach((p, k) => {
    c.open(c.mark(null, p.n, `${p.n}: ${lines[k][1]}`));
    // One path for a part keeps the file small: a thousand squares are one element.
    let d = '';
    for (let q = 0; q < cells[k]; q++, i++) { const [cx, cy] = [(i % per) * size, Math.floor(i / per) * size]; d += `M${r1(cx + 1)} ${r1(cy + 1)}h${r1(size - 2)}v${r1(size - 2)}h${r1(2 - size)}z`; }
    if (d) c.path(d, { fill: paint(p.n).fill });
    c.close();
    if (!cells[k] && p.v > 0) c.say(`“${p.n}” is ${share(p)}, less than one square. It is only in the key and the table.`);
  });
  const gridH = Math.ceil(n / per) * size;
  let y = c.phone ? gridH + s * 1.2 : 0;
  const x = c.phone ? 0 : per * size + 40;
  parts.forEach((p, k) => {
    c.rect(x, y + s * 0.2, 14, 14, paint(p.n).fill);
    const name = c.wrap(p.n, c.W - x - 26, s, 2, true);
    c.text(x + 24, y + s, name, { bold: true, 'data-pick': p.n });
    c.text(x + 24, y + s * (1 + 1.25 * name.length), lines[k][1], { fill: QUIET });
    y += s * (1.25 * name.length + 2.1);
  });
  c.text(x, y + s * 0.6, `each square is ${each ? m.fmt(each, { unit: m.unit }) : '1%'}`, { fill: QUIET });
  return Math.max(gridH, y + s * 1.2) + 2;
}

/* ───────────── sparkline ───────────── */

export function drawSpark(c) {
  const m = c.model;
  const { spec } = c;
  const s = c.fs;
  const rows = m.series.map((n) => {
    const own = m.rows.filter((r) => m.of(r) === n).map((r) => ({ x: timeOrName(m, r[spec.x]), v: m.y(r) })).filter((p) => p.x != null);
    if (m.xType !== 'name') own.sort((a, b) => a.x - b.x);
    return { n, own, real: own.filter((p) => p.v != null) };
  }).filter((r) => r.real.length);
  const cap = c.W * (c.phone ? 0.34 : 0.3);
  const names = rows.map((r) => (r.n == null ? [''] : c.wrap(r.n, cap, s, 3, true)));
  const left = rows[0].n == null ? 0 : Math.min(cap, high(names.flat().map((l) => c.w(l, s, true)))) + 14;
  const last = rows.map((r) => m.fmt(r.real.at(-1).v));
  const change = rows.map((r) => { const d = r.real.at(-1).v - r.real[0].v; return r.real.length < 2 ? '' : r.real[0].v ? number((d / Math.abs(r.real[0].v)) * 100, { decimals: 0, unit: '%', sign: true }) : m.fmt(d, { sign: true }); });
  const wl = high(last.map((t) => c.w(t, s, true))) + 14;
  const wc = high([...change, 'change'].map((t) => c.w(t, s))) + 14;
  const right = wl + wc;
  const w = Math.min(c.W - left - right, 380 * c.k);
  const h = (c.phone ? 26 : 30) * c.k;
  const span = m.xType === 'name' ? null : [low(rows.flatMap((r) => r.own.map((p) => p.x))), high(rows.flatMap((r) => r.own.map((p) => p.x)))];
  const good = spec.better === 'down' ? -1 : spec.better === 'up' ? 1 : 0;
  let y = s * 1.7;
  c.text(left + w + wl, s, 'now', { anchor: 'end', fill: QUIET });
  c.text(left + w + right, s, 'change', { anchor: 'end', fill: QUIET });
  const from = m.xText(span ? span[0] : rows[0].own[0].x);
  if (c.w(from) < w - c.w('change') * 0.5) c.text(left, s, `since ${from}`.length * 7 < w ? `since ${from}` : from, { fill: QUIET });
  rows.forEach((r, i) => {
    const vs = r.real.map((p) => p.v);
    const [lo, hi] = [low(vs), high(vs)];
    const px = (p, k) => left + 3 + (span ? (span[1] === span[0] ? 0.5 : (p.x - span[0]) / (span[1] - span[0])) : k / Math.max(1, r.own.length - 1)) * (w - 8);
    const py = (v) => (hi === lo ? y + h / 2 : y + h - 4 - ((v - lo) / (hi - lo)) * (h - 8));
    const hot = m.marked.has(r.n);
    const col = m.marked.size ? (hot ? ACCENT : THIN) : SERIES[0];
    if (r.n != null) c.text(0, y + h / 2 + s * 0.35 - ((names[i].length - 1) * s * 1.22) / 2, names[i], { bold: hot, 'data-pick': r.n });
    let d = '';
    let pen = false;
    r.own.forEach((p, k) => { if (p.v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${r1(px(p, k))} ${r1(py(p.v))}`; pen = true; });
    c.path(d, { stroke: col, 'stroke-width': 1.7, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    r.own.forEach((p, k) => { if (p.v != null) c.el('circle', { cx: px(p, k), cy: py(p.v), r: 3.5, fill: col, ...c.mark(r.n, keyOf(m, p.x), `${r.n ? `${r.n}, ` : ''}${m.xText(p.x)}: ${m.fmt(p.v)}`, { class: 'wf-pt', opacity: 0 }) }); });
    const e = r.own.findLastIndex((p) => p.v != null);
    c.el('circle', { cx: px(r.own[e], e), cy: py(r.own[e].v), r: 3.2, fill: col });
    const d1 = Math.sign(r.real.at(-1).v - r.real[0].v);
    c.text(left + w + wl, y + h / 2 + s * 0.35, last[i], { anchor: 'end', bold: true });
    c.text(left + w + right, y + h / 2 + s * 0.35, change[i], { anchor: 'end', fill: good && d1 ? (d1 === good ? 'var(--good)' : 'var(--bad)') : QUIET });
    y += Math.max(h, names[i].length * s * 1.22 + 4) + 6;
  });
  if (rows.length > 1) { c.text(left, y + s * 0.8, c.phone ? 'Each line has its own scale' : 'Each line has its own scale: compare the forms, not the heights', { fill: QUIET, size: s * 0.92 }); y += s * 1.4; }
  return y;
}

/* ───────────── stat ───────────── */

export function drawStat(c) {
  const m = c.model;
  const { spec } = c;
  const s = c.fs;
  const units = m.columns.includes('unit') ? (r) => String(r.unit ?? m.unit) : () => m.unit;
  const tiles = m.rows.map((r) => ({ n: String(r[spec.x] ?? ''), v: m.y(r), d: spec.delta ? num(r[spec.delta]) : null, u: units(r), better: m.columns.includes('better') ? r.better : spec.better, trend: spec.trend ? [].concat(typeof r[spec.trend] === 'string' ? r[spec.trend].split(/[\s;|]+/) : r[spec.trend] ?? []).map(num).filter((v) => v != null) : [] }));
  if (tiles.length > 8) c.say(`There are ${tiles.length} numbers, and the first eight are drawn. Use kind “table” for more.`);
  const show = tiles.slice(0, 8);
  const per = c.phone ? (show.length === 1 ? 1 : 2) : show.length <= 4 ? show.length : Math.ceil(show.length / 2);
  const gap = (c.phone ? 18 : 30) * c.k;
  const w = (c.W - gap * (per - 1)) / per;
  const txt = show.map((t) => m.fmt(t.v, { unit: /^[%£$€¥×x°]$/.test(t.u) ? t.u : '', decimals: decimalsOf([t.v]), compact: Math.abs(t.v) >= 1e5 }));
  const tail = show.map((t) => (/^[%£$€¥×x°]?$/.test(t.u) ? '' : t.u));
  let big = Math.min((show.length === 1 ? 72 : c.phone ? 34 : 46) * c.k, w * 0.5);
  while (big > 18 && show.some((t, i) => c.w(txt[i], big, true) + (tail[i] ? c.w(` ${tail[i]}`, s * 1.15) : 0) > w)) big -= 1;
  let y = 0;
  for (let i = 0; i < show.length; i += per) {
    const row = show.slice(i, i + per);
    const names = row.map((t) => c.wrap(t.n, w, s, 3));
    const lines = Math.max(...names.map((n) => n.length));
    let bottom = y;
    row.forEach((t, j) => {
      const k = i + j;
      const x = j * (w + gap);
      const hot = m.marked.has(t.n);
      c.open(c.mark(null, t.n, `${t.n}: ${m.fmt(t.v, { unit: t.u, decimals: decimalsOf([t.v]) })}`));
      c.text(x, y + s, names[j], { fill: QUIET });
      const by = y + s * (0.6 + 1.22 * lines) + big * 0.86;
      c.text(x, by, txt[k], { size: big, bold: true, fill: hot ? ACCENT : INK, 'font-family': 'var(--font-head)', cls: 'wf-big', tail: tail[k] ? { text: tail[k], size: s * 1.15 } : null });
      let dy = by + s * 1.7;
      if (t.d != null) {
        const good = t.better === 'down' ? -1 : t.better === 'up' ? 1 : 0;
        const col = good && t.d ? (Math.sign(t.d) === good ? 'var(--good)' : 'var(--bad)') : QUIET;
        if (t.d) c.path(t.d > 0 ? `M${r1(x)} ${r1(dy)}l4.5-8l4.5 8z` : `M${r1(x)} ${r1(dy - 8)}l4.5 8l4.5-8z`, { fill: col });
        const dt = `${number(t.d, { unit: t.u, decimals: decimalsOf([t.d]), sign: true })}${spec.deltaLabel ? ` ${spec.deltaLabel}` : ''}`;
        const wrapped = c.wrap(dt, w - 14, s, 2);
        c.text(x + (t.d ? 14 : 0), dy, wrapped, {});
        dy += s * 1.22 * wrapped.length;
      } else dy = by + s * 0.7;
      if (t.trend.length > 1) {
        const [lo, hi] = [low(t.trend), high(t.trend)];
        const tw = Math.min(w, 170 * c.k);
        const th = 30 * c.k;
        const pt = (v, q) => [x + 2 + (q / (t.trend.length - 1)) * (tw - 6), dy + th - 3 - (hi === lo ? 0.5 : (v - lo) / (hi - lo)) * (th - 6)];
        c.path(`M${t.trend.map((v, q) => pt(v, q).map(r1).join(' ')).join('L')}`, { stroke: THIN, 'stroke-width': 1.7, 'stroke-linejoin': 'round' });
        const [ex, ey] = pt(t.trend.at(-1), t.trend.length - 1);
        c.el('circle', { cx: ex, cy: ey, r: 3.4, fill: hot ? ACCENT : SERIES[0], stroke: GROUND, 'stroke-width': 1 });
        dy += th;
      }
      c.close();
      bottom = Math.max(bottom, dy);
    });
    y = bottom + s * 1.4;
  }
  return y - s * 1.1;
}

/* ───────────── table ───────────── */

/** The data as an HTML table. Every chart has one, and the kind “table” is only that. */
export function tableHtml(m, { full = false } = {}) {
  const { spec } = m;
  let cols = m.columns;
  if (Array.isArray(spec.columns)) cols = spec.columns.filter((q) => m.columns.includes(q));
  if (!cols.length) cols = m.columns;
  let rows = [...m.raw];
  if (full && spec.sort) {
    const by = String(spec.sort).replace(/^-/, '');
    if (m.columns.includes(by)) { const sign = String(spec.sort)[0] === '-' ? -1 : 1; rows.sort((a, b) => sign * (num(a[by]) != null && num(b[by]) != null ? num(a[by]) - num(b[by]) : String(a[by] ?? '').localeCompare(String(b[by] ?? ''), 'en', { numeric: true }))); }
  }
  const most = full && num(spec.limit) > 0 ? num(spec.limit) : 1000;
  const more = rows.length - most;
  rows = rows.slice(0, most);
  const info = cols.map((q) => {
    const v = m.raw.map((r) => r[q]);
    const type = typeOf(v);
    const n = v.map(num).filter((k) => k != null);
    const years = type === 'number' && n.every((k) => Number.isInteger(k) && k >= 1500 && k <= 2200);
    const unit = full && spec.units && typeof spec.units === 'object' && Object.hasOwn(spec.units, q) ? String(spec.units[q]) : [spec.y, spec.low, spec.high, spec.mid, spec.goal, spec.value].includes(q) ? m.unit : '';
    return { q, type, years, unit, decimals: decimalsOf(n), grain: type === 'time' ? periodOf(v.map(toTime).filter((t) => t != null)).grain : null, bar: full && [].concat(spec.bars ?? []).includes(q) && type === 'number' ? { hi: Math.max(0, high(n)), lo: Math.min(0, low(n)) } : null };
  });
  const pick = new Set(spec.kind === 'table' ? info.filter((i) => i.type === 'name').map((i) => i.q) : [spec.x, spec.color, spec.by, spec.kind === 'heatmap' ? spec.y : null].filter(Boolean));
  const cell = (r, i) => {
    const v = r[i.q];
    const pickable = pick.has(i.q) && v != null ? ` data-dim="${esc(i.q)}" data-value="${esc(i.type === 'time' ? keyOf({ xType: 'time' }, toTime(v)) : v)}"` : '';
    if (v == null || v === '') return `<td${i.type === 'number' ? ' class="r"' : ''}><span class="wf-none">no data</span></td>`;
    if (i.type === 'number') {
      const t = esc(i.years ? v : number(num(v), { decimals: i.decimals, unit: i.unit }));
      if (!i.bar) return `<td class="r"${pickable}>${t}</td>`;
      const span = i.bar.hi - i.bar.lo || 1;
      const [a, w] = [((Math.min(0, num(v)) - i.bar.lo) / span) * 100, (Math.abs(num(v)) / span) * 100];
      return `<td class="r wf-inbar"${pickable}><svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><rect x="${r1(a)}" width="${r1(w)}" height="10" fill="${num(v) < 0 ? SERIES[1] : SERIES[0]}"/></svg><span>${t}</span></td>`;
    }
    return `<td${i.type === 'time' ? ' class="wf-date"' : ''}${pickable}>${esc(i.type === 'time' ? dateText(toTime(v), i.grain) : v)}</td>`;
  };
  const head = info.map((i) => `<th scope="col"${i.type === 'number' ? ' class="r"' : ''}>${esc(i.q)}</th>`).join('');
  const body = rows.map((r) => `<tr${full && m.marked.size && cols.some((q) => m.marked.has(String(r[q]))) ? ' class="wf-hot"' : ''}>${info.map((i) => cell(r, i)).join('')}</tr>`).join('');
  return `<div class="wf-scroll" tabindex="0" role="region" aria-label="${esc(spec.title ?? 'Data')}, table"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>${more > 0 ? `<p class="wf-more">${number(more, { decimals: 0 })} more rows are in the data.</p>` : ''}`;
}
/** Check the fields that only a table has. */
export function checkTable(m, say) {
  const { spec } = m;
  for (const f of ['columns', 'bars']) for (const q of [].concat(spec[f] ?? [])) if (!m.columns.includes(q)) say(`The column “${q}” of \`${f}\` is not in the data. The columns are ${m.columns.map((k) => `“${k}”`).join(', ')}.`);
  if (spec.sort && !m.columns.includes(String(spec.sort).replace(/^-/, ''))) say(`\`sort\` names “${spec.sort}”, which is not a column. Write a column name, with a minus before it for the largest first.`);
  if (m.raw.length > 60 && !spec.limit) say(`The table has ${m.raw.length} rows, and nobody reads that many. Sort it and set \`limit\`, or draw a chart.`);
}
