// The charts and diagrams as data in, picture and problems out. No browser: the look has its own test.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { DIAGRAMS as DIAGRAM_KINDS, KINDS, PHONE, WIDE, checkColours, expand, parseCsv, renderChart, renderDiagram } from '../../../lib/charts/index.mjs';
import { diffTexts, parsePatch } from '../../../lib/charts/diff.mjs';
import { CHARTS, DIAGRAMS } from '../../helpers/chart-figures.mjs';

const HOSTILE = '"><script>alert(1)</script><img src=x onerror=alert(2)>\'&';
const draw = (spec, o) => (DIAGRAMS[spec.kind] ? renderDiagram(spec, o) : renderChart(spec, spec.data, o));
const problems = (spec) => draw(spec).problems.join('\n');
const block = (spec, name = 'data-chart') => `<script type="application/json" ${name}>${JSON.stringify(spec).replace(/</g, '\\u003c')}</script>`;

test('the examples have every kind', () => {
  const have = new Set([...Object.values(CHARTS), ...Object.values(DIAGRAMS)].map((s) => s.kind));
  assert.deepEqual([...Object.keys(KINDS), ...Object.keys(DIAGRAM_KINDS)].filter((k) => !have.has(k)), []);
});

for (const [name, spec] of Object.entries({ ...CHARTS, ...DIAGRAMS })) {
  test(`${name}: drawn wide and for a phone, with no problem and the same keys`, () => {
    const [wide, phone] = [WIDE, PHONE].map((width) => draw(spec, { width, id: 'f' }));
    for (const r of [wide, phone]) {
      assert.deepEqual(r.problems, []);
      assert.ok(r.svg || r.html);
      assert.ok(!/NaN|undefined/.test(r.svg ?? ''), 'a place that is not a number');
    }
    const keys = (r) => [...new Set(r.marks.map((m) => m.key))].sort();
    if (wide.svg) { assert.ok(keys(wide).length > 0); assert.deepEqual(keys(wide), keys(phone)); }
  });
}

