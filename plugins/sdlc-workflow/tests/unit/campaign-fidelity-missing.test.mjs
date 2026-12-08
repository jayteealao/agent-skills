// A carried decision with no row of ## Decision Fidelity: the walk launches the driver with the
// missing keys, so the driver's review writes the rows; after one run that ended and left them
// missing, the walk asks the person instead of launching the same run again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { FIDELITY_PHASE, fidelityRunSpent, run } from '../../scripts/campaign.mjs';
import { actAsPerson } from '../helpers/person.mjs';

actAsPerson();

// The walk ends in a pull request (the ship plan below), so its pre-flight asks `gh auth status`.
// The test does not depend on the gh login of the machine: a gh that reports logged in comes first
// on the PATH. (A spawn with no shell finds only .exe files on Windows, where gh is assumed set up.)
if (process.platform !== 'win32') {
  const bin = mkdtempSync(path.join(os.tmpdir(), 'fid-gh-'));
  writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  process.env.PATH = `${bin}${path.delimiter}${process.env.PATH}`;
}

const SRC = 'brainstorm-rows';
const WALK = ['--how-far', 'all', '--since', '2026-01-01T00:00:00Z', '--run-decisions', 'Stop and wait for me'];
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const wf = (root, slug) => path.join(root, '.ai', 'workflows', slug);
const PACKET = (key, order, items) => ({ key, title: key, shape: 'intake', slug: `rows-${key}`, entry: 'x', state: 'proposed', order, items, goal: `Build ${key}.`, 'acceptance-criteria': [`${key} runs.`], 'ux-impact': 'none', 'ux-impact-confirmed': true, 'try-out': 'no', 'estimated-slices': 2, ...(order > 1 ? { 'why-here': 'after the first' } : {}) });

function fixture() {
  const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'fid-missing-')));
  git(root, 'init', '-q', '-b', 'main');
  writeFileSync(path.join(root, '.gitignore'), '.ai/\n');
  writeFileSync(path.join(root, 'app.txt'), 'v0\n');
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'init');
  const dir = wf(root, SRC);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(root, '.ai', 'ship-plan.md'), '---\npr-shape: single\n---\n');
  const board = {
    schema: 'sdlc/v1', artifact: 'brainstorm-board', slug: SRC, topic: 'rows',
    stack: { platforms: ['node'], languages: ['js'], 'user-confirmed': true },
    areas: [{ key: 'eng', name: 'Engine', side: 'solution', state: 'explored', scope: 'keep' }],
    threads: [{ key: 'main', name: 'Main', area: 'eng', state: 'live' }],
    items: ['d-one', 'd-two', 'd-three'].map((key) => ({ key, kind: 'decision', thread: 'main', text: `Decision ${key}.`, source: 'person', scope: 'keep', session: 1, 'decided-at': '2026-10-24T00:00:00Z' })),
    work: [PACKET('engine', 1, ['d-one', 'd-two']), PACKET('screen', 2, ['d-three'])],
  };
  writeFileSync(path.join(dir, 'brainstorm-board.json'), JSON.stringify(board, null, 2));
  assert.equal(run(['write', dir]).ok, true);
  for (const key of ['engine', 'screen']) assert.equal(run(['open', root, SRC, key]).ok, true);
  assert.equal(run(['land', root, SRC]).ok, true);
  assert.equal(run(['start', root, SRC, 'engine']).ok, true);
  writeFileSync(path.join(wf(root, 'rows-engine'), '03-slice.md'), '---\ntype: slice\n---\n');
  assert.equal(run(['built', root, SRC, 'engine', '--no-push']).ok, true);
  return { root, slug: 'rows-engine', done: () => rmSync(root, { recursive: true, force: true }) };
}

/** A review whose table has a row for d-two only, written at `at`. */
function reviewAt(f, at) {
  writeFileSync(path.join(wf(f.root, f.slug), '07-review.md'),
    `---\ntype: review\nupdated-at: "${at}"\n---\n# Review\n\n## Decision Fidelity\n\n| Key | Verdict | Evidence | Approval |\n|---|---|---|---|\n| d-two | honored | app.txt:1 | — |\n`);
}
const journal = (f, lines) => appendFileSync(path.join(wf(f.root, f.slug), '.driver-journal.jsonl'), lines.map((l) => `${JSON.stringify(l)}\n`).join(''));

