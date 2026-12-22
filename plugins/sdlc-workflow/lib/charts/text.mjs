// Text of a chart: escape, measure, wrap, and write numbers and dates.
// There is no font here, so a width is an estimate that is a little too large. A label then gets too much room, never too little.

export const esc = (v) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const CLASSES = [[/[ijl.,:;'’|!\u200b]/, 0.27], [/[ftrI()[\]\-/ \u00a0"“”]/, 0.36], [/[mwMW%@—…→]/, 0.88], [/[A-Z&£$€+−×=<>#~]/, 0.68], [/[0-9]/, 0.58], [/[a-z]/, 0.55]];
const CHAR = new Map();
function charWidth(ch) {
  let w = CHAR.get(ch);
  if (w === undefined) {
    const code = ch.codePointAt(0);
    w = CLASSES.find(([re]) => re.test(ch))?.[1] ?? (code >= 0x1100 ? 1.05 : 0.62);
    if (CHAR.size < 5000) CHAR.set(ch, w);
  }
  return w;
}
/** The width of a text in px. `face` is the width of the font against Arial. */
export function textWidth(text, size = 13, { bold = false, face = 1.07 } = {}) {
  let w = 0;
  for (const ch of String(text ?? '')) w += charWidth(ch);
  return w * size * face * (bold ? 1.07 : 1);
}

/** Cut a text to a width, with an ellipsis. */
export function cut(text, max, size, o) {
  const s = String(text ?? '');
  if (textWidth(s, size, o) <= max) return s;
  const chars = [...s];
  while (chars.length > 1 && textWidth(`${chars.join('').trimEnd()}…`, size, o) > max) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}

/** Break a text into lines. A word that is too long breaks at a slash, dot, dash or capital, and only then in the middle. `cut: true` on the result says that words were lost. */
export function wrap(text, max, size = 13, lines = 2, o = {}) {
  const fits = (s) => textWidth(s, size, o) <= max;
  const parts = [];
  let broken = false;
  for (const word of String(text ?? '').split(/[ \t\n\r]+/).filter(Boolean)) {
    if (fits(word)) { parts.push([word, true]); continue; }
    let piece = '';
    let first = true;
    for (const bit of word.split(/(?<=[/._\-])|(?<=[a-z])(?=[A-Z])/)) {
      if (!fits(bit)) broken = true;
      for (const ch of fits(bit) ? [bit] : [...bit]) {
        if (piece && !fits(piece + ch)) { parts.push([piece, first]); first = false; piece = ''; }
        piece += ch;
      }
    }
    if (piece) parts.push([piece, first]);
  }
  const flow = (room) => {
    const got = [];
    let line = '';
    for (const [p, space] of parts) {
      const next = line ? line + (space ? ' ' : '') + p : p;
      if (line && textWidth(next, size, o) > room) { got.push(line); line = p; } else line = next;
    }
    if (line) got.push(line);
    return got;
  };
  let out = flow(max);
  // One word alone on the last line looks like a mistake, so the lines share the text evenly.
  if (out.length > 1 && out.length <= lines && !broken) for (const k of [0.6, 0.68, 0.76, 0.84, 0.92]) { const even = flow(max * k); if (even.length === out.length && even.every((l) => textWidth(l, size, o) <= max * k)) { out = even; break; } }
  if (out.length > lines) {
    const kept = out.slice(0, lines);
    kept[lines - 1] = cut(`${kept[lines - 1]} ${out[lines]}`, max, size, o);
    if (!kept[lines - 1].endsWith('…')) kept[lines - 1] += '…';
    kept.cut = true;
    kept.broken = broken;
    return kept;
  }
  if (!out.length) out.push('');
  // A word that broke in the middle: a caller with another place to go should take it.
  out.broken = broken;
  return out;
}

/* ───────────── numbers ───────────── */

const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const group = (s) => { const [a, b] = s.split('.'); return a.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (b ? `.${b}` : ''); };
const trim0 = (s) => (s.includes('.') ? s.replace(/\.?0+$/, '') : s);
const clean = (x) => Number(x.toPrecision(12));

/** The decimals that a column needs: what the data has, but no more than its size makes useful. */
export function decimalsOf(values) {
  let most = 0;
  let top = 0;
  for (const v of values) {
    if (v == null) continue;
    top = Math.max(top, Math.abs(v));
    const s = String(clean(v));
    const d = s.includes('e-') ? 9 : (s.split('.')[1] ?? '').length;
    most = Math.max(most, d);
  }
  const useful = top >= 100 ? 0 : top >= 10 ? 1 : top >= 1 ? 2 : top > 0 ? Math.min(9, 2 - Math.floor(Math.log10(top))) : 0;
  return Math.min(most, useful);
}

function bare(a, decimals, compact) {
  if (a === 0) return '0';
  if (compact && a >= 1e15) { const e = Math.floor(Math.log10(a)); return `${trim0((a / 10 ** e).toFixed(1))}×10${[...String(e)].map((c) => SUP[c]).join('')}`; }
  if (compact && a >= 9999.5) {
    for (const [n, u] of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']]) {
      if (a >= n * 0.9995) { const q = a / n; return trim0(q.toFixed(q >= 99.95 ? 0 : q >= 9.995 ? 1 : 2)) + u; }
    }
  }
  if (a < 1e-4) { const e = Math.floor(Math.log10(a)); return `${trim0((a / 10 ** e).toFixed(1))}×10${[...String(e)].map((c) => SUP[c]).join('')}`; }
  // A value that the column's decimals would show as nothing keeps two digits of its own.
  const own = a < 0.5 * 10 ** -decimals || (a < 1 && decimals === 0) ? Math.min(9, 1 - Math.floor(Math.log10(a))) : decimals;
  return group(own > decimals ? trim0(a.toFixed(own)) : a.toFixed(decimals));
}

/** A number as text: true minus, separators, and the unit where readers expect it. */
export function number(v, { unit = '', decimals = 2, compact = false, sign = false } = {}) {
  if (v == null || !Number.isFinite(v)) return 'no value';
  const s = bare(Math.abs(v), decimals, compact);
  const lead = v < 0 && s !== '0' ? '−' : sign && v > 0 ? '+' : '';
  if (/^[£$€¥₹]$/.test(unit)) return `${lead}${unit}${s}`;
  return `${lead}${s}${unit ? (/^(%|×|x|°|″|′)$/.test(unit) ? unit : `\u00a0${unit}`) : ''}`;
}

/* ───────────── dates (always UTC, so every computer draws the same picture) ───────────── */

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS = MON;
export const DAY = 864e5;
const two = (n) => String(n).padStart(2, '0');

/** A date text to ms, or null. Only ISO forms: a form like 03/04 means two days. */
export function toTime(v) {
  if (v instanceof Date) return Number.isFinite(+v) ? +v : null;
  if (typeof v !== 'string') return null;
  const s = v.trim();
  let m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(s);
  if (m) {
    const t = Date.UTC(+m[1], +m[2] - 1, +(m[3] ?? 1));
    return new Date(t).getUTCMonth() === +m[2] - 1 ? t : null;
  }
  m = /^(\d{4})-?W(\d{2})$/.exec(s);
  if (m && +m[2] >= 1 && +m[2] <= 53) { const jan4 = Date.UTC(+m[1], 0, 4); return jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * DAY + (+m[2] - 1) * 7 * DAY; }
  m = /^(\d{4})[- ]?Q([1-4])$/.exec(s);
  if (m) return Date.UTC(+m[1], (+m[2] - 1) * 3, 1);
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/.test(s)) {
    const t = Date.parse(`${s.replace(' ', 'T')}${/(Z|[+-]\d{2}:?\d{2})$/.test(s) ? '' : 'Z'}`);
    return Number.isFinite(t) ? t : null;
  }
  return null;
}

/** A date as text at a grain: year, quarter, month, day or time. */
export function dateText(t, grain, withYear = true) {
  const d = new Date(t);
  const y = d.getUTCFullYear();
  if (grain === 'year') return String(y);
  if (grain === 'quarter') return `Q${Math.floor(d.getUTCMonth() / 3) + 1}${withYear ? ` ${y}` : ''}`;
  if (grain === 'month') return `${MON[d.getUTCMonth()]}${withYear ? ` ${y}` : ''}`;
  const day = `${d.getUTCDate()} ${MON[d.getUTCMonth()]}${withYear ? ` ${y}` : ''}`;
  return grain === 'time' ? `${day}, ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}` : day;
}
export const clock = (t) => { const d = new Date(t); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}${d.getUTCSeconds() ? `:${two(d.getUTCSeconds())}` : ''}`; };
