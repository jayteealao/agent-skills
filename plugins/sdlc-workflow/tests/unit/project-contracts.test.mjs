// tests/unit/project-contracts.test.mjs
//
// The project's own records (`_project/`: obligations, flaky tests, the health ledger), the
// inbox entries of due obligations, the `status metrics` and `recap trace` views, the dispatch of
// the project sub-keys, and the lint rule that the contracts link the ship-plan's shared parts.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { inboxOf } from '../../lib/inbox.mjs';
import { parsePeriod, projectMetrics } from '../../lib/metrics.mjs';
import {
  addObligation, appendHealthRun, cancelObligation, dueObligations, flakyTests, linkObligation, projectRecordsDir,
  quarantineState, quarantineTest, readHealthLedger, readObligations, refreshFlaky, satisfyLinked, sweepVisibility, triggerObligations,
} from '../../lib/project-records.mjs';
import { isLocalOnly } from '../../lib/records-root.mjs';
import { evidenceState, traceOf } from '../../lib/trace.mjs';
import { dispatch } from '../../lib/dispatch.mjs';
import { loadRegistry, PLUGIN_ROOT } from '../../lib/registry.mjs';
import { lintContractParts } from '../../scripts/lint-drift.mjs';

const project = async (fn) => {
  const root = mkdtempSync(join(tmpdir(), 'project-contracts-'));
  try { return await fn(root); } finally { rmSync(root, { recursive: true, force: true }); }
};
const doc = (root, slug, name, fm, body = '') => {
  const dir = join(root, '.ai', 'workflows', slug);
  mkdirSync(dir, { recursive: true });
  const lines = Object.entries(fm).map(([k, v]) => `${k}: ${JSON.stringify(v)}`);
  writeFileSync(join(dir, name), `---\n${lines.join('\n')}\n---\n${body}`);
};

test('the _project folder reaches the records clone, like _design; another _ folder stays local', () => {
  assert.equal(isLocalOnly('_project/obligations.yaml'), false);
  assert.equal(isLocalOnly('_design/checks.json'), false);
  assert.equal(isLocalOnly('_scratch/x.md'), true);
  assert.equal(isLocalOnly('_project/obligations.yaml.lock'), true, 'a lock stays on this machine');
});

test('an obligation is keyed by source and kind, and ends linked then satisfied, or cancelled by the person', () => project((root) => {
  const e = { source: 'demo/09-ship-run-r1.md', kind: 'rollout-check', what: 'Check the error rate a week after the rollout', owner: 'ops', due: '2026-12-01', writer: 'ship' };
  const first = addObligation(root, e, { now: '2026-11-20T00:00:00Z' });
  assert.equal(first.added, true);
  assert.equal(first.entry.state, 'pending');
  assert.equal(addObligation(root, { ...e, what: 'again' }).added, false, 'a second ship adds nothing');
  assert.equal(readObligations(root).length, 1);
  assert.ok(projectRecordsDir(root).endsWith(join('.ai', 'workflows', '_project')));
  linkObligation(root, first.entry.id, 'rollout-followup');
  assert.equal(satisfyLinked(root, 'other', 'abc').length, 0);
  const done = satisfyLinked(root, 'rollout-followup', 'abc123', { now: '2026-12-02T00:00:00Z' });
  assert.equal(done[0].state, 'satisfied');
  assert.deepEqual(done[0]['satisfied-by'], { commit: 'abc123', at: '2026-12-02T00:00:00Z' });
  const other = addObligation(root, { ...e, kind: 'cleanup', after: 'readout done', due: undefined });
  assert.throws(() => cancelObligation(root, other.entry.id, { reason: 'no longer needed', by: 'stage' }), /only the person/);
  assert.equal(cancelObligation(root, other.entry.id, { reason: 'no longer needed', by: 'person' }).state, 'cancelled');
  assert.throws(() => addObligation(root, { ...e, kind: 'x', due: undefined }), /due date or an after event/);
}));

