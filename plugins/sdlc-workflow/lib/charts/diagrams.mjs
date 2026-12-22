// Diagrams from names and relations. The spec holds no coordinate.

import { graphFaults, layout, layers, roundPath, route, stretch } from './graph.mjs';
import { ACCENT, CONTEXT, GROUND, INK, LINE, QUIET, THIN, r1, tint } from './sheet.mjs';
import { didYouMean } from './spec.mjs';
import { clock, dateText, toTime } from './text.mjs';
import { periodOf, timeTicks } from './data.mjs';

const SURFACE = 'var(--surface)';
const COMMON = ['v', 'kind', 'id', 'title', 'subtitle', 'source', 'alt', 'steps', 'highlight'];
export const DIAGRAMS = {
  flow: ['nodes', 'edges', 'groups', 'direction'],
  architecture: ['nodes', 'edges', 'groups', 'direction'],
  states: ['states', 'transitions', 'direction', 'start'],
  sequence: ['actors', 'messages'],
  tree: ['root'],
  timeline: ['events', 'scale'],
  cycle: ['states'],
  diff: ['verdict', 'files', 'patch', 'notes', 'before', 'after', 'path'],
};
const TONE = { good: 'var(--good)', warn: 'var(--warn)', bad: 'var(--bad)' };
const SHAPES = ['box', 'db', 'queue', 'person', 'external', 'choice'];

/** Check the fields of a diagram spec. */
export function readDiagram(spec, say) {
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) { say('The spec is not an object. Write { "kind": "flow", "title": …, "nodes": [...], "edges": [...] }.'); return null; }
  if (!Object.hasOwn(DIAGRAMS, spec.kind)) { say(`The diagram kind “${spec.kind ?? ''}” does not exist.${didYouMean(spec.kind ?? '', Object.keys(DIAGRAMS))} The kinds are ${Object.keys(DIAGRAMS).join(', ')}.`); return null; }
  const allowed = [...COMMON, ...DIAGRAMS[spec.kind]];
  for (const k of Object.keys(spec)) if (!allowed.includes(k)) say(['x', 'y', 'width', 'height', 'positions'].includes(k) ? `The field “${k}” was left out: a diagram has no coordinates. Say what is connected, and the layout follows.` : `The field “${k}” is not known for kind “${spec.kind}”.${didYouMean(k, allowed)} It was left out.`);
  if (!String(spec.title ?? '').trim()) say('The diagram has no title. Write in `title` what the reader must see, as a full sentence.');
  return spec;
}

/** An edge from a text such as "web -> api: reads" (or "web --> api" for an edge that does not wait), or from an object. */
function readEdge(e, say) {
  if (typeof e === 'string') {
    const m = /^\s*(.+?)\s*(--?>)\s*(.+?)\s*(?::\s+(.*))?$/.exec(e);
    if (!m) { say(`The edge “${e}” is not clear. Write "from -> to: what goes over it".`); return null; }
    return { from: m[1], to: m[3], label: m[4] ?? '', async: m[2] === '-->' };
  }
  if (Array.isArray(e)) return { from: String(e[0] ?? ''), to: String(e[1] ?? ''), label: String(e[2] ?? '') };
  if (!e || typeof e !== 'object') return null;
  return { ...e, from: String(e.from ?? ''), to: String(e.to ?? ''), label: String(e.label ?? '') };
}
function readNodes(list, say, what) {
  const seen = new Set();
  const out = [];
  for (const n of Array.isArray(list) ? list : []) {
    const o = n && typeof n === 'object' ? { ...n } : { id: n };
    o.id = String(o.id ?? o.label ?? '');
    o.label = String(o.label ?? o.id);
    o.note = o.note == null ? '' : String(o.note);
    if (!o.id) { say(`One of the ${what} has no name. Give it an \`id\` or a \`label\`.`); continue; }
    if (seen.has(o.id)) { say(`The name “${o.id}” is there twice in ${what}. Give each its own \`id\`.`); continue; }
    if (o.shape != null && !SHAPES.includes(o.shape)) { say(`The shape “${o.shape}” of “${o.id}” does not exist. Use ${SHAPES.join(', ')}.`); o.shape = 'box'; }
    if (o.tone != null && !Object.hasOwn(TONE, o.tone)) { say(`The tone “${o.tone}” of “${o.id}” does not exist. Use good, warn or bad.`); o.tone = null; }
    seen.add(o.id);
    out.push(o);
  }
  return out;
}
export const edgeRef = (e) => `${e.from}>${e.to}`;

/** The names that `steps` may show, checked. Answers `[{ text, show }]`. */
function readSteps(spec, refs, say) {
  if (!Array.isArray(spec.steps) || !spec.steps.length) return [];
  return spec.steps.map((st, i) => {
    const o = typeof st === 'string' ? { text: st } : st ?? {};
    const show = [].concat(o.show ?? []).map((q) => String(q).replace(/\s*--?>\s*/, '>').replace(/>([^:]*):.*$/, '>$1').trim());
    if (!String(o.text ?? '').trim()) say(`Step ${i + 1} has no \`text\`. Say what happens in it.`);
    for (const q of show) if (!refs.has(q)) say(`Step ${i + 1} shows “${q.replace('>', ' -> ')}”, which is not in the diagram.${didYouMean(q, [...refs])} Name a node, or an edge as "from -> to".`);
    if (!show.length) say(`Step ${i + 1} shows nothing. Write in \`show\` the nodes and edges that it adds.`);
    return { text: String(o.text ?? ''), show: show.filter((q) => refs.has(q)) };
  });
}

function arrow(c, [x0, y0], [x1, y1], colour, a = {}) {
  const d = Math.hypot(x1 - x0, y1 - y0) || 1;
  const [ux, uy] = [(x1 - x0) / d, (y1 - y0) / d];
  const s = 8;
  c.path(`M${r1(x1)} ${r1(y1)}L${r1(x1 - ux * s - uy * s * 0.5)} ${r1(y1 - uy * s + ux * s * 0.5)}L${r1(x1 - ux * s + uy * s * 0.5)} ${r1(y1 - uy * s - ux * s * 0.5)}Z`, { fill: colour, ...a });
}

/* ───────────── flow, architecture, states ───────────── */

