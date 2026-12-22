// The layout of nodes and edges, with no coordinate in the spec. Nodes stand in layers, a long edge gets a lane of its own
// between the nodes, and each edge turns in a track of its own. So no edge can go through a node, and a label has room beside its arrow.

import { spread } from './sheet.mjs';

/** Longest-path layers over the forward edges. An edge that closes a loop is turned for the layout and keeps its true arrow. */
export function layers(nodes, edges) {
  const out = new Map(nodes.map((n) => [n.id, []]));
  for (const e of edges) out.get(e.from).push(e);
  const state = new Map();
  const back = new Set();
  const visit = (id) => {
    state.set(id, 1);
    for (const e of out.get(id)) { if (state.get(e.to) === 1) back.add(e); else if (!state.get(e.to)) visit(e.to); }
    state.set(id, 2);
  };
  const into = new Set(edges.map((e) => e.to));
  // Start at what nothing points to, so that a loop is cut at its last edge and not in the middle.
  for (const n of [...nodes.filter((q) => !into.has(q.id)), ...nodes]) if (!state.get(n.id)) visit(n.id);
  const arcs = edges.map((e) => (back.has(e) ? { e, a: e.to, b: e.from, turned: true } : { e, a: e.from, b: e.to, turned: false }));
  const layer = new Map(nodes.map((n) => [n.id, 0]));
  for (let pass = 0; pass <= nodes.length; pass++) {
    let changed = false;
    for (const q of arcs) if (layer.get(q.b) < layer.get(q.a) + 1) { layer.set(q.b, layer.get(q.a) + 1); changed = true; }
    if (!changed) break;
  }
  // A node with no edge in stands right before the first node that it points to.
  for (const n of nodes) { const next = arcs.filter((q) => q.a === n.id); if (next.length && !arcs.some((q) => q.b === n.id)) layer.set(n.id, Math.min(...next.map((q) => layer.get(q.b))) - 1); }
  return { arcs, layer };
}

/**
 * Lay a graph out. `size(node)` answers `{ main, cross, pad }`: its length along the direction of the layers, across it, and the free room at both sides.
 * `label(edge)` answers `{ main, cross }`, or null. `lanes` are the names of the groups in order.
 * Answers boxes, routes and labels on a plane of `main` and `cross`; the caller turns it to right or down.
 */