test('a due obligation shows in the inbox until it is satisfied; an event makes a trigger due', () => project(async (root) => {
  const past = addObligation(root, { source: 'demo/09-ship-run-r1.md', kind: 'rollout-check', what: 'Check the rollout', owner: 'ops', due: '2020-01-01', writer: 'ship' });
  addObligation(root, { source: 'demo/10-retro.md', kind: 'readout', what: 'Remove the flag', owner: 'dev', after: 'readout done', writer: 'retro' });
  assert.equal(dueObligations(readObligations(root)).length, 1);
  assert.equal(triggerObligations(root, 'readout done').length, 1);
  assert.equal(dueObligations(readObligations(root)).length, 2);
  const inbox = await inboxOf(root);
  const due = inbox.entries.filter((x) => x.kind === 'obligation');
  assert.equal(due.length, 2);
  assert.equal(due[0].slug, 'demo');
  assert.equal(due[0].answer, '/wf project');
  linkObligation(root, past.entry.id, 'fix-rollout');
  satisfyLinked(root, 'fix-rollout', 'abc');
  assert.equal((await inboxOf(root)).entries.filter((x) => x.kind === 'obligation').length, 1);
}));

test('a flaky test failed and passed at the same commit; the list comes from the suite receipts', () => project((root) => {
  const receipts = [
    { suite: 'fast', sha: 'a1', result: 'fail', failed: ['t.one', 't.two'], at: '2026-12-01T00:00:00Z' },
    { suite: 'fast', sha: 'a1', result: 'pass', failed: [], at: '2026-12-01T01:00:00Z' },
    { suite: 'fast', sha: 'b2', result: 'fail', failed: ['t.three'], at: '2026-12-02T00:00:00Z' },
  ];
  const flaky = flakyTests(receipts);
  assert.deepEqual(flaky.map((f) => f.test), ['t.one', 't.two']);
  assert.equal(flaky[0].passes, 1);
  assert.deepEqual(refreshFlaky(root, { receipts }).map((f) => f.test), ['t.one', 't.two']);
}));

test('a quarantine needs the decision of the CI-red question and an expiry; an expired one is back in verification', () => project((root) => {
  assert.throws(() => quarantineTest(root, { test: 't.one', until: '2030-01-01' }), /approvedIn is required/);
  assert.throws(() => quarantineTest(root, { test: 't.one', until: '2020-01-01', approvedIn: 'ci-red:demo' }), /in the future/);
  quarantineTest(root, { test: 't.one', until: '2026-12-20T00:00:00Z', approvedIn: 'ci-red:demo' }, { now: '2026-12-05T00:00:00Z' });
  assert.equal(quarantineState(root, Date.parse('2026-12-10T00:00:00Z')).active.length, 1);
  const later = quarantineState(root, Date.parse('2026-12-21T00:00:00Z'));
  assert.deepEqual([later.active.length, later.expired.length], [0, 1]);
}));

test('a sweep accepted less than half the time is shown every other run; a high finding always', () => project((root) => {
  for (let i = 0; i < 3; i += 1) appendHealthRun(root, { sweep: 'debt', proposed: 4, accepted: 1, high: 0 });
  const ledger = readHealthLedger(root);
  assert.equal(ledger.length, 3);
  assert.equal(sweepVisibility(ledger, 'debt').show, false, 'three runs, a rate of 0.25');
  assert.equal(sweepVisibility(ledger, 'debt', { high: true }).show, true);
  assert.equal(sweepVisibility(ledger, 'docs-drift').show, true, 'no history');
}));

test('a period in words', () => {
  const now = Date.parse('2026-12-05T12:00:00Z');
  assert.equal(parsePeriod('since November', now).from, Date.parse('2026-11-01T00:00:00Z'));
  assert.equal(parsePeriod('since December', Date.parse('2026-03-01T00:00:00Z')).from, Date.parse('2025-12-01T00:00:00Z'));
  assert.equal(parsePeriod('last 30 days', now).from, now - 30 * 86_400_000);
  assert.equal(parsePeriod('', now).label, 'the last 30 days');
  assert.match(parsePeriod('the other day', now).error, /is not a period/);
});

test('metrics name their source, and say why one is not available', () => project((root) => {
  doc(root, 'demo', '00-index.md', { schema: 'sdlc/v1', type: 'index', slug: 'demo', 'created-at': '2026-11-01T00:00:00Z' });
  doc(root, 'demo', '09-ship-run-r1.md', { schema: 'sdlc/v1', type: 'ship-run', status: 'complete', 'go-nogo': 'go', environment: 'production', 'head-sha-at-start': 'abc', 'updated-at': '2026-11-03T00:00:00Z' });
  doc(root, 'demo', '06-verify-one.md', { schema: 'sdlc/v1', type: 'verify', 'slice-slug': 'one', result: 'partial', 'partial-cause': 'environment', 'updated-at': '2026-11-02T00:00:00Z' });
  const period = parsePeriod('since November', Date.parse('2026-12-05T00:00:00Z'));
  const r = projectMetrics(root, period, { commitTime: () => Date.parse('2026-11-02T00:00:00Z') });
  assert.equal(r.metrics['cycle time'].value, 48);
  assert.equal(r.metrics['deployment frequency'].count, 1);
  assert.equal(r.metrics['lead time for changes'].value, 24);
  assert.deepEqual(r.metrics['partial verifies by cause'].value, { share: 100, causes: { environment: 1 } });
  assert.match(r.metrics['change failure rate'].notAvailable, /incident and rollback/);
  assert.match(r.metrics['stage time'].notAvailable, /stage-start/);
  for (const m of Object.values(r.metrics)) assert.ok(m.source, 'every metric names its source');
}));