function drawNode(c, n, b, marked) {
  const s = c.fs;
  const hot = marked.has(n.id);
  const stroke = hot ? ACCENT : n.tone ? TONE[n.tone] : QUIET;
  const w = hot || n.tone ? 2.4 : 1.3;
  c.open({ class: 'wf-node', 'data-ref': n.id, ...c.mark('node', n.id, `${n.label}${n.note ? `: ${n.note}` : ''}`) });
  const fill = hot ? tint(ACCENT, 12) : SURFACE;
  if (n.shape === 'db') {
    const e = 6;
    c.path(`M${r1(b.x)} ${r1(b.y + e)}V${r1(b.y + b.h - e)}A${r1(b.w / 2)} ${e} 0 0 0 ${r1(b.x + b.w)} ${r1(b.y + b.h - e)}V${r1(b.y + e)}A${r1(b.w / 2)} ${e} 0 0 0 ${r1(b.x)} ${r1(b.y + e)}A${r1(b.w / 2)} ${e} 0 0 0 ${r1(b.x + b.w)} ${r1(b.y + e)}`, { fill, stroke, 'stroke-width': w });
    c.path(`M${r1(b.x)} ${r1(b.y + e)}A${r1(b.w / 2)} ${e} 0 0 1 ${r1(b.x + b.w)} ${r1(b.y + e)}`, { stroke, 'stroke-width': w });
  } else {
    c.rect(b.x, b.y, b.w, b.h, fill, { stroke, 'stroke-width': w, class: n.round ? 'wf-pill' : 'wf-box', rx: n.round ? Math.min(b.h / 2, 18) : 4, 'stroke-dasharray': n.shape === 'external' ? '5 4' : null });
    if (n.shape === 'queue') for (const k of [6, 11]) c.rule(b.x + b.w - k, b.y + 5, b.x + b.w - k, b.y + b.h - 5, { stroke, 'stroke-width': w });
    if (n.final) c.rect(b.x + 4, b.y + 4, b.w - 8, b.h - 8, 'none', { stroke, 'stroke-width': 1, rx: Math.max(0, Math.min(b.h / 2, 18) - 4) });
    if (n.shape === 'choice') c.path(`M${r1(b.x + b.w / 2 - 7)} ${r1(b.y)}l7-7l7 7z`, { fill: stroke });
    if (n.shape === 'person') { const px = b.x + 15; const py = b.y + b.h / 2; c.el('circle', { cx: px, cy: py - 5, r: 4.2, fill: stroke }); c.path(`M${r1(px - 8)} ${r1(py + 9)}a8 8 0 0 1 16 0z`, { fill: stroke }); }
  }
  const pad = n.shape === 'person' ? 20 : n.shape === 'queue' ? -10 : 0;
  const more = n.say ?? [];
  const back = n.back ?? [];
  const all = n.L.length * s * 1.22 + (n.N.length + back.reduce((t, l) => t + l.lines.length, 0)) * s * 1.15 + more.reduce((t, l) => t + l.length * s * 1.15, 0) + (more.length ? 6 : 0);
  let y = b.y + (b.h - all) / 2 + s * 0.92 + (n.shape === 'db' ? 4 : 0);
  const x = b.x + b.w / 2 + pad / 2;
  c.text(x, y, n.L, { anchor: 'middle', bold: true });
  y += n.L.length * s * 1.22;
  if (n.N.length) { c.text(x, y, n.N, { anchor: 'middle', fill: QUIET, size: s * 0.93 }); y += n.N.length * s * 1.15; }
  const loop = (e, lines, fill) => { c.open({ class: 'wf-edge', 'data-ref': edgeRef(e), ...c.mark('edge', `${edgeRef(e)}${e.label ? `:${e.label}` : ''}`, `${e.from} to itself${e.label ? `: ${e.label}` : ''}`) }); c.text(x, y, lines, { anchor: 'middle', size: s * 0.93, fill }); c.close(); y += lines.length * s * 1.15; };
  c.close();
  // An edge from a node to itself is said in the node, and it is still a mark of its own.
  for (const l of back) loop(l.e, l.lines, QUIET);
  y += more.length ? 6 : 0;
  for (const l of more) { if (l.e) loop(l.e, l, INK); else { c.text(x, y, l, { anchor: 'middle', size: s * 0.93, 'data-ref': n.id }); y += l.length * s * 1.15; } }
}
function measureNode(c, n, max) {
  const s = c.fs;
  const extra = (n.shape === 'person' ? 24 : n.shape === 'queue' ? 14 : 0) + (n.round ? 10 : 0);
  const inner = max - 20 - extra;
  n.L = c.wrap(n.label, inner, s, 3, true);
  n.N = n.note ? c.wrap(n.note, inner, s * 0.93, 3) : [];
  n.back = (n.loop ?? []).map((e) => ({ e, lines: c.wrap(`↻ ${e.label || 'again'}`, inner, s * 0.93, 2) }));
  const more = n.back.flatMap((l) => l.lines);
  if (n.L.cut || n.N.cut) n.lost = true;
  const w = Math.max(...n.L.map((l) => c.w(l, s, true)), ...[...n.N, ...more].map((l) => c.w(l, s * 0.93)));
  return { w: Math.max(c.phone ? 60 : 76, w + 20 + extra), h: n.L.length * s * 1.22 + (n.N.length + more.length) * s * 1.15 + (n.shape === 'db' ? 26 : 18) };
}

export function drawFlow(c, spec) {
  const say = (t) => c.say(t);
  const isStates = spec.kind === 'states';
  const nodes = readNodes(isStates ? spec.states : spec.nodes, say, isStates ? 'states' : 'nodes');
  if (!nodes.length) { say(`The diagram has no ${isStates ? 'states' : 'nodes'}. Write "${isStates ? 'states' : 'nodes'}": ["first", "second"].`); return null; }
  const ids = new Set(nodes.map((n) => n.id));
  const edges = [];
  for (const raw of (isStates ? spec.transitions : spec.edges) ?? []) {
    const e = readEdge(raw, say);
    if (!e) continue;
    const wrong = [e.from, e.to].find((q) => !ids.has(q));
    if (wrong != null) { say(`The edge “${e.from} -> ${e.to}” names “${wrong}”, which is not in ${isStates ? 'states' : 'nodes'}.${didYouMean(wrong, [...ids])}`); continue; }
    edges.push(e);
  }
  if (nodes.length > 1 && !edges.length) say('The diagram has no edges, so it says only that these things exist. Write "edges": ["a -> b: what goes over it"].');
  const lonely = nodes.filter((n) => !edges.some((e) => e.from === n.id || e.to === n.id));
  if (lonely.length && edges.length) say(`“${lonely[0].label}” has no edge. Connect it, or remove it.`);
  if (nodes.length > 14) say(`The diagram has ${nodes.length} nodes, and about 12 can be read at once. Draw an overview, and one diagram for each part.`);
  const marked = new Set([].concat(spec.highlight ?? []).map((q) => String(q).replace(/\s*--?>\s*/, '>')));
  for (const h of marked) if (!ids.has(h) && !edges.some((e) => edgeRef(e) === h)) say(`\`highlight\` names “${h.replace('>', ' -> ')}”, which is not in the diagram.${didYouMean(h, [...ids])}`);
  if (isStates) {
    const first = spec.start != null && ids.has(String(spec.start)) ? String(spec.start) : nodes[0].id;
    for (const n of nodes) { n.round = true; n.first = n.id === first; n.final = edges.some((e) => e.to === n.id) && !edges.some((e) => e.from === n.id && e.to !== n.id); }
    const reach = new Set([first]);
    for (let k = 0; k < nodes.length; k++) for (const e of edges) if (reach.has(e.from)) reach.add(e.to);
    const never = nodes.filter((n) => !reach.has(n.id));
    if (never.length) say(`No transition from “${first}” leads to “${never[0].label}”. Add the transition, or remove the state.`);
    nodes.sort((a, b) => Number(b.first) - Number(a.first));
  }
  const groups = isStates ? [] : readNodes(spec.groups ?? [], say, 'groups');
  for (const n of nodes) if (n.group != null && !groups.some((g) => g.id === String(n.group))) groups.push({ id: String(n.group), label: String(n.group) });
  const used = groups.filter((g) => nodes.some((n) => String(n.group ?? '') === g.id));
  for (const n of nodes) n.group = n.group == null ? null : String(n.group);
  const loops = edges.filter((e) => e.from === e.to);
  const moves = edges.filter((e) => e.from !== e.to);
  const steps = readSteps(spec, new Set([...ids, ...edges.map(edgeRef)]), say);

  const want = ['right', 'down'].includes(spec.direction) ? spec.direction : 'right';
  if (spec.direction != null && spec.direction !== want) say('`direction` is “right” or “down”.');
  const tries = c.phone ? ['down', 'rail'] : want === 'down' ? ['down', 'right', 'rail'] : ['right', 'down', 'rail'];
  for (const way of tries) {
    const h = way === 'rail' ? drawRail(c, { nodes, moves, loops, groups: used, marked }) : drawLayers(c, { nodes, moves, loops, groups: used, marked, way });
    if (h != null) return { h, steps, rows: edges.map((e) => ({ from: nodes.find((n) => n.id === e.from).label, to: nodes.find((n) => n.id === e.to).label, what: e.label || null })) };
  }
  return null;
}