export function layout(nodes, edges, { size, label, lanes = [], sep = 24, gapMin = 34, snug = false, track = snug ? 8 : 11, labelBefore = false, laneHead = 0, laneMore = [], lanePad = 12 }) {
  const { arcs, layer } = layers(nodes, edges);
  const laneOf = new Map(nodes.map((n) => [n.id, Math.max(0, lanes.indexOf(n.group ?? null))]));
  const count = Math.max(...layer.values()) + 1;
  const rows = Array.from({ length: count }, () => []);
  const items = new Map();
  for (const n of nodes) { const z = size(n); const it = { id: n.id, node: n, layer: layer.get(n.id), lane: laneOf.get(n.id), main: z.main, inner: z.cross, pad: z.pad ?? 0, in: [], out: [] }; items.set(n.id, it); rows[it.layer].push(it); }
  const links = [];
  for (const q of arcs) {
    const [a, b] = [items.get(q.a), items.get(q.b)];
    const chain = [a];
    for (let l = a.layer + 1; l < b.layer; l++) { const d = { id: `${links.length}~${l}~${q.a}~${q.b}`, dummy: true, layer: l, lane: b.lane, main: 0, cross: 10, in: [], out: [] }; rows[l].push(d); chain.push(d); }
    chain.push(b);
    q.links = chain.slice(1).map((t, i) => { const k = { q, s: chain[i], t, last: i === chain.length - 2 }; chain[i].out.push(k); t.in.push(k); links.push(k); return k; });
    q.label = label(q.e);
    // The label stands on the last part of the edge, so its line needs that much room across.
    if (q.label) { const d = chain.at(-2); if (d.dummy) d.cross = Math.max(d.cross, q.label.cross); }
  }

  /* The order inside a layer: sweep both ways by the middle of the neighbours, and keep the order with the fewest crossings. */
  const place = () => rows.forEach((r) => r.forEach((it, i) => { it.pos = i; }));
  const crossings = () => {
    let n = 0;
    for (let l = 0; l < count - 1; l++) {
      const k = links.filter((q) => q.s.layer === l);
      for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) if ((k[i].s.pos - k[j].s.pos) * (k[i].t.pos - k[j].t.pos) < 0) n += 1;
    }
    return n;
  };
  rows.forEach((r) => r.sort((a, b) => a.lane - b.lane));
  place();
  let best = { n: crossings(), order: rows.map((r) => [...r]) };
  for (let pass = 0; pass < 24 && best.n; pass++) {
    const down = pass % 2 === 0;
    for (let k = 1; k < count; k++) {
      const r = rows[down ? k : count - 1 - k];
      for (const it of r) { const near = (down ? it.in.map((q) => q.s) : it.out.map((q) => q.t)).map((q) => q.pos); it.want = near.length ? near.reduce((a, b) => a + b, 0) / near.length + (pass % 4 > 1 ? 1e-3 * (r.length - it.pos) : 0) : it.pos; }
      r.sort((a, b) => a.lane - b.lane || a.want - b.want || a.pos - b.pos);
      r.forEach((it, i) => { it.pos = i; });
    }
    const n = crossings();
    if (n < best.n) best = { n, order: rows.map((r) => [...r]) };
  }
  best.order.forEach((r, l) => { rows[l] = r; });
  place();

  /* Ports: each edge has its own place on the side of its node. The node grows when its edges need more room. */
  const portNeed = (ks, side) => ks.reduce((t, k) => t + Math.max(13, side === 'in' && k.last && k.q.label ? k.q.label.cross : 0), 0) + 8;
  for (const it of items.values()) { it.inner = Math.max(it.inner, it.in.length > 1 ? portNeed(it.in, 'in') : 0, it.out.length > 1 ? portNeed(it.out, 'out') : 0, it.in.length === 1 && it.in[0].q.label ? Math.min(it.inner, it.in[0].q.label.cross) : 0); it.cross = it.inner + 2 * it.pad; }

  /* Positions across: as near to the neighbours as the room allows, inside the band of the lane. */
  const lanesN = Math.max(1, lanes.length);
  const bands = [];
  let edge = 0;
  const pack = (its) => its.reduce((t, it) => t + it.cross + sep, 0);
  for (let g = 0; g < lanesN; g++) {
    const tall = Math.max(0, ...rows.map((r) => pack(r.filter((it) => it.lane === g))));
    const framed = lanes[g] != null;
    const head = framed ? laneHead : 0;
    const pad = framed ? lanePad : 0;
    bands.push({ name: lanes[g] ?? null, at: edge, lo: edge + head + pad - sep / 2, hi: edge + head + pad + tall - sep / 2, size: head + pad * 2 + tall - sep + (laneMore[g] ?? 0) });
    edge += tall ? head + pad * 2 + tall - sep + (laneMore[g] ?? 0) + (g < lanesN - 1 ? sep * 0.7 : 0) : 0;
  }
  for (const r of rows) for (const [g, b] of bands.entries()) { const own = r.filter((it) => it.lane === g); let y = (b.lo + b.hi - pack(own)) / 2; for (const it of own) { it.c = y + sep / 2 + it.cross / 2; y += it.cross + sep; } }
  const settle = (r, want) => { for (const [g, b] of bands.entries()) { const own = r.filter((it) => it.lane === g); if (!own.length) continue; const at = spreadOrder(own.map((it) => ({ y: want(it), h: it.cross + sep })), b.lo, b.hi); own.forEach((it, i) => { it.c = at[i]; }); } };
  const mean = (a, d) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : d);
  for (let pass = 0; pass < 10; pass++) {
    for (let k = 1; k < count; k++) settle(rows[k], (it) => mean(it.in.map((q) => q.s.c), it.c));
    for (let k = count - 2; k >= 0; k--) settle(rows[k], (it) => mean(it.out.map((q) => q.t.c), it.c));
  }
  settle(rows[0], (it) => mean(it.out.map((q) => q.t.c), it.c));

  for (const r of rows) for (const it of r) {
    for (const side of ['in', 'out']) {
      const ks = it[side].sort((a, b) => (side === 'in' ? a.s.pos - b.s.pos || a.s.c - b.s.c : a.t.pos - b.t.pos || a.t.c - b.t.c));
      if (it.dummy) { for (const k of ks) k[side] = it.c; continue; }
      const need = ks.map((k) => Math.max(13, side === 'in' && k.last && k.q.label ? k.q.label.cross : 0));
      const total = need.reduce((a, b) => a + b, 0);
      // A label stands on one side of its line, so the room of the port is on that side.
      // One edge goes to the middle. Several take the room that they need, around the middle.
      let y = it.c - total / 2;
      ks.forEach((k, i) => { k[side] = ks.length === 1 ? it.c : labelBefore ? y + need[i] - 6.5 : y + 6.5; y += need[i]; });
    }
  }
  // A small bend says nothing, so an end moves when it has the room: a port along its node, a lane between its neighbours.
  const move = (k, side, to) => {
    const it = side === 'out' ? k.s : k.t;
    if (it.dummy) {
      const [p, q] = [rows[it.layer][it.pos - 1], rows[it.layer][it.pos + 1]];
      const half = it.cross / 2;
      if ((p && p.lane === it.lane && to - half < p.c + p.cross / 2 + 8) || (q && q.lane === it.lane && to + half > q.c - q.cross / 2 - 8)) return false;
      it.c = to;
      for (const l of it.in) l.in = to;
      for (const l of it.out) l.out = to;
      return true;
    }
    if (Math.abs(to - it.c) > it.inner / 2 - 9) return false;
    const room = (l) => Math.max(13, side === 'in' && l.last && l.q.label ? l.q.label.cross : 0);
    const own = it[side];
    const i = own.indexOf(k);
    const [p, q] = [own[i - 1], own[i + 1]];
    if ((p && to - p[side] < room(labelBefore ? k : p) - 0.1) || (q && q[side] - to < room(labelBefore ? q : k) - 0.1)) return false;
    k[side] = to;
    return true;
  };
  for (let pass = 0; pass < 3; pass++) for (const k of links) {
    if (Math.abs(k.out - k.in) > 26 || k.out === k.in) continue;
    if (!(k.t.dummy ? move(k, 'in', k.out) || move(k, 'out', k.in) : move(k, 'out', k.in) || move(k, 'in', k.out))) { const mid = (k.out + k.in) / 2; const was = k.out; if (move(k, 'out', mid) && !move(k, 'in', mid)) move(k, 'out', was); }
  }

  /* The gaps between the layers: first the tracks where edges turn, then the labels. */
  const mains = [];
  let at = 0;
  for (let l = 0; l < count; l++) {
    const thick = Math.max(0, ...rows[l].map((it) => it.main));
    mains.push({ at, size: thick });
    for (const it of rows[l]) it.m = at;
    at += thick;
    if (l === count - 1) break;
    const own = links.filter((k) => k.s.layer === l);
    const turning = own.filter((k) => Math.abs(k.out - k.in) > 0.5);
    const lo = (k) => Math.min(k.out, k.in) - 4;
    const hi = (k) => Math.max(k.out, k.in) + 4;
    const meet = (a, b) => lo(a) < hi(b) && lo(b) < hi(a);
    const downs = turning.filter((k) => k.in > k.out).sort((a, b) => b.out - a.out);
    const ups = turning.filter((k) => k.in < k.out).sort((a, b) => a.out - b.out);
    const done = [];
    for (const set of [downs, ups]) for (const k of set) {
      k.track = Math.max(-1, ...done.filter((d) => set.includes(d) && meet(d, k)).map((d) => d.track)) + 1;
      while (done.some((d) => d.track === k.track && meet(d, k))) k.track += 1;
      done.push(k);
    }
    const tracks = Math.max(0, ...turning.map((k) => k.track + 1));
    const text = Math.max(0, ...own.filter((k) => k.last && k.q.label).map((k) => k.q.label.main));
    const gap = snug ? Math.max(24, 8 + tracks * track + (text ? text + 14 : 12)) : Math.max(gapMin, 12 + tracks * track + (text ? text + 20 : 14));
    mains[l].gap = gap; mains[l].tracks = tracks; mains[l].text = text;
    at += gap;
  }
  return { rows, items, arcs, links, mains, bands, main: at, cross: edge, crossings: best.n, track };
}
/** `spread`, but the order is given and does not follow the wishes. */
function spreadOrder(items, lo, hi) {
  const order = [];
  let last = -Infinity;
  for (const it of items) { last = Math.max(last + 1e-6, it.y); order.push({ y: last, h: it.h }); }
  return spread(order, lo, hi);
}

