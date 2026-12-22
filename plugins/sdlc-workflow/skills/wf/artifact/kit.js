// The parts of a page that a person can work with: lists, boards, sheets, questions, controls and
// live views. Each is an element whose plain HTML content is what a reader sees without this file.
//
//   <wf-check> <wf-lanes> <wf-board> <wf-sheet>   items that the person and the agent both change
//   <wf-ask> <wf-tune>                            an answer that waits beside the page for Send
//   <wf-live>                                     a template filled from a named view of wf, or from the data of the page
//   data-open, data-step, data-edit               a dialog, a walk in steps, text edited in place
//
// The page can be open on its own, or without the right to keep data. Then each part works in
// memory and says that nothing is kept. Text of a person or of data goes in as text, never as HTML.
(() => {
  'use strict';

  // ============================================================ what needs no page

  const isObject = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
  const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));
  const words = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
  const round = (n, d = 0) => { const p = 10 ** d; return Math.round((n + Number.EPSILON) * p) / p; };

  /** The place of an item between two others, as a number. A missing neighbour is the end of the list. */
  const between = (a, b) => (a == null && b == null ? 1000 : a == null ? b - 1000 : b == null ? a + 1000 : (a + b) / 2);

  // ---- a list of items with two writers

  const WHY = {
    alone: 'This page is open on its own. Changes stay here only until you close it.',
    not_granted: 'This page may not keep data. Changes stay here only until you close it.',
    read_only: 'This is an older version. Changes here are not kept.',
    too_large: 'This is more than the page can keep. The last change stays here only until you close it.',
    invalid: 'The last change could not be kept. It stays here only until you close the page.',
    later: 'Not kept yet. Trying again.',
  };
  const whyOf = (e) => (e?.code && WHY[e.code] ? e.code : /on its own/.test(e?.message ?? '') ? 'alone' : 'later');

  /**
   * The items of one key: what the page itself brings (`seeds`), what is kept, and what this page
   * changed and has not yet kept. A change is a patch of some fields, so two writers keep both.
   * `api` has `list(key)`, `put(key, id, patch)` and `remove(key, id)`.
   */
  class Store {
    constructor(key, seeds, api, { wait = (fn, ms) => setTimeout(fn, ms) } = {}) {
      Object.assign(this, { key, api, wait, seeds: new Map(seeds), kept: new Map(), open: new Map(), fns: new Set(), why: '', ready: false, writes: 0, tries: 0, busy: false });
    }

    on(fn) { this.fns.add(fn); }
    tell() { for (const fn of this.fns) fn(); }

    get(id) {
      const o = this.open.get(id); if (o?.gone) return null;
      const seed = this.seeds.get(id); const kept = this.kept.get(id);
      if (!seed && !kept && !o) return null;
      const v = clean({ ...seed, ...kept, ...o?.patch });
      return v.gone ? null : v;
    }

    /** Every item that stands, as `[id, value]`: the ones of the page first. */
    all() { return [...new Set([...this.seeds.keys(), ...this.kept.keys(), ...this.open.keys()])].map((id) => [id, this.get(id)]).filter(([, v]) => v); }

    put(id, patch) { this.open.set(id, { patch: { ...this.open.get(id)?.patch, ...patch } }); this.tell(); return this.flush(); }

    /** An item of the page itself stays in its HTML, so it is marked as gone. Another one is removed. */
    remove(id) { if (this.seeds.has(id)) return this.put(id, { gone: true }); this.open.set(id, { gone: true }); this.tell(); return this.flush(); }

    /** Bring an item back as it was. */
    restore(id, value) { return this.put(id, this.seeds.has(id) ? { ...value, gone: null } : value); }

    async flush() {
      if (this.busy || this.stopped) return;
      this.busy = true;
      try {
        while (this.open.size) {
          const [id, o] = this.open.entries().next().value;
          if (o.gone) await this.api.remove(this.key, id); else await this.api.put(this.key, id, o.patch);
          this.writes += 1; this.tries = 0;
          if (o.gone) this.kept.delete(id); else this.kept.set(id, clean({ ...this.kept.get(id), ...o.patch }));
          // A change that came while this one was on its way is a new entry, and it is sent next.
          if (this.open.get(id) === o) this.open.delete(id);
          if (this.why) { this.why = ''; this.tell(); }
        }
      } catch (e) { this.fail(e); } finally { this.busy = false; }
    }

    fail(e) {
      const why = whyOf(e); this.tries += 1;
      if (why !== 'later') { this.stopped = why !== 'too_large' && why !== 'invalid'; if (!this.stopped) this.skip(); this.why = why; this.tell(); return; }
      // One missed answer is no news. The second one is.
      if (this.tries > 1) { this.why = why; this.tell(); }
      this.wait(() => this.flush(), Math.min(30000, 1500 * 2 ** Math.min(5, this.tries)));
    }

    /** The first open change can never be kept: it stays on the page, and the ones after it still go. */
    skip() { const [id, o] = this.open.entries().next().value ?? []; if (!id) return; this.open.delete(id); if (!o.gone) this.kept.set(id, clean({ ...this.kept.get(id), ...o.patch })); this.wait(() => this.flush(), 0); }

    async load() {
      let list;
      const writes = this.writes;
      try { list = await this.api.list(this.key); } catch (e) {
        const why = whyOf(e); if (why === 'later') { this.wait(() => this.load(), 5000); } else { this.stopped = true; this.why = why; }
        this.ready = true; this.tell(); return;
      }
      // A write of this page ended while the list was on its way: the list can be older than it.
      if (writes !== this.writes) { this.wait(() => this.load(), 60); return; }
      this.take(list); this.ready = true; this.tell();
    }

    take(list) {
      const now = new Map((Array.isArray(list) ? list : []).filter((x) => x && isObject(x.value)).map((x) => [x.id, x.value]));
      // Someone removed an item that this page was changing: a patch alone would bring back half of it.
      for (const [id, o] of this.open) if (!o.gone && !this.seeds.has(id) && this.kept.has(id) && !now.has(id)) this.open.delete(id);
      this.kept = now;
    }
  }

  /**
   * Undo that keeps what others did later. A step is a list of `{ id, before, after }`, whole items
   * or null. Only a field that still has the value of this step goes back.
   */
  class History {
    constructor(store) { Object.assign(this, { store, past: [], next: [] }); }
    /** Make a change and remember it: `{ id: patch | null }`, null removes. */
    make(changes) {
      const step = [];
      for (const [id, patch] of Object.entries(changes)) {
        const before = this.store.get(id);
        if (patch === null) { if (before) { this.store.remove(id); step.push({ id, before, after: null }); } continue; }
        const after = clean({ ...before, ...patch }); if (same(before, after)) continue;
        if (before) this.store.put(id, patch); else this.store.restore(id, patch);
        step.push({ id, before, after });
      }
      if (step.length) { this.past.push(step); if (this.past.length > 100) this.past.shift(); this.next = []; }
      return step.length > 0;
    }
    turn(step, from, to) {
      let kept = 0;
      for (const s of step) {
        const now = this.store.get(s.id); const a = s[from]; const b = s[to];
        if (!b) { if (now && same(clean({ ...now }), clean({ ...a }))) this.store.remove(s.id); else if (now) kept += 1; continue; }
        if (!a) { if (!now) this.store.restore(s.id, b); continue; }
        if (!now) { kept += 1; continue; }
        const patch = {};
        for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { if (same(a[k], b[k])) continue; if (same(now[k], a[k])) patch[k] = b[k] ?? null; else kept += 1; }
        if (Object.keys(patch).length) this.store.put(s.id, patch);
      }
      return kept;
    }
    /** Take back the last step. Returns how many parts stayed because someone changed them since, or -1 when there is no step. */
    undo() { const s = this.past.pop(); if (!s) return -1; this.next.push(s); return this.turn([...s].reverse(), 'after', 'before'); }
    redo() { const s = this.next.pop(); if (!s) return -1; this.past.push(s); return this.turn(s, 'before', 'after'); }
  }

  // ---- the formulas of a sheet

  const MAX_ROWS = 1000; const MAX_COLS = 52;
  const letter = (c) => (c < 26 ? '' : String.fromCharCode(64 + Math.floor(c / 26))) + String.fromCharCode(65 + (c % 26));
  const column = (s) => [...s.toUpperCase()].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1;
  class Fault extends Error { constructor(code) { super(code); this.code = code; } }
  const REF = /^(\$?)([A-Za-z]{1,2})(\$?)([1-9]\d{0,3})$/;
  const LEX = [
    ['ws', /\s+/y], ['num', /(?:\d+(?:\.\d+)?|\.\d+)(?:e[-+]?\d+)?(?![A-Za-z])/iy], ['str', /"(?:[^"]|"")*"/y],
    ['cols', /\$?[A-Za-z]{1,2}:\$?[A-Za-z]{1,2}(?![\w(])/y], ['ref', /\$?[A-Za-z]{1,2}\$?[1-9]\d{0,3}(?![\w(])/y],
    ['name', /[A-Za-z][A-Za-z0-9_]*/y], ['bad', /#[A-Z/0!?]+/y], ['op', /<>|<=|>=|[-+*/^&=<>%(),;:]/y],
  ];
  function lex(src) {
    const out = []; let i = 0;
    while (i < src.length) {
      let hit = null;
      for (const [t, re] of LEX) { re.lastIndex = i; const m = re.exec(src); if (m) { hit = { t, v: m[0] }; break; } }
      if (!hit) throw new Fault('#ERR');
      out.push(hit); i += hit.v.length;
    }
    return out;
  }
  const cellOf = (s) => { const m = REF.exec(s); return { c: column(m[2]), r: Number(m[4]) - 1 }; };
  const RANK = { '=': 1, '<>': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, '&': 2, '+': 3, '-': 3, '*': 4, '/': 4, '^': 5 };
  /** Read a formula into a tree. It never runs as code. */
  function parse(src) {
    const toks = lex(src.replace(/^=/, '')).filter((x) => x.t !== 'ws'); let i = 0; let deep = 0;
    const peek = (v) => toks[i]?.t === 'op' && toks[i].v === v;
    const need = (v) => { if (!peek(v)) throw new Fault('#ERR'); i += 1; };
    const unary = () => {
      if (peek('-') || peek('+')) { const op = toks[i].v; i += 1; const x = unary(); return op === '-' ? { k: 'neg', x } : x; }
      let x = atom(); while (peek('%')) { i += 1; x = { k: 'pct', x }; } return x;
    };
    function atom() {
      const t = toks[i]; if (!t) throw new Fault('#ERR'); i += 1;
      if (t.t === 'num') return { k: 'val', v: Number(t.v) };
      if (t.t === 'str') return { k: 'val', v: t.v.slice(1, -1).replace(/""/g, '"') };
      if (t.t === 'bad') throw new Fault('#REF');
      if (t.t === 'cols') { const [a, b] = t.v.replace(/\$/g, '').split(':').map(column); return { k: 'range', c1: Math.min(a, b), c2: Math.max(a, b), r1: 0, r2: Infinity }; }
      if (t.t === 'ref') {
        const a = cellOf(t.v); if (!peek(':')) return { k: 'ref', ...a };
        i += 1; const u = toks[i]; if (u?.t !== 'ref') throw new Fault('#ERR'); i += 1; const b = cellOf(u.v);
        return { k: 'range', c1: Math.min(a.c, b.c), c2: Math.max(a.c, b.c), r1: Math.min(a.r, b.r), r2: Math.max(a.r, b.r) };
      }
      if (t.t === 'name') {
        const n = t.v.toUpperCase(); if (n === 'TRUE' || n === 'FALSE') return { k: 'val', v: n === 'TRUE' };
        if (!peek('(')) throw new Fault('#NAME'); i += 1; const args = [];
        if (!peek(')')) for (;;) { args.push(expr(0)); if (peek(',') || peek(';')) { i += 1; continue; } break; }
        need(')'); if (!Object.hasOwn(CALLS, n)) throw new Fault('#NAME'); return { k: 'call', n, args };
      }
      if (t.v === '(') { const x = expr(0); need(')'); return x; }
      throw new Fault('#ERR');
    }
    function expr(min) {
      deep += 1; if (deep > 60) throw new Fault('#ERR');
      let a = unary();
      for (;;) { const op = toks[i]?.t === 'op' ? toks[i].v : ''; const p = RANK[op]; if (!p || p <= min) break; i += 1; a = { k: 'bin', op, a, b: expr(p) }; }
      deep -= 1; return a;
    }
    const tree = expr(0); if (i < toks.length) throw new Fault('#ERR'); return tree;
  }
  const num = (v) => { if (v === null || v === '') return 0; if (typeof v === 'number') return v; if (typeof v === 'boolean') return v ? 1 : 0; const n = numberOf(v); if (n === null) throw new Fault('#VALUE'); return n; };
  const truth = (v) => (typeof v === 'string' ? /^true$/i.test(v) : Boolean(v));
  const numbers = (args, ev) => args.flatMap((a) => (a.k === 'range' || a.k === 'ref' ? [ev(a)].flat().filter((v) => typeof v === 'number') : [num(ev(a))]));
  const one = (args, n, m = n) => { if (args.length < n || args.length > m) throw new Fault('#ERR'); };
  const CALLS = {
    SUM: (a, ev) => numbers(a, ev).reduce((x, y) => x + y, 0),
    AVERAGE: (a, ev) => { const n = numbers(a, ev); if (!n.length) throw new Fault('#DIV/0'); return n.reduce((x, y) => x + y, 0) / n.length; },
    MIN: (a, ev) => { const n = numbers(a, ev); return n.length ? n.reduce((x, y) => Math.min(x, y)) : 0; }, MAX: (a, ev) => { const n = numbers(a, ev); return n.length ? n.reduce((x, y) => Math.max(x, y)) : 0; },
    COUNT: (a, ev) => numbers(a, ev).length,
    ROUND: (a, ev) => { one(a, 1, 2); return round(num(ev(a[0])), a[1] ? num(ev(a[1])) : 0); },
    ABS: (a, ev) => { one(a, 1); return Math.abs(num(ev(a[0]))); },
    // Only the side that counts is worked out, so IF(B1=0, 0, A1/B1) is no fault.
    IF: (a, ev) => { one(a, 2, 3); return truth(ev(a[0])) ? ev(a[1]) : a[2] ? ev(a[2]) : false; },
    AND: (a, ev) => a.every((x) => [ev(x)].flat().every(truth)), OR: (a, ev) => a.some((x) => [ev(x)].flat().some(truth)), NOT: (a, ev) => { one(a, 1); return !truth(ev(a[0])); },
  };
  const compare = (a, b) => { const x = a ?? (typeof b === 'string' ? '' : 0); const y = b ?? (typeof x === 'string' ? '' : 0); if (typeof x === 'string' && typeof y === 'string') return x.localeCompare(y, 'en', { sensitivity: 'base' }); if (typeof x === typeof y) return x - y; return typeof x === 'string' ? 1 : typeof y === 'string' ? -1 : num(x) - num(y); };
  function evaluate(tree, cell, rows) {
    const single = (n) => { const v = ev(n); if (Array.isArray(v)) throw new Fault('#VALUE'); return v; };
    function ev(n) {
      switch (n.k) {
        case 'val': return n.v;
        case 'ref': return cell(n.r, n.c);
        case 'range': { const out = []; for (let r = n.r1; r <= Math.min(n.r2, rows - 1); r += 1) for (let c = n.c1; c <= n.c2; c += 1) out.push(cell(r, c)); return out; }
        case 'neg': return -num(single(n.x));
        case 'pct': return num(single(n.x)) / 100;
        case 'call': return CALLS[n.n](n.args, ev);
        default: {
          const a = single(n.a); const b = single(n.b);
          switch (n.op) {
            case '+': return num(a) + num(b); case '-': return num(a) - num(b); case '*': return num(a) * num(b);
            case '/': if (num(b) === 0) throw new Fault('#DIV/0'); return num(a) / num(b);
            case '^': return num(a) ** num(b); case '&': return `${a ?? ''}${b ?? ''}`;
            case '=': return compare(a, b) === 0; case '<>': return compare(a, b) !== 0; case '<': return compare(a, b) < 0; case '>': return compare(a, b) > 0; case '<=': return compare(a, b) <= 0; default: return compare(a, b) >= 0;
          }
        }
      }
    }
    const v = ev(tree); if (Array.isArray(v)) throw new Fault('#VALUE');
    if (typeof v === 'number' && !Number.isFinite(v)) throw new Fault('#NUM');
    return v;
  }

  /** A number as people write it: 1,200.50, 1.200,50, 12%, € 30. Null when it is none. */
  function numberOf(text) {
    let s = String(text).trim().replace(/[\s\u00a0\u202f]/g, '').replace(/^([-+]?)[$€£¥]/, '$1').replace(/[$€£¥]$/, ''); if (!s) return null;
    const pct = s.endsWith('%'); if (pct) s = s.slice(0, -1);
    if (/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
    else if (/^[-+]?\d{1,3}(\.\d{3})+,\d+$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^[-+]?\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
    if (!/^[-+]?(\d+(\.\d*)?|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
    const n = Number(s); return pct ? n / 100 : n;
  }
  const DAY = 86400000;
  const dayOf = (text) => { const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(text).trim()); if (!m) return null; const t = Date.UTC(+m[1], +m[2] - 1, +m[3]); return new Date(t).getUTCDate() === +m[3] ? t / DAY : null; };
  const NUMERIC = new Set(['number', 'money', 'percent']);
  /** The value of what stands in a cell, by the type of its column. A wrong entry stays text and is `bad`. */
  function valueOf(raw, type = '') {
    const s = String(raw ?? '').trim(); if (s === '') return { v: type === 'check' ? false : null };
    if (type === 'check') return { v: /^(true|yes|x|1|✓)$/i.test(s) };
    if (type === 'text' || type === 'choice') return { v: s };
    if (type === 'date') { const d = dayOf(s); return d === null ? { v: s, bad: true } : { v: d }; }
    const n = numberOf(s);
    if (n === null) return { v: s, bad: NUMERIC.has(type) };
    return { v: type === 'percent' && !s.includes('%') ? n / 100 : n };
  }

  /** Work out a sheet. `raw(r, c)` gives the text of a cell. Returns `at(r, c)` → `{ v, bad, err }`. */
  function calc({ rows, types, raw }) {
    const memo = new Map();
    const at = (r, c) => {
      const k = r * MAX_COLS + c; const m = memo.get(k);
      if (m === 'busy') throw new Fault('#CYCLE'); if (m) return m;
      if (c >= types.length || r >= MAX_ROWS) throw new Fault('#REF');
      const s = r < rows ? String(raw(r, c) ?? '') : '';
      if (!s.startsWith('=') || s.length < 2) { const v = valueOf(s, types[c]); memo.set(k, v); return v; }
      memo.set(k, 'busy'); let out;
      try { out = { v: evaluate(parse(s), (y, x) => { const o = at(y, x); if (o.err) throw new Fault(o.err); return o.v; }, rows), formula: true }; }
      catch (e) { out = { v: null, err: e instanceof Fault ? e.code : '#ERR', formula: true }; }
      memo.set(k, out); return out;
    };
    const safe = (r, c) => { try { return at(r, c); } catch (e) { return { v: null, err: e.code ?? '#ERR' }; } };
    // From the top down: a running total then reads one row back, not all the way up.
    for (let r = 0; r < rows; r += 1) for (let c = 0; c < types.length; c += 1) safe(r, c);
    return safe;
  }
  /** What a total says of a column: sum, average, min, max or count. */
  function total(kind, cells) {
    const bad = cells.find((x) => x.err); if (bad) return { v: null, err: bad.err };
    if (kind === 'count') return { v: cells.filter((x) => x.v !== null && x.v !== '' && x.v !== false).length };
    const n = cells.map((x) => x.v).filter((v) => typeof v === 'number'); if (!n.length) return { v: null };
    const sum = n.reduce((a, b) => a + b, 0);
    return { v: kind === 'average' ? sum / n.length : kind === 'min' ? Math.min(...n) : kind === 'max' ? Math.max(...n) : sum };
  }
  /** A value as the column shows it. */
  function shown(x, col = {}, lang = 'en') {
    if (x.err) return x.err; const v = x.v; if (v === null || v === undefined || v === '') return '';
    if (typeof v === 'boolean') return v ? 'yes' : 'no'; if (typeof v === 'string') return v;
    if (col.type === 'date') return new Date(v * DAY).toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    const digits = col.digits ?? null; const f = (o) => v.toLocaleString(lang, { ...o, ...(digits === null ? {} : { minimumFractionDigits: digits, maximumFractionDigits: digits }) });
    if (col.type === 'percent') return f({ style: 'percent', maximumFractionDigits: 1 });
    if (col.type === 'money') return /^[A-Z]{3}$/.test(col.unit ?? '') ? f({ style: 'currency', currency: col.unit, minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 }) : `${f({ minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })}${col.unit ? ` ${col.unit}` : ''}`;
    return `${f({ maximumFractionDigits: 4 })}${col.unit ? ` ${col.unit}` : ''}`;
  }
  /** A formula that is copied to another cell points as far away as before. `$` holds a part still. */
  function shift(src, dr, dc) {
    if (!String(src).startsWith('=')) return src;
    let toks; try { toks = lex(src.slice(1)); } catch { return src; }
    const move = (v) => { const m = REF.exec(v); const c = column(m[2]) + (m[1] ? 0 : dc); const r = Number(m[4]) + (m[3] ? 0 : dr); return c < 0 || r < 1 || c >= MAX_COLS || r > MAX_ROWS ? '#REF' : `${m[1]}${letter(c)}${m[3]}${r}`; };
    return `=${toks.map((t) => (t.t === 'ref' ? move(t.v) : t.t === 'cols' ? t.v.split(':').map((x) => { if (x.startsWith('$')) return x; const c = column(x) + dc; return c < 0 || c >= MAX_COLS ? '#REF' : letter(c); }).join(':') : t.v)).join('')}`;
  }
  /** Rows of a table from another program: tabs between cells, quotes round a cell with a line break. */
  function parseTsv(text) {
    const s = String(text).replace(/\r\n?/g, '\n').replace(/\n$/, ''); const rows = [[]]; let i = 0;
    for (;;) {
      let cell = '';
      if (s[i] === '"' && /^"(?:[^"]|"")*"(?=\t|\n|$)/.test(s.slice(i))) { const m = /^"((?:[^"]|"")*)"/.exec(s.slice(i)); cell = m[1].replace(/""/g, '"'); i += m[0].length; }
      else { const m = /^[^\t\n]*/.exec(s.slice(i)); cell = m[0]; i += cell.length; }
      rows.at(-1).push(cell);
      if (i >= s.length) return rows;
      if (s[i] === '\n') rows.push([]); i += 1;
    }
  }
  const toTsv = (rows) => rows.map((r) => r.map((c) => (/[\t\n"]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join('\t')).join('\n');

  // ---- the shapes of a board

  /** Fewer points for the same line: what lies closer than `eps` to it goes. */
  function thin(pts, eps = 1.2) {
    if (pts.length < 3) return pts.slice();
    const keep = new Uint8Array(pts.length); keep[0] = 1; keep[pts.length - 1] = 1; const todo = [[0, pts.length - 1]];
    while (todo.length) {
      const [a, b] = todo.pop(); const [ax, ay] = pts[a]; const [bx, by] = pts[b]; const len = Math.hypot(bx - ax, by - ay); let far = 0; let at = -1;
      for (let i = a + 1; i < b; i += 1) { const [x, y] = pts[i]; const d = len ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / len : Math.hypot(x - ax, y - ay); if (d > far) { far = d; at = i; } }
      if (far > eps) { keep[at] = 1; todo.push([a, at], [at, b]); }
    }
    return pts.filter((_, i) => keep[i]);
  }
  /** A soft line through points. */
  function inkPath(pts) {
    if (!pts.length) return ''; const [x0, y0] = pts[0]; if (pts.length === 1) return `M${x0} ${y0}l.01 0`;
    let d = `M${x0} ${y0}`; for (let i = 1; i < pts.length - 1; i += 1) { const [x, y] = pts[i]; const [u, v] = pts[i + 1]; d += `Q${x} ${y} ${round((x + u) / 2, 1)} ${round((y + v) / 2, 1)}`; }
    const [x, y] = pts.at(-1); return `${d}L${x} ${y}`;
  }
  const toPoints = (s) => String(s ?? '').split(' ').map((p) => p.split(',').map(Number)).filter((p) => p.length === 2 && p.every(Number.isFinite)).slice(0, 4000);
  const fromPoints = (pts) => pts.map(([x, y]) => `${round(x, 1)},${round(y, 1)}`).join(' ');
  /** Where the line from the middle of a box to a point leaves the box, with a little air. */
  function edge(box, to, air = 7) {
    const cx = box.x + box.w / 2; const cy = box.y + box.h / 2; const dx = to.x - cx; const dy = to.y - cy; if (!dx && !dy) return { x: cx, y: cy };
    const k = Math.min(dx ? (box.w / 2 + air) / Math.abs(dx) : Infinity, dy ? (box.h / 2 + air) / Math.abs(dy) : Infinity);
    return { x: cx + dx * Math.min(k, 1), y: cy + dy * Math.min(k, 1) };
  }
  /** Does a bent line from `a` over `m` to `b` run through one of these boxes? */
  const meets = (a, m, b, boxes) => { for (let i = 1; i < 24; i += 1) { const t = i / 24; const u = 1 - t; const x = u * u * a.x + 2 * u * t * m.x + t * t * b.x; const y = u * u * a.y + 2 * u * t * m.y + t * t * b.y; if (boxes.some((o) => x > o.x - 6 && x < o.x + o.w + 6 && y > o.y - 6 && y < o.y + o.h + 6)) return true; } return false; };
  const SIZE = { note: [208, 132], box: [196, 72] };
  /**
   * Places for the parts of a board that have none. Parts with arrows stand from left to right in
   * the direction of the arrows, the others in rows. `items` is `[[id, value]]`; returns `{ id: { x, y } }`.
   */
  function placeSeeds(items) {
    const cards = items.filter(([, v]) => v.type === 'note' || v.type === 'box'); const free = cards.filter(([, v]) => !Number.isFinite(v.x) || !Number.isFinite(v.y)); const out = {};
    if (!free.length) return out;
    const ids = new Set(free.map(([id]) => id)); const lines = items.filter(([, v]) => v.type === 'arrow' && ids.has(v.from) && ids.has(v.to) && v.from !== v.to).map(([, v]) => [v.from, v.to]);
    const low = Math.max(0, ...cards.filter(([id]) => !ids.has(id)).map(([, v]) => v.y + (v.h ?? 132) + 56)); const tied = new Set(lines.flat()); let y0 = low;
    if (lines.length) {
      const rank = new Map([...tied].map((id) => [id, 0]));
      // At most as many rounds as there are parts: a ring of arrows then stops too.
      for (let n = 0; n < tied.size; n += 1) { let moved = false; for (const [a, b] of lines) if (rank.get(b) < rank.get(a) + 1 && rank.get(a) + 1 < tied.size) { rank.set(b, rank.get(a) + 1); moved = true; } if (!moved) break; }
      const cols = new Map(); for (const [id, v] of free) if (tied.has(id)) { const k = rank.get(id); if (!cols.has(k)) cols.set(k, []); cols.get(k).push([id, v]); }
      const high = (list) => list.reduce((s, [, v]) => s + (v.h ?? SIZE[v.type][1]) + 40, -40); const tall = Math.max(...[...cols.values()].map(high)); let x = 0;
      for (const [, list] of [...cols].sort((a, b) => a[0] - b[0])) { let y = low + (tall - high(list)) / 2; for (const [id, v] of list) { out[id] = { x, y: Math.round(y) }; y += (v.h ?? SIZE[v.type][1]) + 40; } x += Math.max(...list.map(([, v]) => v.w ?? SIZE[v.type][0])) + 96; }
      y0 = low + tall + 64;
    }
    const rest = free.filter(([id]) => !tied.has(id)); const per = Math.max(2, Math.ceil(Math.sqrt(rest.length * 1.5)));
    rest.forEach(([id], i) => { out[id] = { x: (i % per) * 236, y: y0 + Math.floor(i / per) * 164 }; });
    return out;
  }

  // ---- the template of a live view

  const dig = (row, path) => (path === '.' ? row : String(path).split('.').reduce((o, k) => (o !== null && typeof o === 'object' && Object.hasOwn(o, k) ? o[k] : undefined), row));
  /** A test on a row: `field`, `!field`, `field=a|b`, `field!=a`, `field>3`. */
  function test(row, cond) {
    const m = /^\s*(!?)([\w.-]+)\s*(?:(!=|>=|<=|=|>|<)\s*(.*?))?\s*$/.exec(cond ?? ''); if (!m) return true;
    const v = dig(row, m[2]); let ok;
    if (!m[3]) ok = Array.isArray(v) ? v.length > 0 : Boolean(v);
    else if (m[3] === '=' || m[3] === '!=') ok = (m[4].split('|').map((s) => s.trim()).includes(String(v ?? ''))) === (m[3] === '=');
    else { const a = Number(v); const b = Number(m[4]); ok = m[3] === '>' ? a > b : m[3] === '<' ? a < b : m[3] === '>=' ? a >= b : a <= b; }
    return m[1] ? !ok : ok;
  }
  function ago(v, now = Date.now()) {
    const t = typeof v === 'number' ? v : Date.parse(v); if (!Number.isFinite(t)) return String(v ?? ''); const s = Math.max(0, (now - t) / 1000);
    if (s < 60) return 'just now'; if (s < 3600) return `${Math.floor(s / 60)} min ago`; if (s < 86400) return `${Math.floor(s / 3600)} h ago`; const d = Math.floor(s / 86400); return d === 1 ? 'yesterday' : `${d} days ago`;
  }
  const AS = {
    ago, count: (v) => (Array.isArray(v) ? v.length : isObject(v) ? Object.keys(v).length : v ? 1 : 0), words: (v) => String(v ?? '').replace(/[-_]+/g, ' '),
    date: (v) => { const t = Date.parse(v); return Number.isFinite(t) ? new Date(t).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; },
    number: (v) => (Number.isFinite(Number(v)) ? Number(v).toLocaleString('en', { maximumFractionDigits: 2 }) : ''), percent: (v) => (Number.isFinite(Number(v)) ? Number(v).toLocaleString('en', { style: 'percent', maximumFractionDigits: 0 }) : ''),
  };
  /** Fill `{{field}}` and `{{field|ago}}` in a text. */
  const fill = (text, row) => String(text).replace(/\{\{\s*([\w.-]+)\s*(?:\|\s*(\w+)\s*)?\}\}/g, (_, path, as) => { const v = dig(row, path); const o = as && Object.hasOwn(AS, as) ? AS[as](v) : v; return o === null || o === undefined ? '' : typeof o === 'object' ? (Array.isArray(o) ? o.filter((x) => typeof x !== 'object').join(', ') : '') : String(o); });
  /** The rows of a view: those that pass every test, in order, at most `limit`. */
  function rowsOf(value, { each = '', where = '', sort = '', limit = 0 } = {}) {
    let rows = each ? dig(value, each) : value; rows = Array.isArray(rows) ? rows : rows === null || rows === undefined ? [] : [rows];
    for (const c of where.split('&').filter((s) => s.trim())) rows = rows.filter((r) => test(r, c));
    if (sort) { const down = sort.startsWith('-'); const k = sort.replace(/^-/, ''); rows = [...rows].sort((a, b) => { const x = dig(a, k); const y = dig(b, k); const n = typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), 'en', { numeric: true }); return down ? -n : n; }); }
    return limit > 0 ? rows.slice(0, limit) : rows;
  }

  // ---- the sentence of an answer

  const dot = (s) => (/[.!?…]$/.test(s) ? s : `${s}.`);
  function sentence(type, name, v) {
    const say = (rest) => `${name}: ${rest}`;
    switch (type) {
      case 'many': return say(v.length ? words(v) : 'none of these');
      case 'rank': return say(v.map((x, i) => `${i + 1}. ${x}`).join(', '));
      case 'scale': return say(`${v.value} of ${v.max}${v.word ? ` (${v.word})` : ''}`);
      case 'review': {
        const part = (word, k) => { const l = v.filter((x) => x.verdict === k); return l.length ? `${word} ${words(l.map((x) => (x.note ? `${x.name} (${x.note})` : x.name)))}` : ''; };
        const all = [part('keep', 'keep'), part('change', 'change'), part('drop', 'drop')].filter(Boolean); return all.length ? dot(say(all.join('; '))) : say('nothing chosen');
      }
      default: return say(String(v));
    }
  }

  const LOGIC = { Store, History, between, words, numberOf, dayOf, valueOf, calc, total, shown, shift, parseTsv, toTsv, letter, column, parse, thin, meets, inkPath, toPoints, fromPoints, edge, placeSeeds, test, fill, rowsOf, ago, dig, sentence, WHY };
  if (typeof document === 'undefined') { globalThis.wfKitLogic = LOGIC; return; }

  // ============================================================ what stands in a page

  const D = document; const root = D.documentElement;
  const NS = 'http://www.w3.org/2000/svg';
  /** Make an element. A string goes in as text, so nothing here can turn data into HTML. */
  function h(tag, props = {}, ...kids) {
    const e = D.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'on') for (const [t, fn] of Object.entries(v)) e.addEventListener(t, fn); else e.setAttribute(k, v === true ? '' : String(v));
    }
    e.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false)); return e;
  }
  const s = (tag, props = {}, ...kids) => { const e = D.createElementNS(NS, tag); for (const [k, v] of Object.entries(props)) if (v !== null && v !== undefined) e.setAttribute(k, String(v)); e.append(...kids); return e; };
  const ICON = {
    plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', x: 'M6 6l12 12M18 6L6 18', grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
    select: 'M5 3l14 8-6 2-2 6z', note: 'M4 4h16v11l-5 5H4zM15 20v-5h5', box: 'M3 7h18v10H3z', arrow: 'M5 19L19 5M10 5h9v9', pen: 'M4 20l1-5L16 4l4 4L9 19z', bin: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', edit: 'M4 20h4L19 9l-4-4L4 16z', back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', check: 'M5 12.5l4.5 4.5L19 7.5', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6',
  };
  const icon = (n) => s('svg', { viewBox: '0 0 24 24', class: 'wfk-i', 'aria-hidden': 'true' }, s('path', { d: ICON[n] }));
  const press = (name, ic, run, more = {}) => h('button', { type: 'button', class: 'wfk-b', 'aria-label': name, title: name, on: { click: run }, ...more }, icon(ic));
  const newId = (p) => `${p}-${[...crypto.getRandomValues(new Uint8Array(5))].map((n) => (n % 36).toString(36)).join('')}`;
  const plainKey = (t, n = 40) => squash(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, n);
  const calmed = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => calmed.matches || root.dataset.motion === 'off';
  const pointing = () => /comment|inspect/.test(root.dataset.wfMode ?? '');
  const lang = () => root.lang || 'en';

  // The calls of the page, with the reason when they fail. A page with no bridge has none.
  const alone = window.parent === window || !window.wf;
  const noBridge = () => Promise.reject(Object.assign(new Error('the page is on its own'), { code: 'alone' }));
  const kept = alone ? { list: noBridge, put: noBridge, remove: noBridge } : { list: (k) => window.wf.data.list(k), put: (k, id, v) => window.wf.data.put(k, id, v), remove: (k, id) => window.wf.data.remove(k, id) };

  // Something of this artifact changed on another device, or the agent changed it. The viewer says
  // only that, or names the key. Many changes at once are one reading.
  const hears = new Set(); let hearing = 0;
  const heard = () => { clearTimeout(hearing); hearing = setTimeout(() => { for (const fn of hears) fn(); }, 150); };
  addEventListener('message', (e) => { if (alone || e.source !== window.parent || e.data?.wf !== 1 || e.data.type !== 'push') return; if (/^(changed|data:.*|query:.*|state:.*)$/.test(String(e.data.what))) heard(); });

  const storeFor = (key, seeds) => { const st = new Store(key, seeds, kept); st.load(); if (!alone) hears.add(() => { if (!st.stopped) st.load(); }); return st; };
  /** One line that speaks only when there is something to say. */
  function sayLine(store) {
    const p = h('p', { class: 'wfk-say', role: 'status' }); let told = '';
    let more = null;
    const draw = () => { const text = more?.text ?? (store?.why ? WHY[store.why] : ''); if (text === told) return; told = text; p.replaceChildren(...(text ? [text] : []), ...(more?.act ? [' ', h('button', { type: 'button', class: 'wfk-link', on: { click: more.act } }, more.name)] : [])); p.toggleAttribute('data-why', Boolean(!more && store?.why)); };
    let t = 0;
    p.say = (text, name, act, ms = 6000) => { clearTimeout(t); more = { text, name, act: act && (() => { more = null; draw(); act(); }) }; draw(); t = setTimeout(() => { more = null; draw(); }, ms); };
    store?.on(draw); return p;
  }

  /** An element that builds itself once from the plain HTML inside it. When that fails, the HTML stays. */
  class Part extends HTMLElement {
    connectedCallback() {
      if (this.built) return; this.built = true;
      const was = [...this.childNodes];
      try { this.build(); this.setAttribute('data-up', ''); } catch (e) { this.replaceChildren(...was); setTimeout(() => { throw e; }); }
    }
    attr(name, or = '') { return this.getAttribute(name) ?? or; }
    keyOf(or) { const k = plainKey(this.attr('key') || this.attr('name') || or, 50) || or; if (!this.dataset.key) this.dataset.key = k; return k; }
  }

  // ------------------------------------------------------------ moving a row by hand

  /**
   * A row follows the finger from its grip, and its neighbours make room. `end(row, list)` hears the
   * new place. The arrow keys on a grip do the same through `step(row, dx, dy)`.
   */
  function movable({ host, row: rowSel, list: listSel, end, step }) {
    host.addEventListener('keydown', (e) => {
      const g = e.target.closest?.('.wfk-grip'); const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (!g || !d) return;
      e.preventDefault(); const row = g.closest(rowSel); step(row, ...d); row.querySelector('.wfk-grip')?.focus();
    });
    host.addEventListener('pointerdown', (e) => {
      const g = e.target.closest?.('.wfk-grip'); if (!g || e.button || pointing()) return;
      const row = g.closest(rowSel); e.preventDefault(); host.moving = true;
      // The host holds the pointer: a row that changes its place in the page would lose it.
      host.setPointerCapture(e.pointerId);
      const r = row.getBoundingClientRect(); const dx = e.clientX - r.left; const dy = e.clientY - r.top; let x = e.clientX; let y = e.clientY;
      const place = () => { row.style.transform = 'none'; const n = row.getBoundingClientRect(); row.style.transform = `translate(${x - dx - n.left}px,${y - dy - n.top}px)`; };
      row.classList.add('wfk-held');
      const slide = (change) => {
        const others = [...host.querySelectorAll(rowSel)].filter((o) => o !== row); const was = new Map(others.map((o) => [o, o.getBoundingClientRect()])); change();
        if (!still()) for (const o of others) { const a = was.get(o); const b = o.getBoundingClientRect(); if (Math.abs(a.top - b.top) + Math.abs(a.left - b.left) > 1) o.animate([{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px)` }, { transform: 'none' }], { duration: 160, easing: 'ease-out' }); }
      };
      const move = (ev) => {
        x = ev.clientX; y = ev.clientY; const lists = [...host.querySelectorAll(listSel)];
        // The list under the middle of the row, else the nearest one.
        const off = (l) => { const b = (l.closest('[data-lane]') ?? l).getBoundingClientRect(); return Math.max(b.left - x, 0, x - b.right) + Math.max(b.top - y, 0, y - b.bottom); };
        const list = lists.reduce((a, b) => (off(b) < off(a) ? b : a));
        const next = [...list.querySelectorAll(rowSel)].filter((o) => o !== row).find((o) => { const b = o.getBoundingClientRect(); return y < b.top + b.height / 2; }) ?? null;
        if (row.parentElement !== list || row.nextElementSibling !== next) slide(() => list.insertBefore(row, next));
        place();
      };
      const stop = () => {
        host.removeEventListener('pointermove', move); host.removeEventListener('pointerup', stop); host.removeEventListener('pointercancel', stop);
        const from = row.style.transform; row.style.transform = ''; row.classList.remove('wfk-held'); if (!still() && from) row.animate([{ transform: from }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
        host.moving = false; end(row, row.parentElement); g.focus({ preventScroll: true });
      };
      host.addEventListener('pointermove', move); host.addEventListener('pointerup', stop); host.addEventListener('pointercancel', stop);
    });
  }

  // ------------------------------------------------------------ a checklist, and lanes

  /** Rows in one list or in several lanes. Both kinds share ids, order, adding and moving. */
  class Rows extends Part {
    build() {
      const key = this.keyOf(this.ticks ? 'checklist' : 'lanes'); const fixed = this.hasAttribute('fixed');
      const homes = this.ticks ? [this] : [...this.querySelectorAll('[data-lane]')]; if (!homes.length) throw new Error('<wf-lanes> needs a <section data-lane="…"> for each lane');
      const seeds = []; this.body = new Map(); const ids = new Set();
      this.lanes = homes.map((home) => {
        const lane = this.ticks ? '' : plainKey(home.dataset.lane) || 'lane';
        [...home.querySelectorAll('li')].filter((li) => !li.parentElement.closest('li')).forEach((li, i) => {
          let id = (li.dataset.id || plainKey(li.textContent) || `item-${i + 1}`).replace(/[^\w.-]/g, '-').slice(0, 60); while (ids.has(id)) id = `${id.slice(0, 56)}-${i + 1}`; ids.add(id);
          const nodes = h('span', { class: 'wfk-text' }); nodes.append(...li.childNodes); this.body.set(id, nodes);
          seeds.push([id, clean({ at: (i + 1) * 1000, lane: lane || null, done: li.hasAttribute('data-done') || null })]);
        });
        return { lane, home, name: squash(this.ticks ? this.attr('label') : home.querySelector('h2,h3,h4')?.textContent || home.dataset.lane), list: h('ul', { class: 'wfk-rows' }) };
      });
      this.store = storeFor(key, seeds); this.past = new History(this.store); this.key = key; this.rows = new Map();
      this.line = sayLine(this.store);
      for (const l of this.lanes) {
        // Not a <form>: a page without an origin may not submit one, and its submit event never comes.
        const field = fixed ? null : h('input', { on: { keydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); this.add(l, field); } } }, type: 'text', maxlength: 500, autocomplete: 'off', enterkeyhint: 'done', 'aria-label': this.ticks ? 'New item' : `New card in ${l.name}`, placeholder: this.ticks ? 'Add an item' : 'Add a card' });
        const add = fixed ? null : h('div', { class: 'wfk-add' }, field, press('Add', 'plus', () => this.add(l, field)));
        if (this.ticks) {
          l.count = h('span', { class: 'wfk-count' }); l.bar = h('i');
          l.meter = h('div', { class: 'wfk-meter', role: 'progressbar', 'aria-valuemin': 0, 'aria-label': `${l.name || 'Checklist'}: done` }, l.bar);
          this.replaceChildren(h('div', { class: 'wfk-head' }, l.name ? h('strong', {}, l.name) : null, l.count), l.meter, l.list, ...(add ? [add] : []), this.line);
        } else {
          l.count = h('span', { class: 'wfk-count' }); const head = l.home.querySelector('h2,h3,h4') ?? h('h3', {}, l.name);
          l.home.classList.add('wfk-lane'); l.home.replaceChildren(h('div', { class: 'wfk-head' }, head, l.count), l.list, ...(add ? [add] : []));
        }
        if (l.name) l.list.setAttribute('aria-label', l.name);
      }
      if (!this.ticks) { this.replaceChildren(h('div', { class: 'wfk-lanes' }, ...this.lanes.map((l) => l.home)), this.line); }
      movable({ host: this, row: '.wfk-row', list: '.wfk-rows', end: (row, list) => this.settle(row, list), step: (row, dx, dy) => this.step(row, dx, dy) });
      this.store.on(() => this.draw()); this.draw();
    }

    /** The items of a lane in their order. An item with no place, or with a lane that is not there, still shows. */
    of(lane) {
      const all = this.store.all().map(([id, v], i) => ({ id, v, at: Number.isFinite(v.at) ? v.at : 1e9 + i })); const names = new Set(this.lanes.map((l) => l.lane));
      return all.filter(({ v }) => this.ticks || (names.has(v.lane) ? v.lane : this.lanes[0].lane) === lane).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    }
    nameOf(id) { return squash(this.rows.get(id)?.querySelector('.wfk-text')?.textContent).slice(0, 80) || 'this item'; }

    row(id) {
      let li = this.rows.get(id); if (li) return li;
      const text = this.body.get(id) ?? h('span', { class: 'wfk-text' }); li = h('li', { class: 'wfk-row', 'data-key': `${this.key}/${id}`, 'data-id': id });
      const grip = this.hasAttribute('fixed') ? null : press('Move', 'grip', null, { class: 'wfk-b wfk-grip' });
      if (this.ticks) { const box = h('input', { type: 'checkbox', on: { change: () => this.past.make({ [id]: { done: box.checked } }) } }); li.append(h('label', { class: 'wfk-tick' }, box, text)); } else li.append(text);
      // Only what a person or the agent added here can go: the rest belongs to the page.
      if (!this.body.has(id) && !this.hasAttribute('fixed')) li.append(press('Remove', 'x', () => { const name = this.nameOf(id); this.past.make({ [id]: null }); this.line.say(`Removed “${name}”.`, 'Undo', () => this.past.undo()); }, { class: 'wfk-b wfk-off' }));
      if (grip) li.append(grip); this.rows.set(id, li); return li;
    }

    draw() {
      if (this.moving) return; const here = new Set(); let done = 0; let all = 0;
      for (const l of this.lanes) {
        const items = this.of(l.lane);
        items.forEach(({ id, v }, i) => {
          here.add(id); const li = this.row(id); if (l.list.children[i] !== li) l.list.insertBefore(li, l.list.children[i] ?? null);
          const text = li.querySelector('.wfk-text'); if (typeof v.text === 'string' && text.textContent !== v.text) text.textContent = v.text;
          if (this.ticks) { li.querySelector('input').checked = Boolean(v.done); li.toggleAttribute('data-done', Boolean(v.done)); all += 1; if (v.done) done += 1; }
          const name = this.nameOf(id); li.querySelector('.wfk-grip')?.setAttribute('aria-label', `Move “${name}”: arrow keys, or drag`); li.querySelector('.wfk-off')?.setAttribute('aria-label', `Remove “${name}”`);
        });
        if (this.ticks) { l.count.textContent = all && done === all ? `All ${all} done` : `${done} of ${all}`; l.meter.setAttribute('aria-valuemax', all); l.meter.setAttribute('aria-valuenow', done); l.bar.style.width = `${all ? (done / all) * 100 : 0}%`; this.toggleAttribute('data-all', all > 0 && done === all); } else l.count.textContent = String(items.length);
      }
      for (const [id, li] of this.rows) if (!here.has(id)) { li.remove(); this.rows.delete(id); if (this.body.has(id)) this.body.set(id, li.querySelector('.wfk-text')); }
    }

    add(l, input) {
      const text = squash(input.value); if (!text) { input.focus(); return; }
      this.past.make({ [newId('i')]: clean({ text, at: between(this.of(l.lane).at(-1)?.at, null), lane: l.lane || null }) }); input.value = ''; input.focus();
    }
    /** Keep the place where a row was put down: only this row changes. */
    settle(row, list) {
      const l = this.lanes.find((x) => x.list === list); const id = row.dataset.id; const items = new Map(this.of(l.lane).map((x) => [x.id, x.at]));
      const near = (e) => (e ? items.get(e.dataset.id) : null); const now = this.store.get(id); const before = this.of(l.lane).map((x) => x.id).join(); const rows = [...list.children].map((x) => x.dataset.id).join();
      if (before !== rows) this.past.make({ [id]: clean({ at: between(near(row.previousElementSibling), near(row.nextElementSibling)), lane: l.lane && l.lane !== now?.lane ? l.lane : null }) });
      this.draw();
    }
    step(row, dx, dy) {
      let i = this.lanes.findIndex((l) => l.list === row.parentElement); let list = this.lanes[i].list;
      if (dx) { i += dx; if (!this.lanes[i]) return; list = this.lanes[i].list; list.append(row); } else if (dy < 0 && row.previousElementSibling) row.previousElementSibling.before(row); else if (dy > 0 && row.nextElementSibling) row.nextElementSibling.after(row); else return;
      this.settle(row, list); this.line.say(`${this.nameOf(row.dataset.id)}: place ${[...list.children].indexOf(row) + 1} of ${list.children.length}${this.ticks ? '' : ` in ${this.lanes[i].name}`}.`, null, null, 2500);
    }
  }
  class Check extends Rows { get ticks() { return true; } }
  class Lanes extends Rows { get ticks() { return false; } }

  // ------------------------------------------------------------ a board

  const CARD = new Set(['note', 'box']); const GRID = 8; const snap = (n) => Math.round(n / GRID) * GRID;
  const TONES = [['', 'Plain'], ['1', 'First colour'], ['2', 'Second colour'], ['3', 'Third colour']];
  class Board extends Part {
    build() {
      const key = this.keyOf('board'); this.key = key; const seeds = [];
      this.querySelectorAll('li').forEach((li, i) => {
        const d = li.dataset; const n = (v) => (v !== undefined && Number.isFinite(Number(v)) ? Number(v) : null); const type = ['note', 'box', 'arrow'].includes(d.type) ? d.type : 'note';
        seeds.push([(d.id || plainKey(li.textContent) || `item-${i + 1}`).replace(/[^\w.-]/g, '-').slice(0, 60), clean({ type, text: squash(li.textContent) || null, x: n(d.x), y: n(d.y), w: n(d.w), h: n(d.h), tone: ['1', '2', '3'].includes(d.tone) ? d.tone : null, from: d.from ?? null, to: d.to ?? null })]);
      });
      const at = placeSeeds(seeds); for (const [id, v] of seeds) if (at[id]) Object.assign(v, at[id]);
      this.store = storeFor(key, seeds); this.past = new History(this.store); this.view = { x: 0, y: 0, k: 1 }; this.sel = new Set(); this.tool = 'select'; this.cards = new Map(); this.lines = new Map(); this.ghost = new Map(); this.touches = new Map();
      this.lineLayer = s('svg', { class: 'wfk-lines' }); this.cardLayer = h('div', { class: 'wfk-cards' }); this.inkLayer = s('svg', { class: 'wfk-lines wfk-inks' }); this.draft = s('path', { class: 'wfk-draft', d: '' }); this.inkLayer.append(this.draft);
      this.wordLayer = s('svg', { class: 'wfk-lines' });
      this.world = h('div', { class: 'wfk-world' }, this.lineLayer, this.wordLayer, this.cardLayer, this.inkLayer);
      this.pane = h('div', { class: 'wfk-pane' }, this.world);
      this.hint = h('p', { class: 'wfk-hint' }, 'Nothing here yet. Double-press the board to write a note.');
      const tool = (id, name, k) => press(`${name} (${k})`, id, () => this.use(id), { 'aria-pressed': 'false', 'data-tool': id });
      this.zoom = h('button', { type: 'button', class: 'wfk-b wfk-zoom', title: 'Show all of the board', on: { click: () => this.fit(true) } });
      const change = !this.hasAttribute('fixed');
      this.bar = h('div', { class: 'wfk-tools', role: 'toolbar', 'aria-label': 'Tools of the board' },
        ...(change ? [tool('select', 'Select and move', 'S'), tool('note', 'Note', 'N'), tool('box', 'Box', 'B'), tool('arrow', 'Arrow', 'A'), tool('pen', 'Pen', 'P'), h('span', { class: 'wfk-gap' }), press('Undo', 'undo', () => this.undo()), press('Redo', 'redo', () => this.redo(), { class: 'wfk-b wfk-wide' }), h('span', { class: 'wfk-gap' })] : []),
        press('Smaller', 'minus', () => this.zoomBy(1 / 1.25), { class: 'wfk-b wfk-wide' }), this.zoom, press('Larger', 'plus', () => this.zoomBy(1.25), { class: 'wfk-b wfk-wide' }));
      this.pick = h('div', { class: 'wfk-pick', role: 'toolbar', 'aria-label': 'The chosen part', hidden: true });
      this.line = sayLine(this.store); this.canEdit = change;
      this.setAttribute('role', 'group'); if (!this.hasAttribute('aria-label')) this.setAttribute('aria-label', this.attr('label', 'Board'));
      this.replaceChildren(this.pane, this.hint, this.pick, this.bar, this.line);
      this.pane.addEventListener('pointerdown', (e) => this.down(e)); this.pane.addEventListener('pointermove', (e) => this.move(e));
      this.pane.addEventListener('pointerup', (e) => this.up(e)); this.pane.addEventListener('pointercancel', (e) => this.cancel(e));
      this.pane.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
      this.addEventListener('keydown', (e) => this.keys(e));
      this.cardLayer.addEventListener('focusin', (e) => { const id = e.target.closest('.wfk-card')?.dataset.id; if (id && !this.act && !this.edits && !this.sel.has(id)) this.choose(id); });
      this.store.on(() => this.draw()); this.use('select'); this.draw(); this.fit();
      let was = 0; new ResizeObserver(() => { const w = this.pane.clientWidth; if (Math.abs(w - was) > 2 && !this.moved) { was = w; this.fit(); } else this.drawPick(); }).observe(this.pane);
      D.fonts?.ready.then(() => { this.draw(); if (!this.moved) this.fit(); });
    }

    // ---- what stands on it
    item(id) { const v = this.store.get(id); const g = this.ghost.get(id); return v && g ? { ...v, ...g } : v; }
    /** An item that holds what its kind needs. Half an item, for example from an old change, does not show. */
    items() { return this.store.all().map(([id]) => [id, this.item(id)]).filter(([, v]) => (CARD.has(v.type) || v.type === 'pen' ? Number.isFinite(v.x) && Number.isFinite(v.y) : v.type === 'arrow' && v.from && v.to)); }
    boxOf(id) { const c = this.cards.get(id); const v = this.item(id); if (c && v) return { x: v.x, y: v.y, w: c.offsetWidth, h: c.offsetHeight }; const l = this.lines.get(id); if (!l) return null; const b = l.g.getBBox(); return { x: b.x + (l.dx ?? 0), y: b.y + (l.dy ?? 0), w: b.width, h: b.height }; }
    textOf(id) { return squash(this.item(id)?.text).slice(0, 60) || 'without text'; }

    draw() {
      const items = this.items(); const here = new Set(items.map(([id]) => id)); this.hint.hidden = items.length > 0;
      for (const [id, v] of items) if (CARD.has(v.type)) this.card(id, v);
      for (const [id, c] of this.cards) if (!here.has(id)) { c.remove(); this.cards.delete(id); }
      for (const [id, v] of items) if (v.type === 'arrow') this.arrow(id, v); else if (v.type === 'pen') this.ink(id, v);
      for (const [id, l] of this.lines) if (!here.has(id)) { l.g.remove(); l.word?.remove(); this.lines.delete(id); }
      for (const id of this.sel) if (!here.has(id)) this.sel.delete(id);
      this.drawSel();
    }
    card(id, v) {
      let c = this.cards.get(id);
      if (!c) { c = h('div', { class: 'wfk-card', tabindex: 0, role: 'group', 'data-id': id, 'data-key': `${this.key}/${id}` }, h('p', { class: 'wfk-text' })); this.cards.set(id, c); this.cardLayer.append(c); }
      const [w, hh] = SIZE[v.type]; c.dataset.type = v.type; c.dataset.tone = v.tone ?? ''; c.style.transform = `translate(${v.x}px,${v.y}px)`; c.style.width = `${Math.max(64, v.w ?? w)}px`; c.style.minHeight = `${Math.max(40, v.h ?? hh)}px`;
      const p = c.firstElementChild; if (this.edits !== id && p.textContent !== (v.text ?? '')) p.textContent = v.text ?? '';
      const label = `${v.type === 'box' ? 'Box' : 'Note'}: ${squash(v.text).slice(0, 60) || 'empty'}`; c.setAttribute('aria-label', label); c.dataset.label = label;
    }
    lineOf(id, v, layer) {
      let l = this.lines.get(id);
      if (!l) { const g = s('g', { tabindex: 0, role: 'img', 'data-id': id, 'data-key': `${this.key}/${id}` }); l = { g, hit: s('path', { class: 'wfk-hit' }), path: s('path', { class: 'wfk-stroke' }) }; g.append(l.hit, l.path); g.addEventListener('focus', () => { if (!this.act && !this.sel.has(id)) this.choose(id); }); layer.insertBefore(g, layer === this.inkLayer ? this.draft : null); this.lines.set(id, l); }
      l.g.dataset.tone = v.tone ?? ''; return l;
    }
    arrow(id, v) {
      const a = this.boxOf(v.from); const b = this.boxOf(v.to); const l = this.lineOf(id, v, this.lineLayer);
      l.head ??= l.g.appendChild(s('path', { class: 'wfk-tip' })); l.word ??= this.wordLayer.appendChild(s('text', { class: 'wfk-word', 'data-of': id }));
      const no = !a || !b || v.from === v.to; l.g.toggleAttribute('hidden', no); l.word.toggleAttribute('hidden', no); if (!a || !b || v.from === v.to) return;
      const ma = { x: a.x + a.w / 2, y: a.y + a.h / 2 }; const mb = { x: b.x + b.w / 2, y: b.y + b.h / 2 }; const len = Math.hypot(mb.x - ma.x, mb.y - ma.y) || 1;
      // Two arrows between the same parts bend away from each other, and one goes round a part in its way.
      const all = this.items(); const pair = all.some(([o, x]) => o !== id && x.type === 'arrow' && x.from === v.to && x.to === v.from); const others = [...this.cards.keys()].filter((o) => o !== v.from && o !== v.to).map((o) => this.boxOf(o)).filter(Boolean);
      const midOf = (bend) => ({ x: (ma.x + mb.x) / 2 - ((mb.y - ma.y) / len) * bend, y: (ma.y + mb.y) / 2 + ((mb.x - ma.x) / len) * bend });
      const bend = [pair ? 68 : 0, -120, 120, -210, 210, -320, 320].find((n) => !meets(ma, midOf(n), mb, others)) ?? (pair ? 68 : 0); const twin = bend !== 0; const mid = midOf(bend);
      const p = edge(a, twin ? mid : mb, 3); const q = edge(b, twin ? mid : ma, 5); const from = twin ? mid : p; const ang = Math.atan2(q.y - from.y, q.x - from.x); const r1 = (n) => round(n, 1);
      const d = twin ? `M${r1(p.x)} ${r1(p.y)}Q${r1(mid.x)} ${r1(mid.y)} ${r1(q.x)} ${r1(q.y)}` : `M${r1(p.x)} ${r1(p.y)}L${r1(q.x)} ${r1(q.y)}`;
      l.path.setAttribute('d', d); l.hit.setAttribute('d', d);
      const wing = (t) => `${r1(q.x - 12 * Math.cos(ang + t))} ${r1(q.y - 12 * Math.sin(ang + t))}`; l.head.setAttribute('d', `M${wing(0.46)}L${r1(q.x)} ${r1(q.y)}L${wing(-0.46)}`);
      const w = { x: twin ? (p.x + 2 * mid.x + q.x) / 4 : (p.x + q.x) / 2, y: twin ? (p.y + 2 * mid.y + q.y) / 4 : (p.y + q.y) / 2 }; l.word.setAttribute('x', r1(w.x)); l.word.setAttribute('y', r1(w.y)); if (l.word.textContent !== (v.text ?? '')) l.word.textContent = v.text ?? '';
      const label = `Arrow from ${this.textOf(v.from)} to ${this.textOf(v.to)}${v.text ? `: ${v.text}` : ''}`; l.g.setAttribute('aria-label', label); l.g.dataset.label = label;
    }
    ink(id, v) {
      const l = this.lineOf(id, v, this.inkLayer); l.dx = v.x; l.dy = v.y; l.g.setAttribute('transform', `translate(${v.x} ${v.y})`);
      if (l.points !== v.points) { l.points = v.points; const d = inkPath(toPoints(v.points)); l.path.setAttribute('d', d); l.hit.setAttribute('d', d); }
      l.g.setAttribute('aria-label', 'Drawn line'); l.g.dataset.label = 'Drawn line';
    }

    // ---- what is chosen
    choose(id, more = false) { if (!more) this.sel.clear(); if (id) { if (more && this.sel.has(id)) this.sel.delete(id); else this.sel.add(id); } this.drawSel(); }
    drawSel() { for (const [id, c] of this.cards) c.toggleAttribute('data-on', this.sel.has(id) || this.link === id); for (const [id, l] of this.lines) l.g.toggleAttribute('data-on', this.sel.has(id)); this.drawPick(); }
    /** The small bar over the chosen part: colour, words, an arrow from here, remove. */
    drawPick() {
      const ids = [...this.sel]; const show = this.canEdit && ids.length > 0 && !this.edits && !(this.act?.far) && this.tool === 'select'; this.pick.hidden = !show; if (!show) { this.pickOf = ''; return; }
      const v = this.item(ids[0]); const alike = `${ids.join()}|${v.type}|${v.tone ?? ''}`;
      if (this.pickOf !== alike) {
        this.pickOf = alike; const kids = TONES.map(([t, name]) => h('button', { type: 'button', class: 'wfk-b wfk-tone', 'data-tone': t, 'aria-label': name, 'aria-pressed': String((v.tone ?? '') === t), on: { click: () => this.past.make(Object.fromEntries(ids.map((id) => [id, { tone: t }]))) } }, h('i')));
        if (ids.length === 1 && CARD.has(v.type)) kids.push(press('Write', 'edit', () => this.write(ids[0])), press('Arrow from here', 'arrow', () => { this.use('arrow'); this.link = ids[0]; this.drawSel(); this.line.say('Press the part where the arrow ends.', null, null, 4000); }));
        if (ids.length === 1 && v.type === 'arrow') { const save = (e) => { const text = squash(e.target.value); if (text !== (this.store.get(ids[0])?.text ?? '')) this.past.make({ [ids[0]]: { text } }); }; kids.push(h('input', { type: 'text', class: 'wfk-name', maxlength: 60, placeholder: 'Words', 'aria-label': 'Words on the arrow', value: v.text ?? '', on: { change: save, keydown: (e) => { if (e.key === 'Enter') { save(e); e.target.blur(); } } } })); }
        kids.push(press('Remove', 'bin', () => this.drop())); this.pick.replaceChildren(...kids);
      }
      const boxes = ids.map((id) => this.boxOf(id)).filter(Boolean); if (!boxes.length) { this.pick.hidden = true; return; }
      const { x, y, k } = this.view; const left = Math.min(...boxes.map((b) => b.x)) * k + x; const right = Math.max(...boxes.map((b) => b.x + b.w)) * k + x; const top = Math.min(...boxes.map((b) => b.y)) * k + y; const foot = Math.max(...boxes.map((b) => b.y + b.h)) * k + y;
      const W = this.pane.clientWidth; const w = this.pick.offsetWidth; const hh = this.pick.offsetHeight; const under = top - hh - 12 < 6;
      this.pick.style.left = `${Math.max(6, Math.min(W - w - 6, (left + right) / 2 - w / 2))}px`; this.pick.style.top = `${Math.max(6, Math.min(this.pane.clientHeight - hh - 70, under ? foot + 12 : top - hh - 12))}px`;
    }
    drop() { const ids = [...this.sel]; if (!ids.length) return; const gone = Object.fromEntries(ids.map((id) => [id, null])); for (const [id, v] of this.items()) if (v.type === 'arrow' && (ids.includes(v.from) || ids.includes(v.to))) gone[id] = null; this.past.make(gone); this.sel.clear(); this.drawSel(); this.line.say(ids.length === 1 ? 'Removed.' : `Removed ${ids.length} parts.`, 'Undo', () => this.undo()); }
    turned(n, word) { if (n < 0) this.line.say(`Nothing to ${word}.`, null, null, 1800); else if (n > 0) this.line.say('What someone changed since then stays.', null, null, 4000); }
    undo() { this.turned(this.past.undo(), 'undo'); }
    redo() { this.turned(this.past.redo(), 'redo'); }
    use(tool) { this.tool = tool; this.link = null; this.dataset.tool = tool; for (const b of this.bar.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === tool)); if (tool !== 'select') this.sel.clear(); this.drawSel(); }

    // ---- words
    write(id) {
      const c = this.cards.get(id); if (!c || !this.canEdit) return; const p = c.firstElementChild; this.edits = id; this.choose(id); const was = this.store.get(id)?.text ?? '';
      p.setAttribute('contenteditable', 'plaintext-only'); if (p.contentEditable !== 'plaintext-only') p.setAttribute('contenteditable', 'true'); p.setAttribute('role', 'textbox'); p.setAttribute('aria-label', 'Words'); p.focus(); const r = D.createRange(); r.selectNodeContents(p); const g = getSelection(); g.removeAllRanges(); g.addRange(r);
      let dropped = false;
      const end = () => {
        p.removeEventListener('blur', end); p.removeEventListener('keydown', key); for (const a of ['contenteditable', 'role', 'aria-label']) p.removeAttribute(a); this.edits = null; g.removeAllRanges(); const text = dropped ? was : p.innerText.replace(/\u00a0/g, ' ').trim().slice(0, 4000);
        if (this.fresh === id && !text) { this.past.undo(); this.past.next = []; } else if (text !== was) this.past.make({ [id]: { text } }); this.fresh = null; this.draw();
      };
      const key = (e) => { e.stopPropagation(); if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); dropped = e.key === 'Escape'; p.blur(); c.focus(); } };
      p.addEventListener('blur', end); p.addEventListener('keydown', key); this.drawPick();
    }
    put(type, x, y) { const id = newId(type); const [w, hh] = SIZE[type]; this.past.make({ [id]: { type, x: snap(x - w / 2), y: snap(y - hh / 2), ...(type === 'note' ? { tone: '1' } : {}) } }); this.use('select'); this.fresh = id; this.write(id); }

    // ---- fingers, mouse, wheel
    at(e) { const r = this.pane.getBoundingClientRect(); return { x: (e.clientX - r.left - this.view.x) / this.view.k, y: (e.clientY - r.top - this.view.y) / this.view.k }; }
    idAt(e) { const el = D.elementFromPoint(e.clientX, e.clientY)?.closest?.('.wfk-card,g[data-id]'); return el && this.contains(el) ? el.dataset.id : null; }
    down(e) {
      if (e.button > 1 || pointing()) return; if (this.edits && e.target.closest('[contenteditable]')) return; if (this.edits) D.activeElement?.blur();
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.touches.size === 2) { this.ghost.clear(); this.draft.setAttribute('d', ''); const [a, b] = [...this.touches.values()]; const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; this.act = { do: 'pinch', view: { ...this.view }, m, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; this.draw(); return; }
      if (this.touches.size > 2) return;
      const p = this.at(e); const el = e.target.closest?.('.wfk-card,g[data-id]'); const id = el?.dataset.id ?? null; const base = { p, id, sx: e.clientX, sy: e.clientY, touch: e.pointerType === 'touch', far: false }; this.pane.setPointerCapture(e.pointerId);
      if (e.button === 1 || !this.canEdit) { this.act = { ...base, do: 'pan', view: { ...this.view } }; e.preventDefault(); return; }
      if (this.tool === 'pen') { this.act = { ...base, do: 'pen', pts: [[p.x, p.y]] }; return; }
      if (this.tool === 'arrow') { this.act = { ...base, do: 'arrow', from: this.link ?? (this.cards.has(id) ? id : null) }; return; }
      if (this.tool !== 'select') { this.act = { ...base, do: 'put' }; return; }
      if (id && this.cards.has(id) && this.sel.has(id) && !e.shiftKey) { const b = this.boxOf(id); const z = 18 / Math.min(1, this.view.k); if (p.x > b.x + b.w - z && p.y > b.y + b.h - z && p.x <= b.x + b.w + 4 && p.y <= b.y + b.h + 4) { this.act = { ...base, do: 'size', b }; return; } }
      if (id) { const was = this.sel.has(id); if (e.shiftKey) { this.choose(id, true); this.act = { ...base, do: 'none' }; return; } if (!was) this.choose(id); el.focus?.({ preventScroll: true }); this.act = { ...base, do: 'move', was, start: new Map([...this.sel].map((x) => [x, this.item(x)]).filter(([, v]) => v && v.type !== 'arrow').map(([x, v]) => [x, { x: v.x, y: v.y }])) }; return; }
      this.act = { ...base, do: 'pan', view: { ...this.view } };
    }
    move(e) {
      const t = this.touches.get(e.pointerId); if (!t || !this.act) return; t.x = e.clientX; t.y = e.clientY; const a = this.act;
      if (a.do === 'pinch') { const [u, v] = [...this.touches.values()]; if (!v) return; const r = this.pane.getBoundingClientRect(); const m = { x: (u.x + v.x) / 2, y: (u.y + v.y) / 2 }; const k = Math.max(0.2, Math.min(3, a.view.k * (Math.hypot(u.x - v.x, u.y - v.y) / a.d))); const wx = (a.m.x - r.left - a.view.x) / a.view.k; const wy = (a.m.y - r.top - a.view.y) / a.view.k; this.look({ k, x: m.x - r.left - wx * k, y: m.y - r.top - wy * k }); return; }
      if (!a.far && Math.hypot(e.clientX - a.sx, e.clientY - a.sy) < (a.touch ? 8 : 4)) return; if (!a.far) { a.far = true; this.drawPick(); }
      const p = this.at(e); const dx = p.x - a.p.x; const dy = p.y - a.p.y;
      if (a.do === 'pan') this.look({ ...this.view, x: a.view.x + e.clientX - a.sx, y: a.view.y + e.clientY - a.sy });
      else if (a.do === 'move') { for (const [id, v] of a.start) this.ghost.set(id, { x: snap(v.x + dx), y: snap(v.y + dy) }); this.draw(); }
      else if (a.do === 'size') { this.ghost.set(a.id, { w: Math.max(96, snap(a.b.w + dx)), h: Math.max(48, snap(a.b.h + dy)) }); this.draw(); }
      else if (a.do === 'pen') { for (const c of e.getCoalescedEvents?.() ?? [e]) { const q = this.at(c); a.pts.push([q.x, q.y]); } if (a.pts.length > 3000) a.pts = thin(a.pts, 0.8); this.draft.setAttribute('d', inkPath(a.pts.map(([x, y]) => [round(x, 1), round(y, 1)]))); }
      else if (a.do === 'arrow' && a.from) { const b = this.boxOf(a.from); if (b) { const q = edge(b, p, 3); this.draft.setAttribute('d', `M${q.x} ${q.y}L${p.x} ${p.y}`); } }
    }
    up(e) {
      const a = this.act; this.touches.delete(e.pointerId); if (!a) return;
      if (a.do === 'pinch') { if (!this.touches.size) this.act = null; return; }
      this.act = null; this.draft.setAttribute('d', ''); const p = this.at(e);
      if (a.do === 'move' || a.do === 'size') { const change = Object.fromEntries(this.ghost); this.ghost.clear(); if (a.far) { this.past.make(change); this.draw(); } else if (this.twice(e, a.id) || (a.was && a.touch)) { if (this.cards.has(a.id)) this.write(a.id); } else this.drawPick(); }
      else if (a.do === 'pan') { if (!a.far) { this.choose(null); if (this.canEdit && this.twice(e, '')) this.put('note', p.x, p.y); } else this.drawPick(); }
      else if (a.do === 'put') this.put(this.tool, p.x, p.y);
      else if (a.do === 'pen') { const pts = thin(a.pts, 1.1 / this.view.k); const x = Math.round(Math.min(...pts.map((q) => q[0]))); const y = Math.round(Math.min(...pts.map((q) => q[1]))); this.past.make({ [newId('pen')]: { type: 'pen', x, y, points: fromPoints(pts.slice(0, 2400).map(([u, v]) => [u - x, v - y])) } }); }
      else if (a.do === 'arrow') {
        const to = this.idAt(e); const end = this.cards.has(to) ? to : null;
        if (a.from && end && end !== a.from) { const id = newId('arrow'); this.past.make({ [id]: { type: 'arrow', from: a.from, to: end } }); this.use('select'); this.choose(id); }
        // Two presses make an arrow too: first where it starts, then where it ends.
        else if (end) { this.link = end; this.drawSel(); this.line.say('Now press the part where the arrow ends.', null, null, 4000); } else { this.link = null; this.drawSel(); this.line.say('An arrow goes from one note or box to another.', null, null, 3000); }
      }
    }
    cancel(e) { this.touches.delete(e.pointerId); if (this.act?.do !== 'pinch' || !this.touches.size) this.act = null; this.ghost.clear(); this.draft.setAttribute('d', ''); this.draw(); }
    twice(e, id) { const l = this.last; this.last = { id, t: e.timeStamp, x: e.clientX, y: e.clientY }; const hit = l && l.id === id && e.timeStamp - l.t < 420 && Math.hypot(l.x - e.clientX, l.y - e.clientY) < 24; if (hit) this.last = null; return hit; }
    /** The wheel zooms with Ctrl. Without it a board in a page lets the page scroll, and one that fills the window moves. */
    wheel(e) { if (e.ctrlKey || e.metaKey) { e.preventDefault(); const r = this.pane.getBoundingClientRect(); this.zoomBy(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0022)), e.clientX - r.left, e.clientY - r.top); } else if (this.hasAttribute('fill')) { e.preventDefault(); const n = e.deltaMode ? 24 : 1; this.moved = true; this.look({ ...this.view, x: this.view.x - (e.shiftKey ? e.deltaY : e.deltaX) * n, y: this.view.y - (e.shiftKey ? 0 : e.deltaY) * n }); } }

    // ---- the view
    look(v, own = true) { if (own) this.moved = true; this.view = v; this.world.style.transform = `translate(${round(v.x, 1)}px,${round(v.y, 1)}px) scale(${round(v.k, 4)})`; this.pane.style.setProperty('--k', String(round(v.k, 3))); this.pane.style.backgroundPosition = `${v.x}px ${v.y}px`; const t = `${Math.round(v.k * 100)}%`; if (this.zoom.textContent !== t) { this.zoom.textContent = t; this.zoom.setAttribute('aria-label', `${t}. Show all of the board`); } this.drawPick(); }
    zoomBy(f, px = this.pane.clientWidth / 2, py = this.pane.clientHeight / 2) { const { x, y, k } = this.view; const n = Math.max(0.2, Math.min(3, k * f)); this.look({ k: n, x: px - ((px - x) / k) * n, y: py - ((py - y) / k) * n }); }
    /** Show everything. On a small screen the first view stays large enough to read. */
    fit(all = false) {
      const boxes = this.items().map(([id]) => this.boxOf(id)).filter((b) => b && b.w); const W = this.pane.clientWidth; const H = this.pane.clientHeight; if (!W || !H) return; if (!boxes.length) { this.look({ x: W / 2, y: H / 2, k: 1 }, false); return; }
      const x = Math.min(...boxes.map((b) => b.x)); const y = Math.min(...boxes.map((b) => b.y)); const w = Math.max(...boxes.map((b) => b.x + b.w)) - x; const hh = Math.max(...boxes.map((b) => b.y + b.h)) - y; const pad = W < 640 ? 18 : 44; const low = 76;
      let k = Math.min(1, (W - 2 * pad) / w, (H - pad - low) / hh); const cut = !all && k < 0.5; if (cut) k = Math.min(1, Math.max(k, 0.62)); k = Math.max(0.2, k); if (all) this.moved = false;
      this.look({ k, x: w * k > W - 2 * pad + 1 ? pad - x * k : (W - w * k) / 2 - x * k, y: hh * k > H - pad - low + 1 ? pad - y * k : (H - low + pad - hh * k) / 2 - y * k }, false);
    }

    keys(e) {
      if (e.target.closest('input,[contenteditable]')) return; const mod = e.ctrlKey || e.metaKey; const k = e.key.toLowerCase(); const did = () => { e.preventDefault(); e.stopPropagation(); };
      if (mod && k === 'z' && this.canEdit) { did(); if (e.shiftKey) this.redo(); else this.undo(); return; } if (mod && k === 'y' && this.canEdit) { did(); this.redo(); return; }
      if (mod || e.altKey) return; const id = [...this.sel].at(-1); const onPart = e.target.closest('.wfk-card,g[data-id]');
      if (k === 'escape' && (this.sel.size || this.tool !== 'select' || this.link)) { did(); this.use('select'); this.choose(null); return; }
      if (k === '+' || k === '=') { did(); this.zoomBy(1.25); return; } if (k === '-') { did(); this.zoomBy(1 / 1.25); return; } if (k === '0') { did(); this.fit(true); return; }
      if (!this.canEdit) return;
      if (onPart && k === 'enter') { did(); const to = onPart.dataset.id; if (this.tool === 'arrow' && this.cards.has(to)) { if (this.link && this.link !== to) { this.past.make({ [newId('arrow')]: { type: 'arrow', from: this.link, to } }); this.use('select'); } else { this.link = to; this.drawSel(); } } else if (this.cards.has(to)) this.write(to); return; }
      if (id && (k === 'delete' || k === 'backspace')) { did(); this.drop(); return; }
      const d = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
      if (d && id && onPart) { did(); const n = e.shiftKey ? 40 : 8; this.past.make(Object.fromEntries([...this.sel].map((x) => [x, this.store.get(x)]).filter(([, v]) => v && v.type !== 'arrow').map(([x, v]) => [x, { x: v.x + d[0] * n, y: v.y + d[1] * n }]))); return; }
      if (k === 'n' || k === 'b') { did(); const r = { x: (this.pane.clientWidth / 2 - this.view.x) / this.view.k, y: (this.pane.clientHeight / 2 - this.view.y) / this.view.k }; this.put(k === 'n' ? 'note' : 'box', r.x, r.y); return; }
      if (k === 'a') { did(); const from = this.cards.has(id) ? id : null; this.use('arrow'); this.link = from; this.drawSel(); this.line.say(from ? 'Go to the part where the arrow ends and press Enter.' : 'Press the part where the arrow starts.', null, null, 4000); return; }
      if (k === 'p') { did(); this.use('pen'); } else if (k === 's') { did(); this.use('select'); }
    }
  }

  // ------------------------------------------------------------ a sheet

  const TYPES = new Set(['text', 'number', 'money', 'percent', 'date', 'check', 'choice']);
  const TOTAL = { sum: 'Sum', average: 'Average', min: 'Lowest', max: 'Highest', count: 'Count' };
  const SAYS = { '#CYCLE': 'This formula needs its own result.', '#DIV/0': 'This formula divides by zero.', '#REF': 'This formula points at a cell that is not there.', '#NAME': 'This formula uses a word that the sheet does not know.', '#VALUE': 'This formula needs a number and found text.', '#NUM': 'The result is no number.', '#ERR': 'This formula cannot be read.' };
  class Sheet extends Part {
    build() {
      const key = this.keyOf('sheet'); this.key = key; const table = this.querySelector('table'); const heads = [...(table?.tHead?.rows[0]?.cells ?? [])];
      const bodies = [...(table?.tBodies ?? [])].flatMap((b) => [...b.rows]); const wide = Math.min(MAX_COLS, heads.length || Math.max(Number(this.attr('cols')) || 0, ...bodies.map((r) => r.cells.length), 0) || 5);
      const fields = new Set();
      this.cols = Array.from({ length: wide }, (_, c) => { const d = heads[c]?.dataset ?? {}; let id = /^[A-Za-z][\w-]{0,30}$/.test(d.id ?? '') && !['at', 'gone'].includes(d.id) ? d.id : letter(c); if (fields.has(id)) id = letter(c); fields.add(id); return { id, name: squash(heads[c]?.textContent), type: TYPES.has(d.type) ? d.type : '', unit: d.unit ?? '', total: Object.hasOwn(TOTAL, d.total ?? '') ? d.total : '', digits: /^\d$/.test(d.digits ?? '') ? Number(d.digits) : null, options: (d.options ?? '').split(',').map(squash).filter(Boolean) }; });
      const count = Math.min(MAX_ROWS, bodies.length || Number(this.attr('rows')) || 8); const ids = new Set();
      const seeds = Array.from({ length: count }, (_, r) => { const row = bodies[r]; let id = (row?.dataset.id || `r${r + 1}`).replace(/[^\w.-]/g, '-').slice(0, 60); if (ids.has(id)) id = `r${r + 1}-x`; ids.add(id); return [id, { at: (r + 1) * 1000, ...Object.fromEntries(this.cols.map((c, i) => { const td = row?.cells[i]; return [c.id, td ? td.dataset.f ?? td.dataset.value ?? squash(td.textContent) : '']; }).filter(([, v]) => v !== '')) }]; });
      this.fixed = this.hasAttribute('fixed'); this.store = storeFor(key, seeds); this.past = new History(this.store); this.at = { r: 0, c: 0 }; this.to = { r: 0, c: 0 }; this.title = squash(this.attr('label') || table?.caption?.textContent);
      this.line = sayLine(this.store); this.where = h('span', { class: 'wfk-where' }); this.sum = h('span', { class: 'wfk-sum', 'aria-live': 'polite' });
      this.field = h('input', { type: 'text', class: 'wfk-field', 'aria-label': 'What stands in the cell', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', enterkeyhint: 'done', readonly: this.fixed, on: { focus: () => { this.typing = { ...this.at }; }, keydown: (e) => { if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); this.fromField(); this.go(e.key === 'Tab' ? 0 : 1, e.key === 'Tab' ? 1 : 0); this.focusCell(); } else if (e.key === 'Escape') { e.preventDefault(); this.typing = null; this.drawAt(); this.focusCell(); } e.stopPropagation(); }, blur: () => this.fromField() } });
      const b = this.fixed ? [] : [press('Undo', 'undo', () => this.turned(this.past.undo(), 'undo')), press('Redo', 'redo', () => this.turned(this.past.redo(), 'redo'), { class: 'wfk-b wfk-wide' })];
      this.head = h('tr', {}, h('th', { class: 'wfk-no', scope: 'col', 'aria-label': 'Row' }), ...this.cols.map((c, i) => h('th', { scope: 'col', 'data-kind': c.type || null }, h('span', { class: 'wfk-letter', 'aria-hidden': c.name ? 'true' : null }, letter(i)), c.name || null)));
      this.body = h('tbody'); this.foot = this.cols.some((c) => c.total) ? h('tfoot', {}, h('tr', {}, h('th', { class: 'wfk-no' }), ...this.cols.map((c, i) => h('td', { 'data-kind': c.type || null, 'data-key': c.total ? `${key}/total.${c.id}` : null, 'data-label': c.total ? `${TOTAL[c.total]} of ${c.name || letter(i)}` : null }, ...(c.total ? [h('small', {}, TOTAL[c.total]), h('span')] : []))))) : null;
      this.grid = h('table', { class: 'wfk-grid', role: 'grid', 'aria-label': this.title || 'Sheet', 'aria-multiselectable': 'true' }, h('thead', {}, this.head), this.body, ...(this.foot ? [this.foot] : []));
      const more = this.fixed ? null : h('button', { type: 'button', class: 'wfk-more', on: { click: () => { this.addRows(1); this.line.say('Added a row.', 'Undo', () => this.past.undo(), 4000); } } }, icon('plus'), 'Add a row');
      this.replaceChildren(...(this.title ? [h('div', { class: 'wfk-head' }, h('strong', {}, this.title))] : []), h('div', { class: 'wfk-frame' }, h('div', { class: 'wfk-cellbar' }, this.where, this.field, this.sum, ...b), h('div', { class: 'wfk-scroll' }, this.grid, more)), this.line);
      this.grid.addEventListener('keydown', (e) => this.keys(e)); this.grid.addEventListener('pointerdown', (e) => this.down(e)); this.grid.addEventListener('dblclick', (e) => { const x = this.cellAt(e); if (x && this.cols[x.c].type !== 'check') this.edit(); });
      this.grid.addEventListener('copy', (e) => this.copy(e)); this.grid.addEventListener('cut', (e) => { if (this.copy(e)) this.clear(); }); this.grid.addEventListener('paste', (e) => this.paste(e));
      this.store.on(() => this.draw()); this.draw();
    }
    turned(n, word) { if (n < 0) this.line.say(`Nothing to ${word}.`, null, null, 1800); else if (n > 0) this.line.say('What someone changed since then stays.', null, null, 4000); }

    // ---- rows and cells
    raw(r, c) { return String(this.rows[r]?.v[this.cols[c].id] ?? ''); }
    draw() {
      this.rows = this.store.all().map(([id, v], i) => ({ id, v, at: Number.isFinite(v.at) ? v.at : 1e9 + i })).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)).slice(0, MAX_ROWS);
      const ids = this.rows.map((x) => x.id).join('|');
      if (ids !== this.drawn) {
        const had = this.grid.contains(D.activeElement) && !this.cell; this.drawn = ids;
        this.body.replaceChildren(...this.rows.map((row, r) => h('tr', {}, h('th', { class: 'wfk-no', scope: 'row' }, String(r + 1)), ...this.cols.map((c, i) => h('td', { role: 'gridcell', tabindex: -1, 'data-kind': c.type || null, 'data-key': `${this.key}/${row.id}.${c.id}`, 'data-label': `${c.name || `Column ${letter(i)}`}, row ${r + 1} (${letter(i)}${r + 1})` })))));
        if (had) this.focusCell();
      }
      this.value = calc({ rows: this.rows.length, types: this.cols.map((c) => c.type), raw: (r, c) => this.raw(r, c) });
      this.rows.forEach((_, r) => { const tr = this.body.rows[r]; this.cols.forEach((c, i) => { const td = tr.cells[i + 1]; if (this.cell === td) return; const x = this.value(r, i); this.fillCell(td, x, c); }); });
      if (this.foot) this.cols.forEach((c, i) => { if (!c.total) return; const x = total(c.total, this.rows.map((_, r) => this.value(r, i))); this.foot.rows[0].cells[i + 1].lastElementChild.textContent = c.type === 'check' ? `${x.v ?? 0} of ${this.rows.length}` : shown(x, c.total === 'count' ? {} : c, lang()); });
      this.drawAt();
    }
    fillCell(td, x, c) {
      const text = shown(x, c, lang()); td.toggleAttribute('data-err', Boolean(x.err)); td.toggleAttribute('data-bad', Boolean(x.bad)); td.toggleAttribute('data-num', typeof x.v === 'number' && c.type !== 'date'); if (x.err || x.bad) td.setAttribute('aria-invalid', 'true'); else td.removeAttribute('aria-invalid');
      if (c.type === 'check') { if (td.dataset.check !== String(Boolean(x.v))) { td.dataset.check = String(Boolean(x.v)); td.replaceChildren(h('i', { class: 'wfk-box' }, icon('check')), h('span', { class: 'wfk-hid' }, x.v ? 'yes' : 'no')); } return; }
      if (td.textContent !== text || td.querySelector('input,select')) td.textContent = text;
    }
    drawAt() {
      this.at.r = Math.min(this.at.r, Math.max(0, this.rows.length - 1)); this.to.r = Math.min(this.to.r, Math.max(0, this.rows.length - 1)); const { r1, r2, c1, c2 } = this.range();
      this.rows.forEach((_, r) => { for (let c = 0; c < this.cols.length; c += 1) { const td = this.body.rows[r].cells[c + 1]; const on = r === this.at.r && c === this.at.c; td.tabIndex = on ? 0 : -1; td.toggleAttribute('data-on', on); const inside = r >= r1 && r <= r2 && c >= c1 && c <= c2; td.toggleAttribute('data-in', inside && (r1 !== r2 || c1 !== c2)); td.setAttribute('aria-selected', String(inside)); } this.body.rows[r].cells[0].toggleAttribute('data-on', r === this.at.r); });
      [...this.head.cells].forEach((th, i) => th.toggleAttribute('data-on', i === this.at.c + 1));
      this.where.textContent = `${letter(this.at.c)}${this.at.r + 1}`; if (!this.typing) this.field.value = this.raw(this.at.r, this.at.c);
      const here = this.value(this.at.r, this.at.c); let text = here.err ? SAYS[here.err] ?? '' : here.bad ? `This column holds a ${this.cols[this.at.c].type === 'date' ? 'date such as 2026-03-09' : 'number'}.` : '';
      if (r1 !== r2 || c1 !== c2) { const cells = []; for (let r = r1; r <= r2; r += 1) for (let c = c1; c <= c2; c += 1) if (this.cols[c].type !== 'date') cells.push(this.value(r, c)); const n = cells.filter((x) => typeof x.v === 'number'); const col = c1 === c2 ? this.cols[c1] : {}; text = n.length > 1 ? `Sum ${shown(total('sum', n), col, lang())}, average ${shown({ v: round(total('average', n).v, 4) }, col, lang())}` : ''; }
      if (this.sum.textContent !== text) this.sum.textContent = text;
    }
    range() { const { at: a, to: b } = this; return { r1: Math.min(a.r, b.r), r2: Math.max(a.r, b.r), c1: Math.min(a.c, b.c), c2: Math.max(a.c, b.c) }; }
    td() { return this.body.rows[this.at.r]?.cells[this.at.c + 1]; }
    focusCell() { this.td()?.focus({ preventScroll: true }); this.td()?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    cellAt(e) { const td = e.target.closest?.('tbody td'); return td ? { r: td.parentElement.rowIndex - 1, c: td.cellIndex - 1 } : null; }
    select(r, c, more = false) { this.to = { r: Math.max(0, Math.min(this.rows.length - 1, r)), c: Math.max(0, Math.min(this.cols.length - 1, c)) }; if (!more) this.at = { ...this.to }; this.drawAt(); }
    go(dr, dc) { let { r, c } = this.at; r += dr; c += dc; if (dc > 0 && c >= this.cols.length && r < this.rows.length - 1) { c = 0; r += 1; } if (dc < 0 && c < 0 && r > 0) { c = this.cols.length - 1; r -= 1; } this.select(r, c); }

    // ---- changes
    /** Write cells in one step: `[[r, c, text]]`. A row that is not there yet is made. */
    write(cells, { rows: extra = 0 } = {}) {
      if (this.fixed) return; const change = {}; const made = new Map(); let at = this.rows.at(-1)?.at ?? 0;
      const idOf = (r) => { if (this.rows[r]) return this.rows[r].id; for (let i = this.rows.length; i <= r; i += 1) if (!made.has(i)) { made.set(i, newId('r')); at = between(at, null); change[made.get(i)] = { at }; } return made.get(r); };
      for (let i = 0; i < extra; i += 1) idOf(this.rows.length + i);
      for (const [r, c, text] of cells) { if (r >= MAX_ROWS) continue; const id = idOf(r); const t = String(text).slice(0, 2000); if (this.rows[r] && this.raw(r, c) === t) continue; (change[id] ??= {})[this.cols[c].id] = t; }
      this.past.make(change);
    }
    addRows(n) { if (this.rows.length + n > MAX_ROWS) { this.line.say(`A sheet has at most ${MAX_ROWS} rows.`); return; } this.write([], { rows: n }); this.select(this.rows.length - 1, 0); this.focusCell(); }
    clear() { const { r1, r2, c1, c2 } = this.range(); const cells = []; for (let r = r1; r <= r2; r += 1) for (let c = c1; c <= c2; c += 1) cells.push([r, c, '']); this.write(cells); }
    flip() { const { r1, r2, c1, c2 } = this.range(); const on = !this.value(this.at.r, this.at.c).v; const cells = []; for (let r = r1; r <= r2; r += 1) for (let c = c1; c <= c2; c += 1) if (this.cols[c].type === 'check') cells.push([r, c, on ? 'yes' : '']); this.write(cells); }
    fromField() { const t = this.typing; this.typing = null; if (t && !this.fixed && this.field.value !== this.raw(t.r, t.c)) this.write([[t.r, t.c, this.field.value.trim()]]); else this.drawAt(); }

    /** Edit in the cell itself. `first` is the letter that started it, and takes the place of the old text. */
    edit(first = null) {
      const td = this.td(); const c = this.cols[this.at.c]; if (!td || this.fixed || this.cell) return; const at = { ...this.at }; const was = this.raw(at.r, at.c); let done = false; const choice = c.type === 'choice' && c.options.length > 0;
      const input = choice ? h('select', { 'aria-label': td.dataset.label }, ...['', ...new Set([...c.options, ...(was ? [was] : [])])].map((o) => h('option', { value: o, selected: o === was }, o || '–'))) : h('input', { type: 'text', 'aria-label': td.dataset.label, autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', enterkeyhint: 'next' });
      const end = (keep, dr = 0, dc = 0, back = true) => { if (done) return; done = true; this.cell = null; const text = input.value.trim(); if (keep && text !== was) this.write([[at.r, at.c, text]]); this.draw(); if (back) { if (dr || dc) this.go(dr, dc); this.focusCell(); } };
      input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); if (at.r === this.rows.length - 1 && !e.shiftKey) { end(true); return; } end(true, e.shiftKey ? -1 : 1); } else if (e.key === 'Tab') { e.preventDefault(); end(true, 0, e.shiftKey ? -1 : 1); } else if (e.key === 'Escape') { e.preventDefault(); end(false); } });
      input.addEventListener('blur', () => end(true, 0, 0, false)); if (choice) input.addEventListener('change', () => end(true)); else input.addEventListener('input', () => { this.field.value = input.value; });
      this.cell = td; td.replaceChildren(input); if (!choice) input.value = first ?? was; input.focus(); if (!choice && first === null) input.select(); if (choice) { try { input.showPicker(); } catch { /* the list opens with the next press */ } }
    }
    down(e) {
      if (e.button || pointing() || e.target.closest('input,select')) return; const x = this.cellAt(e); if (!x) return; const again = x.r === this.at.r && x.c === this.at.c && this.td() === D.activeElement;
      if (e.pointerType === 'mouse') {
        e.preventDefault(); this.select(x.r, x.c, e.shiftKey); if (!e.shiftKey) this.focusCell(); const kind = this.cols[x.c].type; if (!e.shiftKey && kind === 'check') { this.flip(); return; } if (again && kind === 'choice' && !e.shiftKey) { this.edit(); return; }
        const over = (ev) => { const y = this.cellAt({ target: D.elementFromPoint(ev.clientX, ev.clientY) ?? this }); if (y && (y.r !== this.to.r || y.c !== this.to.c)) this.select(y.r, y.c, true); }; const stop = () => { removeEventListener('pointermove', over); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop); }; addEventListener('pointermove', over); addEventListener('pointerup', stop); addEventListener('pointercancel', stop); return;
      }
      // A finger scrolls the sheet. It chooses a cell only when it comes up where it went down.
      const up = (ev) => { off(); if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 8) return; this.select(x.r, x.c); this.focusCell(); if (this.cols[x.c].type === 'check') this.flip(); else if (again) this.edit(); }; const off = () => { removeEventListener('pointerup', up); removeEventListener('pointercancel', off); }; addEventListener('pointerup', up); addEventListener('pointercancel', off);
    }
    keys(e) {
      if (e.target.closest('input,select')) return; const mod = e.ctrlKey || e.metaKey; const did = () => { e.preventDefault(); e.stopPropagation(); }; const k = e.key; const from = e.shiftKey ? this.to : this.at; const type = this.cols[this.at.c].type;
      const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k];
      if (d) { did(); if (mod) this.select(d[0] ? (d[0] < 0 ? 0 : this.rows.length - 1) : from.r, d[1] ? (d[1] < 0 ? 0 : this.cols.length - 1) : from.c, e.shiftKey); else this.select(from.r + d[0], from.c + d[1], e.shiftKey); if (!e.shiftKey) this.focusCell(); return; }
      if (k === 'Home') { did(); this.select(mod ? 0 : from.r, 0, e.shiftKey); this.focusCell(); return; } if (k === 'End') { did(); this.select(mod ? this.rows.length - 1 : from.r, this.cols.length - 1, e.shiftKey); this.focusCell(); return; }
      if (k === 'PageDown' || k === 'PageUp') { did(); this.select(from.r + (k === 'PageDown' ? 10 : -10), from.c, e.shiftKey); this.focusCell(); return; }
      if (k === 'Tab') { const last = e.shiftKey ? this.at.r === 0 && this.at.c === 0 : this.at.r === this.rows.length - 1 && this.at.c === this.cols.length - 1; if (last) return; did(); this.go(0, e.shiftKey ? -1 : 1); this.focusCell(); return; }
      if (mod && k.toLowerCase() === 'a') { did(); this.at = { r: 0, c: 0 }; this.select(this.rows.length - 1, this.cols.length - 1, true); return; }
      if (k === 'Escape' && (this.at.r !== this.to.r || this.at.c !== this.to.c)) { did(); this.select(this.at.r, this.at.c); return; }
      if (this.fixed) return;
      if (mod && k.toLowerCase() === 'z') { did(); this.turned(e.shiftKey ? this.past.redo() : this.past.undo(), e.shiftKey ? 'redo' : 'undo'); return; } if (mod && k.toLowerCase() === 'y') { did(); this.turned(this.past.redo(), 'redo'); return; }
      if (mod && k.toLowerCase() === 'd') { did(); const { r1, r2, c1, c2 } = this.range(); const cells = []; for (let r = r1 + 1; r <= r2; r += 1) for (let c = c1; c <= c2; c += 1) cells.push([r, c, shift(this.raw(r1, c), r - r1, 0)]); this.write(cells); return; }
      if (mod || e.altKey) return;
      if (k === 'Delete' || k === 'Backspace') { did(); this.clear(); return; } if (type === 'check' && (k === ' ' || k === 'Enter')) { did(); this.flip(); return; }
      if (k === 'Enter' || k === 'F2') { did(); this.edit(); return; } if (k.length === 1 && type !== 'check') { did(); this.edit(k === ' ' ? '' : k); }
    }

    // ---- the clipboard
    copy(e) {
      if (e.target.closest?.('input,select')) return false; const { r1, r2, c1, c2 } = this.range(); const rows = []; const raws = [];
      for (let r = r1; r <= r2; r += 1) { rows.push([]); raws.push([]); for (let c = c1; c <= c2; c += 1) { const x = this.value(r, c); const raw = this.raw(r, c); rows.at(-1).push(raw.startsWith('=') ? (x.err ?? String(typeof x.v === 'number' ? round(x.v, 10) : x.v ?? '')) : raw); raws.at(-1).push(raw); } }
      const text = toTsv(rows); e.clipboardData.setData('text/plain', text); e.preventDefault(); this.held = { text, raws, r: r1, c: c1 }; return true;
    }
    paste(e) {
      if (this.fixed || e.target.closest?.('input,select')) return; e.preventDefault(); const text = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n'); if (!text) return; const { r1, r2, c1, c2 } = this.range();
      // What was copied here keeps its formulas, and they point as far away as before.
      const own = this.held?.text === text.replace(/\n$/, '') ? this.held : null; const rows = own ? own.raws : parseTsv(text); const cells = []; const get = (i, j, r, c) => (own ? shift(rows[i][j], r - (own.r + i), c - (own.c + j)) : rows[i][j]); let cut = 0;
      if (rows.length === 1 && rows[0].length === 1) { for (let r = r1; r <= r2; r += 1) for (let c = c1; c <= c2; c += 1) cells.push([r, c, get(0, 0, r, c)]); } else rows.forEach((row, i) => row.forEach((_, j) => { const r = r1 + i; const c = c1 + j; if (c < this.cols.length && r < MAX_ROWS) cells.push([r, c, get(i, j, r, c)]); else cut += 1; }));
      this.write(cells); if (rows.length > 1 || rows[0].length > 1) { this.at = { r: r1, c: c1 }; this.select(r1 + rows.length - 1, c1 + Math.max(...rows.map((r) => r.length)) - 1, true); }
      if (cut) this.line.say(`${cut === 1 ? 'One cell' : `${cut} cells`} did not fit into the sheet.`, 'Undo', () => this.past.undo());
    }
  }

  // ------------------------------------------------------------ a question

  const TOLD = alone ? 'This page is open on its own, so the answer goes nowhere.' : 'It waits beside the page until you press Send.';
  /** The name of an option without its small print. */
  const nameOf = (li) => { const c = li.cloneNode(true); c.querySelectorAll('small,script,style').forEach((x) => x.remove()); return squash(li.dataset.label || c.querySelector('b,strong')?.textContent || c.textContent).slice(0, 80); };
  class Ask extends Part {
    build() {
      const name = this.attr('name') || 'question'; if (!this.dataset.key) this.dataset.key = name; this.name = name; const type = ['choice', 'many', 'rank', 'scale', 'text', 'review'].includes(this.attr('type')) ? this.attr('type') : 'choice'; this.type = type; this.setAttribute('type', type);
      const list = this.querySelector('ul,ol'); const items = [...(list?.children ?? [])].filter((x) => x.matches('li')).map((li, i) => { const text = h('span', { class: 'wfk-text' }); const label = nameOf(li) || `Option ${i + 1}`; text.append(...li.childNodes); return { value: li.dataset.value || plainKey(label) || `o${i + 1}`, label, text, best: li.hasAttribute('data-best') }; }); list?.remove();
      this.label = this.attr('label') || squash(this.querySelector('h2,h3,h4,p,legend')?.textContent) || name; const intro = h('div', { class: 'wfk-intro', id: `wfk-${plainKey(name)}-q` }); intro.append(...this.childNodes); if (!squash(intro.textContent)) intro.append(h('p', {}, h('strong', {}, this.label)));
      this.told = h('p', { class: 'wfk-say wfk-told', role: 'status' }); this.items = items; const by = { 'aria-labelledby': intro.id }; const id = `wfk-${plainKey(name)}`;
      if (type !== 'text' && type !== 'scale' && !items.length) throw new Error(`<wf-ask name="${name}"> needs a <li> for each option`);
      let body;
      if (type === 'choice' || type === 'many') {
        const one = type === 'choice'; const row = (o, i) => h('label', { class: 'wfk-opt', 'data-key': `${name}/${o.value}`, 'data-label': o.label }, h('input', { type: one ? 'radio' : 'checkbox', name: id, value: o.value }), o.text, o.best ? h('em', { class: 'wfk-best' }, 'suggested') : null);
        body = h('div', { class: 'wfk-opts', role: one ? 'radiogroup' : 'group', ...by }, ...items.map(row));
        if (this.hasAttribute('other')) { this.other = h('input', { type: 'text', maxlength: 160, 'aria-label': 'Something else', placeholder: 'Something else', on: { input: () => { const box = this.other.closest('.wfk-opt').querySelector('input'); box.checked = Boolean(squash(this.other.value)); this.later(); } } }); body.append(h('label', { class: 'wfk-opt' }, h('input', { type: one ? 'radio' : 'checkbox', name: id, value: '', on: { change: (e) => { if (e.target.checked && !this.other.value) { e.stopPropagation(); this.other.focus(); } } } }), this.other)); }
        body.addEventListener('change', (e) => { if (e.target !== this.other) this.say(); });
      } else if (type === 'rank') {
        body = h('ol', { class: 'wfk-rows wfk-rank', ...by }, ...items.map((o) => h('li', { class: 'wfk-row', 'data-value': o.value, 'data-key': `${name}/${o.value}`, 'data-label': o.label }, o.text, press(`Move “${o.label}”: arrow keys, or drag`, 'grip', null, { class: 'wfk-b wfk-grip' }))));
        movable({ host: this, row: '.wfk-row', list: '.wfk-rows', end: () => this.say(), step: (row, dx, dy) => { if (dy < 0) row.previousElementSibling?.before(row); else if (dy > 0) row.nextElementSibling?.after(row); this.say(); } });
      } else if (type === 'scale') {
        const lo = Math.round(Number(this.attr('min', '1'))) || 0; const hi = Math.min(lo + 10, Math.round(Number(this.attr('max', '5'))) || 5); this.max = hi; const ends = [this.attr('low'), this.attr('high')];
        body = h('div', { class: 'wfk-scale', role: 'radiogroup', ...by }, h('div', { class: 'wfk-marks' }, ...Array.from({ length: Math.max(2, hi - lo + 1) }, (_, i) => h('label', {}, h('input', { type: 'radio', name: id, value: lo + i, 'aria-label': `${lo + i}${i === 0 && ends[0] ? `, ${ends[0]}` : lo + i === hi && ends[1] ? `, ${ends[1]}` : ''}` }), h('span', { 'aria-hidden': 'true' }, String(lo + i))))), ends.some(Boolean) ? h('div', { class: 'wfk-ends', 'aria-hidden': 'true' }, h('span', {}, ends[0]), h('span', {}, ends[1])) : null); this.ends = [[lo, ends[0]], [hi, ends[1]]]; body.addEventListener('change', () => this.say());
      } else if (type === 'text') {
        this.area = h('textarea', { rows: Math.max(2, Math.min(8, Number(this.attr('rows')) || 3)), maxlength: Math.max(40, 296 - this.label.length), placeholder: this.attr('placeholder') || null, ...by, on: { input: () => this.later(900), change: () => this.say() } }); body = this.area;
      } else {
        body = h('ul', { class: 'wfk-rows wfk-review', ...by }, ...items.map((o, i) => h('li', { class: 'wfk-row', 'data-value': o.value, 'data-key': `${name}/${o.value}`, 'data-label': o.label }, o.text,
          h('span', { class: 'wfk-trio', role: 'radiogroup', 'aria-label': o.label }, ...['Keep', 'Change', 'Drop'].map((w) => h('label', { 'data-word': w.toLowerCase() }, h('input', { type: 'radio', name: `${id}-${i}`, value: w.toLowerCase() }), h('span', {}, w)))),
          h('input', { type: 'text', class: 'wfk-note', maxlength: 80, placeholder: 'What should change?', 'aria-label': `What should change in ${o.label}?`, hidden: true, on: { input: () => this.later(900) } })))); body.addEventListener('change', () => { for (const li of body.children) li.querySelector('.wfk-note').hidden = li.querySelector(':checked')?.value !== 'change'; this.say(); });
      }
      this.body = body; this.replaceChildren(intro, body, this.told); if (type === 'rank') this.told.textContent = 'Drag the rows into your order.';
      this.recall();
    }
    read() {
      const { type, body } = this; const label = (v) => this.items.find((o) => o.value === v)?.label ?? v; const other = squash(this.other?.value);
      if (type === 'choice' || type === 'many') { const on = [...body.querySelectorAll('input:checked')].map((x) => x.value || other).filter(Boolean); if (type === 'many') return { value: on, text: sentence('many', this.label, on.map(label)), empty: !on.length && !this.said }; return { value: on[0] ?? null, text: sentence('choice', this.label, label(on[0] ?? '')), empty: !on.length }; }
      if (type === 'rank') { const v = [...body.children].map((x) => x.dataset.value); return { value: v, text: sentence('rank', this.label, v.map(label)) }; }
      if (type === 'scale') { const v = body.querySelector(':checked'); const n = Number(v?.value); return { value: v ? n : null, text: sentence('scale', this.label, { value: n, max: this.max, word: this.ends.find(([k]) => k === n)?.[1] ?? '' }), empty: !v }; }
      if (type === 'text') { const t = squash(this.area.value); return { value: this.area.value.trim(), text: sentence('text', this.label, t || 'no answer'), empty: !t && !this.said }; }
      const v = [...body.children].map((li) => { const verdict = li.querySelector(':checked')?.value; return verdict ? { value: li.dataset.value, name: label(li.dataset.value), verdict, note: verdict === 'change' ? squash(li.querySelector('.wfk-note').value) : '' } : null; }).filter(Boolean);
      return { value: v.map(({ value, verdict, note }) => clean({ item: value, verdict, note: note || null })), text: sentence('review', this.label, v), empty: !v.length };
    }
    later(ms = 600) { clearTimeout(this.wait); this.wait = setTimeout(() => this.say(), ms); }
    say() {
      clearTimeout(this.wait); const a = this.read(); if (a.empty || a.text === this.said) return; this.said = a.text;
      // The viewer keeps 300 letters of an answer: the person hears when theirs is longer.
      this.told.textContent = a.text.length > 300 ? 'This answer is longer than what the page can pass on. Make the notes shorter.' : `${dot(a.text)} ${TOLD}`; this.toggleAttribute('data-said', true); if (a.text.length > 300) return;
      window.wf?.answer?.(this.name, a.value, a.text); if (!alone) window.wf?.state?.set(`ask.${plainKey(this.name)}`, a.value).catch(() => {});
    }
    /** Show again what the person chose before, when the page may keep it. It is not proposed a second time. */
    async recall() {
      if (alone) return; let v; try { v = await window.wf.state.get(`ask.${plainKey(this.name)}`); } catch { return; } if (v === null || v === undefined || this.said) return; const { type, body } = this; const has = (x) => this.items.some((o) => o.value === x);
      if (type === 'choice' || type === 'many') for (const x of [v].flat()) { const box = [...body.querySelectorAll('input[value]')].find((b) => b.value === String(x) && b.value); if (box) box.checked = true; else if (this.other && typeof x === 'string') { this.other.value = x; this.other.closest('.wfk-opt').querySelector('input').checked = true; } }
      else if (type === 'rank' && Array.isArray(v)) for (const x of v.filter(has)) body.append([...body.children].find((li) => li.dataset.value === x)); else if (type === 'scale') { const b = [...body.querySelectorAll('input')].find((x) => x.value === String(v)); if (b) b.checked = true; } else if (type === 'text' && typeof v === 'string') this.area.value = v;
      else if (type === 'review' && Array.isArray(v)) for (const x of v) { const li = [...body.children].find((l) => l.dataset.value === x?.item); const b = li && [...li.querySelectorAll('[type=radio]')].find((r) => r.value === x.verdict); if (!b) continue; b.checked = true; const n = li.querySelector('.wfk-note'); n.hidden = x.verdict !== 'change'; n.value = typeof x.note === 'string' ? x.note : ''; }
      const a = this.read(); if (!a.empty) { this.said = a.text; this.told.textContent = `You answered: ${dot(a.text)}`; this.toggleAttribute('data-said', true); }
    }
  }

  // ------------------------------------------------------------ a control that changes the page

  class Tune extends Part {
    build() {
      const name = this.attr('name') || 'tune'; if (!this.dataset.key) this.dataset.key = name; this.name = name; const type = ['range', 'colour', 'choice'].includes(this.attr('type')) ? this.attr('type') : 'range'; this.label = this.attr('label') || name; this.unit = this.attr('unit'); this.kind = type;
      const prop = this.attr('var'); const attr = this.attr('attr'); this.prop = /^--[\w-]+$/.test(prop) ? prop : ''; this.at = /^data-(?!wf|key)[a-z][a-z0-9-]*$/.test(attr) ? attr : ''; if (!this.prop && !this.at) throw new Error(`<wf-tune name="${name}"> needs var="--name" or attr="data-name"`);
      const id = `wfk-${plainKey(name)}`; const opts = this.attr('options').split(',').map((o) => { const [v, l] = o.split(':'); return { v: v.trim(), l: squash(l ?? v) }; }).filter((o) => o.v); this.opts = opts;
      const now = this.prop ? getComputedStyle(this.goal()[0] ?? root).getPropertyValue(this.prop).trim() : this.goal()[0]?.getAttribute(this.at) ?? ''; this.first = this.attr('value') || now || opts[0]?.v || this.attr('min') || ''; if (type === 'range') this.first = String(parseFloat(this.first) || 0);
      this.out = h('output', { for: id }); this.back = press('Back to the first value', 'undo', () => { this.set(this.first); this.said(); }, { class: 'wfk-b wfk-reset' }); let body;
      if (type === 'range') { this.input = h('input', { type: 'range', id, min: this.attr('min', '0'), max: this.attr('max', '100'), step: this.attr('step', '1'), on: { input: () => this.set(this.input.value), change: () => this.said() } }); body = this.input; }
      else if (type === 'colour') { if (!/^#[0-9a-f]{6}$/i.test(this.first)) this.first = hexOf(this.first); this.input = h('input', { type: 'color', id, on: { input: () => this.set(this.input.value), change: () => this.said() } }); body = opts.length ? h('span', { class: 'wfk-swatches' }, ...opts.map((o) => h('button', { type: 'button', class: 'wfk-swatch', 'data-v': hexOf(o.v), 'aria-label': o.l, title: o.l, style: `--c:${hexOf(o.v)}`, on: { click: () => { this.set(hexOf(o.v)); this.said(); } } })), this.input) : this.input; }
      else { if (opts.length < 2) throw new Error(`<wf-tune name="${name}"> needs options="a, b"`); body = h('span', { class: 'wfk-seg', role: 'radiogroup', 'aria-label': this.label }, ...opts.map((o) => h('label', {}, h('input', { type: 'radio', name: id, value: o.v, on: { change: () => { this.set(o.v); this.said(); } } }), h('span', {}, o.l)))); this.input = body; }
      this.told = h('p', { class: 'wfk-say wfk-told', role: 'status' }); this.replaceChildren(h('div', { class: 'wfk-tune' }, type === 'choice' ? h('strong', {}, this.label) : h('label', { for: id }, this.label), this.out, this.back, body), this.told); this.set(this.first, false);
    }
    goal() { const t = this.attr('target'); if (!t) return [root]; try { return [...D.querySelectorAll(t)]; } catch { return []; } }
    nice(v) { return this.kind === 'range' ? `${Number(v).toLocaleString(lang())}${this.unit ? (/^[a-z]{3,}/i.test(this.unit) ? ` ${this.unit}` : this.unit) : ''}` : this.opts.find((o) => o.v === v || (this.kind === 'colour' && hexOf(o.v) === v))?.l ?? v; }
    set(v, touch = true) {
      v = String(v); this.value = v; if (this.kind === 'choice') for (const r of this.input.querySelectorAll('input')) r.checked = r.value === v; else this.input.value = v; if (this.kind === 'range') { v = this.input.value; this.value = v; const lo = Number(this.input.min); this.input.style.setProperty('--at', String((Number(v) - lo) / (Number(this.input.max) - lo || 1))); }
      for (const b of this.querySelectorAll('.wfk-swatch')) b.setAttribute('aria-pressed', String(b.dataset.v === v)); this.out.textContent = this.kind === 'choice' ? '' : this.nice(v); this.back.disabled = v === this.first;
      if (touch || this.hasAttribute('value')) for (const t of this.goal()) { if (this.prop) t.style.setProperty(this.prop, `${v}${this.kind === 'range' ? this.unit : ''}`); if (this.at) t.setAttribute(this.at, v); }
    }
    said() { const text = `${this.label}: ${this.value === this.first ? 'back to ' : ''}${this.nice(this.value)}`; if (text === this.last || (!this.last && this.value === this.first)) return; this.last = text; this.told.textContent = `${dot(text)} ${alone ? 'This page is open on its own, so the choice goes nowhere.' : TOLD}`; window.wf?.answer?.(this.name, this.value, text); }
  }
  /** Any colour of CSS as #rrggbb, for the colour field of the browser. The browser itself draws it and one pixel is read. */
  function hexOf(v) { if (/^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase(); const c = D.createElement('canvas'); c.width = 1; c.height = 1; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#888888'; g.fillStyle = v; g.fillRect(0, 0, 1, 1); return `#${[...g.getImageData(0, 0, 1, 1).data].slice(0, 3).map((n) => n.toString(16).padStart(2, '0')).join('')}`; }

  // ------------------------------------------------------------ a live view

  /** The attributes that data may fill. None of them loads a file, runs code or makes a link. */
  const SAFE = /^(?:data-(?!key$|wf)[\w-]+|title|alt|aria-label|value|max|min|datetime)$/;
  /** The items that an agent keeps on the page, as rows: the fields of the value beside `id`, `at` and `by`. */
  const flat = (items) => (Array.isArray(items) ? items : []).map((x) => ({ at: x.at, by: x.by, ...(isObject(x.value) ? x.value : { value: x.value }), id: x.id }));
  class Live extends Part {
    build() {
      const t = this.querySelector('template'); if (!t) throw new Error('<wf-live> needs a <template> for one row'); this.own = this.attr('data'); this.query = this.own || this.attr('query'); this.mold = t.content; this.mark = D.createComment(''); t.replaceWith(this.mark); this.shown = new Map(); this.empties = [...this.querySelectorAll('[data-when]')];
      const inTable = this.mark.parentElement.closest('table'); const put = (when, text) => { if (!this.querySelector(`[data-when="${when}"]`)) { const p = h('p', { 'data-when': when, class: 'wfk-state' }, text); this.empties.push(p); if (inTable) inTable.after(p); else this.mark.before(p); } };
      put('loading', 'Loading…'); put('empty', 'Nothing to show now.'); put('error', ''); this.line = h('p', { class: 'wfk-say', role: 'status' }); this.append(this.line); this.state('loading');
      this.args = clean({ slug: this.attr('slug') || null }); const again = () => { if (!D.hidden) this.load(); };
      if (alone) { this.state('error', 'This view fills itself only inside the viewer. The page is open on its own.'); return; }
      this.load(); hears.add(again); const s0 = Number(this.attr('every', '30')); const every = Number.isFinite(s0) && s0 > 0 ? Math.max(10, s0) : 0; if (every) setInterval(again, every * 1000); D.addEventListener('visibilitychange', again);
    }
    state(now, text = '') { this.dataset.state = now; for (const e of this.empties) e.hidden = e.dataset.when !== now; const err = this.empties.find((e) => e.dataset.when === 'error'); if (now === 'error' && text) err.replaceChildren(text); }
    async load() {
      if (this.going) return; this.going = true;
      try { const v = this.own ? flat(await window.wf.data.list(this.own)) : await window.wf.query(this.query, this.args); this.last = v; this.fails = 0; this.draw(v); if (!this.listens) { this.listens = true; const hear = (x) => { if (!same(x, this.last)) { this.last = x; this.draw(x); } }; if (this.own) window.wf.data.watch(this.own, (x) => hear(flat(x))); else window.wf.watchQuery(this.query, hear, this.args); } } catch (e) {
        this.fails = (this.fails ?? 0) + 1; const why = e.code === 'not_granted' ? 'This page may not read the work of wf.' : e.code === 'not_found' ? 'There is no such view.' : 'The view cannot be read now.';
        // Old rows stay when one reading fails: they say more than an empty place.
        if (this.last === undefined) { this.state('error', why); if (!['not_granted', 'not_found'].includes(e.code)) this.empties.find((x) => x.dataset.when === 'error').append(' ', h('button', { type: 'button', class: 'wfk-link', on: { click: () => this.load() } }, 'Try again')); } else if (this.fails > 1) this.line.textContent = `${why} This is what it showed at ${this.when}.`;
      } finally { this.going = false; }
    }
    draw(value) {
      const opt = { each: this.attr('each'), where: this.attr('where'), sort: this.attr('sort'), limit: Number(this.attr('limit')) || 0 }; const rows = rowsOf(value, opt); const all = rowsOf(value, { each: opt.each }); const first = !this.shown.size; const next = new Map(); const by = this.attr('by');
      rows.forEach((row, i) => {
        let id = plainKey((by ? dig(row, by) : null) ?? row?.id ?? row?.slug ?? row?.slice ?? row?.name ?? '', 60) || `row-${i + 1}`; if (next.has(id)) id = `${id}-${i + 1}`; const text = JSON.stringify(row); const was = this.shown.get(id);
        if (was && was.text === text) { next.set(id, was); return; }
        const nodes = [...this.make(row).childNodes].filter((n) => n.nodeType === 1); nodes.forEach((n, k) => { n.dataset.key = `${this.query}/${id}${k ? `.${k}` : ''}`; if (!first && !still()) { n.setAttribute('data-fresh', ''); setTimeout(() => n.removeAttribute('data-fresh'), 1800); } }); was?.nodes.forEach((n) => n.remove()); next.set(id, { text, nodes });
      });
      for (const [id, o] of this.shown) if (!next.has(id)) o.nodes.forEach((n) => n.remove()); this.shown = next; let at = this.mark; for (const { nodes } of [...next.values()].reverse()) for (const n of [...nodes].reverse()) { if (n.nextSibling !== at) at.before(n); at = n; }
      for (const e of this.querySelectorAll('[data-live]')) { const [what, ...c] = e.dataset.live.split(':'); const cond = c.join(':'); const v = what === 'count' ? rowsOf(all, { where: cond }).length : dig(value, what); const t = v === undefined || v === null || typeof v === 'object' ? '' : String(v); if (e.textContent !== t) e.textContent = t; }
      this.when = new Date().toLocaleTimeString(lang(), { hour: '2-digit', minute: '2-digit' }); this.line.textContent = this.hasAttribute('quiet') ? '' : `Read at ${this.when}`; this.state(rows.length ? 'ready' : 'empty');
    }
    /** One row: the template with its texts filled. Data goes in as text, and only into harmless attributes. */
    make(row) {
      const f = this.mold.cloneNode(true); for (const e of [...f.querySelectorAll('[data-if]')]) if (!test(row, e.dataset.if)) e.remove(); else e.removeAttribute('data-if');
      for (const e of f.querySelectorAll('*')) for (const a of [...e.attributes]) if (a.value.includes('{{')) { if (SAFE.test(a.name)) e.setAttribute(a.name, fill(a.value, row)); else e.removeAttribute(a.name); }
      const w = D.createTreeWalker(f, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest('script,style') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) }); const texts = []; for (let n = w.nextNode(); n; n = w.nextNode()) if (n.data.includes('{{')) texts.push(n); for (const n of texts) n.data = fill(n.data, row); return f;
    }
  }

  // ------------------------------------------------------------ dialogs, steps, text in place

  /** The frame of a page is as high as the page, so its middle can be far away. A dialog opens level with what opened it. */
  function openDialog(id, by) {
    const d = D.getElementById(id); if (!(d instanceof HTMLDialogElement)) { console.warn(`data-open="${id}": there is no <dialog id="${id}">`); return; } if (d.open) return;
    if (!d.querySelector('.wfk-close')) { d.classList.add('wfk-dialog'); d.prepend(press('Close', 'x', () => d.close(), { class: 'wfk-b wfk-close' })); const name = d.querySelector('h1,h2,h3'); if (name && !d.hasAttribute('aria-label') && !d.hasAttribute('aria-labelledby')) { name.id ||= `${id}-name`; d.setAttribute('aria-labelledby', name.id); } d.addEventListener('click', (e) => { if (e.target !== d) return; const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); }); }
    const y = by.getBoundingClientRect(); const x = scrollX; const z = scrollY; d.showModal(); d.scrollTop = 0; scrollTo(x, z); const hh = d.offsetHeight; d.style.top = `${Math.max(12, Math.min(innerHeight - hh - 12, y.top + y.height / 2 - hh / 2))}px`;
  }
  D.addEventListener('click', (e) => { if (e.defaultPrevented) return; const o = e.target.closest?.('[data-open]'); if (o) { e.preventDefault(); openDialog(o.dataset.open, o); return; } const c = e.target.closest?.('[data-close]'); if (c) c.closest('dialog')?.close(); });
  for (const o of D.querySelectorAll('[data-open]:not(button,a,summary)')) { o.tabIndex = 0; o.setAttribute('role', 'button'); o.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDialog(o.dataset.open, o); } }); }
  for (const o of D.querySelectorAll('[data-open]')) o.setAttribute('aria-haspopup', 'dialog');

  /** Parts of one parent with `data-step` become a walk: one at a time, with its names above. A slide has its own steps. */
  function walk(parent, steps) {
    const names = steps.map((e, i) => squash(e.dataset.step && !/^\d+$/.test(e.dataset.step) ? e.dataset.step : e.querySelector('h2,h3,h4')?.textContent) || `Step ${i + 1}`); let at = 0; let all = false; const base = `wfk-s${walk.n = (walk.n ?? 0) + 1}`;
    const tabs = steps.map((e, i) => { e.id ||= `${base}-${i + 1}`; e.classList.add('wfk-step'); return h('button', { type: 'button', role: 'tab', 'aria-controls': e.id, id: `${base}-t${i + 1}`, on: { click: () => show(i) } }, h('i', {}, String(i + 1)), h('span', {}, names[i])); });
    const said = h('span', { class: 'wfk-count' }); const back = press('Step before', 'back', () => show(at - 1)); const next = press('Next step', 'next', () => show(at + 1)); const whole = h('button', { type: 'button', class: 'wfk-link', on: { click: () => { all = !all; show(at); } } });
    const list = h('div', { role: 'tablist', 'aria-label': 'Steps', on: { keydown: (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; const to = e.key === 'Home' ? 0 : e.key === 'End' ? steps.length - 1 : d ? at + d : null; if (to === null) return; e.preventDefault(); show(to); tabs[at].focus(); } } }, ...tabs);
    const nav = h('div', { class: 'wfk-walk' }, list, h('div', { class: 'wfk-turn' }, back, said, next, whole));
    function show(i) {
      const was = at; at = Math.max(0, Math.min(steps.length - 1, i));
      steps.forEach((e, k) => { e.hidden = !all && k !== at; e.setAttribute('role', 'tabpanel'); e.setAttribute('aria-labelledby', tabs[k].id); }); tabs.forEach((t, k) => { t.setAttribute('aria-selected', String(k === at)); t.tabIndex = k === at ? 0 : -1; t.toggleAttribute('data-past', k < at); });
      nav.toggleAttribute('data-all', all); said.textContent = `${at + 1} of ${steps.length}`; back.disabled = at === 0 || all; next.disabled = at === steps.length - 1 || all; whole.textContent = all ? 'One at a time' : 'Show all';
      if (was !== at && !all && !still()) steps[at].animate([{ opacity: 0, transform: `translateX(${at > was ? 14 : -14}px)` }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.22,.8,.24,1)' });
    }
    parent.insertBefore(nav, steps[0]); show(0);
  }
  const walks = new Map(); for (const e of D.querySelectorAll('[data-step]')) { if (e.closest('[data-slide],[data-film],svg,.wf-chart,template')) continue; if (!walks.has(e.parentElement)) walks.set(e.parentElement, []); walks.get(e.parentElement).push(e); }
  for (const [parent, steps] of walks) if (steps.length > 1) walk(parent, steps);

  /**
   * `data-edit="name"`: the person changes the words in place. The change is kept with the words it
   * replaced. When the agent writes other words in a new version, those are newer, and they stay.
   */
  const edits = []; const editNote = sayLine(null); editNote.classList.add('wfk-float');
  function editable(el) {
    const name = plainKey(el.dataset.edit) || 'text'; const own = squash(el.textContent); const lines = el.hasAttribute('data-lines') || el.matches('pre'); let before = el.innerText; if (!el.dataset.key) el.dataset.key = name;
    // The frame is as high as the page, so a note at its lower edge would be out of sight: it stands under the text.
    const note = (...a) => { const b = el.getBoundingClientRect(); editNote.style.left = `${Math.max(8, Math.min(innerWidth - 260, b.left))}px`; editNote.style.top = `${Math.min(b.bottom + 6, innerHeight - 52)}px`; editNote.say(...a); };
    const open = (on) => { if (!on) { el.removeAttribute('contenteditable'); return; } el.setAttribute('contenteditable', 'plaintext-only'); if (el.contentEditable !== 'plaintext-only') el.setAttribute('contenteditable', 'true'); };
    el.setAttribute('aria-description', 'can be changed'); el.spellcheck = false; el.tabIndex = 0; if (lines) el.classList.add('wfk-pre');
    const read = () => el.innerText.replace(/\u00a0/g, ' ').replace(lines ? /\s+$/ : /\s+/g, lines ? '' : ' ').trim();
    const save = async () => { const text = read(); if (text === squash(before) || text === before) return; if (!text) { el.textContent = before; note('A text cannot be empty.', null, null, 3000); return; } const was = before; before = text; el.toggleAttribute('data-edited', text !== own); try { if (alone) throw Object.assign(new Error(), { code: 'alone' }); await window.wf.state.set(`edit.${name}`, { text, was: own }); note('Kept.', 'Undo', () => { el.textContent = was; save(); }, 5000); } catch (e) { const why = whyOf(e); note(why === 'later' ? 'This change is not kept: the viewer did not answer.' : WHY[why], why === 'later' ? 'Try again' : null, why === 'later' ? () => { before = was; save(); } : null, 9000); } };
    el.addEventListener('focus', () => { before = read(); }); el.addEventListener('blur', save); el.addEventListener('paste', (e) => { if (el.contentEditable === 'plaintext-only') return; e.preventDefault(); D.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); el.textContent = before; el.blur(); } else if (e.key === 'Enter' && (!lines || e.ctrlKey || e.metaKey)) { e.preventDefault(); el.blur(); } });
    const load = async () => { if (alone || D.activeElement === el) return; try { const v = await window.wf.state.get(`edit.${name}`); if (isObject(v) && typeof v.text === 'string' && v.was === own && D.activeElement !== el && read() !== v.text) { el.textContent = v.text; before = v.text; el.toggleAttribute('data-edited', v.text !== own); } } catch { /* a page that may not keep state shows its own words */ } };
    edits.push({ open }); open(!pointing()); load(); hears.add(load);
  }
  const fields = [...D.querySelectorAll('[data-edit]')]; fields.forEach(editable);
  if (fields.length) { D.body.append(editNote); new MutationObserver(() => { for (const x of edits) x.open(!pointing()); }).observe(root, { attributes: true, attributeFilter: ['data-wf-mode'] }); }

  for (const [name, part] of Object.entries({ check: Check, lanes: Lanes, board: Board, sheet: Sheet, ask: Ask, tune: Tune, live: Live })) if (!customElements.get(`wf-${name}`)) customElements.define(`wf-${name}`, part);
})();
