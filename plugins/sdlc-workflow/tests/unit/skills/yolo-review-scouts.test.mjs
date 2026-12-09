// The review fan-out of the yolo driver: the method of its scouts, the drop of a finding with no
// scenario, the refuters by severity, and what reaches the review writer. The whole built driver
// runs with stub agents. The method block is the same words in review/_dispatch.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { REFUTE_ANGLES, SCOUT_COVERAGE, SCOUT_METHOD, bothRefuted, hasScenario } from '../../../lib/review-method.mjs';
import { FINDINGS_SCHEMA } from '../../../skills/wf/workflows/yolo/schemas.mjs';

const ROOT = path.join(import.meta.dirname, '..', '..', '..');
const src = readFileSync(path.join(ROOT, 'skills', 'wf', 'workflows', 'yolo.js'), 'utf8');
const dispatch = readFileSync(path.join(ROOT, 'skills', 'wf', 'reference', 'review', '_dispatch.md'), 'utf8');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const driver = new AsyncFunction('args', 'agent', 'log', 'phase', 'parallel', src.replace('export const meta', 'const meta'));
const DONE = { plan: 'done', implement: 'done', verify: 'done', review: 'n-a' };
const orient = {
  ok: true, slug: 'demo', mode: 'slug', reviewScope: 'slug-wide', workflowType: 'feature', fileConvention: 'suffixed',
  runId: '20261201T100000Z-demo', charter: [], priorDeferrals: [],
  branch: { current: 'b', target: 'b', match: true, base: 'main', strategy: 'none' },
  slices: [{ slice: 'a', status: 'defined', reverifyReason: 'none', stages: DONE }],
};

const SCEN = 'Two calls overlap at src/ids.js:24 and both write id 6.';
const finding = (id, severity, extra = {}) => ({ id, severity, file: 'src/ids.js', line: '24', issue: `issue ${id}`, scenario: SCEN, ...extra });

async function review({ findings = [], refute = () => false, verifyLeads = [] } = {}) {
  const calls = [];
  const agent = async (prompt, opts = {}) => {
    const label = String(opts.label ?? '');
    calls.push({ label, prompt, effort: opts.effort });
    if (label === 'orient') return orient;
    if (label === 'select-rubrics') return { rubrics: [{ rubric: 'correctness', file: 'review/correctness.md', focus: '' }, { rubric: 'security', file: 'review/security.md', focus: '' }], affectedFiles: ['src/ids.js'], steeringPresent: false, stopped: false, verifyLeads };
    if (label === 'scout:correctness') return { findings, checked: ['logic', 'concurrency'], notChecked: [{ what: 'testing', why: 'no tests changed' }], cleared: [{ id: 'COR-2', reason: 'the guard is back (src/ids.js:10)' }] };
    if (label === 'scout:security') return { findings: [], checked: [] };
    if (label.startsWith('refute:')) {
      const ids = [...prompt.matchAll(/"id":"([^"]+)"/g)].map((m) => m[1]);
      return { verdicts: [...new Set(ids)].map((id) => ({ id, refuted: refute(id, label), reason: `${label} says no` })) };
    }
    if (label === 'review') return { stage: 'review', status: 'complete', artifactPath: '/repo/07-review.md', terminal: { verdict: 'ship', blockerCount: 0, couldNotFixBlockers: 0 } };
    if (label === 'run-end') return { present: false };
    if (label.startsWith('writeback')) return { ok: true, wrote: ['00-index.md'] };
    return undefined;
  };
  await driver({ projectRoot: '/repo', referenceRoot: '/plugin/skills/wf/reference', slug: 'demo' }, agent, () => {}, () => {}, async (fns) => Promise.all(fns.map((f) => f())));
  const writer = calls.find((c) => c.label === 'review');
  const at = writer.prompt.indexOf(' Findings: [');
  const scan = JSON.parse(writer.prompt.slice(at + ' Findings: '.length).match(/^\[.*?\](?=\s*(\n|$|[A-Z]))/s)?.[0] ?? '[]');
  return { calls, writer: writer.prompt, scan };
}

test('the method block of the driver is the method block of review/_dispatch.md, word for word', () => {
  assert.ok(dispatch.includes(SCOUT_METHOD), 'SCOUT_METHOD is in _dispatch.md');
  assert.ok(dispatch.includes(SCOUT_COVERAGE), 'SCOUT_COVERAGE is in _dispatch.md');
  for (const a of REFUTE_ANGLES) assert.ok(dispatch.includes(a.text), `angle ${a.key} is in _dispatch.md`);
  assert.ok(!/Perform the review for the scope/.test(dispatch));
});

test('a finding needs a scenario: the schema asks for it', () => {
  assert.ok(FINDINGS_SCHEMA.properties.findings.items.required.includes('scenario'));
  assert.equal(hasScenario({ scenario: ' ' }), false);
  assert.equal(hasScenario({ scenario: SCEN }), true);
});