function drawLayers(c, { nodes, moves, loops, groups, marked, way }) {
  const s = c.fs;
  const right = way === 'right';
  const { layer } = layers(nodes, moves);
  const count = Math.max(...layer.values()) + 1;
  const lanes = groups.length ? [...groups.map((g) => g.id), ...(nodes.some((n) => n.group == null) ? [null] : [])] : [];
  // Nodes without a group come first when the flow starts with them.
  if (lanes.includes(null) && nodes.findIndex((n) => n.group == null) < nodes.findIndex((n) => n.group != null)) lanes.unshift(lanes.pop());
  const head = s * 1.7;
  // A loop stands over its node when the edges come from the side. Edges from above need that place, so then it is said in the node.
  const loopRoom = (n) => (right && loops.some((e) => e.from === n.id) ? s * 2.2 : 0);
  for (const n of nodes) n.loop = right ? [] : loops.filter((e) => e.from === n.id);
  let g = null;
  // First the widths that keep a label on one line, then narrower ones, until the layout fits.
  for (const [max, lm, own, snug] of right ? [[190, 130], [164, 130], [140, 130], [190, 96], [140, 96], [120, 130], [120, 96], [104, 96], [92, 96], [120, 72], [92, 72], [140, 96, true], [120, 96, true], [140, 72, true], [104, 72, true], [92, 72, true], [120, 84, true, true], [104, 72, true, true], [92, 66, true, true]] : c.phone ? [[150, 110], [124, 110], [150, 84], [124, 84], [104, 84], [150, 66], [124, 66], [104, 66], [92, 66]] : [[200, 130], [164, 130], [140, 110], [164, 84], [140, 84], [116, 84], [116, 66], [116, 84, false, true], [104, 66, false, true]]) {
    const sizes = new Map(nodes.map((n) => { n.lost = false; const z = measureNode(c, n, max * c.k); return [n.id, z]; }));
    if (nodes.some((n) => n.lost)) continue;
    // Nodes of one width look calm. When that does not fit, each layer has its own width.
    const w = right && !own ? Math.max(...[...sizes.values()].map((z) => z.w)) : null;
    const wide = new Map(moves.map((e) => [e, lm]));
    // When a label meets a line, only that label becomes narrower. The others stay on one line.
    for (let turn = 0; turn < 5 && !g; turn++) {
      let lost = false;
      const labels = new Map(moves.map((e) => {
        if (!e.label) return [e, null];
        const lines = c.wrap(e.label, wide.get(e) * c.k, s * 0.95, 3);
        if (lines.cut || lines.broken) lost = true;
        e.lines = lines;
        e.lw = Math.max(...lines.map((l) => c.w(l, s * 0.95)));
        const lh = lines.length * s * 1.16 + 7;
        return [e, right ? { main: e.lw, cross: lh } : { main: lh, cross: e.lw + 14 }];
      }));
      if (lost) break;
      const lay = (laneMore) => layout(nodes, moves, {
        laneMore,
        size: (n) => { const z = sizes.get(n.id); return right ? { main: w ?? z.w, cross: z.h, pad: loopRoom(n) } : { main: z.h, cross: z.w }; },
        label: (e) => labels.get(e), lanes, snug, sep: right ? 22 : snug ? 10 : 16, gapMin: right ? 40 : 30, labelBefore: right, laneHead: right ? head : 0, lanePad: right ? 12 : 10,
      });
      let t = lay();
      const first = nodes.some((n) => n.first) ? 26 : 0;
      let boxes = labelBoxes(t, right, s);
      // A label at the right of the last line of a group makes the group wider, so that it stays inside.
      if (!right && lanes.length) {
        const more = t.bands.map((b) => (b.name == null ? 0 : Math.max(0, ...boxes.filter((k) => k.x0 > b.at && k.x0 < b.at + b.size).map((k) => k.x1 + 8 - b.at - b.size))));
        if (more.some((v) => v > 0)) { t = lay(more); boxes = labelBoxes(t, right, s); }
      }
      const reach = right ? 0 : Math.max(t.cross, ...boxes.map((b) => b.x1)) - t.cross;
      const need = right ? t.main + first + (lanes.length ? 24 : 2) : t.cross + reach + 2;
      const bad = stuckLabels(t, boxes);
      
      if (need <= c.W && !bad.length) { g = t; g.reach = reach; g.first = first; g.above = right ? Math.max(0, ...boxes.map((b) => -b.x0)) : 0; break; }
      // Too wide with free labels: narrower labels do not help here, so the next node width is tried.
      const narrower = (bad.length ? bad : right ? [...boxes] : []).filter((k) => /\s/.test(k.q.e.label) && k.q.e.lines.length < (bad.length ? 3 : 2)).sort((p, q) => q.q.e.lw - p.q.e.lw).slice(0, 2);
      if (!narrower.length) break;
      for (const k of narrower) wide.set(k.q.e, (k.q.e.lw / c.k) * 0.86);
    }
    if (g) break;
  }
  if (!g) return null;
  if (right) stretch(g, c.W - g.first - (lanes.length ? 24 : 2), 90);
  const top = right ? 2 + g.above : (lanes.length ? head + 8 : 2) + g.first;
  const dx = right ? g.first + (lanes.length ? 12 : 1) + Math.max(0, (c.W - g.first - (lanes.length ? 24 : 2) - g.main) / 2) : (c.W - g.cross - g.reach) / 2;
  const at = (m, x) => (right ? [dx + m, top + x] : [dx + x, top + m]);
  if (lanes.length) for (const b of g.bands) {
    if (b.name == null || b.size <= 0) continue;
    const name = groups.find((q) => q.id === b.name).label;
    if (right) { c.rect(0.5, top + b.at, c.W - 1, b.size, tint(QUIET, 7), { class: 'wf-box', rx: 4 }); c.text(12, top + b.at + s * 1.45, name, { bold: true, fill: QUIET }); }
    else { c.rect(dx + b.at, 1, b.size, top + g.main + 10, tint(QUIET, 7), { class: 'wf-box', rx: 4 }); c.text(dx + b.at + 10, s * 1.4, c.cut(name, b.size - 14, s, true), { bold: true, fill: QUIET }); }
  }
  const boxes = new Map();
  for (const it of g.items.values()) {
    const m = g.mains[it.layer];
    const [x, y] = at(m.at + (m.size - it.main) / 2, it.c - it.inner / 2);
    boxes.set(it.id, right ? { id: it.id, x, y, w: it.main, h: it.inner } : { id: it.id, x, y, w: it.inner, h: it.main });
  }
  const paths = [];
  for (const q of g.arcs) {
    const r = route(g, q);
    let pts = r.pts.map(([m, x]) => at(m, x));
    paths.push({ from: q.e.from, to: q.e.to, pts });
    drawEdge(c, q.e, pts, marked);
    if (q.label && r.label) {
      const [x, y] = right ? at((r.label.from + 4 + r.label.to - (q.turned ? 0 : 6)) / 2, r.label.cross) : at((r.label.from + r.label.to - (q.turned ? 0 : 6)) / 2, r.label.cross);
      const n = q.e.lines.length;
      const o = { size: s * 0.95, fill: INK, halo: lanes.length ? tint(QUIET, 7) : true, 'data-ref': edgeRef(q.e) };
      if (right) c.text(x, y - 6 - (n - 1) * s * 1.16, q.e.lines, { ...o, anchor: 'middle' });
      else c.text(x + 7, y + s * 0.35 - ((n - 1) * s * 1.16) / 2, q.e.lines, o);
    }
  }
  for (const n of nodes) drawNode(c, n, boxes.get(n.id), marked);
  if (right) for (const e of loops) drawLoop(c, e, boxes.get(e.from), marked);
  const start = nodes.find((n) => n.first);
  if (start) { const b = boxes.get(start.id); const [p, q] = right ? [[b.x - 20, b.y + b.h / 2], [b.x - 1, b.y + b.h / 2]] : [[b.x + b.w / 2, b.y - 20], [b.x + b.w / 2, b.y - 1]]; c.el('circle', { cx: p[0], cy: p[1], r: 5, fill: INK }); c.rule(...p, ...q, { stroke: INK, 'stroke-width': 1.5 }); arrow(c, p, q, INK); }
  faults(c, [...boxes.values()], paths);
  return right ? top + g.cross + 4 : top + g.main + (lanes.length ? 14 : 4);
}
/** Where the labels of the edges will stand on the plane (`m` along the layers, `x` across). */
function labelBoxes(g, right, s) {
  return g.arcs.filter((q) => q.label).map((q) => {
    const { label } = route(g, q);
    const mid = (label.from + label.to) / 2;
    const h = q.e.lines.length * s * 1.16;
    return right ? { q, m0: mid - q.e.lw / 2, m1: mid + q.e.lw / 2, x0: label.cross - 4 - h, x1: label.cross - 3 } : { q, m0: mid - h / 2, m1: mid + h / 2, x0: label.cross + 6, x1: label.cross + 7 + q.e.lw };
  });
}
/** The labels that lie under the line of another edge, or on another label. */
function stuckLabels(g, boxes) {
  const segs = g.arcs.flatMap((q) => { const { pts } = route(g, q); return pts.slice(1).map((b, i) => ({ q, m0: Math.min(b[0], pts[i][0]), m1: Math.max(b[0], pts[i][0]), x0: Math.min(b[1], pts[i][1]), x1: Math.max(b[1], pts[i][1]) })); });
  const meet = (a, b) => a.m0 < b.m1 && b.m0 < a.m1 && a.x0 < b.x1 && b.x0 < a.x1;
  return boxes.filter((b) => segs.some((k) => k.q !== b.q && meet(b, { ...k, m1: k.m1 + 0.1, x1: k.x1 + 0.1 })) || boxes.some((o) => o !== b && meet(b, o)));
}
function faults(c, boxes, paths) {
  const f = graphFaults(boxes, paths);
  const say = (p) => `“${p.from} -> ${p.to}”`;
  for (const [p, b] of f.through.slice(0, 3)) c.say(`The edge ${say(p)} goes through “${b.id}” in the ${c.phone ? 'phone' : 'wide'} layout. Put the nodes in the order of the flow.`);
  if (f.cross.length > Math.max(1, paths.length / 5)) c.say(`${f.cross.length} pairs of edges cross in the ${c.phone ? 'phone' : 'wide'} layout, ${say(f.cross[0][0])} and ${say(f.cross[0][1])} for example. Remove the edges that the title does not need, or draw two diagrams.`);
}
function drawEdge(c, e, pts, marked) {
  const hot = marked.has(edgeRef(e)) || e.hot === true;
  const colour = hot ? ACCENT : Object.hasOwn(TONE, e.tone ?? '') ? TONE[e.tone] : QUIET;
  const end = pts.at(-1);
  const prev = pts.at(-2);
  const d = Math.hypot(end[0] - prev[0], end[1] - prev[1]) || 1;
  const short = [...pts.slice(0, -1), [end[0] - ((end[0] - prev[0]) / d) * 6, end[1] - ((end[1] - prev[1]) / d) * 6]];
  const rate = Number(e.rate) > 0 ? Number(e.rate) : null;
  c.open({ class: 'wf-edge', 'data-ref': edgeRef(e), ...c.mark('edge', `${edgeRef(e)}${e.label ? `:${e.label}` : ''}`, `${e.from} to ${e.to}${e.label ? `: ${e.label}` : ''}${rate ? ` (${rate})` : ''}`) });
  c.path(roundPath(short), { stroke: 'transparent', 'stroke-width': 14 });
  c.path(roundPath(short), { stroke: colour, 'stroke-width': hot ? 2.8 : 1.5, 'stroke-dasharray': e.async ? '5 4' : null, class: 'wf-wire', 'data-rate': rate });
  arrow(c, prev, end, colour);
  c.close();
}
function drawLoop(c, e, b, marked) {
  const s = c.fs;
  const colour = marked.has(edgeRef(e)) ? ACCENT : QUIET;
  const x = b.x + b.w / 2;
  c.open({ class: 'wf-edge', 'data-ref': edgeRef(e), ...c.mark('edge', `${edgeRef(e)}${e.label ? `:${e.label}` : ''}`, `${e.from} to itself${e.label ? `: ${e.label}` : ''}`) });
  c.path(`M${r1(x - 14)} ${r1(b.y)}v-6q0-7 7-7h14q7 0 7 7v1`, { stroke: colour, 'stroke-width': 1.5, 'stroke-dasharray': e.async ? '5 4' : null, class: 'wf-wire' });
  arrow(c, [x + 14, b.y - 8], [x + 14, b.y], colour);
  c.close();
  if (e.label) c.text(Math.max(c.w(e.label, s * 0.95) / 2, Math.min(c.W - c.w(e.label, s * 0.95) / 2, x)), b.y - 20, e.label, { anchor: 'middle', size: s * 0.95, halo: true, 'data-ref': edgeRef(e) });
}

