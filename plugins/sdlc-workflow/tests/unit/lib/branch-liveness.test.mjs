// The liveness of the branch of a workflow (lib/branch-liveness.mjs), on a real repo: live, merged,
// planned, gone and unknown, the same in the blocking and the async form.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { computeBranchState, computeBranchStateAsync, refreshEntriesLiveness } from '../../../lib/branch-liveness.mjs';

function repo() {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-liveness-'));
  const git = (...a) => {
    const r = spawnSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  git('init', '-q', '-b', 'main');
  writeFileSync(path.join(root, 'a.txt'), 'a\n');
  git('add', 'a.txt');
  git('commit', '-q', '-m', 'a');
  git('branch', 'merged-work');
  git('checkout', '-q', '-b', 'open-work');
  writeFileSync(path.join(root, 'b.txt'), 'b\n');
  git('add', 'b.txt');
  git('commit', '-q', '-m', 'b');
  git('checkout', '-q', 'main');
  return { root, done: () => rmSync(root, { recursive: true, force: true }) };
}

test('a branch is live, merged, planned, gone or unknown', async () => {
  const r = repo();
  try {
    const at = (branch, currentStage = 'implement') => ({ repoRoot: r.root, branch, baseBranch: 'main', currentStage, checkPr: false });
    const cases = [
      [at('open-work'), 'live'],
      [at('merged-work'), 'merged'],
      [at('not-yet', 'plan'), 'planned'],
      [at('deleted'), 'gone'],
      [at(''), 'unknown'],
      [{ ...at('open-work'), repoRoot: path.join(r.root, 'no-such-folder') }, 'unknown'],
    ];
    for (const [opts, want] of cases) {
      assert.equal(computeBranchState(opts), want, `${opts.branch || '(none)'}`);
      assert.equal(await computeBranchStateAsync(opts), want, `async ${opts.branch || '(none)'}`);
    }
    const entries = [{ repoRoot: r.root, slugMeta: [{ branch: 'open-work', baseBranch: 'main', currentStage: 'verify' }, { branch: 'gone-work', currentStage: 'review' }] }];
    refreshEntriesLiveness(entries);
    assert.deepEqual(entries[0].slugMeta.map((m) => m.branchState), ['live', 'gone']);
  } finally { r.done(); }
});