/** Room that is left goes to the gaps between the layers, up to a limit. */
export function stretch(g, room, most = 70) {
  const n = g.mains.length - 1;
  if (n < 1 || room <= g.main) return g;
  const add = Math.min(most, (room - g.main) / n);
  g.mains.forEach((m, i) => { m.at += add * i; if (m.gap) m.gap += add; });
  for (const r of g.rows) for (const it of r) it.m = g.mains[it.layer].at;
  g.main += add * n;
  return g;
}

/** The points of an edge from its start to its end on the plane, and where its label can stand: the last straight part. */
export function route(g, q) {
  const pts = [];
  let label = null;
  for (const k of q.links) {
    const s = g.mains[k.s.layer];
    const t = g.mains[k.t.layer];
    const from = k.s.dummy ? s.at : s.at + (s.size + k.s.main) / 2;
    const to = k.t.dummy ? t.at + t.size : t.at + (t.size - k.t.main) / 2;
    if (!pts.length) pts.push([from, k.out]);
    let turn = from;
    if (Math.abs(k.out - k.in) > 0.5) { turn = s.at + s.size + 12 + k.track * g.track; pts.push([turn, k.out], [turn, k.in]); }
    pts.push([to, k.in]);
    if (k.last) label = { from: Math.max(turn, s.at + s.size + 6), to, cross: k.in };
  }
  // Points on one straight line are one part.
  const out = pts.filter((p, i) => !(i && i < pts.length - 1 && ((pts[i - 1][0] === p[0] && p[0] === pts[i + 1][0]) || (pts[i - 1][1] === p[1] && p[1] === pts[i + 1][1]))));
  return { pts: q.turned ? out.reverse() : out, label };
}