/** One column of nodes, with the long edges at the right side. Every graph fits a phone this way. */
function drawRail(c, { nodes, moves, loops, groups, marked }) {
  const s = c.fs;
  const { layer } = layers(nodes, moves);
  // Nodes of one group stay together, as far as the order of the flow allows.
  const left = [...nodes].sort((a, b) => layer.get(a.id) - layer.get(b.id));
  const order = [];
  while (left.length) {
    const ready = left.filter((n) => !moves.some((e) => e.to === n.id && layer.get(e.from) < layer.get(n.id) && left.some((q) => q.id === e.from)));
    const last = order.at(-1);
    const pick = ready.find((n) => last && moves.some((e) => e.from === last.id && e.to === n.id) && n.group === last.group) ?? ready.find((n) => last && n.group === last.group) ?? ready[0] ?? left[0];
    order.push(pick);
    left.splice(left.indexOf(pick), 1);
  }
  const idx = new Map(order.map((n, i) => [n.id, i]));
  const next = new Set(moves.filter((e) => idx.get(e.to) === idx.get(e.from) + 1));
  const seenPair = new Set();
  for (const e of next) { if (seenPair.has(edgeRef(e))) next.delete(e); seenPair.add(edgeRef(e)); }
  const far = moves.filter((e) => !next.has(e)).sort((a, b) => Math.abs(idx.get(a.from) - idx.get(a.to)) - Math.abs(idx.get(b.from) - idx.get(b.to)));
  const span = (e) => [Math.min(idx.get(e.from), idx.get(e.to)), Math.max(idx.get(e.from), idx.get(e.to))];
  const tracks = [];
  for (const e of far) { const [a, b] = span(e); let t = tracks.findIndex((k) => k.every(([x, y]) => b < x || a > y)); if (t < 0) { t = tracks.length; tracks.push([]); } tracks[t].push([a, b]); e.t = t; }
  const step = Math.min(13, 78 / Math.max(1, tracks.length));
  const rail = tracks.length ? 14 + tracks.length * step : 0;
  const inset = groups.length ? 10 : 1;
  const w = Math.min(c.W - rail - inset * 2, c.phone ? 420 : 460);
  const x0 = inset + Math.max(0, (c.W - rail - inset * 2 - w) / 2);
  const nameOf = (id) => nodes.find((n) => n.id === id).label;
  let y = nodes.some((n) => n.first) ? 24 : 2;
  const boxes = [];
  const frames = [];
  order.forEach((n, i) => {
    if (n.group != null && order[i - 1]?.group !== n.group) { y += i ? 8 : 0; frames.push({ g: n.group, y, y2: 0 }); y += s * 1.9; }
    n.loop = [];
    measureNode(c, n, w);
    // What leaves over the rail is said in words inside the node, so the rail needs no labels.
    n.say = [...far.filter((e) => e.from === n.id), ...loops.filter((e) => e.from === n.id)].map((e) => Object.assign(c.wrap(e.from === e.to ? `↻ ${e.label || 'again'}` : `→ ${nameOf(e.to)}${e.label ? `: ${e.label}` : ''}`, w - 24, s * 0.93, 3), { e: e.from === e.to ? e : null }));
    const said = n.say.reduce((t, l) => t + l.length * s * 1.15, 0);
    const h = n.L.length * s * 1.22 + n.N.length * s * 1.15 + said + (said ? 6 : 0) + (n.shape === 'db' ? 28 : 18);
    boxes.push({ id: n.id, x: x0, y, w, h, node: n });
    y += h;
    const e = [...next].find((q) => q.from === n.id);
    const lines = e?.label ? c.wrap(e.label, w / 2 - 14, s * 0.95, 3) : [];
    if (e) e.lines = lines;
    const closes = n.group != null && order[i + 1]?.group !== n.group;
    if (closes) { y += 10; frames.at(-1).y2 = y; }
    y += i < order.length - 1 ? Math.max(e ? 28 : 14, lines.length * s * 1.16 + 16) : 0;
  });
  for (const f of frames) { c.rect(x0 - 9, f.y, w + 18, f.y2 - f.y, tint(QUIET, 7), { class: 'wf-box', rx: 4 }); c.text(x0, f.y + s * 1.4, groups.find((g) => g.id === f.g)?.label ?? f.g, { bold: true, fill: QUIET }); }
  const paths = [];
  const ports = new Map(boxes.map((b) => [b.id, far.filter((e) => e.from === b.id || e.to === b.id).sort((p, q) => { const o = (e) => idx.get(e.from === b.id ? e.to : e.from) - idx.get(b.id); const [u, v] = [o(p), o(q)]; return Math.sign(u) !== Math.sign(v) ? u - v : u < 0 ? p.t - q.t : q.t - p.t; })]));
  const port = (id, e) => { const b = boxes[idx.get(id)]; const list = ports.get(id); return b.y + (b.h * (list.indexOf(e) + 1)) / (list.length + 1); };
  for (const e of moves) {
    const [a, b] = [boxes[idx.get(e.from)], boxes[idx.get(e.to)]];
    let pts;
    if (next.has(e)) pts = [[x0 + w / 2, a.y + a.h], [x0 + w / 2, b.y - 1]];
    else { const rx = x0 + w + (groups.length ? 12 : 8) + 6 + e.t * step; pts = [[x0 + w, port(e.from, e)], [rx, port(e.from, e)], [rx, port(e.to, e)], [x0 + w + 1, port(e.to, e)]]; paths.push({ from: e.from, to: e.to, pts }); }
    drawEdge(c, e, pts, marked);
    if (next.has(e) && e.lines?.length) c.text(x0 + w / 2 + 9, (a.y + a.h + b.y) / 2 + s * 0.35 - ((e.lines.length - 1) * s * 1.16) / 2 - 2, e.lines, { size: s * 0.95, halo: true, 'data-ref': edgeRef(e) });
  }
  for (const b of boxes) {
    drawNode(c, b.node, b, marked);
  }
  const start = boxes.find((b) => b.node.first);
  if (start) { const x = start.x + start.w / 2; c.el('circle', { cx: x, cy: start.y - 18, r: 5, fill: INK }); arrow(c, [x, start.y - 14], [x, start.y - 1], INK); c.rule(x, start.y - 14, x, start.y - 5, { stroke: INK, 'stroke-width': 1.5 }); }
  return y + 4;
}

