// Charts and diagrams from a short spec: a pure module for Node and for a browser.
// The spec and its rows are data. No part of them is ever markup, style or script.

import { drawCalendar, drawHeatmap, drawSpark, drawStat, drawWaffle, checkTable, tableHtml } from './cells.mjs';
import { drawDiff } from './diff.mjs';
import { drawCycle, drawFlow, drawSequence, drawTimeline, drawTree, readDiagram } from './diagrams.mjs';
import { parseCsv, typeOf } from './data.mjs';
import { drawBar, drawBullet, drawDotRows, drawFunnel, drawGantt, drawRange, drawSlope, drawStrip, drawWaterfall } from './rows.mjs';
import { Sheet, r1 } from './sheet.mjs';
import { KINDS, readSpec } from './spec.mjs';
import { esc } from './text.mjs';
import { drawDots, drawHistogram, drawLine, drawMultiples } from './xy.mjs';

export { parseCsv } from './data.mjs';
export { checkColours } from './colour.mjs';
export { DIAGRAMS } from './diagrams.mjs';
export { KINDS } from './spec.mjs';

const DRAW = {
  line: (c) => drawLine(c), area: (c) => drawLine(c), bar: drawBar, dot: (c) => (c.model.xType === 'number' ? drawDots(c) : drawDotRows(c)), strip: drawStrip,
  histogram: drawHistogram, heatmap: drawHeatmap, calendar: drawCalendar, waterfall: drawWaterfall, funnel: drawFunnel, slope: drawSlope,
  bullet: drawBullet, range: drawRange, waffle: drawWaffle, sparkline: drawSpark, 'small-multiples': drawMultiples, stat: drawStat, gantt: drawGantt,
};
const GRAPH = { flow: drawFlow, architecture: drawFlow, states: drawFlow, sequence: drawSequence, tree: drawTree, timeline: drawTimeline, cycle: drawCycle };
export const WIDE = 760;
export const PHONE = 350;