/** A line with round corners through points. */
export function roundPath(pts, r = 7) {
  const f = (n) => Math.round(n * 10) / 10;
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [p, q, n] = [pts[i - 1], pts[i], pts[i + 1]];
    const [a, b] = [Math.hypot(q[0] - p[0], q[1] - p[1]), Math.hypot(n[0] - q[0], n[1] - q[1])];
    const k = Math.min(r, a / 2, b / 2);
    if (k < 0.5) { d += `L${f(q[0])} ${f(q[1])}`; continue; }
    d += `L${f(q[0] - ((q[0] - p[0]) / a) * k)} ${f(q[1] - ((q[1] - p[1]) / a) * k)}Q${f(q[0])} ${f(q[1])} ${f(q[0] + ((n[0] - q[0]) / b) * k)} ${f(q[1] + ((n[1] - q[1]) / b) * k)}`;
  }
  return `${d}L${f(pts.at(-1)[0])} ${f(pts.at(-1)[1])}`;
}

/** Faults that a reader sees: edges that cross, and an edge through a node. `boxes`: `[{ id, x, y, w, h }]`, `paths`: `[{ from, to, pts }]`. */
export function graphFaults(boxes, paths) {
  const segs = paths.map((p) => p.pts.slice(1).map((b, i) => [p.pts[i], b]));
  const cross = [];
  const cut = (a, b) => {
    const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const [d1, d2, d3, d4] = [o(b[0], b[1], a[0]), o(b[0], b[1], a[1]), o(a[0], a[1], b[0]), o(a[0], a[1], b[1])];
    return ((d1 > 0.01 && d2 < -0.01) || (d1 < -0.01 && d2 > 0.01)) && ((d3 > 0.01 && d4 < -0.01) || (d3 < -0.01 && d4 > 0.01));
  };
  for (let i = 0; i < paths.length; i++) for (let j = i + 1; j < paths.length; j++) if (segs[i].some((a) => segs[j].some((b) => cut(a, b)))) cross.push([paths[i], paths[j]]);
  const through = [];
  for (const [i, p] of paths.entries()) for (const b of boxes) {
    if (b.id === p.from || b.id === p.to) continue;
    const inner = { x: b.x + 2, y: b.y + 2, w: b.w - 4, h: b.h - 4 };
    if (segs[i].some(([s, t]) => { const n = Math.ceil(Math.hypot(t[0] - s[0], t[1] - s[1]) / 3) || 1; for (let k = 0; k <= n; k++) { const [x, y] = [s[0] + ((t[0] - s[0]) * k) / n, s[1] + ((t[1] - s[1]) * k) / n]; if (x > inner.x && x < inner.x + inner.w && y > inner.y && y < inner.y + inner.h) return true; } return false; })) through.push([p, b]);
  }
  return { cross, through };
}