/* ───────────── sequence ───────────── */

export function drawSequence(c, spec) {
  const say = (t) => c.say(t);
  const s = c.fs;
  const actors = readNodes(spec.actors, say, 'actors');
  const msgs = [];
  const known = new Set(actors.map((a) => a.id));
  const declared = known.size > 0;
  for (const raw of Array.isArray(spec.messages) ? spec.messages : []) {
    if (raw && typeof raw === 'object' && !Array.isArray(raw) && raw.phase != null) { msgs.push({ phase: String(raw.phase) }); continue; }
    const e = readEdge(raw, say);
    if (!e) continue;
    const wrong = [e.from, e.to].find((q) => !known.has(q));
    if (wrong != null) {
      if (declared) { say(`The message “${e.from} -> ${e.to}” names “${wrong}”, which is not in actors.${didYouMean(wrong, [...known])}`); continue; }
      for (const q of [e.from, e.to]) if (!known.has(q)) { known.add(q); actors.push({ id: q, label: q, note: '' }); }
    }
    if (!e.label) say(`The message “${e.from} -> ${e.to}” says nothing. Write "${e.from} -> ${e.to}: what it asks".`);
    msgs.push(e);
  }
  if (!msgs.some((q) => q.from)) { say('The sequence has no messages. Write "messages": ["phone -> server: pay"].'); return null; }
  if (actors.length > 6) say(`The sequence has ${actors.length} actors, and a phone has room for five. Leave out the ones that only pass a message on.`);
  if (msgs.length > 16) say(`The sequence has ${msgs.length} messages, and about 12 can be followed. Split it, one diagram for each phase.`);
  const marked = new Set([].concat(spec.highlight ?? []).map((q) => String(q).replace(/\s*--?>\s*/, '>')));
  const refs = new Set([...known, ...msgs.filter((q) => q.from).map(edgeRef), ...msgs.filter((q) => q.from).map((_, i) => String(i + 1))]);
  for (const h of marked) if (!refs.has(h)) say(`\`highlight\` names “${h.replace('>', ' -> ')}”, which is not in the diagram. Name an actor, a message as "from -> to", or its number.`);
  const steps = readSteps(spec, refs, say);
  const lane = c.W / actors.length;
  const x = new Map(actors.map((a, i) => [a.id, (i + 0.5) * lane]));
  const headW = Math.min(lane - 8, 170 * c.k);
  const heads = actors.map((a) => c.wrap(a.label, headW - 12, s, 3, true));
  const notes = actors.map((a) => (a.note ? c.wrap(a.note, headW - 10, s * 0.93, 2) : []));
  if (heads.some((h) => h.cut)) say(`The actor “${actors[heads.findIndex((h) => h.cut)].label}” has a name that is too long for the ${c.phone ? 'phone' : 'wide'} layout. Write a shorter one.`);
  const headH = Math.max(...heads.map((h, i) => h.length * s * 1.22 + notes[i].length * s * 1.15)) + 16;
  let y = headH + s * 0.9;
  const later = [];
  let n = 0;
  for (const e of msgs) {
    if (e.phase != null) {
      const at = y + s * 0.6;
      const t = c.cut(e.phase, c.W - 16, s, true);
      later.push(() => { c.rule(0, at + s * 0.9, c.W, at + s * 0.9, { stroke: LINE, 'stroke-width': 1 }); c.text(0, at + s * 0.4, t, { bold: true, halo: true }); });
      y += s * 2.4;
      continue;
    }
    n += 1;
    const no = n;
    const [a, b] = [x.get(e.from), x.get(e.to)];
    const self = e.from === e.to;
    const hot = marked.has(edgeRef(e)) || marked.has(String(no));
    const colour = hot ? ACCENT : Object.hasOwn(TONE, e.tone ?? '') ? TONE[e.tone] : INK;
    // The text may be wider than its arrow: only lifelines are beside it, and the text stands in front of them.
    const room = self ? Math.max(90, Math.min(c.W - a - 34, 220 * c.k)) : Math.max(Math.abs(b - a) - 24, c.phone ? 150 : 180);
    const flip = self && c.W - a - 34 < 90;
    const lines = c.wrap(`${no}. ${e.label || '…'}`, flip ? Math.min(a - 34, 200) : room, s, 4, hot);
    if (lines.cut) say(`Message ${no}, “${e.label}”, is too long for the ${c.phone ? 'phone' : 'wide'} layout and was cut. Write it shorter.`);
    const w = Math.max(...lines.map((l) => c.w(l, s, hot)));
    const top = y;
    const th = lines.length * s * 1.22;
    const ay = self ? top + Math.max(th, 24) / 2 : top + th + 7;
    const mid = Math.max(w / 2 + 1, Math.min(c.W - w / 2 - 1, (a + b) / 2));
    later.push(() => {
      c.open({ class: 'wf-edge', 'data-ref': edgeRef(e), 'data-no': String(no), ...c.mark('message', String(no), `${no}. ${e.from} to ${self ? 'itself' : e.to}: ${e.label}`) });
      const dash = e.async ? '5 4' : null;
      if (self) {
        const d = flip ? -1 : 1;
        c.path(`M${r1(a)} ${r1(ay - 9)}h${20 * d}v18h${r1(-14 * d)}`, { stroke: colour, 'stroke-width': hot ? 2.6 : 1.5, 'stroke-dasharray': dash, class: 'wf-wire' });
        arrow(c, [a + 20 * d, ay + 9], [a + d, ay + 9], colour);
        c.text(a + 28 * d, ay + s * 0.35 - ((lines.length - 1) * s * 1.22) / 2, lines, { halo: true, bold: hot, anchor: flip ? 'end' : 'start' });
      } else {
        const d = Math.sign(b - a);
        c.path(`M${r1(a)} ${r1(ay)}H${r1(b - 7 * d)}`, { stroke: colour, 'stroke-width': hot ? 2.6 : 1.5, 'stroke-dasharray': dash, class: 'wf-wire' });
        arrow(c, [a, ay], [b - d, ay], colour);
        c.text(mid, top + s * 0.85, lines, { anchor: 'middle', halo: true, bold: hot });
      }
      c.close();
    });
    y = self ? top + Math.max(th, 26) + s * 0.9 : ay + s * 1.05;
  }
  for (const a of actors) c.rule(x.get(a.id), headH, x.get(a.id), y, { stroke: CONTEXT, 'stroke-width': 1.2 });
  actors.forEach((a, i) => {
    const hot = marked.has(a.id);
    c.open({ class: 'wf-node', 'data-ref': a.id, ...c.mark('actor', a.id, `${a.label}${a.note ? `: ${a.note}` : ''}`) });
    c.rect(x.get(a.id) - headW / 2, 1, headW, headH - 1, hot ? tint(ACCENT, 12) : SURFACE, { stroke: hot ? ACCENT : QUIET, 'stroke-width': hot ? 2.4 : 1.3, class: 'wf-box', rx: 4 });
    const all = heads[i].length * s * 1.22 + notes[i].length * s * 1.15;
    const ty = (headH - all) / 2 + s * 0.95;
    c.text(x.get(a.id), ty, heads[i], { anchor: 'middle', bold: true });
    if (notes[i].length) c.text(x.get(a.id), ty + heads[i].length * s * 1.22, notes[i], { anchor: 'middle', fill: QUIET, size: s * 0.93 });
    c.close();
  });
  for (const f of later) f();
  const name = (id) => actors.find((a) => a.id === id).label;
  return { h: y + 4, steps, rows: msgs.filter((q) => q.from).map((e, i) => ({ step: i + 1, from: name(e.from), to: name(e.to), what: e.label || null })) };
}

