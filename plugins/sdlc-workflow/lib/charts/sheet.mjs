// The sheet that a chart is drawn on. It keeps the box of every label, so that labels can be placed and checked.

import { cut, esc, textWidth, wrap } from './text.mjs';

export const INK = 'var(--ink)';
export const QUIET = 'var(--quiet)';
export const LINE = 'var(--line)';
export const GROUND = 'var(--ground)';
export const ACCENT = 'var(--accent)';
/** What is there to compare with: it is seen, and it does not call. A thin mark needs more of the colour than a bar. */
export const CONTEXT = 'color-mix(in oklab, var(--quiet) 48%, var(--ground))';
export const THIN = 'color-mix(in oklab, var(--quiet) 74%, var(--ground))';
export const SERIES = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)'];
/** Black or white, whichever has more contrast on a fill (4.58 or more). The browser knows the fill; this module does not. */
export const inkOn = (fill) => `color(from ${fill} xyz-d65 clamp(0, (0.179 - y) * 1000, 0.9505) clamp(0, (0.179 - y) * 1000, 1) clamp(0, (0.179 - y) * 1000, 1.089))`;
export const tint = (colour, p) => `color-mix(in oklab, ${colour} ${Math.round(p)}%, var(--ground))`;

export const r1 = (n) => Math.round(n * 10) / 10;
const attrs = (o) => Object.entries(o).filter(([, v]) => v != null && v !== false).map(([k, v]) => ` ${k}="${typeof v === 'number' ? r1(v) : esc(v)}"`).join('');

export const hit = (a, b, pad = 0) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;
const area = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

export class Sheet {
  constructor({ W, id, spec, phone, problems, face, scale, prefix = '' }) {
    Object.assign(this, { W, id, spec, phone, problems, prefix });
    this.o = { face };
    this.k = scale;
    /** The base size of a label. */
    this.fs = 13 * scale;
    this.out = [];
    this.texts = [];
    this.walls = [];
    this.marks = [];
    this.keys = new Map();
    this.defs = new Map();
  }

  say(text) { if (!this.problems.includes(text)) this.problems.push(text); }
  add(s) { this.out.push(s); return this; }
  el(tag, a, inside = null) { return this.add(inside == null ? `<${tag}${attrs(a)}/>` : `<${tag}${attrs(a)}>${inside}</${tag}>`); }
  rect(x, y, w, h, fill, a = {}) { return this.el('rect', { x, y, width: Math.max(0, w), height: Math.max(0, h), fill, ...a }); }
  path(d, a) { return this.el('path', { d, fill: 'none', ...a }); }
  rule(x1, y1, x2, y2, a = {}) { return this.el('path', { d: `M${r1(x1)} ${r1(y1)}L${r1(x2)} ${r1(y2)}`, fill: 'none', stroke: LINE, 'stroke-width': 1, ...a }); }
  open(a) { return this.add(`<g${attrs(a)}>`); }
  close() { return this.add('</g>'); }

  w(text, size = this.fs, bold = false) { return textWidth(text, size, { ...this.o, bold }); }
  wrap(text, max, size = this.fs, lines = 2, bold = false) { return wrap(text, max, size, lines, { ...this.o, bold }); }
  cut(text, max, size = this.fs, bold = false) { return cut(text, max, size, { ...this.o, bold }); }

  /** The box of a label. `y` is the baseline of its first line. */
  box(x, y, lines, { size = this.fs, anchor = 'start', bold = false } = {}) {
    const w = Math.max(...lines.map((l) => this.w(l, size, bold)));
    return { x: anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x, y: y - size * 0.78, w, h: size * (1 + (lines.length - 1) * 1.22) };
  }

  /** Write a label of one or more lines. It is on the list of the checks unless `free` is true. */
  text(x, y, content, { size = this.fs, anchor = 'start', bold = false, fill = INK, halo = false, free = false, cls = null, tail = null, ...rest } = {}) {
    const lines = Array.isArray(content) ? content : [String(content ?? '')];
    if (!lines.join('')) return null;
    const b = this.box(x, y, lines, { size, anchor, bold });
    b.text = lines.join(' ');
    if (!free) this.texts.push(b);
    const a = { x, y, 'font-size': size === this.fs ? null : size, 'text-anchor': anchor === 'start' ? null : anchor, 'font-weight': bold ? 700 : null, fill: fill === INK ? null : fill, class: cls, ...(halo ? { stroke: halo === true ? GROUND : halo, 'stroke-width': 4, 'stroke-linejoin': 'round', 'paint-order': 'stroke' } : {}), ...rest };
    this.el('text', a, lines.length === 1 ? esc(lines[0]) + (tail ? `<tspan dx="${r1(tail.size * 0.3)}" font-size="${r1(tail.size)}" font-weight="400" font-family="var(--font-body)" fill="${QUIET}">${esc(tail.text)}</tspan>` : '') : lines.map((l, i) => `<tspan x="${r1(x)}"${i ? ` dy="${r1(size * 1.22)}"` : ''}>${esc(l)}</tspan>`).join(''));
    return b;
  }