test('a missing fidelity row launches the driver with the missing keys', () => {
  const f = fixture();
  try {
    reviewAt(f, '2026-12-05T00:10:00Z');
    const st = run(['status', f.root, SRC]);
    assert.equal(st.current.step, 'fidelity');
    assert.deepEqual(st.current.missing, ['d-one']);
    const nx = run(['next', f.root, SRC, ...WALK]);
    assert.equal(nx.action, 'launch-driver', JSON.stringify(nx));
    assert.deepEqual(nx.args, { slug: f.slug, fidelityMissing: ['d-one'] });
  } finally { f.done(); }
});

test('a run that started after the review and ended with the row still missing goes to the person', () => {
  const f = fixture();
  try {
    reviewAt(f, '2026-12-05T00:10:00Z');
    journal(f, [
      { at: '2026-12-05T00:20:00Z', run: 'r2', seq: 0, event: 'agent-start', agent: 'orient', phase: 'Orient' },
      { at: '2026-12-05T00:29:00Z', run: 'r2', event: 'run-end', agent: 'run-end' },
    ]);
    assert.equal(fidelityRunSpent(f.root, f.slug), true);
    const st = run(['status', f.root, SRC]);
    assert.equal(st.current.step, 'fidelity');
    assert.equal(st.current.reason, undefined, 'no request to launch again');
    assert.deepEqual(st.current.rows.map((r) => [r.key, r.verdict]), [['d-one', 'no row after a run for it']]);
    const nx = run(['next', f.root, SRC, ...WALK]);
    assert.equal(nx.action, 'ask', JSON.stringify(nx));
    assert.deepEqual(nx.ask.filter((e) => e.kind === 'fidelity').map((e) => e.rows.map((r) => r.key)), [['d-one']]);
  } finally { f.done(); }
});

test('a run that wrote the review in the Fidelity phase and left the row missing is spent; a build run is not', () => {
  const f = fixture();
  try {
    reviewAt(f, '2026-12-05T00:25:00Z');
    // A build run that wrote the review: the walk launches the run for the rows once.
    journal(f, [
      { at: '2026-12-05T00:20:00Z', run: 'r2', seq: 0, event: 'agent-start', agent: 'orient', phase: 'Orient' },
      { at: '2026-12-05T00:21:00Z', run: 'r2', seq: 1, event: 'agent-start', agent: 'review', phase: 'Drive', stage: 'review' },
      { at: '2026-12-05T00:29:00Z', run: 'r2', event: 'run-end', agent: 'run-end' },
    ]);
    assert.equal(fidelityRunSpent(f.root, f.slug), false);
    // The run for the rows: its review journals in the Fidelity phase.
    journal(f, [
      { at: '2026-12-05T00:30:00Z', run: 'r3', seq: 0, event: 'agent-start', agent: 'orient', phase: 'Orient' },
      { at: '2026-12-05T00:31:00Z', run: 'r3', seq: 1, event: 'agent-start', agent: 'review', phase: FIDELITY_PHASE, stage: 'review' },
    ]);
    assert.equal(fidelityRunSpent(f.root, f.slug), false, 'a run that has not ended is not spent');
    journal(f, [{ at: '2026-12-05T00:39:00Z', run: 'r3', event: 'run-end', agent: 'run-end' }]);
    assert.equal(fidelityRunSpent(f.root, f.slug), true);
    journal(f, [{ at: '2026-12-05T00:40:00Z', run: 'r4', event: 'run-end', agent: 'run-end', stoppedAt: 'stop-request' }]);
    assert.equal(fidelityRunSpent(f.root, f.slug), false, 'a run that stopped is not spent');
  } finally { f.done(); }
});

test('a missing row that the person approved is settled', () => {
  const f = fixture();
  try {
    reviewAt(f, '2026-12-05T00:10:00Z');
    execFileSync(process.execPath, [path.join(import.meta.dirname, '..', '..', 'skills', 'wf', 'scripts', 'wf.mjs'), 'decide', 'add', f.root, f.slug, '--kind', 'approval', '--by', 'person', '--key', 'd-one', '--question', 'Approve the row of d-one?', '--answer', 'approved'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env } });
    const st = run(['status', f.root, SRC]);
    assert.equal(st.current.step, 'done', JSON.stringify(st.current));
  } finally { f.done(); }
});