/* ───────────── tree ───────────── */

export function drawTree(c, spec) {
  const say = (t) => c.say(t);
  const s = c.fs;
  const flat = [];
  const read = (n, depth, parent) => {
    const o = n && typeof n === 'object' ? n : { label: n };
    const it = { label: String(o.label ?? o.id ?? ''), note: o.note == null ? '' : String(o.note), tone: Object.hasOwn(TONE, o.tone ?? '') ? o.tone : null, depth, parent, kids: [] };
    if (!it.label) { say('One part of the tree has no `label`.'); return null; }
    it.id = parent ? `${parent.id}/${it.label}` : it.label;
    flat.push(it);
    if (depth < 12) it.kids = (Array.isArray(o.children) ? o.children : []).map((k) => read(k, depth + 1, it)).filter(Boolean);
    return it;
  };
  const root = spec.root == null ? null : read(spec.root, 0, null);
  if (!root) { say('The tree has no root. Write "root": { "label": "app", "children": ["api", "web"] }.'); return null; }
  if (flat.length > 60) say(`The tree has ${flat.length} parts. Show the first levels, and a tree of its own for the part that matters.`);
  const marked = new Set([].concat(spec.highlight ?? []).map(String));
  const isHot = (n) => marked.has(n.label) || marked.has(n.id);
  for (const h of marked) if (!flat.some(isHot)) say(`\`highlight\` names “${h}”, which is not in the tree.${didYouMean(h, flat.map((n) => n.label))}`);
  const refs = new Set(flat.flatMap((n) => [n.id, n.label]));
  const steps = readSteps(spec, refs, say).map((q) => ({ ...q, show: q.show.map((r) => flat.find((n) => n.id === r || n.label === r)?.id) }));
  const onPath = new Set();
  for (const n of flat) if (isHot(n)) for (let p = n; p; p = p.parent) onPath.add(p);
  const depth = Math.max(...flat.map((n) => n.depth));
  const open = (n) => c.open({ class: 'wf-node', 'data-ref': n.id, ...c.mark('part', n.id, `${n.label}${n.note ? `: ${n.note}` : ''}`) });
  const colour = (n) => (isHot(n) ? ACCENT : n.tone ? TONE[n.tone] : QUIET);
  const rows = flat.map((n) => ({ part: n.label, in: n.parent?.label ?? null, ...(flat.some((q) => q.note) ? { note: n.note || null } : {}) }));

  // Wide: the levels are columns. When they do not fit, and on a phone, it is an indented list.
  const gap = 38;
  const cols = [];
  for (let d = 0; d <= depth; d++) {
    const own = flat.filter((n) => n.depth === d);
    const w = Math.min(240, Math.max(...own.map((n) => Math.max(c.w(n.label, s, true), c.w(n.note, s * 0.93)))));
    cols.push(w + 8);
  }
  const total = cols.reduce((a, b) => a + b, 0) + depth * gap;
  if (!c.phone && total <= c.W) {
    const add = Math.min(70, depth ? (c.W - total) / depth : 0);
    const xs = cols.map((_, d) => cols.slice(0, d).reduce((a, b) => a + b, 0) + d * (gap + add));
    for (const n of flat) { n.L = c.wrap(n.label, cols[n.depth] - 4, s, 2, true); n.N = n.note ? c.wrap(n.note, cols[n.depth] - 4, s * 0.93, 2) : []; n.h = n.L.length * s * 1.22 + n.N.length * s * 1.15 + 10; }
    let y = 0;
    const put = (n) => {
      if (!n.kids.length) { n.y = y + n.h / 2; y += n.h; return; }
      const from = y;
      n.kids.forEach(put);
      n.y = (n.kids[0].y + n.kids.at(-1).y) / 2;
      // A parent that is taller than its parts pushes them down.
      const lack = n.h - (y - from);
      if (lack > 0) { const down = (q) => { q.y += lack / 2; q.kids.forEach(down); }; n.kids.forEach(down); n.y += lack / 2; y += lack; }
      if (n.depth < 2) y += 6;
    };
    put(root);
    for (const n of flat) if (n.kids.length) {
      const x0 = xs[n.depth] + Math.max(...n.L.map((l) => c.w(l, s, true)), ...n.N.map((l) => c.w(l, s * 0.93)), 0) + 8;
      const x1 = xs[n.depth + 1] - 8;
      const xm = x1 - 14;
      for (const k of [...n.kids].sort((a, b) => Number(onPath.has(a)) - Number(onPath.has(b)))) c.path(roundPath([[x0, n.y], [xm, n.y], [xm, k.y], [x1, k.y]].filter((p, i, a) => !(i && Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) < 0.5)), 5), { stroke: onPath.has(k) ? ACCENT : THIN, 'stroke-width': onPath.has(k) ? 2.2 : 1.2 });
    }
    for (const n of flat) {
      open(n);
      const top = n.y - n.h / 2 + 5 + s * 0.88;
      c.text(xs[n.depth], top, n.L, { bold: n.kids.length > 0 || isHot(n), fill: isHot(n) ? ACCENT : n.tone ? TONE[n.tone] : INK });
      if (n.N.length) c.text(xs[n.depth], top + n.L.length * s * 1.22, n.N, { fill: QUIET, size: s * 0.93 });
      c.close();
    }
    return { h: y + 2, steps, rows };
  }
  const step = Math.min(22, (c.W * 0.4) / Math.max(1, depth));
  let y = 0;
  for (const n of flat) {
    const x = n.depth * step;
    const L = c.wrap(n.label, c.W - x - 14, s, 2, true);
    const N = n.note ? c.wrap(n.note, c.W - x - 14, s * 0.93, 3) : [];
    n.y = y + s * 0.95;
    n.x = x;
    open(n);
    c.el('circle', { cx: x + 4, cy: n.y - s * 0.1, r: n.kids.length ? 4 : 3, fill: n.kids.length || isHot(n) || n.tone ? colour(n) : GROUND, stroke: colour(n), 'stroke-width': 1.4 });
    c.text(x + 15, n.y + s * 0.25, L, { bold: n.kids.length > 0 || isHot(n) });
    if (N.length) c.text(x + 15, n.y + s * 0.25 + L.length * s * 1.22, N, { fill: QUIET, size: s * 0.93 });
    c.close();
    y += L.length * s * 1.22 + N.length * s * 1.15 + 9;
  }
  const lines = [];
  for (const n of [...flat].sort((a, b) => Number(onPath.has(a)) - Number(onPath.has(b)))) if (n.parent) { const hot = onPath.has(n); lines.push(`<path d="M${r1(n.parent.x + 4)} ${r1((n.parent.kids[0] === n || hot ? n.parent : n.parent.kids[n.parent.kids.indexOf(n) - 1]).y + 5)}V${r1(n.y - s * 0.1)}H${r1(n.x)}" fill="none" stroke="${hot ? ACCENT : THIN}" stroke-width="${hot ? 2 : 1.2}"/>`); }
  c.out.unshift(...lines);
  return { h: y + 2, steps, rows };
}

