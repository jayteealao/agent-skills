// A fix commit of an implement that undoes part of a step of the plan is named, so the red that the
// planned change causes goes forward to verify instead of being traded for a green test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import { undoneSteps } from '../../lib/step-undo.mjs';

function repo() {
  const dir = mkdtempSync(path.join(tmpdir(), 'step-undo-'));
  const git = (...a) => spawnSync('git', ['-C', dir, ...a], { encoding: 'utf8' });
  git('init', '-q'); git('config', 'user.email', 't@t'); git('config', 'user.name', 't'); git('config', 'commit.gpgsign', 'false');
  const commit = (file, text, msg) => {
    writeFileSync(path.join(dir, file), text);
    git('add', '-A'); git('commit', '-q', '-m', msg);
    return git('rev-parse', 'HEAD').stdout.trim();
  };
  return { dir, commit, done: () => rmSync(dir, { recursive: true, force: true }) };
}

const TUNING = (bonus) => `{\n${bonus ? '  "shot_base_bonus": 0.35,\n' : ''}  "shot_weight_of_reach": 1.2,\n  "foul_price_by_zone": true\n}\n`;

test('a fix that adds back a line that a step removed undoes that step', () => {
  const r = repo();
  try {
    r.commit('tuning.json', TUNING(true), 'base');
    const step = r.commit('tuning.json', TUNING(false), 'step 8: drop the flat bonus');
    const fix = r.commit('tuning.json', TUNING(true), 'fix: free kicks shoot again');
    const hits = undoneSteps(r.dir, [{ n: 8, sha: step }], [{ sha: fix }]);
    assert.deepEqual(hits.map((h) => [h.step, h.file, h.lines]), [[8, 'tuning.json', ['"shot_base_bonus": 0.35,']]]);
  } finally { r.done(); }
});

test('a fix that removes what a step added undoes it; a fix of other lines, or a line that only moved, does not', () => {
  const r = repo();
  try {
    r.commit('a.rs', 'fn a() {}\n', 'base');
    const step = r.commit('a.rs', 'fn a() {}\nlet reach = height_of_reach(arm_span);\n', 'step 3');
    const other = r.commit('b.rs', 'let reach = height_of_reach(arm_span);\n', 'fix: other file');
    const moved = r.commit('a.rs', 'let reach = height_of_reach(arm_span);\nfn a() {}\n', 'fix: move it');
    const undo = r.commit('a.rs', 'fn a() {}\n', 'fix: drop it');
    const hits = undoneSteps(r.dir, [{ n: 3, sha: step }], [{ sha: other }, { sha: moved }, { sha: undo }]);
    assert.deepEqual(hits.map((h) => [h.fix, h.step]), [[undo, 3]]);
  } finally { r.done(); }
});

test('a fix that edits a line of a step fixes the step: no warning', () => {
  const r = repo();
  try {
    r.commit('a.rs', 'fn a() {}\n', 'base');
    const step = r.commit('a.rs', 'fn a() {}\nlet reach = height_of_reach(arm_span);\n', 'step 3');
    const edit = r.commit('a.rs', 'fn a() {}\nlet reach = height_of_reach(arm_span) * 1.1;\n', 'fix: the reach was short');
    assert.deepEqual(undoneSteps(r.dir, [{ n: 3, sha: step }], [{ sha: edit }]), []);
  } finally { r.done(); }
});
