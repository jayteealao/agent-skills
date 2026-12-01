// The commit that the slug-wide review diffs from. In order:
//
//   1. `base-sha` of the index: HEAD at intake, recorded by a mode that keeps the current branch;
//   2. `base-branch`, when it is not the branch of the work and `<base-branch>...HEAD` has a change;
//   3. the parent of the earliest step commit of every slice that HEAD holds.
//
// A mode that keeps the current branch (rca, investigate, discover, adopt) records the branch
// as its own base, so `git diff <base-branch>...HEAD` is empty there: rung 3 still finds the work.
import { spawnSync } from 'node:child_process';

import { INDEX_NAME, frontmatterOfDoc } from './records.mjs';
import { readSteps } from './steps.mjs';

const git = (cwd, args) => spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
const commit = (cwd, rev) => {
  const r = git(cwd, ['rev-parse', '--verify', '--quiet', `${rev}^{commit}`]);
  return r.status === 0 ? r.stdout.trim() : null;
};
const inHead = (cwd, sha) => git(cwd, ['merge-base', '--is-ancestor', sha, 'HEAD']).status === 0;

/**
 * The diff base of the slug-wide review of a workflow, in the checkout `checkout`.
 * Returns `{ base, range, why }`: `range` is the argument of `git diff` (`<sha> HEAD` or
 * `<base-branch>...HEAD`), or `{ base: null, range: null, why }` when nothing names the work.
 */
export function reviewBase(checkout, dir) {
  const fm = frontmatterOfDoc(dir, INDEX_NAME) ?? {};
  const sha = String(fm['base-sha'] ?? '').trim();
  if (sha) {
    const c = commit(checkout, sha);
    if (c && inHead(checkout, c)) return { base: c, range: `${c} HEAD`, why: 'base-sha of the index' };
  }
  const branch = String(fm.branch ?? '').trim();
  const baseBranch = String(fm['base-branch'] ?? '').trim();
  if (baseBranch && baseBranch !== branch && commit(checkout, baseBranch)) {
    const empty = git(checkout, ['diff', '--quiet', `${baseBranch}...HEAD`]).status === 0;
    if (!empty) return { base: baseBranch, range: `${baseBranch}...HEAD`, why: 'the branch since base-branch' };
  }
  // The step commits that HEAD holds (a squash stands for the commits it holds); the earliest
  // is the one with the fewest ancestors.
  const shas = new Set();
  for (const r of readSteps(dir)) {
    if (r.event === 'done' && r.sha && !r.noChange) shas.add(r.sha);
    if (r.event === 'squash' && r.sha) shas.add(r.sha);
  }
  let first = null;
  for (const s of shas) {
    const c = commit(checkout, s);
    if (!c || !inHead(checkout, c)) continue;
    const n = Number(git(checkout, ['rev-list', '--count', c]).stdout.trim());
    if (Number.isFinite(n) && (!first || n < first.n)) first = { c, n };
  }
  if (first) {
    const parent = commit(checkout, `${first.c}^`);
    if (parent) return { base: parent, range: `${parent} HEAD`, why: `the parent of the earliest step commit ${first.c.slice(0, 8)}${baseBranch === branch && baseBranch ? '; base-branch is the branch itself' : ''}` };
  }
  return { base: null, range: null, why: 'no base-sha, no base-branch with a change, no step commit' };
}