/* ───────────── timeline ───────────── */

export function drawTimeline(c, spec) {
  const say = (t) => c.say(t);
  const s = c.fs;
  let ev = (Array.isArray(spec.events) ? spec.events : []).map((e, i) => ({ at: String(e?.at ?? ''), end: e?.end == null ? null : String(e.end), text: String(e?.text ?? e?.label ?? ''), note: e?.note == null ? '' : String(e.note), tone: Object.hasOwn(TONE, e?.tone ?? '') ? e.tone : null, i }));
  for (const e of ev) if (!e.text) say(`Event ${e.i + 1} has no \`text\`. Say what happened.`);
  ev = ev.filter((e) => e.text);
  if (!ev.length) { say('The timeline has no events. Write "events": [{ "at": "2026-11-04", "text": "cache on" }].'); return null; }
  const marked = new Set([].concat(spec.highlight ?? []).map(String));
  const isHot = (e) => marked.has(e.text) || marked.has(e.at);
  for (const h of marked) if (!ev.some(isHot)) say(`\`highlight\` names “${h}”, which is no event. Write the text or the time of one.`);
  const dated = ev.every((e) => toTime(e.at) != null);
  if (!dated && ev.some((e) => toTime(e.at) != null)) say(`“${ev.find((e) => toTime(e.at) == null).at}” is not a date as 2026-11-04, so the events stand at equal distances. Write each \`at\` as a date to show the time between them.`);
  if (dated) { for (const e of ev) { e.t = toTime(e.at); e.z = e.end ? toTime(e.end) : null; } ev.sort((a, b) => a.t - b.t); }
  const grain = dated ? periodOf(ev.map((e) => e.t)).grain : null;
  // On one day the date is said once, on the axis or on the first event.
  const oneDay = dated && grain === 'time' && ev.every((e) => Math.floor(e.t / 864e5) === Math.floor(ev[0].t / 864e5) && (!e.z || Math.floor(e.z / 864e5) === Math.floor(ev[0].t / 864e5)));
  const when = (e) => (oneDay && e !== ev[0] ? `${clock(e.t)}${e.z ? ` to ${clock(e.z)}` : ''}` : dated ? `${dateText(e.t, grain)}${e.z ? ` to ${dateText(e.z, grain)}` : ''}` : e.at);
  const even = !dated || spec.scale === 'even';
  const steps = readSteps(spec, new Set(ev.flatMap((e) => [e.text, e.at])), say).map((q) => ({ ...q, show: q.show.map((r) => (ev.find((e) => e.text === r) ?? ev.find((e) => e.at === r)).text) }));
  const rows = ev.map((e) => ({ when: when(e), what: e.text, ...(ev.some((q) => q.note) ? { note: e.note || null } : {}) }));
  const colour = (e) => (isHot(e) ? ACCENT : e.tone ? TONE[e.tone] : INK);
  const open = (e) => c.open({ class: 'wf-node', 'data-ref': e.text, ...c.mark('event', e.at, `${when(e)}: ${e.text}${e.note ? `. ${e.note}` : ''}`) });
  const dot = (e, x, y) => c.el('circle', { cx: x, cy: y, r: isHot(e) ? 7 : 5, fill: colour(e), stroke: GROUND, 'stroke-width': 2 });

  if (!c.phone) {
    const inset = 8;
    const [lo, hi] = dated ? [ev[0].t, Math.max(...ev.map((e) => e.z ?? e.t))] : [0, 1];
    const X = (e, i) => (even ? inset + ((i + 0.5) / ev.length) * (c.W - 2 * inset) : inset + (hi === lo ? 0.5 : (e.t - lo) / (hi - lo)) * (c.W - 2 * inset));
    const cap = Math.max(120, Math.min(190, (c.W / ev.length) * 1.5));
    const cards = ev.map((e, i) => { const T = c.wrap(e.text, cap, s, 3, true); const N = e.note ? c.wrap(e.note, cap, s * 0.93, 3) : []; const w = Math.max(c.w(when(e), s * 0.93), ...T.map((l) => c.w(l, s, true)), ...N.map((l) => c.w(l, s * 0.93))); return { e, x: X(e, i), T, N, w, h: s * 1.2 + T.length * s * 1.22 + N.length * s * 1.15 }; });
    // Cards stand over and under the line, each in the nearest row that is free.
    const rowsUp = [[], []];
    const levels = [];
    let ok = true;
    cards.forEach((k, i) => {
      const x = Math.max(0, Math.min(c.W - k.w, k.x - 5));
      k.left = x;
      let found = null;
      for (let lv = 0; lv < 3 && !found; lv++) for (const side of i % 2 ? [1, 0] : [0, 1]) {
        const row = (rowsUp[side][lv] ??= []);
        // The thin line of a card further out goes past the cards nearer in, so it needs free room there too.
        const free = row.every((o) => x > o.left + o.w + 14 || x + k.w + 14 < o.left) && [...Array(lv).keys()].every((l) => rowsUp[side][l].every((o) => k.x < o.left - 5 || k.x > o.left + o.w + 5)) && rowsUp[side].slice(lv + 1).every((r) => (r ?? []).every((o) => o.x < x - 5 || o.x > x + k.w + 5));
        if (free) { found = [side, lv]; row.push(k); break; }
      }
      if (!found) ok = false; else { [k.side, k.lv] = found; (levels[k.side] ??= [])[k.lv] = Math.max(levels[k.side][k.lv] ?? 0, k.h); }
    });
    if (ok) {
      const off = (side, lv) => (levels[side] ?? []).slice(0, lv).reduce((a, h) => a + (h ?? 0) + 14, 0) + 20;
      const up = levels[0]?.length ? off(0, levels[0].length) - 14 : 4;
      const ticks = even ? [] : timeTicks(lo, hi, Math.floor(c.W / (s * 6))).map((t) => (oneDay ? { ...t, sub: '' } : t));
      const base = up + s;
      const under = ticks.length ? s * 1.6 : 0;
      c.rule(inset, base, c.W - inset, base, { stroke: QUIET, 'stroke-width': 2 });
      for (const k of cards) {
        const lead = off(k.side, k.lv);
        const y = k.side === 0 ? base - lead - k.h + s : base + lead + under + s * 0.4;
        open(k.e);
        c.path(k.side === 0 ? `M${r1(k.x)} ${r1(base)}V${r1(base - lead + 6)}` : `M${r1(k.x)} ${r1(base)}V${r1(y - s * 0.9)}`, { stroke: isHot(k.e) ? ACCENT : CONTEXT, 'stroke-width': 1.2 });
        if (k.e.z && !even) c.rule(k.x, base, X({ t: k.e.z }), base, { stroke: colour(k.e), 'stroke-width': 7, 'stroke-linecap': 'round' });
        dot(k.e, k.x, base);
        c.text(k.left, y, when(k.e), { fill: QUIET, size: s * 0.93 });
        c.text(k.left, y + s * 1.2, k.T, { bold: true, fill: isHot(k.e) ? ACCENT : INK });
        if (k.N.length) c.text(k.left, y + s * 1.2 + k.T.length * s * 1.22, k.N, { fill: QUIET, size: s * 0.93 });
        c.close();
      }
      let edge = -Infinity;
      for (const t of ticks) {
        const x = X({ t: t.t });
        const text = t.sub && !/^\d+$/.test(t.sub) ? `${t.sub} ${t.text}` : t.sub ? `${t.text} ${t.sub}` : t.text;
        const w = c.w(text, s * 0.93);
        const px = Math.max(w / 2, Math.min(c.W - w / 2, x));
        c.rule(x, base, x, base + 6, { stroke: QUIET });
        if (px - w / 2 < edge + 10 || cards.some((k) => k.side === 1 && k.x > px - w / 2 - 5 && k.x < px + w / 2 + 5)) continue;
        c.text(px, base + s * 1.55, text, { anchor: 'middle', fill: QUIET, size: s * 0.93 });
        edge = px + w / 2;
      }
      const down = levels[1]?.length ? off(1, levels[1].length) + under + s * 0.2 - 14 : under + 8;
      return { h: base + down, steps, rows };
    }
  }
  // One under the other. The room between two events grows with the time between them, so a long wait is seen.
  const x0 = 8;
  let y = s;
  const gaps = dated && !even ? ev.slice(1).map((e, i) => e.t - ev[i].t) : [];
  const most = Math.max(1, ...gaps);
  const spots = [];
  ev.forEach((e, i) => {
    const w = c.W - x0 - 20;
    const T = c.wrap(e.text, w, s, 3, true);
    const N = e.note ? c.wrap(e.note, w, s * 0.93, 4) : [];
    spots.push(y);
    open(e);
    c.text(x0 + 18, y + s * 0.3, when(e), { fill: QUIET, size: s * 0.93 });
    c.text(x0 + 18, y + s * 1.5, T, { bold: true, fill: isHot(e) ? ACCENT : INK });
    if (N.length) c.text(x0 + 18, y + s * 1.5 + T.length * s * 1.22, N, { fill: QUIET, size: s * 0.93 });
    c.close();
    y += s * 1.3 + T.length * s * 1.22 + N.length * s * 1.15 + 14 + (gaps[i] ? (gaps[i] / most) * 46 : 0);
  });
  c.rule(x0, spots[0], x0, spots.at(-1), { stroke: QUIET, 'stroke-width': 2 });
  ev.forEach((e, i) => { c.open({ 'data-ref': e.text }); dot(e, x0, spots[i]); c.close(); });
  return { h: y - s * 0.8, steps, rows };
}

