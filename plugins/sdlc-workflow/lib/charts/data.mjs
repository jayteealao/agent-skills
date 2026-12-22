// Rows in, typed columns and scales out.

import { DAY, clock, dateText, toTime } from './text.mjs';

/** CSV text to rows. The separator is a comma, a semicolon or a tab. An empty cell is null, and a clean number is a number. */
export function parseCsv(text) {
  const src = String(text ?? '').replace(/^\ufeff/, '');
  const head = src.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, '');
  const sep = [',', ';', '\t'].reduce((a, b) => (head.split(b).length > head.split(a).length ? b : a));
  const table = [];
  let row = [];
  let cell = '';
  let quoted = false;
  let wasQuoted = false;
  const endCell = () => { row.push(wasQuoted ? cell : typed(cell)); cell = ''; wasQuoted = false; };
  const endRow = () => { endCell(); if (row.length > 1 || row[0] !== null) table.push(row); row = []; };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"' && cell.trim() === '') { quoted = true; wasQuoted = true; cell = ''; }
    else if (ch === sep) endCell();
    else if (ch === '\n') endRow();
    else if (ch !== '\r') { if (!wasQuoted) cell += ch; }
  }
  if (cell !== '' || row.length || wasQuoted) endRow();
  return fromTable(table);
}
function typed(cell) {
  const s = cell.trim();
  if (s === '') return null;
  // A code such as 007 is a name, not the number 7.
  return /^[-+]?(0|[1-9]\d*)(\.\d+)?([eE][-+]?\d+)?$/.test(s) || /^[-+]?\.\d+$/.test(s) ? Number(s) : s;
}
function fromTable(table) {
  const head = (table[0] ?? []).map((h, i) => String(h ?? `column ${i + 1}`).trim());
  return table.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? null])));
}

/** Rows from what a spec can hold: objects, a table with a head row, or CSV text. */
export function toRows(data) {
  if (typeof data === 'string') return parseCsv(data);
  if (data && !Array.isArray(data) && Array.isArray(data.rows)) return Array.isArray(data.columns) ? fromTable([data.columns, ...data.rows]) : toRows(data.rows);
  if (!Array.isArray(data)) return null;
  if (data.length && data.every(Array.isArray)) return fromTable(data);
  return data.filter((r) => r && typeof r === 'object' && !Array.isArray(r)).map((r) => ({ ...r }));
}

/** A cell as a number, or null. */
export function num(v) {
  if (v == null || v === '' || typeof v === 'boolean') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v).trim().replace(/^[−–]/, '-');
  if (/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return Number(s.replace(/,/g, ''));
  return /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s) ? Number(s) : null;
}

/** The type of a column: time, number or name. */
export function typeOf(values) {
  const v = values.filter((x) => x != null && x !== '');
  if (!v.length) return 'name';
  if (v.every((x) => toTime(x) != null)) return 'time';
  if (v.every((x) => num(x) != null)) return 'number';
  return 'name';
}

/* ───────────── ticks ───────────── */

/** A round step (1, 2, 2.5, 5 × 10^k) that splits a span into about `count` parts. */
export function niceStep(span, count) {
  const raw = span / Math.max(1, count);
  if (!(raw > 0)) return 1;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const f = raw / mag;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
}
const tidy = (v) => Number(v.toPrecision(12)) + 0;

/** The range of an axis and its ticks. `zero` keeps zero in the range. */
export function axis(values, { count = 4, zero = false, min = null, max = null, loose = true } = {}) {
  let lo = values.length ? values.reduce((a, b) => Math.min(a, b)) : 0;
  let hi = values.length ? values.reduce((a, b) => Math.max(a, b)) : 1;
  // A line that starts near zero gets zero too: the cut would save little and cost trust.
  if (zero || (lo > 0 && lo < hi * 0.4) || (hi < 0 && hi > lo * 0.4)) { lo = Math.min(0, lo); hi = Math.max(0, hi); }
  if (min != null) lo = min;
  if (max != null) hi = max;
  if (hi <= lo) { const p = Math.abs(hi) * 0.1 || 1; if (lo !== 0 || !zero) lo -= p; hi += p; }
  const step = niceStep(hi - lo, count);
  if (loose) {
    if (min == null) lo = Math.floor(lo / step + 1e-9) * step;
    if (max == null) hi = Math.ceil(hi / step - 1e-9) * step;
  }
  const ticks = [];
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + step * 1e-9; k++) ticks.push(tidy(k * step));
  const decimals = Math.max(0, Math.min(9, -Math.floor(Math.log10(step) + 1e-9) + (Math.abs((step / 10 ** Math.floor(Math.log10(step) + 1e-9)) - 2.5) < 1e-6 ? 1 : 0)));
  return { lo: tidy(lo), hi: tidy(hi), ticks, step, decimals };
}

/** The range of a log axis: whole powers of ten, with 2 and 5 between when there are few. */
export function logAxis(values) {
  const lo = Math.floor(Math.log10(values.reduce((a, b) => Math.min(a, b))) + 1e-9);
  const hi = Math.max(lo + 1, Math.ceil(Math.log10(values.reduce((a, b) => Math.max(a, b))) - 1e-9));
  const skip = Math.ceil((hi - lo) / 6);
  const ticks = [];
  for (let e = lo; e <= hi; e++) for (const m of hi - lo <= 1 && e < hi ? [1, 2, 5] : [1]) if ((e - lo) % skip === 0) ticks.push(tidy(m * 10 ** e));
  return { lo: 10 ** lo, hi: 10 ** hi, ticks, log: true, decimals: Math.max(0, -lo) };
}
export const scale = (a, from, to) => (a.log
  ? (v) => from + ((Math.log10(v) - Math.log10(a.lo)) / (Math.log10(a.hi) - Math.log10(a.lo))) * (to - from)
  : (v) => from + ((v - a.lo) / (a.hi - a.lo)) * (to - from));

