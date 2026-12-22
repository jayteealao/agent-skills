// The part of the viewer that lives in the page of an artifact. The server puts it in when it
// serves the page; the stored file does not hold it.
//
// The page runs with no origin of its own: it reaches no other page and no route of the server.
// All it can do is send a message to the viewer around it, and the viewer takes each message as
// untrusted data. So this script proposes and the viewer decides: it says which part was pressed,
// where the parts are, how high the page is and what went wrong. It never sees the text of a
// comment, and no message of it sends one.
//
// A script of the page shares this window and can send the same messages. Nothing here is a
// secret, and no check of the viewer rests on this file.
(() => {
  'use strict';
  const top = window.parent;
  // The runtime of a film stops the clocks of its page. This script keeps the real ones.
  const [setTimeout, clearTimeout, requestAnimationFrame] = ['setTimeout', 'clearTimeout', 'requestAnimationFrame'].map((n) => window[n].bind(window));
  const alone = top === window;
  const say = (type, more = {}) => { if (!alone) top.postMessage({ wf: 1, type, ...more }, '*'); };
  const D = document;
  const root = () => D.documentElement;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || root().dataset.motion === 'off';

  // ------------------------------------------------------------ errors

  const errors = [];
  const trouble = (kind, message) => {
    const m = String(message ?? '').slice(0, 400);
    if (errors.length >= 20 || errors.some((e) => e.message === m)) return;
    errors.push({ kind, message: m });
    say('error', { kind, message: m });
  };
  addEventListener('error', (e) => {
    if (e.target && e.target !== window) trouble('file', `${e.target.tagName?.toLowerCase()} did not load: ${e.target.src || e.target.href || ''}`);
    else trouble('script', `${e.message}${e.lineno ? ` (line ${e.lineno})` : ''}`);
  }, true);
  addEventListener('unhandledrejection', (e) => trouble('script', e.reason?.message ?? e.reason));
  D.addEventListener('securitypolicyviolation', (e) => trouble('blocked', `${e.effectiveDirective} stopped ${e.blockedURI || 'inline code'}: a page of an artifact loads only its own files`));

  // ------------------------------------------------------------ the parts of a page

  const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
  const cut = (s, n) => { const t = squash(s); return t.length > n ? `${[...t].slice(0, n - 1).join('').trimEnd()}…` : t; };
  const NAMES = { H1: 'Title', H2: 'Heading', H3: 'Heading', H4: 'Heading', P: 'Text', LI: 'List item', IMG: 'Picture', VIDEO: 'Film', FIGURE: 'Figure', FIGCAPTION: 'Caption', TABLE: 'Table', TH: 'Column', TD: 'Cell', PRE: 'Code', CODE: 'Code', BUTTON: 'Button', A: 'Link', BLOCKQUOTE: 'Quote', DT: 'Term', DD: 'Value', SUMMARY: 'Details', INPUT: 'Field', ASIDE: 'Note', HEADER: 'Header', FOOTER: 'Footer', NAV: 'Menu' };
  const BLOCK = 'h1,h2,h3,h4,h5,h6,p,li,td,th,pre,blockquote,figure,figcaption,img,video,table,button,a,dt,dd,summary,input,aside,header,footer,nav,svg,section,article';
  /** The part that the person means at an element: the nearest one that has a name or is a block. */
  const partOf = (el) => {
    if (!el || el.nodeType !== 1 || el === root() || el === D.body) return null;
    return el.closest(`[data-key],${BLOCK}`) ?? el;
  };
  const headingOf = (el) => {
    let best = null;
    for (const h of D.querySelectorAll('h1,h2,h3')) { if (h === el || h.contains(el)) continue; if (h.compareDocumentPosition(el) & 4) best = h; else break; }
    return best ? cut(best.textContent, 120) : '';
  };
  const cellOf = (el) => {
    const c = el.closest('td,th'); const tr = c?.parentElement; const table = c?.closest('table');
    if (!table || !tr) return {};
    const heads = [...(table.querySelector('thead tr')?.cells ?? table.rows[0]?.cells ?? [])];
    let at = 0; for (const x of tr.cells) { if (x === c) break; at += x.colSpan; }
    let n = 0; const head = heads.find((h) => { const hit = at >= n && at < n + h.colSpan; n += h.colSpan; return hit; });
    const first = tr.querySelector('th[scope=row]') ?? tr.cells[0];
    return { row: first && first !== c ? cut(first.textContent, 80) : '', column: head && head !== c ? cut(head.textContent, 80) : '' };
  };
  const labelOf = (el) => {
    const own = el.dataset.label || el.getAttribute('aria-label') || el.getAttribute('data-tip') || el.getAttribute('alt');
    if (own) return cut(own, 70);
    if (el.matches('td')) { const c = cellOf(el); const t = [c.row, c.column].filter(Boolean).join(', '); if (t) return cut(t, 70); }
    const kind = NAMES[el.tagName] ?? (el.closest('svg') ? 'Drawing' : '');
    const text = el.matches('h1,h2,h3,h4,h5,h6,button,a,th,summary') ? cut(el.textContent, 50) : '';
    if (text && kind) return `${kind} “${text}”`;
    if (el.dataset.key) return cut(el.dataset.key.replace(/[|_-]+/g, ' '), 60);
    const words = cut(el.textContent, 40);
    return kind ? (words && el.matches('p,li,dt,dd,blockquote') ? `${kind} “${words}”` : kind) : words || 'Part';
  };
  const only = (sel) => { try { return D.querySelectorAll(sel).length === 1; } catch { return false; } };
  /** A selector that fits this element only. */
  const selectorOf = (el) => {
    if (el.dataset?.key) { const s = `[data-key="${CSS.escape(el.dataset.key)}"]`; if (only(s)) return s; }
    if (el.id && only(`#${CSS.escape(el.id)}`)) return `#${CSS.escape(el.id)}`;
    const steps = [];
    for (let e = el; e && e !== root(); e = e.parentElement) {
      if (e !== el && e.id && only(`#${CSS.escape(e.id)}`)) { steps.unshift(`#${CSS.escape(e.id)}`); break; }
      const tag = e.tagName.toLowerCase();
      const same = e.parentElement ? [...e.parentElement.children].filter((x) => x.tagName === e.tagName) : [e];
      steps.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(e) + 1})` : tag);
      if (steps.length >= 5 && only(steps.join(' > '))) break;
    }
    return steps.join(' > ');
  };

  // The words of the page as one text, with the place of each letter. It is made again after a change.
  let words = null;
  const wordsOf = () => {
    if (words) return words;
    const walk = D.createTreeWalker(D.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest('script,style,template,noscript') || !n.data.trim() ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    let text = ''; const at = [];
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      for (let i = 0; i < n.data.length; i += 1) {
        if (/\s/.test(n.data[i])) { if (text && !text.endsWith(' ')) { text += ' '; at.push([n, i]); } } else { text += n.data[i]; at.push([n, i]); }
      }
      if (!text.endsWith(' ')) { text += ' '; at.push([n, n.data.length]); }
    }
    words = { text, at };
    return words;
  };
  const rangeAt = (from, to) => {
    const { at } = wordsOf(); const a = at[from]; const b = at[to - 1];
    if (!a || !b) return null;
    const r = D.createRange(); r.setStart(a[0], Math.min(a[1], a[0].data.length)); r.setEnd(b[0], Math.min(b[1] + 1, b[0].data.length));
    return r;
  };
  const alike = (a, b, end) => { let n = 0; const m = Math.min(a.length, b.length); while (n < m && (end ? a.at(-1 - n) === b.at(-1 - n) : a[n] === b[n])) n += 1; return n; };
  /** The place of a quote: the hit whose surroundings fit best. Two equal hits with no fitting surroundings are no hit: a wrong pin is worse than none. */
  const findQuote = (a) => {
    const { text } = wordsOf(); const q = squash(a.quote); if (!q) return null;
    const before = squash(a.before); const after = squash(a.after); const hits = [];
    for (let i = text.indexOf(q); i >= 0 && hits.length < 200; i = text.indexOf(q, i + 1)) hits.push([i, alike(text.slice(Math.max(0, i - 64), i).trimEnd(), before, true) + alike(text.slice(i + q.length, i + q.length + 64).trimStart(), after, false)]);
    hits.sort((x, y) => y[1] - x[1]);
    if (hits.length && (hits.length === 1 || hits[0][1] > hits[1][1])) return { range: rangeAt(hits[0][0], hits[0][0] + q.length), status: 'same' };
    if (hits.length) return null;
    // The words are gone, and what stood around them is still there: the text between them is the new text.
    if (before.length >= 12 && after.length >= 12) {
      const i = text.indexOf(before); const j = i < 0 ? -1 : text.indexOf(after, i + before.length);
      if (j > 0 && j - i - before.length <= q.length * 3 + 80 && text.indexOf(before, i + 1) < 0) return { range: rangeAt(i + before.length, Math.max(i + before.length + 1, j)), status: 'changed' };
    }
    return null;
  };
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  /** The named part. A chart is drawn twice, wide and for a phone, under one name: the copy in sight counts. */
  const named = (key) => { const all = [...D.querySelectorAll('[data-key]')].filter((e) => e.dataset.key === key); return all.find((e) => e.getClientRects().length) ?? all[0]; };
  /** Find the part of an anchor in this version: `{ el | range, status }`, status `same`, `moved`, `changed` or `gone`. */
  const find = (a) => {
    if (a.quote) { const hit = findQuote(a); if (hit?.range) return hit; }
    if (a.key) { const el = named(a.key); if (el) return { el, status: a.quote ? 'changed' : 'same' }; }
    // The named part around it: a cell or a line is looked for there first.
    const home = a.within ? named(a.within) : null;
    if (a.row || a.column) for (const c of (home ?? D).querySelectorAll('td,th')) { const x = cellOf(c); if (x.row === (a.row ?? '') && x.column === (a.column ?? '')) return { el: c, status: a.text && cut(c.textContent, 200) !== a.text ? 'changed' : 'same' }; }
    let el = null;
    try { el = a.selector ? D.querySelector(a.selector) : null; } catch { el = null; }
    const text = a.text ?? '';
    const fits = (e) => e.tagName.toLowerCase() === a.tag && cut(e.textContent, 200) === text;
    if (el && !a.key && (fits(el) || !text)) return { el, status: 'same' };
    if (text && a.tag) { for (const place of [home, D]) { const twins = place ? [...place.getElementsByTagName(a.tag)].filter((e) => fits(e) && visible(e)) : []; if (twins.length === 1) return { el: twins[0], status: 'moved' }; } }
    // The path still leads to a part of the same kind under the same heading: its text was changed.
    if (el && !a.key && el.tagName.toLowerCase() === a.tag && (!a.heading || headingOf(el) === a.heading)) return { el, status: 'changed' };
    // The line itself is gone, and the part that held it is still there.
    if (home) return { el: home, status: 'changed' };
    return { status: 'gone' };
  };
  const rectOf = (x) => { const r = x.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };

  const anchorOf = (el, e = null, range = null) => {
    const r = el.getBoundingClientRect();
    const a = { key: el.dataset?.key ?? '', within: el.dataset?.key ? '' : el.closest('[data-key]')?.dataset.key ?? '', selector: selectorOf(el), label: labelOf(el), tag: el.tagName.toLowerCase(), heading: headingOf(el), text: cut(el.textContent, 200), width: innerWidth, ...cellOf(el) };
    if (e && r.width && r.height) Object.assign(a, { x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) });
    if (range) {
      // The offset comes from the selection itself: a word that stands twice keeps its own surroundings.
      const { text, at } = wordsOf(); const i = at.findIndex(([n, k]) => { const p = range.comparePoint(n, k); return p === 0; });
      const q = squash(range.toString()).slice(0, 600);
      Object.assign(a, { quote: q, before: i >= 0 ? text.slice(Math.max(0, i - 64), i) : '', after: i >= 0 ? text.slice(i + q.length, i + q.length + 64) : '' });
    }
    const f = window.film; if (f?.scenes?.length) { const s = f.scenes.findLast((x) => f.time >= x.start - 1e-6) ?? f.scenes[0]; Object.assign(a, { scene: s.id, t: Math.max(0, f.time - s.start) }); }
    if (window.wfDeck) a.slide = window.wfDeck.index;
    return a;
  };

  // ------------------------------------------------------------ pointing

  let mode = 'view';
  let hot = null;
  const picking = () => mode === 'comment' || mode === 'inspect';
  const hover = (el) => { if (el === hot) return; hot = el; say('hover', el ? { rect: rectOf(el), label: labelOf(el) } : {}); };
  const styleOf = (el) => { const c = getComputedStyle(el); let b = el; let ground = ''; while (b && !ground) { const v = getComputedStyle(b).backgroundColor; if (v && !/rgba\(.*, 0\)|transparent/.test(v)) ground = v; b = b.parentElement; } return { font: c.fontFamily.split(',')[0].replace(/"/g, ''), size: c.fontSize, weight: c.fontWeight, color: c.color, ground: ground || '#fff', radius: c.borderTopLeftRadius }; };
  D.addEventListener('pointermove', (e) => { if (picking() && e.pointerType !== 'touch') hover(partOf(e.target)); }, true);
  root().addEventListener('pointerleave', () => hover(null));
  const chosen = () => { const s = getSelection(); return s && !s.isCollapsed && squash(s.toString()).length > 1 ? s.getRangeAt(0) : null; };
  const pickRange = (r) => { const n = r.commonAncestorContainer; const el = partOf(n.nodeType === 1 ? n : n.parentElement) ?? D.body; say('picked', { anchor: anchorOf(el, null, r), rect: rectOf(r) }); };
  // While the person points at parts, a press is not the page's own: no button and no link of it runs.
  for (const t of ['click', 'pointerdown', 'mousedown', 'pointerup', 'mouseup', 'dblclick', 'submit']) D.addEventListener(t, (e) => {
    if (!picking() || !e.isTrusted) return;
    e.stopImmediatePropagation();
    if (t !== 'click') { if (e.target.closest?.('button,a,input,select,textarea,label,summary') && t === 'mousedown') e.preventDefault(); return; }
    e.preventDefault();
    const r = mode === 'comment' ? chosen() : null;
    if (r) return pickRange(r);
    const el = partOf(e.target);
    if (el) say('picked', { anchor: anchorOf(el, e), rect: rectOf(el), ...(mode === 'inspect' ? { style: styleOf(el) } : {}) });
  }, true);
  // A finger moves the handles of a selection for a while: the choice counts when they rest.
  let rest = 0;
  D.addEventListener('selectionchange', () => { clearTimeout(rest); if (mode === 'comment' && matchMedia('(pointer: coarse)').matches) rest = setTimeout(() => { const r = chosen(); if (r) pickRange(r); }, 700); });

  // A link of the page opens in the browser of the person only after they say yes in the viewer.
  D.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]'); if (!a || e.defaultPrevented) return;
    const href = a.getAttribute('href');
    if (href.startsWith('#')) { if (alone) return; e.preventDefault(); const to = D.getElementById(decodeURIComponent(href.slice(1))) ?? D.getElementsByName(href.slice(1))[0]; if (to) say('goto', { rect: rectOf(to) }); return; }
    if (alone) return;
    e.preventDefault(); say('link', { href: a.href.slice(0, 2000) });
  });
  // The keys of the viewer work while the page has the focus.
  addEventListener('keydown', (e) => {
    const t = e.target; if (e.ctrlKey || e.metaKey || e.altKey || (t.matches?.('input,textarea,select,[contenteditable]') && e.key !== 'Escape')) return;
    if (['Escape', 'c', 'v', 'l', '/', ' ', 'ArrowLeft', 'ArrowRight'].includes(e.key) && !e.defaultPrevented) { if (e.key === ' ' && (!window.film || t.matches?.('button,a,summary'))) return; if (/^Arrow/.test(e.key) && !window.film && !window.wfDeck) return; if (e.key === ' ') e.preventDefault(); say('key', { key: e.key }); }
  });

  // ------------------------------------------------------------ places

  let marks = [];
  const places = () => { if (marks.length || mode !== 'view') say('found', { marks: marks.map((m) => { const f = find(m.anchor); const r = f.range ?? f.el; const seen = r && (!f.el || visible(f.el)); return { id: m.id, status: f.status, rect: seen ? rectOf(r) : null }; }) }); };
  let frame = 0; let settle = 0;
  const later = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; places(); }); };

  // The height of the page, so that the viewer gives the frame its whole height. A page that sizes
  // itself by the height of its window would grow without end: it keeps one screen and scrolls itself.
  let high = 0; let grew = 0; let own = false;
  const size = () => {
    if (own || !D.body) return;
    const b = D.body; const s = getComputedStyle(b);
    const h = Math.ceil(Math.max(b.getBoundingClientRect().height + parseFloat(s.marginTop) + parseFloat(s.marginBottom), b.scrollHeight));
    if (Math.abs(h - high) < 2) return;
    if (h > high && high && Math.abs(h - innerHeight) < 40) { grew += 1; if (grew > 4) { own = true; say('size', { own: true }); return; } }
    high = h; say('size', { height: h });
  };

  // What the page showed, part by part. The next version starts from it and moves each part to its
  // new place, so that the person sees what changed.
  const HASH = (s) => { let h = 5381; for (let i = 0; i < s.length; i += 1) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h; };
  const inSight = () => [...D.querySelectorAll('[data-key]')].filter((e) => e.getClientRects().length).slice(0, 600);
  const shown = () => inSight().map((e) => { const r = rectOf(e); return { key: e.dataset.key, x: r.x, y: r.y + scrollY, w: r.w, h: r.h, sum: HASH(squash(e.textContent) + (e.getAttribute('d') ?? '') + (e.getAttribute('src') ?? '')) }; });
  const enter = (old, ms = 700) => {
    const was = new Map((Array.isArray(old) ? old : []).map((o) => [o.key, o])); const changed = [];
    for (const e of inSight()) {
      const o = was.get(e.dataset.key); const r = rectOf(e);
      const now = HASH(squash(e.textContent) + (e.getAttribute('d') ?? '') + (e.getAttribute('src') ?? ''));
      if (was.size && (!o || o.sum !== now) && r.w) changed.push({ key: e.dataset.key, rect: r, area: r.w * r.h });
      if (calm() || !was.size || e instanceof SVGElement && e.closest('svg') !== e) continue;
      if (!o) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: 'ease' });
      else {
        const up = e.parentElement?.closest('[data-key]'); const p = up && was.get(up.dataset.key); const ur = up && rectOf(up);
        const x = o.x - r.x - (p ? p.x - ur.x : 0); const y = o.y - r.y - scrollY - (p ? p.y - ur.y - scrollY : 0);
        if (Math.abs(x) + Math.abs(y) > 1) e.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.3,.9,.25,1)' });
      }
    }
    // The smallest changed part says best what changed: a section that holds it changed too.
    changed.sort((a, b) => a.area - b.area);
    say('entered', { changed: changed.slice(0, 40).map(({ key, rect }) => ({ key, rect })) });
  };

  // ------------------------------------------------------------ time and slides

  const filmNow = (f) => ({ time: f.time ?? 0, playing: Boolean(f.playing) });
  const watchFilm = async () => {
    const f = window.film; if (!f?.ready) return;
    try { await f.ready; } catch (e) { trouble('film', e?.message ?? e); return; }
    say('film', { duration: f.duration, fps: f.fps, width: f.width, height: f.height, scenes: f.scenes.map(({ id, title, start, dur }) => ({ id, title: title ?? id, start, dur })), captions: f.captions ?? [], knobs: f.knobs ?? [], cuts: f.cuts ?? [], ...filmNow(f) });
    f.onTick?.(() => { say('tick', filmNow(f)); if (marks.length) later(); });
  };
  const watchDeck = () => { const d = window.wfDeck; if (!d) return; say('deck', { titles: d.titles, index: d.index }); d.onMove?.(() => { say('slide', { index: d.index }); later(); }); };

  // ------------------------------------------------------------ what a page may ask

  // `wf.state`, `wf.data`, `wf.ask` and `wf.query` reach the viewer as calls with an id. The viewer
  // answers only what the head of the artifact allows.
  let calls = 0; const open = new Map(); const subs = new Map();
  const call = (method, params) => new Promise((ok, no) => {
    if (alone) { no(new Error('the page is open on its own, outside the viewer')); return; }
    calls += 1; const id = calls; const t = setTimeout(() => { open.delete(id); no(new Error(`${method}: no answer`)); }, 15000);
    open.set(id, { ok, no, t }); say('call', { id, method, params });
  });
  const on = (what, fn) => { if (!subs.has(what)) subs.set(what, new Set()); subs.get(what).add(fn); return () => subs.get(what).delete(fn); };
  const push = (what, v) => { for (const fn of subs.get(what) ?? []) { try { fn(v); } catch (e) { trouble('script', e?.message ?? e); } } };
  // What the page watches is read again when the viewer says that something changed. Many changes
  // in one moment make one read, and an answer that is the same as the last one says nothing.
  const watched = new Set();
  const watch = (method, params, fn, failed) => {
    const w = { last: undefined, busy: false, again: false };
    w.read = async () => {
      if (w.busy) { w.again = true; return; }
      w.busy = true;
      try { const v = await call(method, params); const s = JSON.stringify(v); if (s !== w.last && watched.has(w)) { w.last = s; fn(v); } } catch (e) { if (watched.has(w)) failed?.(e); }
      w.busy = false; if (w.again) { w.again = false; w.read(); }
    };
    watched.add(w); w.read(); return () => watched.delete(w);
  };
  const hot0 = { take: null, keep: null };
  window.wf = Object.freeze({
    state: Object.freeze({ get: (key) => call('state.get', { key }), set: (key, value) => call('state.set', { key, value }) }),
    data: Object.freeze({ list: (key) => call('data.list', { key }), put: (key, id, value) => call('data.put', { key, id, value }), remove: (key, id) => call('data.remove', { key, id }), watch: (key, fn, failed) => watch('data.list', { key }, fn, failed) }),
    query: (name, args) => call('query', { name, args }), watchQuery: (name, fn, args, failed) => watch('query', { name, args }, fn, failed ?? ((e) => trouble('query', e.message))),
    /** Put an answer of the person beside the page. It is sent only when they press Send. */
    answer: (key, value, label) => say('answer', { key: String(key).slice(0, 80), value: JSON.stringify(value ?? null).slice(0, 2000), label: String(label ?? '').slice(0, 300) }),
    download: (name, text, type) => call('download', { name, text, type }),
    onLook: (fn) => on('look', fn),
    hot: Object.freeze({ accept: (fn) => { hot0.take = fn; }, snapshot: (fn) => { hot0.keep = fn; } }),
  });

  // ------------------------------------------------------------ messages of the viewer

  const wear = (m) => {
    let s = D.getElementById('wf-look'); if (!s) { s = D.createElement('style'); s.id = 'wf-look'; D.head.append(s); }
    const set = () => { s.textContent = String(m.css ?? ''); for (const [k, v] of Object.entries(m.attrs ?? {})) if (/^data-[a-z-]+$/.test(k)) { if (v === null) root().removeAttribute(k); else root().setAttribute(k, String(v)); } words = null; push('look', m.attrs); size(); later(); };
    if (!m.slow || calm() || !D.startViewTransition || D.hidden) set(); else D.startViewTransition(set).finished.catch(() => {});
  };
  addEventListener('message', (e) => {
    const m = e.data; if (e.source !== top || alone || !m || m.wf !== 1) return;
    const f = window.film; const d = window.wfDeck;
    switch (m.type) {
      case 'mode': mode = String(m.mode); root().dataset.wfMode = mode; hover(null); if (!picking()) getSelection()?.removeAllRanges(); later(); break;
      case 'locate': marks = Array.isArray(m.marks) ? m.marks.slice(0, 300) : []; places(); break;
      case 'look': wear(m); break;
      case 'shown': say('shown', { parts: shown(), hot: (() => { try { return hot0.keep?.() ?? null; } catch { return null; } })() }); break;
      case 'enter': if (m.hot != null) { try { hot0.take?.(m.hot); } catch (x) { trouble('script', x?.message ?? x); } } enter(m.parts, m.ms); break;
      case 'film': if (f?.ready) f.ready.then(() => { if (m.do === 'seek') f.seek(Number(m.t) || 0); else if (m.do === 'play') f.play(); else if (m.do === 'pause') f.pause(); else if (m.do === 'knob') f.setKnob(m.id, m.value); else if (m.do === 'cut') { f.setCut(m.id); watchFilm(); } }).catch(() => {}); break;
      case 'slide': d?.go(Number(m.index) || 0); break;
      case 'texts': say('texts', { parts: [...D.querySelectorAll('h1,h2,h3,p,li,td,th,figcaption,[data-key]')].filter((x) => !x.querySelector('p,li,td,h1,h2,h3')).slice(0, 1500).map((x) => [labelOf(x), cut(x.textContent, 200)]) }); break;
      case 'under': say('under', { id: m.id, names: (Array.isArray(m.points) ? m.points : []).slice(0, 20).map(([x, y]) => { const p = partOf(D.elementFromPoint(x, y)); return p ? { label: labelOf(p), key: p.dataset?.key ?? '' } : null; }) }); break;
      case 'push': if (m.what === 'changed') for (const w of watched) w.read(); else push(String(m.what), m.value); break;
      case 'result': { const c = open.get(m.id); if (!c) break; open.delete(m.id); clearTimeout(c.t); if (m.error) c.no(Object.assign(new Error(String(m.error.message ?? m.error)), { code: m.error.code, current: m.error.current })); else c.ok(m.value); break; }
      default: break;
    }
  });

  // The mark of a pointed-at page: the cursor says that a press writes a comment.
  const css = D.createElement('style'); css.textContent = '[data-wf-mode="comment"],[data-wf-mode="comment"] *{cursor:crosshair!important;-webkit-touch-callout:none}[data-wf-mode="inspect"],[data-wf-mode="inspect"] *{cursor:help!important}';
  (D.head ?? root()).append(css);

  const start = () => {
    new ResizeObserver(() => { size(); later(); }).observe(D.body);
    new MutationObserver(() => { words = null; clearTimeout(settle); settle = setTimeout(() => { size(); later(); }, 60); }).observe(D.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'open', 'class', 'style'] });
    addEventListener('scroll', later, { passive: true, capture: true });
    addEventListener('resize', later);
    D.fonts?.ready.then(() => { size(); later(); });
    size();
    say('ready', { title: D.title.slice(0, 200), errors });
    watchFilm(); watchDeck();
  };
  if (D.readyState === 'loading') addEventListener('DOMContentLoaded', start); else start();
  addEventListener('load', () => { size(); later(); say('loaded'); });
  /** What the check of a new version reads. */
  Object.defineProperty(window, '__wf', { value: Object.freeze({ errors, find, anchorOf, partOf }), enumerable: false });
})();