/* ───────────── cycle ───────────── */

export function drawCycle(c, spec) {
  const say = (t) => c.say(t);
  const s = c.fs;
  const nodes = readNodes(spec.states, say, 'states');
  if (nodes.length < 2) { say('A cycle needs two states or more. Write "states": ["plan", "build", "check"].'); return null; }
  if (nodes.length > 10) say(`The cycle has ${nodes.length} states, and about eight can be read as a circle. Join some of them.`);
  const marked = new Set([].concat(spec.highlight ?? []).map(String));
  for (const h of marked) if (!nodes.some((n) => n.id === h)) say(`\`highlight\` names “${h}”, which is not in the cycle.${didYouMean(h, nodes.map((n) => n.id))}`);
  const n = nodes.length;
  const next = (i) => (i + 1) % n;
  const refs = new Set([...nodes.map((q) => q.id), ...nodes.map((q, i) => `${q.id}>${nodes[next(i)].id}`)]);
  const steps = readSteps(spec, refs, say);
  const rows = nodes.map((q, i) => ({ state: q.label, then: nodes[next(i)].label, ...(nodes.some((k) => k.note) ? { note: q.note || null } : {}) }));
  const round = () => {
    for (const max of c.phone ? [120, 104, 92] : [170, 150, 130]) {
      const z = nodes.map((q) => { q.lost = false; return measureNode(c, q, max * c.k); });
      if (nodes.some((q) => q.lost)) continue;
      const w = Math.max(...z.map((q) => q.w));
      const h = Math.max(...z.map((q) => q.h));
      const rx = Math.min((c.W - w) / 2 - 1, c.phone ? 200 : 290);
      for (let ry = c.phone ? 90 : 105; ry <= (c.phone ? 230 : 230); ry += 10) {
        // Equal steps along the ellipse, not equal angles: so the gaps look equal.
        const pts = Array.from({ length: 721 }, (_, i) => { const a = -Math.PI / 2 + (i / 720) * 2 * Math.PI; return [rx * Math.cos(a), ry * Math.sin(a), a]; });
        const run = [0];
        for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        const at = nodes.map((_, i) => { const d = (i / n) * run.at(-1); return pts[run.findIndex((v) => v >= d - 1e-6)]; });
        const boxes = at.map(([x, y], i) => ({ id: nodes[i].id, x: x - w / 2, y: y - z[i].h / 2, w, h: z[i].h }));
        const inside = (b, x, y, pad) => x > b.x - pad && x < b.x + b.w + pad && y > b.y - pad && y < b.y + b.h + pad;
        const arcs = nodes.map((_, i) => {
          const [a0, a1] = [at[i][2], i === n - 1 ? at[0][2] + 2 * Math.PI : at[next(i)][2]];
          const line = [];
          for (let k = 0; k <= 60; k++) { const a = a0 + ((a1 - a0) * k) / 60; const [x, y] = [rx * Math.cos(a), ry * Math.sin(a)]; if (!inside(boxes[i], x, y, 4) && !inside(boxes[next(i)], x, y, 5)) line.push([x, y]); }
          return line;
        });
        const long = (l) => l.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - l[i][0], p[1] - l[i][1]), 0);
        if (boxes.every((b, i) => boxes.every((o, j) => j <= i || b.x + b.w + 8 < o.x || o.x + o.w + 8 < b.x || b.y + b.h + 14 < o.y || o.y + o.h + 14 < b.y)) && arcs.every((l) => l.length > 2 && long(l) > 22)) return { boxes, arcs, h: 2 * ry + h, ry, top: Math.min(...boxes.map((b) => b.y)), bottom: Math.max(...boxes.map((b) => b.y + b.h)) };
      }
    }
    return null;
  };
  const g = round();
  const colourOf = (i) => (marked.has(nodes[i].id) ? ACCENT : QUIET);
  if (g) {
    const [dx, dy] = [c.W / 2, 2 - g.top];
    g.arcs.forEach((l, i) => {
      const p = l.map(([x, y]) => [x + dx, y + dy]);
      const ref = `${nodes[i].id}>${nodes[next(i)].id}`;
      c.open({ class: 'wf-edge', 'data-ref': ref, ...c.mark('edge', ref, `${nodes[i].label} to ${nodes[next(i)].label}`) });
      c.path(`M${p.slice(0, -1).map((q) => `${r1(q[0])} ${r1(q[1])}`).join('L')}`, { stroke: QUIET, 'stroke-width': 2, 'stroke-linejoin': 'round', class: 'wf-wire' });
      arrow(c, p.at(-3), p.at(-1), QUIET);
      c.close();
    });
    nodes.forEach((q, i) => { const b = g.boxes[i]; q.round = true; drawNode(c, q, { ...b, x: b.x + dx, y: b.y + dy }, marked); });
    return { h: g.bottom - g.top + 6, steps, rows };
  }
  // No circle has the room: a column with the way back at its side.
  const w = Math.min(c.W - 34, 420);
  let y = 2;
  const boxes = nodes.map((q) => { const z = measureNode(c, q, w); q.round = true; const b = { id: q.id, x: 1, y, w, h: z.h }; y += z.h + 26; return b; });
  boxes.forEach((b, i) => {
    const o = boxes[next(i)];
    const ref = `${nodes[i].id}>${nodes[next(i)].id}`;
    const pts = i < n - 1 ? [[b.x + w / 2, b.y + b.h], [b.x + w / 2, o.y - 1]] : [[b.x + w, b.y + b.h / 2], [b.x + w + 20, b.y + b.h / 2], [b.x + w + 20, o.y + o.h / 2], [o.x + w + 1, o.y + o.h / 2]];
    c.open({ class: 'wf-edge', 'data-ref': ref, ...c.mark('edge', ref, `${nodes[i].label} to ${nodes[next(i)].label}`) });
    c.path(roundPath(pts), { stroke: colourOf(i), 'stroke-width': 1.6, class: 'wf-wire' });
    arrow(c, pts.at(-2), pts.at(-1), colourOf(i));
    c.close();
  });
  nodes.forEach((q, i) => drawNode(c, q, boxes[i], marked));
  return { h: y - 22, steps, rows };
}
