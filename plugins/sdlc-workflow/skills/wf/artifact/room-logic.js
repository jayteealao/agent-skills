// The rules of the room that need no browser: how the wall is laid out, what its sentence says,
// where the cards of the comments stand, and what a message of a page may hold. The tests load
// this file alone.

// eslint-disable-next-line no-var, no-unused-vars
var WF_ROOM = (() => {
  'use strict';
  const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
  const word = (n) => NUMBERS[n] ?? String(n);
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  /** How long ago, in short words. */
  function ago(at, now = Date.now()) {
    const s = Math.max(0, (now - Date.parse(at)) / 1000);
    if (!Number.isFinite(s)) return '';
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
    if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
    return new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(now - Date.parse(at) > 86400000 * 300 ? { year: 'numeric' } : {}) });
  }

  const FILTERS = [
    ['all', 'All', () => true], ['page', 'Pages', (a) => ['page', 'checklist', 'diff'].includes(a.kind)], ['chart', 'Charts and maps', (a) => ['chart', 'diagram', 'dashboard', 'sheet'].includes(a.kind)],
    ['film', 'Films and decks', (a) => ['film', 'deck'].includes(a.kind)], ['tool', 'Tools', (a) => ['tool', 'board'].includes(a.kind)], ['new', 'New', (a) => a.isNew],
  ];
  /** The filters that show something, with "All" always there. */
  const filtersOf = (items) => FILTERS.filter(([k, , f]) => k === 'all' || items.some(f));

  /** The sentence at the top of the room: what changed, and what waits for the person. Each part links to its subject. */
  function saying(items, { making = null } = {}) {
    if (making === 'waits') return [{ text: 'What you asked for waits for the agent.' }, { text: 'It appears here when it is made.', quiet: true }];
    if (making) return [{ text: 'The agent is working on what you asked for.' }, { text: 'You can keep looking around.', quiet: true }];
    if (!items.length) return [{ text: 'Nothing hangs here yet.' }, { text: 'Ask the agent for a page, a chart, a diagram or a film.', quiet: true }];
    const fresh = items.filter((a) => a.isNew);
    const drafts = items.reduce((n, a) => n + a.drafts, 0);
    const first = items.find((a) => a.drafts);
    const asks = items.filter((a) => a.asks);
    const waits = items.filter((a) => a.waiting);
    const out = [];
    if (fresh.length) out.push({ link: fresh.length === 1 ? 'One artifact' : `${word(fresh.length)} artifacts`, text: fresh.length === 1 ? 'is new.' : 'are new.', ...(fresh.length === 1 ? { open: fresh[0].id } : { filter: 'new' }) });
    if (drafts) out.push({ link: drafts === 1 ? 'One comment' : `${word(drafts)} comments`, text: `of yours ${drafts === 1 ? 'is' : 'are'} not sent.`, open: first.id });
    if (asks.length) out.push({ link: asks[0].title, text: 'waits for your answer.', open: asks[0].id });
    if (!out.length && waits.length) { const n = waits.reduce((s, a) => s + a.waiting, 0); out.push({ link: n === 1 ? 'One comment' : `${word(n)} comments`, text: `of yours ${n === 1 ? 'waits' : 'wait'} for the agent.`, open: waits[0].id }); }
    return out.length ? out : [{ text: 'You have seen everything.' }, { text: 'Ask for one when you need it.', quiet: true }];
  }

  /**
   * The rows of the wall: each row fills the width, and its frames share one height. The first row
   * of the newest is a little larger. Returns `[{ items, height }]`.
   */
  function rowsOf(items, width, { lead = false } = {}) {
    const target = width > 1500 ? 330 : width > 1000 ? 296 : width > 560 ? 236 : 190;
    const gap = width > 1000 ? 32 : width > 560 ? 24 : 16;
    const rows = [];
    let row = [];
    let sum = 0;
    const fit = () => (width - gap * (row.length - 1)) / sum;
    for (const a of items) {
      row.push(a);
      sum += a.frame;
      if (fit() <= target * (lead && !rows.length ? 1.16 : 1) * 1.1) { rows.push({ items: row, height: fit() }); row = []; sum = 0; }
    }
    if (row.length) rows.push({ items: row, height: Math.min(fit(), target * 1.08) });
    return rows;
  }

  /**
   * Where the cards stand in the margin: each level with its subject, with none over another. The
   * card that the person writes in stays level, and the others give way. `cards` is
   * `[{ y, h, fixed }]`; returns the tops in the same order.
   */
  function stack(cards, gap = 10) {
    const order = cards.map((c, i) => i).sort((a, b) => cards[a].y - cards[b].y);
    const top = order.map((i) => Math.max(0, cards[i].y));
    const h = order.map((i) => cards[i].h);
    const at = order.findIndex((i) => cards[i].fixed);
    const down = (from) => { for (let j = from; j < top.length; j += 1) if (j) top[j] = Math.max(top[j], top[j - 1] + h[j - 1] + gap); };
    if (at >= 0) {
      for (let j = at - 1; j >= 0; j -= 1) top[j] = Math.min(top[j], top[j + 1] - h[j] - gap);
      if (top[0] < 0) { top[0] = 0; down(1); } else down(at + 1);
    } else down(1);
    const out = [];
    order.forEach((i, j) => { out[i] = top[j]; });
    return out;
  }

  /** The state of a comment in the words of the person. */
  function stateText(t, { listener = null } = {}) {
    if (t.resolved) return 'Closed';
    if (t.state === 'draft') return 'Not sent';
    if (t.state === 'read') return 'Seen';
    if (t.state === 'sent') return listener === 'none' ? 'Waits' : 'Sent';
    const v = t.answers.at(-1)?.version;
    return v ? `Answered in v${String(v).split('-')[0]}` : 'Answered, no change';
  }
  /** How far a comment is on its way, 1 to 4, for the four steps of its card. */
  const stepOf = (t) => ({ draft: 0, sent: 1, read: 2, answered: 4 }[t.state] ?? 0);

  // The messages that a page may send, with the type of each field. Anything else is dropped.
  const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : null);
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const rect = (r) => { const o = r && { x: num(r.x, -1e5, 1e6), y: num(r.y, -1e5, 1e6), w: num(r.w, 0, 1e6), h: num(r.h, 0, 1e6) }; return o && Object.values(o).every((v) => v !== null) ? o : null; };
  const list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
  const SHAPE = {
    ready: (m) => ({ title: str(m.title, 200) }), loaded: () => ({}), size: (m) => ({ own: m.own === true, height: num(m.height, 0, 200000) }),
    hover: (m) => ({ rect: rect(m.rect), label: str(m.label, 120) }),
    picked: (m) => ({ rect: rect(m.rect), anchor: m.anchor && typeof m.anchor === 'object' && !Array.isArray(m.anchor) ? m.anchor : null, style: m.style && typeof m.style === 'object' ? Object.fromEntries(['font', 'size', 'weight', 'color', 'ground', 'radius'].map((k) => [k, str(m.style[k], 80)])) : null }),
    found: (m) => ({ marks: list(m.marks, 300).map((x) => ({ id: str(x?.id, 60), status: ['same', 'moved', 'changed', 'gone'].includes(x?.status) ? x.status : 'gone', rect: rect(x?.rect) })) }),
    goto: (m) => ({ rect: rect(m.rect) }), link: (m) => ({ href: str(m.href, 2000) }), key: (m) => ({ key: str(m.key, 12) }), error: (m) => ({ kind: str(m.kind, 20), message: str(m.message, 400) }),
    shown: (m) => ({ parts: list(m.parts, 600), hot: m.hot ?? null }), entered: (m) => ({ changed: list(m.changed, 40).map((c) => ({ key: str(c?.key, 120), rect: rect(c?.rect) })).filter((c) => c.rect) }),
    film: (m) => ({ width: num(m.width, 1, 10000) ?? 1920, height: num(m.height, 1, 10000) ?? 1080, duration: num(m.duration, 0, 36000) ?? 0, time: num(m.time, 0, 36000) ?? 0, playing: m.playing === true, scenes: list(m.scenes, 200).map((s) => ({ id: str(s?.id, 60), title: str(s?.title, 80), start: num(s?.start, 0, 36000) ?? 0, dur: num(s?.dur, 0, 36000) ?? 0 })), knobs: list(m.knobs, 24).map((k) => ({ id: str(k?.id, 60), label: str(k?.label ?? k?.id, 60), type: str(k?.type, 12), min: num(k?.min, -1e6, 1e6), max: num(k?.max, -1e6, 1e6), step: num(k?.step, 0, 1e6), options: list(k?.options, 20).map((o) => (o && typeof o === 'object' ? { value: str(String(o.value), 60), label: str(String(o.label ?? o.value), 60) } : { value: str(String(o), 60), label: str(String(o), 60) })), value: typeof k?.value === 'number' || typeof k?.value === 'boolean' ? k.value : str(k?.value, 200) })).filter((k) => k.id), cuts: list(m.cuts, 8).map((c) => ({ id: str(c?.id, 40), label: str(c?.label ?? c?.title ?? c?.id, 40) })), captions: list(m.captions, 500).length }),
    tick: (m) => ({ time: num(m.time, 0, 36000) ?? 0, playing: m.playing === true }), deck: (m) => ({ titles: list(m.titles, 200).map((t) => str(t, 120)), index: num(m.index, 0, 1000) ?? 0 }), slide: (m) => ({ index: num(m.index, 0, 1000) ?? 0 }),
    answer: (m) => ({ key: str(m.key, 80), value: str(m.value, 2000), label: str(m.label, 300) }), call: (m) => ({ id: num(m.id, 0, 1e9), method: str(m.method, 40), params: m.params ?? {} }),
    texts: (m) => ({ parts: list(m.parts, 1500).map((p) => [str(p?.[0], 80), str(p?.[1], 240)]) }), under: (m) => ({ id: str(m.id, 40), names: list(m.names, 20).map((x) => (x ? { label: str(x.label, 120), key: str(x.key, 120) } : null)) }),
  };
  /** A message of a page with only its known fields, or null. */
  function messageOf(m) {
    if (!m || typeof m !== 'object' || m.wf !== 1 || !Object.hasOwn(SHAPE, m.type)) return null;
    return { type: m.type, ...SHAPE[m.type](m) };
  }

  /** The address of a link of a page when the browser may open it, or null. */
  function linkOf(href) { try { const u = new URL(href); return u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'mailto:' ? u : null; } catch { return null; } }

  /** What differs between the words of two versions, part by part: `[{ kind: 'changed'|'added'|'removed', label, was, now }]`. */
  function wordChanges(before, after, max = 40) {
    const a = before.map((p) => p[1]); const b = after.map((p) => p[1]);
    // The longest run of parts that both hold, by the usual table; long pages are cut to stay quick.
    const n = Math.min(a.length, 600); const m = Math.min(b.length, 600);
    const T = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i -= 1) for (let j = m - 1; j >= 0; j -= 1) T[i][j] = a[i] === b[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
    const out = []; let i = 0; let j = 0; let gone = []; let came = [];
    const flush = () => { const k = Math.min(gone.length, came.length); for (let x = 0; x < k; x += 1) out.push({ kind: 'changed', label: after[came[x]][0], was: a[gone[x]], now: b[came[x]] }); for (const x of came.slice(k)) out.push({ kind: 'added', label: after[x][0], now: b[x] }); for (const x of gone.slice(k)) out.push({ kind: 'removed', label: before[x][0], was: a[x] }); gone = []; came = []; };
    while (i < n || j < m) {
      if (i < n && j < m && a[i] === b[j]) { flush(); i += 1; j += 1; } else if (j >= m || (i < n && T[i + 1][j] >= T[i][j + 1])) { gone.push(i); i += 1; } else { came.push(j); j += 1; }
    }
    flush();
    return out.slice(0, max);
  }

  return { word, plural, esc, ago, FILTERS, filtersOf, saying, rowsOf, stack, stateText, stepOf, messageOf, linkOf, wordChanges };
})();