/* ───────────── time ───────────── */

const addMonths = (t, n) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1); };
const monthNo = (t) => { const d = new Date(t); return d.getUTCFullYear() * 12 + d.getUTCMonth(); };

/** The regular step of a list of times: `{ grain, n }`, or null when the times are not regular. */
export function periodOf(times) {
  const t = [...new Set(times)].sort((a, b) => a - b);
  const grainOf = () => (t.some((x) => x % DAY) ? 'time' : 'day');
  if (t.length < 2) return { grain: t.length && t[0] % DAY ? 'time' : 'day', n: DAY, regular: false };
  if (t.every((x) => new Date(x).getUTCDate() === 1 && x % DAY === 0)) {
    const gaps = t.slice(1).map((x, i) => monthNo(x) - monthNo(t[i]));
    const g = gaps.reduce((a, b) => gcd(a, b));
    // Two months that follow could also be two single days, but the first of a month twice says month.
    return { grain: g % 12 === 0 ? 'year' : g % 3 === 0 && t.every((x) => new Date(x).getUTCMonth() % 3 === 0) ? 'quarter' : 'month', months: g, regular: true };
  }
  const gaps = t.slice(1).map((x, i) => x - t[i]);
  const low = Math.min(...gaps);
  const regular = gaps.every((g) => Math.abs(g / low - Math.round(g / low)) < 0.02) && gaps.filter((g) => g < low * 1.5).length >= gaps.length * 0.6;
  return { grain: grainOf(), n: low, regular };
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/** Is there an empty period between two times that follow each other? A weekend between two weekdays is not a hole. */
export function isHole(a, b, p, all) {
  if (!p.regular) return false;
  if (p.months) return monthNo(b) - monthNo(a) > p.months;
  if ((b - a) / p.n < 1.5) return false;
  if (p.n === DAY && !all.some((t) => [0, 6].includes(new Date(t).getUTCDay()))) return b - a > 3 * DAY || new Date(a).getUTCDay() < new Date(b).getUTCDay();
  return true;
}

/** Every period from the first time to the last, so that an empty one keeps its place. */
export function slots(times) {
  const p = periodOf(times);
  const t = [...new Set(times)].sort((a, b) => a - b);
  if (!p.regular) return { slots: t, period: p };
  const out = [];
  if (p.months) for (let x = t[0]; x <= t.at(-1); x = addMonths(x, p.months)) out.push(x);
  else {
    const workdays = p.n === DAY && !t.some((x) => [0, 6].includes(new Date(x).getUTCDay()));
    for (let x = t[0]; x <= t.at(-1) + p.n * 0.5; x += p.n) if (!workdays || ![0, 6].includes(new Date(x).getUTCDay())) out.push(x);
  }
  return out.length > 2000 ? { slots: t, period: p } : { slots: out, period: p };
}

const STEPS = [[6e4, 'time'], [3e5, 'time'], [9e5, 'time'], [18e5, 'time'], [36e5, 'time'], [108e5, 'time'], [216e5, 'time'], [432e5, 'time'], [DAY, 'day'], [2 * DAY, 'day'], [7 * DAY, 'day'], [14 * DAY, 'day']];
const MSTEPS = [1, 2, 3, 6, 12, 24, 60, 120, 240, 600, 1200];

/** Ticks of a time axis: `{ t, text, sub }`. The year is on the first tick and on the first tick of a new year. */
export function timeTicks(lo, hi, count) {
  const span = Math.max(1, hi - lo);
  const fit = STEPS.find(([ms]) => span / ms <= count);
  const ticks = [];
  if (fit) {
    const [ms, grain] = fit;
    // Weeks start on a Monday; 1970-01-05 was one.
    const base = ms >= 7 * DAY ? 4 * DAY : 0;
    let lastDay = null;
    let lastYear = null;
    for (let t = Math.ceil((lo - base) / ms) * ms + base; t <= hi; t += ms) {
      const y = new Date(t).getUTCFullYear();
      if (grain === 'time') { const day = Math.floor(t / DAY); ticks.push({ t, text: clock(t), sub: day !== lastDay ? dateText(t, 'day', false) : '' }); lastDay = day; }
      else { ticks.push({ t, text: dateText(t, 'day', false), sub: y !== lastYear ? String(y) : '' }); lastYear = y; }
    }
    return ticks;
  }
  const months = MSTEPS.find((m) => span / (m * 30.44 * DAY) <= count) ?? 2400;
  let lastYear = null;
  for (let k = Math.ceil(monthNo(lo - 1) / months) * months; ; k += months) {
    const t = Date.UTC(Math.floor(k / 12), k % 12, 1);
    if (t > hi) break;
    if (t < lo) continue;
    const y = Math.floor(k / 12);
    ticks.push(months >= 12 ? { t, text: String(y), sub: '' } : { t, text: dateText(t, 'month', false), sub: y !== lastYear ? String(y) : '' });
    lastYear = y;
  }
  return ticks;
}
