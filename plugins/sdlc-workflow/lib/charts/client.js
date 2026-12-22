// What moves in a chart or a diagram: the tooltip, the linked highlight, the filter with its chip, the stepper and the flow dots.
// A classic script with one global, `wfCharts`. It loads nothing. Every text of the data goes in as text, never as markup.
(() => {
  'use strict';
  if (window.wfCharts) return;
  const NS = 'http://www.w3.org/2000/svg';
  const all = (q, root = document) => [...root.querySelectorAll(q)];
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';

  /* ───── the parts of a mark: the panel, the series and the x ───── */
  const dimsOf = (svg) => { try { return JSON.parse(svg.dataset.dims ?? '[]'); } catch { return []; } };
  function partsOf(mark, dims) {
    let name = mark.dataset.mark ?? '';
    let by = '';
    if (dims[0]) { const i = name.indexOf('/'); by = name.slice(0, i); name = name.slice(i + 1); }
    const i = name.indexOf('|');
    return [by, name.slice(0, i), name.slice(i + 1)];
  }

  /* ───── tooltip ───── */
  const tip = el('div', 'wf-tip');
  tip.hidden = true;
  tip.setAttribute('role', 'status');
  let open = null;
  const cache = new WeakMap();
  function spots(svg) {
    const box = svg.getBoundingClientRect();
    const old = cache.get(svg);
    if (old && old.w === box.width && old.h === box.height) return old.list;
    const dims = dimsOf(svg);
    const list = all('[data-tip]', svg).map((m) => { const r = m.getBoundingClientRect(); return { m, x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height, p: partsOf(m, dims) }; });
    cache.set(svg, { w: box.width, h: box.height, list });
    return list;
  }
  const LINES = ['line', 'area'];
  function nearest(svg, cx, cy, touch) {
    const box = svg.getBoundingClientRect();
    const [x, y] = [cx - box.left, cy - box.top];
    // On a line the reader aims at a date, so the distance along x counts and the one along y hardly does.
    const along = LINES.includes(svg.dataset.kind) || svg.querySelector('.wf-pt');
    const reach = touch ? 48 : 36;
    let best = null;
    for (const s of spots(svg)) {
      if (s.m.closest('.wf-off, .wf-wait')) continue;
      const dx = Math.max(s.x - x, 0, x - s.x - s.w);
      const dy = Math.max(s.y - y, 0, y - s.y - s.h);
      const mid = Math.hypot(s.x + s.w / 2 - x, s.y + s.h / 2 - y);
      const d = along && s.m.classList.contains('wf-pt') ? Math.abs(s.x + s.w / 2 - x) + Math.abs(s.y + s.h / 2 - y) * 0.08 : Math.hypot(dx, dy) * 1000 + Math.min(mid, 900) + s.w * s.h * 1e-4;
      const ok = along ? d < reach * 2 || Math.hypot(dx, dy) < reach : Math.hypot(dx, dy) < reach;
      if (ok && (!best || d < best.d)) best = { d, s };
    }
    return best?.s ?? null;
  }
  function row(text, colour) {
    const line = el('div');
    if (colour) { const k = el('i'); k.style.background = colour; line.append(k); }
    const at = text.lastIndexOf(': ');
    const words = el('span');
    if (at < 0) words.textContent = text; else { line.append(el('b', '', text.slice(at + 2))); words.textContent = text.slice(0, at); }
    line.append(words);
    return line;
  }
  function show(svg, s, pinned = false) {
    hide();
    const list = spots(svg);
    // Every series at the same x, in the order in which they lie on the page.
    const same = s.m.classList.contains('wf-pt') || LINES.includes(svg.dataset.kind) ? list.filter((o) => o.p[2] === s.p[2] && o.p[0] === s.p[0] && !o.m.closest('.wf-off') && o.p[1] !== 'goal').sort((a, b) => a.y - b.y).slice(0, 9) : [s];
    const rows = same.length > 1 ? same : [s];
    tip.replaceChildren(...rows.map((o) => { const f = getComputedStyle(o.m).fill; return row(o.m.dataset.tip, rows.length > 1 && f !== 'none' ? f : null); }));
    if (!tip.isConnected) document.body.append(tip);
    tip.hidden = false;
    const vb = svg.viewBox.baseVal;
    const box = svg.getBoundingClientRect();
    const k = vb.width / box.width;
    const extra = [];
    if (s.m.classList.contains('wf-pt') || LINES.includes(svg.dataset.kind)) {
      for (const o of rows) { const c = document.createElementNS(NS, 'circle'); c.setAttribute('class', 'wf-ring'); c.setAttribute('cx', (o.x + o.w / 2) * k); c.setAttribute('cy', (o.y + o.h / 2) * k); c.setAttribute('r', 5); svg.append(c); extra.push(c); }
    } else if (!s.m.matches('g')) { const c = document.createElementNS(NS, 'rect'); c.setAttribute('class', 'wf-ring'); for (const [a, v] of [['x', s.x * k - 1.5], ['y', s.y * k - 1.5], ['width', s.w * k + 3], ['height', s.h * k + 3], ['rx', s.m.tagName === 'circle' ? 99 : 2]]) c.setAttribute(a, v); svg.append(c); extra.push(c); }
    open = { svg, s, pinned, extra };
    const [mx, my] = [box.left + s.x + s.w / 2, box.top + s.y];
    const t = tip.getBoundingClientRect();
    const left = Math.max(8, Math.min(document.documentElement.clientWidth - t.width - 8, mx - t.width / 2));
    const above = my - t.height - 12;
    tip.style.transform = `translate(${Math.round(left)}px, ${Math.round(above > 4 ? above : Math.min(innerHeight - t.height - 4, box.top + s.y + s.h + 14))}px)`;
  }
  function hide() { if (!open) return; open.extra.forEach((e) => e.remove()); tip.hidden = true; open = null; }

  /* ───── linked highlight ───── */
  let lit = [];
  function dark(list) { for (const e of lit) e.classList.remove('wf-dim'); lit = list; for (const e of lit) e.classList.add('wf-dim'); }
  /** Light one node or edge with what is connected to it, in every diagram and in the text of the page. */
  function light(ref) {
    if (ref == null) { dark([]); return; }
    const off = [];
    for (const svg of all('.wf-chart svg')) {
      const parts = all('[data-ref]', svg);
      if (!parts.some((p) => p.dataset.ref === ref)) continue;
      const edge = ref.includes('>') && parts.some((p) => p.dataset.ref === ref && p.classList.contains('wf-edge'));
      const on = new Set(edge ? [ref, ...ref.split('>')] : [ref]);
      if (!edge) for (const p of parts) { const r = p.dataset.ref; if (p.classList.contains('wf-edge') && (r.startsWith(`${ref}>`) || r.endsWith(`>${ref}`))) { on.add(r); r.split('>').forEach((q) => on.add(q)); } }
      off.push(...parts.filter((p) => !on.has(p.dataset.ref)));
    }
    dark(off);
  }
  /** Light a value of the data, wherever a chart of the page has it. */
  function lightValue(value) {
    const off = [];
    for (const svg of all('.wf-chart svg[data-dims]')) {
      const s = spots(svg);
      if (!s.some((o) => o.p.includes(value))) continue;
      const lines = new Set();
      for (const o of s) { if (o.p.includes(value)) continue; const g = o.m.closest('.wf-line'); if (g) lines.add(g); else off.push(o.m); }
      off.push(...lines, ...all('[data-pick]', svg).filter((t) => t.dataset.pick !== value && s.some((o) => o.p.includes(t.dataset.pick))), ...all('[data-for]', svg).filter((t) => !partsOf({ dataset: { mark: t.dataset.for } }, dimsOf(svg)).includes(value)));
    }
    dark(off);
  }

  /* ───── filter: it is always visible as a chip ───── */
  const filters = new Map();
  let chips = null;
  function apply() {
    hide();
    dark([]);
    const figures = all('.wf-chart');
    let without = 0;
    for (const f of figures) {
      let can = false;
      for (const svg of all('svg[data-dims]', f)) {
        const dims = dimsOf(svg);
        const use = [...filters].filter(([d]) => dims.includes(d));
        if (use.length) can = true;
        // The goal belongs to every series, so a filter leaves it.
        const ok = (p) => p[1] === 'goal' || use.every(([d, v]) => p[dims.indexOf(d)] === v);
        for (const m of all('[data-mark]', svg)) m.classList.toggle('wf-off', !ok(partsOf(m, dims)));
        for (const t of all('[data-for]', svg)) t.classList.toggle('wf-off', !ok(partsOf({ dataset: { mark: t.dataset.for } }, dims)));
        for (const g of all('.wf-line', svg)) { const ms = all('[data-mark]', g); g.classList.toggle('wf-off', ms.length > 0 && ms.every((m) => m.classList.contains('wf-off'))); }
        const have = spots(svg);
        for (const t of all('[data-pick]', svg)) { const v = t.dataset.pick; const own = have.filter((o) => o.p.includes(v)); t.classList.toggle('wf-off', use.length > 0 && own.length > 0 && own.every((o) => o.m.classList.contains('wf-off'))); }
      }
      for (const tr of all('tbody tr', f)) {
        const cells = all('[data-dim]', tr);
        if (!cells.length) continue;
        const use = [...filters].filter(([d]) => cells.some((c) => c.dataset.dim === d));
        if (use.length) can = true;
        tr.classList.toggle('wf-gone', !use.every(([d, v]) => cells.some((c) => c.dataset.dim === d && c.dataset.value === v)));
      }
      if (filters.size && !can && f.querySelector('svg[data-dims], [data-dim]')) without += 1;
    }
    if (!chips) { chips = el('div', 'wf-chips'); chips.setAttribute('role', 'status'); const first = figures[0]; if (first) first.before(chips); }
    chips.replaceChildren(...[...filters].map(([d, v]) => { const b = el('button', '', `${d}: ${v}  ✕`); b.type = 'button'; b.setAttribute('aria-label', `Remove the filter ${d}: ${v}`); b.addEventListener('click', () => { filters.delete(d); apply(); }); return b; }), ...(without ? [el('span', '', without === 1 ? 'One figure does not have this column and shows everything.' : `${without} figures do not have this column and show everything.`)] : []));
    document.dispatchEvent(new CustomEvent('wf-filter', { detail: Object.fromEntries(filters) }));
  }
  function filter(dim, value) { if (value == null || filters.get(dim) === String(value)) filters.delete(dim); else filters.set(String(dim), String(value)); apply(); }
  /** The column that a name in a chart belongs to. */
  function dimOf(svg, value) { const dims = dimsOf(svg); const s = spots(svg).find((o) => o.p.includes(value)); const i = s ? s.p.findIndex((v, k) => v === value && dims[k]) : -1; return i < 0 ? null : dims[i]; }

  /* ───── stepper ───── */
  function stepper(f) {
    const items = all('.wf-steps > li', f).map((li) => { let show = []; try { show = JSON.parse(li.dataset.show); } catch { /* shows nothing */ } return { text: li.textContent, show }; });
    if (!items.length || f.querySelector('.wf-play')) return;
    const named = new Set(items.flatMap((i) => i.show));
    const bar = el('div', 'wf-play');
    const button = (t, fn) => { const b = el('button', '', t); b.type = 'button'; b.addEventListener('click', fn); return b; };
    const count = el('small');
    const words = el('p');
    words.setAttribute('aria-live', 'polite');
    let at = items.length;
    let timer = null;
    const stop = () => { clearTimeout(timer); timer = null; play.textContent = 'Play'; };
    const go = (n) => {
      at = Math.max(0, Math.min(items.length, n));
      const whole = at === items.length;
      const on = new Set(items.slice(0, at + 1).flatMap((i) => i.show));
      const now = new Set(whole ? [] : items[at].show);
      f.classList.toggle('wf-stepping', true);
      for (const p of all('[data-ref]', f)) { const keys = [p.dataset.ref, p.dataset.no].filter(Boolean); const known = keys.some((k) => named.has(k)); p.classList.toggle('wf-wait', !whole && known && !keys.some((k) => on.has(k))); p.classList.toggle('wf-now', keys.some((k) => now.has(k))); }
      count.textContent = whole ? `${items.length} steps` : `${at + 1} of ${items.length}`;
      words.textContent = whole ? 'The whole picture.' : items[at].text;
      back.disabled = at === 0;
      next.disabled = whole;
    };
    const tick = () => { if (at >= items.length) { stop(); return; } timer = setTimeout(() => { go(at + 1); tick(); }, 1400 + items[at].text.length * 45); };
    const play = button('Play', () => { if (timer) { stop(); return; } go(0); play.textContent = 'Stop'; tick(); });
    const back = button('Back', () => { stop(); go(at - 1); });
    const next = button('Next', () => { stop(); go(at + 1); });
    bar.append(play, back, next, count, words);
    f.querySelector('.wf-steps').after(bar);
    go(items.length);
  }

  /* ───── flow dots: the time between two dots says how often the edge is used ───── */
  const flows = new Set();
  let frame = 0;
  function flow(svg) {
    const wires = all('.wf-wire[data-rate]', svg).map((path) => ({ path, rate: Number(path.dataset.rate) })).filter((w) => w.rate > 0);
    if (!wires.length) return;
    const top = Math.max(...wires.map((w) => w.rate));
    const f = { svg, wires: wires.map((w) => ({ ...w, every: Math.min(20, (0.7 * top) / w.rate), wait: 0, dots: [] })), on: false };
    new IntersectionObserver((es) => { f.on = es.at(-1).isIntersecting; if (f.on) { flows.add(f); start(); } else flows.delete(f); }).observe(svg);
  }
  let last = 0;
  function start() { if (!frame && !still()) { last = 0; frame = requestAnimationFrame(run); } }
  function run(t) {
    const dt = last ? Math.min(0.1, (t - last) / 1000) : 0;
    last = t;
    frame = 0;
    if (!flows.size || document.hidden || still()) { for (const f of flows) for (const w of f.wires) { w.dots.forEach((d) => d.c.remove()); w.dots = []; } return; }
    for (const f of flows) {
      const wait = f.svg.closest('.wf-chart').querySelector('.wf-play p')?.textContent;
      for (const w of f.wires) {
        w.wait -= dt;
        const len = (w.len ??= w.path.getTotalLength());
        if (w.wait <= 0 && !(wait && w.path.closest('.wf-wait'))) { w.wait += w.every; if (w.wait < 0) w.wait = w.every; const c = document.createElementNS(NS, 'circle'); c.setAttribute('r', 3.6); c.setAttribute('class', 'wf-token'); w.path.parentNode.append(c); w.dots.push({ c, d: 0 }); }
        w.dots = w.dots.filter((d) => { d.d += dt * 85; if (d.d >= len) { d.c.remove(); return false; } const p = w.path.getPointAtLength(d.d); d.c.setAttribute('cx', p.x); d.c.setAttribute('cy', p.y); return true; });
      }
    }
    frame = requestAnimationFrame(run);
  }

  /* ───── events: one listener for the page, so a figure that comes later works too ───── */
  const chartOf = (t) => (t instanceof Element ? t.closest('.wf-chart svg[role="img"]') : null);
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    if (open?.pinned) return;
    const svg = chartOf(e.target);
    if (!svg) { hide(); return; }
    const s = nearest(svg, e.clientX, e.clientY, false);
    if (!s) hide(); else if (open?.s !== s) show(svg, s);
  });
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch' || !(e.target instanceof Element)) return;
    const pick = e.target.closest('.wf-chart [data-pick], .wf-chart td[data-dim]');
    if (pick) { lightValue(pick.dataset.pick ?? pick.dataset.value); return; }
    const ref = e.target.closest('[data-ref]');
    if (ref) light(ref.dataset.ref); else if (lit.length) dark([]);
  });
  document.addEventListener('click', (e) => {
    if (!(e.target instanceof Element)) return;
    const pick = e.target.closest('.wf-chart [data-pick]');
    if (pick) { const d = dimOf(pick.ownerSVGElement, pick.dataset.pick); if (d) { filter(d, pick.dataset.pick); return; } }
    const cell = e.target.closest('.wf-chart td[data-dim]');
    if (cell && !String(getSelection())) { filter(cell.dataset.dim, cell.dataset.value); return; }
    const svg = chartOf(e.target);
    if (!svg) { hide(); if (e.pointerType === 'touch') dark([]); return; }
    const s = nearest(svg, e.clientX, e.clientY, e.pointerType === 'touch');
    const same = open?.pinned && open.s === s;
    hide();
    if (s && !same) show(svg, s, true);
    if (e.pointerType === 'touch') { const ref = e.target.closest('[data-ref]'); light(ref && !same ? ref.dataset.ref : null); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { hide(); if (filters.size && !(e.target instanceof HTMLInputElement)) { filters.clear(); apply(); } return; }
    const svg = document.activeElement?.matches?.('.wf-chart svg[role="img"]') ? document.activeElement : null;
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!svg || !step) return;
    const list = spots(svg).filter((s) => !s.m.closest('.wf-off, .wf-wait'));
    if (!list.length) return;
    e.preventDefault();
    const i = open?.svg === svg ? list.indexOf(open.s) : step > 0 ? -1 : 0;
    show(svg, list[(i + step + list.length) % list.length], true);
  });
  addEventListener('scroll', () => { if (open) hide(); }, { passive: true, capture: true });
  addEventListener('resize', hide);
  document.addEventListener('focusout', () => { if (open?.pinned) hide(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); });

  const done = new WeakSet();
  function refresh() {
    for (const f of all('.wf-chart')) {
      if (done.has(f)) continue;
      done.add(f);
      for (const svg of all('svg[role="img"]', f)) { if (svg.querySelector('[data-tip]')) svg.tabIndex = 0; flow(svg); }
      stepper(f);
    }
  }
  window.wfCharts = { refresh, filter, clear() { filters.clear(); apply(); }, get filters() { return Object.fromEntries(filters); }, highlight: light };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refresh); else refresh();
})();