function hash(value) {
  const text = JSON.stringify(value) ?? '';
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}
const sheetFor = (spec, o, problems) => new Sheet({ W: o.width, id: o.id, spec, phone: o.width < 560, problems, face: o.face ?? 1.07, scale: o.text ?? 1 });
function finish(c, h, label, extra = '') {
  c.check(h);
  const body = c.out.join('');
  if (/NaN|Infinity|undefined/.test(body.replace(/>[^<]*</g, '><').replace(/ data-\w+="[^"]*"/g, ''))) c.say('A part of the picture has no place, because a value is not a number. Check the rows for text among the numbers.');
  const defs = c.defs.size ? `<defs>${[...c.defs.values()].join('')}</defs>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r1(c.W)} ${r1(h)}" width="${r1(c.W)}" height="${r1(h)}" role="img" aria-label="${esc(label)}" font-size="${r1(c.fs)}" font-family="var(--font-body)" fill="var(--ink)"${extra}>${defs}${body}</svg>`;
}
/** What a screen reader says first: the title and, for a chart with an end, where each line goes. */
function describe(m) {
  const { spec } = m;
  if (spec.alt) return String(spec.alt);
  const parts = [String(spec.title ?? '')];
  if (['line', 'area'].includes(spec.kind)) for (const s of m.series.slice(0, 4)) { const v = m.rows.filter((r) => m.of(r) === s && m.y(r) != null); if (v.length) parts.push(`${s ? `${s}: ` : ''}${m.fmt(m.y(v[0]))} at ${m.xText(v[0][spec.x])}, ${m.fmt(m.y(v.at(-1)))} at ${m.xText(v.at(-1)[spec.x])}`); }
  return parts.filter(Boolean).join('. ');
}

/**
 * Draw a chart. `rows` are objects, a table with a head row, or CSV text; without them `spec.data` is used.
 * `width` picks the layout: under 560 it is the one for a phone. `text` is the scale of the text (1.14 for large).
 * Answers `{ svg, table, problems, marks }`. It never throws: with a spec that cannot be drawn, `svg` is empty and `problems` says why.
 */
export function renderChart(spec, rows = spec?.data, { width = WIDE, id = null, face, text } = {}) {
  const problems = [];
  try {
    const m = readSpec(spec, rows, problems);
    if (!m) return { svg: '', table: '', problems, marks: [] };
    const table = tableHtml(m, { full: m.spec.kind === 'table' });
    if (m.spec.kind === 'table') { checkTable(m, (t) => problems.push(t)); return { svg: '', table, html: table, problems, marks: [] }; }
    const c = sheetFor(m.spec, { width: Math.max(280, Number(width) || WIDE), id: id ?? m.spec.id ?? `c${hash(spec.title ?? '')}`, face, text }, problems);
    c.model = m;
    const h = DRAW[m.spec.kind](c);
    if (!(h > 0)) return { svg: '', table, problems, marks: [] };
    const dims = [m.spec.by, m.spec.kind === 'heatmap' ? m.spec.y : m.spec.color === ' s' ? null : m.spec.color, m.spec.x].map((d) => d ?? '');
    return { svg: finish(c, h, describe(m), ` data-kind="${esc(m.spec.kind)}" data-dims="${esc(JSON.stringify(dims))}"`), table, problems, marks: c.marks };
  } catch (e) {
    problems.push(`The chart could not be drawn: ${e.message}. Check the columns that the spec names. When they are right, this is a fault of the renderer.`);
    return { svg: '', table: '', problems, marks: [] };
  }
}

/** Draw a diagram. Answers the same as `renderChart`, and `steps`. A diff has `html` in place of `svg`. */
export function renderDiagram(spec, { width = WIDE, id = null, face, text } = {}) {
  const problems = [];
  const say = (t) => { if (!problems.includes(t)) problems.push(t); };
  const none = { svg: '', table: '', problems, marks: [], steps: [] };
  try {
    if (!readDiagram(spec, say)) return none;
    const name = id ?? spec.id ?? `d${hash(spec.title ?? '')}`;
    if (spec.kind === 'diff') { const d = drawDiff(spec, { id: String(name), say }); return d ? { svg: '', html: d.html, table: rowsTable(d.rows, spec), problems, marks: d.marks, steps: [] } : none; }
    const c = sheetFor(spec, { width: Math.max(280, Number(width) || WIDE), id: String(name), face, text }, problems);
    const d = GRAPH[spec.kind](c, spec);
    if (!d) return none;
    return { svg: finish(c, d.h, String(spec.alt ?? spec.title ?? spec.kind), ` data-kind="${esc(spec.kind)}"`), table: rowsTable(d.rows, spec), problems, marks: c.marks, steps: d.steps };
  } catch (e) {
    say(`The diagram could not be drawn: ${e.message}. Check the names that the spec holds. When they are right, this is a fault of the renderer.`);
    return none;
  }
}
function rowsTable(rows, spec) {
  if (!rows?.length) return '';
  const columns = Object.keys(rows[0]);
  const types = Object.fromEntries(columns.map((c) => [c, typeOf(rows.map((r) => r[c]))]));
  return tableHtml({ spec: { title: spec.title }, columns, raw: rows, types, marked: new Set(), unit: '' });
}

const FIGURE = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
const attr = (a, name) => new RegExp(`(?:^|\\s)${name}(?:\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+)))?(?=\\s|$)`, 'i').exec(a);

/**
 * Replace each chart and diagram block of a page with its figure. `read(name)` answers the text of a data file, or null.
 * Answers `{ html, problems, charts }`, where `charts` is how many figures were drawn.
 */
export function expand(html, { read = () => null, face, text } = {}) {
  const problems = [];
  let charts = 0;
  let n = 0;
  const ids = new Set();
  const out = String(html).replace(FIGURE, (whole, a, body) => {
    const kind = ['data-chart', 'data-diagram'].find((k) => attr(a, k));
    if (!kind || !/type\s*=\s*["']?application\/json/i.test(a)) return whole;
    n += 1;
    let spec;
    const what = kind === 'data-chart' ? 'Chart' : 'Diagram';
    const own = [];
    const end = (figure) => { const name = typeof spec?.title === 'string' && spec.title ? `${what} ${n}, “${spec.title}”` : `${what} ${n}`; for (const p of own) { const t = `${name}: ${p}`; if (!problems.includes(t)) problems.push(t); } return figure; };
    const failed = () => end(`<figure class="wf-chart wf-failed"><figcaption><b>${esc(spec?.title ?? `${what} ${n}`)}</b></figcaption><p>${own.map(esc).join(' ')}</p></figure>`);
    try { spec = JSON.parse(body); } catch (e) { own.push(`the block is not JSON: ${e.message}. Check the commas and quotes.`); return failed(); }
    // The key of a comment holds as long as the id does, so an id of the writer is better than a count.
    let id = String(spec?.id ?? attr(a, 'id')?.slice(1).find(Boolean) ?? `${what.toLowerCase()}-${n}`);
    if (ids.has(id)) { own.push(`the id “${id}” is there twice. Give each figure its own.`); id = `${id}-${n}`; }
    ids.add(id);
    let results;
    if (kind === 'data-chart') {
      let rows = spec?.data;
      if (typeof rows === 'string' && !/[\r\n]/.test(rows)) {
        const file = rows;
        let src = null;
        try { src = read(file); } catch { src = null; }
        if (src == null) { own.push(`the data file “${file}” is not there. Put it beside the page, or write the rows in \`data\`.`); return failed(); }
        if (/\.json$/i.test(file)) { try { rows = JSON.parse(String(src)); } catch (e) { own.push(`the data file “${file}” is not JSON: ${e.message}.`); return failed(); } } else rows = parseCsv(src);
      }
      results = [WIDE, PHONE].map((width) => renderChart(spec, rows, { width, id, face, text }));
    } else {
      if (spec?.kind === 'diff' && typeof spec.patch === 'string' && /^[^\r\n]+\.(diff|patch|txt)$/i.test(spec.patch.trim())) {
        const file = spec.patch.trim();
        let src = null;
        try { src = read(file); } catch { src = null; }
        if (src == null) { own.push(`the file “${file}” is not there. Put it beside the page.`); return failed(); }
        spec = { ...spec, patch: String(src) };
      }
      results = spec?.kind === 'diff' ? [renderDiagram(spec, { id })] : [WIDE, PHONE].map((width) => renderDiagram(spec, { width, id, face, text }));
    }
    const [wide, phone] = results;
    for (const r of results) for (const p of r.problems) if (!own.includes(p)) own.push(p);
    if (!wide.svg && !wide.html) return failed();
    charts += 1;
    const steps = wide.steps?.length ? `<ol class="wf-steps">${wide.steps.map((s) => `<li data-show="${esc(JSON.stringify(s.show))}">${esc(s.text)}</li>`).join('')}</ol>` : '';
    const source = spec.source ? `<p class="wf-source">Source: ${esc(spec.source)}</p>` : '';
    const table = !wide.html && wide.table ? `<details class="wf-data"><summary>${kind === 'data-chart' ? 'The data' : 'The same in words'}</summary>${wide.table}</details>` : '';
    return end(`<figure class="wf-chart" id="${esc(id)}" data-kind="${esc(spec.kind)}"><figcaption><b>${esc(spec.title ?? '')}</b>${spec.subtitle ? `<span>${esc(spec.subtitle)}</span>` : ''}</figcaption>${wide.html ?? `<div class="wf-wide">${wide.svg}</div><div class="wf-phone">${phone.svg || wide.svg}</div>`}${steps}${source}${table}</figure>`);
  });
  return { html: out, problems, charts };
}
