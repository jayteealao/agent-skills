// scripts/release.mjs: the live-run check warns about changed areas that no driven run has run, and never stops the release.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { LIVE_RUN_ENV, areasOfLog, drivenRuns, liveRunCheck, liveRunWarning, runFolders } from '../../scripts/release.mjs';

const T = (iso) => Date.parse(iso);

test('areasOfLog keeps the areas a driven run loads, each with its newest change', () => {
  const log = '@1700000200\nlib/a.mjs\ndocs/x.md\n\n@1700000100\nlib/b.mjs\nscripts/c.mjs\ntests/unit/d.test.mjs\nCHANGELOG.md\n';
  assert.deepEqual(areasOfLog(log), [{ area: 'lib', changedAt: 1700000200000 }, { area: 'scripts', changedAt: 1700000100000 }]);
  assert.deepEqual(areasOfLog(''), []);
});

test('liveRunWarning: an area changed after the newest run end is named; a run after every change covers them all', () => {
  const areas = [{ area: 'lib', changedAt: T('2026-12-02T10:00:00Z') }, { area: 'skills', changedAt: T('2026-12-01T10:00:00Z') }];
  const runs = [{ slug: 'old', endedAt: T('2026-11-30T10:00:00Z') }, { slug: 'mid', endedAt: T('2026-12-01T12:00:00Z') }];
  const warn = liveRunWarning({ areas, runs, looked: true });
  assert.match(warn[0], /^WARNING live runs: .*lib \(2026-12-02 10:00\)$/);
  assert.doesNotMatch(warn[0], /skills/);
  assert.match(warn[1], /mid, ended 2026-12-01 12:00; the release goes on/);
  const ok = liveRunWarning({ areas, runs: [...runs, { slug: 'new', endedAt: T('2026-12-03T00:00:00Z') }], looked: true });
  assert.deepEqual(ok, ['live runs: new ended 2026-12-03 00:00, after the last change of lib, skills']);
  assert.match(liveRunWarning({ areas, runs: [], looked: true })[1], /none found/);
});

test('liveRunWarning: no folder to read is one line that says the check could not look; no changed area says so', () => {
  const lines = liveRunWarning({ areas: [{ area: 'lib', changedAt: 1 }], runs: [], looked: false });
  assert.equal(lines.length, 1);
  assert.match(lines[0], new RegExp(`could not look .*${LIVE_RUN_ENV}`));
  assert.deepEqual(liveRunWarning({ areas: [], runs: [], looked: false, tag: 'v1.0.0' }), ['live runs: no area that a driven run loads changed since v1.0.0']);
});

test('drivenRuns reads the run-end lines of a driver journal and an ended driver progress record', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'release-runs-'));
  try {
    const wf = path.join(root, '.ai', 'workflows');
    for (const slug of ['journal', 'progress', 'running', 'none']) mkdirSync(path.join(wf, slug), { recursive: true });
    writeFileSync(path.join(wf, 'journal', '.driver-journal.jsonl'), `${JSON.stringify({ at: '2026-12-01T00:00:00Z', event: 'agent-end' })}\n${JSON.stringify({ at: '2026-12-02T00:00:00Z', event: 'run-end' })}\n`);
    writeFileSync(path.join(wf, 'progress', 'progress.json'), JSON.stringify({ driver: 'yolo', status: 'done', updatedAt: '2026-12-03T00:00:00Z' }));
    writeFileSync(path.join(wf, 'running', 'progress.json'), JSON.stringify({ driver: 'yolo', status: 'running', updatedAt: '2026-12-04T00:00:00Z' }));
    const folders = runFolders({ env: { [LIVE_RUN_ENV]: root }, recordsDir: path.join(root, 'no-records') });
    assert.equal(folders.looked, true);
    assert.deepEqual(drivenRuns(folders.dirs).sort((a, b) => a.slug.localeCompare(b.slug)), [
      { slug: 'journal', endedAt: T('2026-12-02T00:00:00Z') },
      { slug: 'progress', endedAt: T('2026-12-03T00:00:00Z') },
    ]);
    assert.equal(runFolders({ env: {}, recordsDir: path.join(root, 'no-records') }).looked, false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('liveRunCheck logs and never throws, even when git fails', () => {
  const lines = [];
  const ctx = { log: (l) => lines.push(l), git: () => { throw new Error('no git'); } };
  assert.deepEqual(liveRunCheck(ctx), []);
  assert.match(lines[0], /could not look \(no git\)/);
});