  /** Put a label at the first place where it meets no label and no wall. `places` are `{ x, y, anchor, lead? }`. With `must`, the least bad place wins. */
  place(places, content, { must = false, frame = null, pad = 2, ...o } = {}) {
    const lines = Array.isArray(content) ? content : [content];
    let best = null;
    for (const p of places) {
      const b = this.box(p.x, p.y, lines, { size: o.size, anchor: p.anchor, bold: o.bold });
      const f = frame ?? { x: 0, y: 0, w: this.W, h: Infinity };
      const outside = Math.max(0, f.x - b.x) + Math.max(0, b.x + b.w - f.x - f.w) + Math.max(0, f.y - b.y) + Math.max(0, b.y + b.h - f.y - f.h);
      if (outside > 0.5) continue;
      const cross = (t) => { const [x1, y1, x2, y2] = p.lead; for (let k = 0; k <= 12; k++) { const [x, y] = [x1 + ((x2 - x1) * k) / 12, y1 + ((y2 - y1) * k) / 12]; if (x > t.x - 1 && x < t.x + t.w + 1 && y > t.y - 1 && y < t.y + t.h + 1) return true; } return false; };
      // A leader starts at its own mark, so only what lies past the start counts.
      const lead = !p.lead ? 0 : 8 + 60 * (this.texts.filter(cross).length + this.walls.filter((t) => t.hard && cross(t) && !(p.own && t === p.own)).length);
      const cost = lead + this.texts.reduce((s, t) => s + (hit(b, t, pad) ? 50 + area(b, t) : 0), 0) + this.walls.reduce((s, t) => s + (hit(b, t, pad) ? 1 + area(b, t) * (t.hard ? 1 : 0.4) : 0), 0);
      if (!best || cost < best.cost) best = { p, cost };
      if (cost === 0) break;
    }
    // A leader alone costs a little, so a place without one wins when both are free.
    if (!best || (best.cost > (best.p.lead ? 8 : 0) && !must)) return null;
    if (best.p.lead) { this.rule(...best.p.lead, { stroke: QUIET, 'stroke-width': 0.8 }); const [x1, y1, x2, y2] = best.p.lead; for (let k = 1; k <= 8; k++) this.walls.push({ x: x1 + ((x2 - x1) * k) / 8 - 2, y: y1 + ((y2 - y1) * k) / 8 - 2, w: 4, h: 4, hard: true }); }
    return this.text(best.p.x, best.p.y, lines, { halo: true, ...o, anchor: best.p.anchor ?? 'start' });
  }

  /** The attributes of a mark: its name for the tooltip, for links and for comments. The key does not depend on the size of the chart. */
  mark(series, x, tip, extra = {}) {
    const name = `${this.prefix}${series ?? ''}|${x ?? ''}`;
    const n = (this.keys.get(name) ?? 0) + 1;
    this.keys.set(name, n);
    const key = `${this.id}/${name}${n > 1 ? `#${n}` : ''}`;
    this.marks.push({ mark: name, key, tip });
    return { 'data-mark': name, 'data-key': key, 'data-tip': tip, ...extra };
  }

  /** A sheet inside this one, moved to its place. */
  child(W, opts = {}) {
    const c = new Sheet({ W, id: this.id, spec: opts.spec ?? this.spec, phone: this.phone, problems: this.problems, face: this.o.face, scale: this.k, prefix: opts.prefix ?? '' });
    c.model = opts.model ?? this.model;
    c.keys = this.keys;
    c.defs = this.defs;
    return c;
  }
  adopt(c, x, y) {
    this.add(`<g transform="translate(${r1(x)} ${r1(y)})">${c.out.join('')}</g>`);
    for (const t of c.texts) this.texts.push({ ...t, x: t.x + x, y: t.y + y });
    this.marks.push(...c.marks);
  }

  /** What the reader could not read: labels on each other, and labels outside the frame. */
  check(H) {
    for (let i = 0; i < this.texts.length; i++) {
      const a = this.texts[i];
      if (a.x < -3 || a.x + a.w > this.W + 3 || a.y < -3 || a.y + a.h > H + 3) this.say(`The label “${a.text}” does not fit in the ${this.phone ? 'phone' : 'wide'} layout. Write a shorter one.`);
      for (let j = i + 1; j < this.texts.length; j++) {
        const b = this.texts[j];
        const over = area(a, b);
        if (over > 0.2 * Math.min(a.w * a.h, b.w * b.h) && over > 6) this.say(`The labels “${a.text}” and “${b.text}” lie on each other in the ${this.phone ? 'phone' : 'wide'} layout. Shorten one of them, or show fewer.`);
      }
    }
  }
}

/** Move values apart until each has its height, with the least movement in all. `items`: `[{ y, h }]`, answered in the same order. */
export function spread(items, lo, hi) {
  const s = items.map((it, i) => ({ ...it, i })).sort((a, b) => a.y - b.y);
  const blocks = [];
  for (const it of s) {
    let b = { ids: [it], h: it.h, at: it.y - it.h / 2, n: 1 };
    while (blocks.length && blocks.at(-1).at + blocks.at(-1).h > b.at) {
      const p = blocks.pop();
      b = { ids: [...p.ids, ...b.ids], h: p.h + b.h, at: (p.at * p.n + (b.at - p.h) * b.n) / (p.n + b.n), n: p.n + b.n };
    }
    blocks.push(b);
  }
  // Keep the stack in its room: push it down from the top, then up from the bottom.
  let edge = lo;
  for (const b of blocks) { b.at = Math.max(b.at, edge); edge = b.at + b.h; }
  edge = hi;
  for (const b of [...blocks].reverse()) { b.at = Math.min(b.at, edge - b.h); edge = b.at; }
  const out = [];
  for (const b of blocks) { let y = b.at; for (const it of b.ids) { out[it.i] = y + it.h / 2; y += it.h; } }
  return out;
}