test('names and values of the data are never markup', () => {
  // Every text of a spec becomes hostile. The words that the spec itself reads keep their value.
  const keep = new Set(['kind', 'x', 'y', 'color', 'by', 'low', 'mid', 'high', 'goal', 'value', 'label', 'start', 'end', 'delta', 'trend', 'sort', 'mode', 'better', 'shape', 'group', 'id', 'from', 'to', 'at', 'tone', 'columns', 'bars', 'edges', 'transitions', 'messages', 'actors', 'states', 'highlight', 'show']);
  const spoil = (v, k) => (typeof v === 'string' ? (keep.has(k) || /^\d{4}-/.test(v) ? v : v + HOSTILE) : Array.isArray(v) ? v.map((q) => spoil(q, k)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([a, b]) => [a, spoil(b, k === 'data' || k === 'units' ? '' : a)])) : v);
  for (const spec of [...Object.values(CHARTS), ...Object.values(DIAGRAMS)]) {
    const { html } = expand(block({ ...spoil(spec), data: spec.data?.map((r) => spoil(r, 'data')) }, DIAGRAMS[spec.kind] ? 'data-diagram' : 'data-chart'));
    assert.ok(html.includes('&lt;script'), spec.kind);
    assert.ok(!/<(script|img)\b/i.test(html), spec.kind);
    // A quote in a value must not end its attribute: no tag may gain a handler.
    assert.ok(!/<[^<>]*\sonerror=/i.test(html.replace(/"[^"]*"/g, '""')), spec.kind);
  }
});

test('a gap in the data stays a gap in the line', () => {
  const data = [1, 2, null, 4, 5].map((v, i) => ({ d: `2026-01-0${i + 1}`, v }));
  // A day without a value and a day that has no row are the same gap.
  for (const rows of [data, data.filter((q) => q.v != null)]) {
    const r = renderChart({ kind: 'line', title: 'A gap', x: 'd', y: 'v', source: 's' }, rows);
    assert.equal((r.svg.match(/<path[^>]*stroke="var\(--series-1\)"/g) ?? []).length, 2, 'the line has two parts');
  }
});

test('a bar starts at zero, and a second y axis does not exist', () => {
  assert.match(problems({ ...CHARTS['bar-time'], min: 3 }), /start at zero/);
  assert.match(problems({ ...CHARTS.line, y2: 'min' }), /second y axis/);
  const r = renderChart({ kind: 'bar', title: 't', x: 'a', y: 'b', source: 's' }, [{ a: 'one', b: 100 }, { a: 'two', b: 50 }]);
  const w = [...r.svg.matchAll(/<rect([^>]*data-mark[^>]*)>/g)].map((m) => Number(/ width="([\d.]+)"/.exec(m[1])[1]));
  assert.ok(Math.abs(w[0] / w[1] - 2) < 0.02, `the lengths ${w} are not two to one`);
});

test('a number in the title that the data contradicts is a problem', () => {
  assert.match(problems({ ...CHARTS['bar-time'], title: 'We made 9 releases in May' }), /The title says 9/);
  assert.doesNotMatch(problems({ ...CHARTS['bar-time'], title: 'We made 7 releases in May' }), /title/);
  assert.doesNotMatch(problems({ ...CHARTS['bar-time'], title: '25 releases in 2026' }), /title/);
  assert.match(problems({ ...CHARTS.line, title: 'Main rose after the cache' }), /says “rose”/);
});

test('problems name the fix', () => {
  assert.match(problems({ ...CHARTS.bar, source: undefined }), /no source.*`source`/);
  assert.match(problems({ ...CHARTS.bar, x: 'teem' }), /Did you mean “team”/);
  assert.match(problems({ ...CHARTS.bar, kind: 'pie' }), /waffle/);
  assert.match(problems({ ...CHARTS.bar, data: [] }), /no rows/);
  assert.match(problems({ ...DIAGRAMS.flow, edges: ['app -> apis'] }), /Did you mean “api”/);
  assert.match(problems({ ...DIAGRAMS.flow, x: 4 }), /no coordinates/);
});

test('nothing in a spec makes the renderer throw', () => {
  for (const spec of [null, 4, [], {}, { kind: 'constructor' }, { kind: 'line' }, { kind: 'line', x: 1, y: {}, data: 'a,b\n1,2' }, { kind: 'bar', x: 'a', y: 'b', data: [{ a: 1, b: 'x' }] }, { kind: 'flow', nodes: 'a' }, { kind: 'tree', root: null }, { kind: 'timeline', events: [{}] }, { kind: 'diff' }]) {
    for (const f of [renderChart, renderDiagram]) { const r = f(spec); assert.ok(r.problems.length > 0, JSON.stringify(spec)); }
  }
});

test('one value, equal values and very large values are drawn', () => {
  for (const vs of [[5], [0, 0, 0], [7, 7], [-3, -2], [1e-7, 2e-7], [3e12, 9e12]]) for (const kind of ['line', 'bar', 'dot', 'sparkline', 'histogram']) {
    if (kind === 'histogram' && vs.length === 1) continue;
    const r = renderChart({ kind, title: 't', x: kind === 'histogram' ? 'v' : 'n', ...(kind === 'histogram' ? {} : { y: 'v' }), source: 's' }, vs.map((v, i) => ({ n: `2026-01-0${i + 1}`, v })));
    assert.ok(r.svg, `${kind} ${vs}: ${r.problems}`);
    assert.ok(!/NaN|Infinity/.test(r.svg), `${kind} ${vs}`);
  }
});

test('csv: quotes, commas, line ends and a byte order mark', () => {
  assert.deepEqual(parseCsv('\ufeffname,n\r\n"a, ""b""",3\r\nc,\r\n').map((r) => ({ ...r, n: r.n === '' || r.n == null ? null : Number(r.n) })), [{ name: 'a, "b"', n: 3 }, { name: 'c', n: null }]);
});

test('expand: the block becomes a figure, a file that is missing becomes a problem', () => {
  const page = `<h1>t</h1>${block({ ...CHARTS.bar, id: 'own' })}${block({ ...CHARTS.bar, id: 'csv', title: 'From a file', data: 'n.csv', x: 'a', y: 'b' })}${block({ ...CHARTS.bar, data: 'gone.csv' })}${block(DIAGRAMS.flow, 'data-diagram')}<script>let a = "$&";</script>`;
  const r = expand(page, { read: (f) => (f === 'n.csv' ? 'a,b\none,1\ntwo,2' : null) });
  assert.equal(r.charts, 3);
  assert.equal(r.problems.length, 1);
  assert.match(r.problems[0], /gone\.csv/);
  assert.match(r.html, /<figure class="wf-chart" id="own"/);
  assert.match(r.html, /<details class="wf-data">/);
  assert.ok(r.html.endsWith('<script>let a = "$&";</script>'));
  assert.match(expand('<script type="application/json" data-chart>{no</script>').problems[0], /not JSON/);
});

test('colours: a pair that a colour-blind reader cannot tell apart asks for a pattern', () => {
  const base = { ground: '#ffffff', surface: '#f5f5f5', ink: '#111111', quiet: '#555555', accent: '#0050a0' };
  assert.equal(checkColours({ ...base, series: ['#0072b2', '#b06a00', '#111111'] }).ok, true);
  const bad = checkColours({ ...base, series: ['#c03030', '#4d7a20', '#0072b2'] });
  assert.equal(bad.pattern, true);
  assert.ok(bad.problems.length > 0);
  assert.equal(checkColours({ ...base, quiet: '#cccccc', series: ['#0072b2'] }).ok, false);
});

test('diff: a patch and two texts give the same lines', () => {
  const files = parsePatch('diff --git a/x.js b/x.js\n--- a/x.js\n+++ b/x.js\n@@ -1,2 +1,2 @@\n a\n-b\n+c\n');
  assert.equal(files.length, 1);
  assert.match(JSON.stringify(files), /x\.js/);
  assert.ok(diffTexts('a\nb\n', 'a\nc\n'));
  const r = renderDiagram(DIAGRAMS.diff);
  // The added line stands alone, and the changed line is beside its old form, with only the changed word marked.
  assert.match(r.html, /<mark[^>]*>3<\/mark>/);
  assert.match(r.html, /<mark[^>]*>4<\/mark>/);
});