test('trace: each evidence cell is current, stale, failed or missing, with the orphans both ways', () => project((root) => {
  doc(root, 'demo', '00-index.md', { schema: 'sdlc/v1', type: 'index', slug: 'demo', 'source-refs': ['PROJ-12'] });
  doc(root, 'demo', '02-shape.md', { schema: 'sdlc/v1', type: 'shape' }, '\n## Acceptance Criteria\n- AC-1 a\n- AC-2 b\n- AC-3 c\n- AC-4 d\n');
  writeFileSync(join(root, '.ai', 'workflows', 'demo', '03-slice.md'), '---\nschema: sdlc/v1\ntype: slice-index\nslices:\n  - slug: one\n---\n');
  doc(root, 'demo', '03-slice-one.md', { schema: 'sdlc/v1', type: 'slice' }, '\n## Acceptance Criteria\n- AC-1\n- AC-2\n- AC-3\n');
  writeFileSync(join(root, '.ai', 'workflows', 'demo', '06-verify-one.md'), [
    '---', 'schema: sdlc/v1', 'type: verify', 'slice-slug: one', 'ac-evidence:',
    '  - { ac: AC-1, result: met, rung: headless, verified-head: old, command: "npm test", covers: [src/a.js] }',
    '  - { ac: AC-2, result: met, verified-head: old, covers: [src/b.js] }',
    '  - { ac: AC-3, result: not-met, verified-head: old }',
    '  - { ac: AC-9, result: met, verified-head: old }',
    '---', ''].join('\n'));
  const git = (cwd, args) => (args[0] === 'rev-parse' ? 'head123\n' : args[0] === 'diff' ? 'src/a.js\n.ai/workflows/demo/x.md\n' : null);
  const t = traceOf(root, 'demo', { git });
  const state = Object.fromEntries(t.rows.map((r) => [r.ac, r.state]));
  assert.deepEqual(state, { AC1: 'stale', AC2: 'current', AC3: 'failed', AC4: 'missing' });
  assert.equal(t.rows.find((r) => r.ac === 'AC1').refresh, 'npm test');
  assert.deepEqual(t.orphans.acWithoutSlice, ['AC4']);
  assert.deepEqual(t.orphans.evidenceWithoutAc, ['AC9 (one)']);
  assert.deepEqual(t.sourceRefs, ['PROJ-12']);
  assert.equal(evidenceState({ result: 'met', 'verified-head': 'gone' }, () => null).state, 'stale', 'a commit that git does not know');
}));

test('bare /wf project shows the contracts; its sub-keys load their own references', () => {
  const reg = loadRegistry(PLUGIN_ROOT);
  const disk = { hasWorkflow: () => false, hasWorkflowDir: () => false, workflowsOfSlice: () => [], slicesOf: () => [], hasBranch: () => false, recordOf: () => null, packetOf: () => null, packetBySlug: () => null };
  const run = (tokens) => dispatch(reg, tokens, disk);
  assert.equal(run(['project']).reference, 'reference/project.md');
  assert.equal(run(['project', 'architecture', 'init']).reference, 'reference/architecture.md');
  assert.equal(run(['project', 'health', 'run', 'flaky-tests']).reference, 'reference/health.md');
  assert.equal(run(['project', 'standing']).reference, 'reference/project/standing.md');
  assert.equal(run(['project', 'observability', 'edit']).reference, 'reference/observability.md');
  assert.equal(run(['status', 'metrics', 'since', 'November']).reference, 'reference/status.md');
});

test('the contracts that follow the ship-plan layout link its shared parts', () => {
  assert.deepEqual(lintContractParts(), []);
  assert.match(lintContractParts(PLUGIN_ROOT, { 'skills/wf/reference/project.md': ['skills/wf/reference/ship-plan/edit.md'] })[0].message, /does not link/);
});