test('every scout gets the method, the coverage rule and its open findings; the correctness scout gets the verify leads', async () => {
  const { calls } = await review({ verifyLeads: ['stability-check-flaky-count: 2'] });
  const cor = calls.find((c) => c.label === 'scout:correctness').prompt;
  const sec = calls.find((c) => c.label === 'scout:security').prompt;
  for (const p of [cor, sec]) {
    assert.match(p, /METHOD\. Do these before you report any finding/);
    assert.match(p, /COVERAGE\. Return "checked"/);
    assert.match(p, /findings list "\/repo" demo --open --full --json/);
    assert.ok(!/findings the diff supports/.test(p));
    assert.match(p, /\/plugin\/skills\/wf\/reference\/_source-study\.md/);
  }
  assert.match(cor, /Verify leads .*stability-check-flaky-count: 2/);
  assert.ok(!/Verify leads/.test(sec));
});

test('each scout reads the talk once at its start, under its own name', async () => {
  const { calls } = await review();
  assert.match(calls.find((c) => c.label === 'scout:correctness').prompt, /talk read "\/repo" demo --as review:correctness --open/);
  assert.match(calls.find((c) => c.label === 'scout:security').prompt, /talk read "\/repo" demo --as review:security --open/);
  assert.match(dispatch, /talk read "<projectRoot>" \{slug\} --as review:\{rubric\} --open/);
});

test('a finding with no scenario is dropped before refutation and counted for the review file', async () => {
  const { calls, scan, writer } = await review({ findings: [finding('1', 'MED'), finding('2', 'MED', { scenario: '' })] });
  const refuters = calls.filter((c) => c.label.startsWith('refute:'));
  assert.equal(refuters.length, 1);
  assert.ok(!refuters[0].prompt.includes('issue 2'));
  assert.deepEqual(scan.map((f) => f.issue), ['issue 1']);
  assert.match(writer, /dropped with no scenario: 1/);
});

test('a HIGH finding gets two refuters at high effort and falls only when both refute it; a MED one gets one', async () => {
  const one = await review({ findings: [finding('1', 'HIGH'), finding('2', 'MED')], refute: (id, label) => label.endsWith(':guard') });
  const labels = one.calls.filter((c) => c.label.startsWith('refute:')).map((c) => c.label).sort();
  assert.deepEqual(labels, ['refute:correctness:1:guard', 'refute:correctness:1:run', 'refute:correctness:2']);
  assert.ok(one.calls.filter((c) => /:(guard|run)$/.test(c.label)).every((c) => c.effort === 'high'));
  assert.ok(one.calls.find((c) => c.label === 'refute:correctness:1:run').prompt.includes(REFUTE_ANGLES[1].text));
  assert.equal(one.scan.find((f) => f.issue === 'issue 1').refuted, undefined, 'one refuter could not refute it: it stands');
  const both = await review({ findings: [finding('1', 'HIGH')], refute: () => true });
  assert.match(both.scan[0].refuted, /:guard says no \| .*:run says no/);
});

test('the writer gets the cleared findings for found.json and the coverage of each scout', async () => {
  const { writer } = await review({ findings: [finding('1', 'LOW')] });
  assert.match(writer, /"cleared": \[\{"id":"COR-2","reason":"the guard is back \(src\/ids.js:10\)"\}\]/);
  assert.match(writer, /"scout":"scout:correctness","checked":\["logic","concurrency"\],"notChecked":\[\{"what":"testing","why":"no tests changed"\}\],"findings":1/);
  assert.match(writer, /"scout":"scout:security","checked":\[\],"notChecked":\[\],"findings":0/);
});

test('two refuters: a finding falls only when both refute it', () => {
  assert.equal(bothRefuted([{ refuted: true, reason: 'a' }, { refuted: false }]), null);
  assert.equal(bothRefuted([{ refuted: true, reason: 'a' }]), null, 'a missing verdict leaves it standing');
  assert.equal(bothRefuted([{ refuted: true, reason: 'a' }, { refuted: true, reason: 'b' }]), 'a | b');
});

test('the writer runs the second pass over its fix commits inline, as the review reference says for a host with no sub-agent tool', async () => {
  const { writer } = await review({ findings: [finding('1', 'LOW')] });
  assert.match(writer, /no tool that starts a sub-agent: run the one narrow second pass over your fix commits inline/);
  assert.match(writer, /second-pass: inline in ## Coverage/);
  const stage = readFileSync(path.join(ROOT, 'skills', 'wf', 'reference', 'review', '_stage.md'), 'utf8');
  assert.match(stage, /With no sub-agent tool, run the scout's prompt and then the refuter's yourself/);
  assert.match(stage, /`second-pass: inline`/);
});
