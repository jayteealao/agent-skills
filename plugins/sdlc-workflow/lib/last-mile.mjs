// The last mile of ship, and the base check of every driver, in code.
//
//   baseCheck     fetch the base, compare `<base>...origin/<base>`: even, behind (fast-forwarded),
//                 ahead, or diverged (stop). Every driver runs it before it cuts a branch.
//   shipFacts     the merge rules of the repo: the methods it allows, the rulesets and the classic
//                 protection of the base, the merge queue, and the method that ship uses.
//   readyGaps     the gaps that a script can see before ship: no plan, a plan method the repo does
//                 not allow, a stacked plan with no gh-stack, no gh login, and a branch of a
//                 linked project that adds record files.
//   finishShip    after the merge: fast-forward the local base, switch to it, delete the branch.
//   localFinish   a repo with no remote: merge the branch into the local base, delete the branch.
//
// Every git and gh call goes through `run(cmd, args, opts)`, so a test passes a fake.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { safeParseFrontmatter } from './frontmatter.mjs';
import { linkedProject } from './records-root.mjs';
import { personFix } from './fix.mjs';

export const MERGE_METHODS = Object.freeze(['merge', 'rebase', 'squash']);
export const SHIP_PLAN = join('.ai', 'ship-plan.md');

export function defaultRun(cmd, args, { cwd, input } = {}) {
  // SDLC_GH_BIN replaces gh; a .mjs file runs under this Node (a test's fake).
  const bin = cmd === 'gh' ? process.env.SDLC_GH_BIN || 'gh' : cmd;
  const script = /\.m?js$/.test(bin);
  const r = spawnSync(script ? process.execPath : bin, script ? [bin, ...args] : args, { cwd, input, encoding: 'utf8', windowsHide: true, timeout: 60_000, maxBuffer: 32 * 1024 * 1024 });
  return { status: r.error ? 127 : r.status ?? 1, stdout: (r.stdout ?? '').trim(), stderr: (r.stderr ?? r.error?.message ?? '').trim() };
}

const ok = (r) => r.status === 0;
const git = (run, cwd, args) => run('git', args, { cwd });

/** The frontmatter of `.ai/ship-plan.md`, or null when there is no plan. */
export function readShipPlan(root) {
  const file = join(root, SHIP_PLAN);
  if (!existsSync(file)) return null;
  const r = safeParseFrontmatter(readFileSync(file, 'utf8'), { filePath: file });
  return r?.data ?? r?.frontmatter ?? {};
}

/** The merge method that the plan names (Block J, `governance.merge.method`), or null. */
export const planMethodOf = (plan) => {
  const m = plan?.governance?.merge?.method ?? plan?.merge?.method ?? null;
  return MERGE_METHODS.includes(m) ? m : null;
};

/** The PR shapes of a list (campaign.md, "Ship"). */
export const PR_SHAPES = Object.freeze(['landed', 'single', 'stacked']);
/** The PR shape that the plan names, else `single`. A list without one in the plan keeps its own (scripts/campaign.mjs `shapeOf`). */
export const prShapeOf = (plan) => (PR_SHAPES.includes(plan?.['pr-shape']) ? plan['pr-shape'] : 'single');

// ---------------------------------------------------------------- base check

/**
 * Compare the local base with the remote one, after a fetch. A base that is only behind is
 * fast-forwarded (`git merge --ff-only` when it is checked out, else `git fetch . origin/b:b`).
 * `stop` is true when the base has diverged: a driver must not cut a branch from it.
 */
export function baseCheck(root, base, { remote = 'origin', run = defaultRun, fastForward = true } = {}) {
  const remotes = git(run, root, ['remote']);
  if (!ok(remotes) || !remotes.stdout.split(/\r?\n/).includes(remote)) return { base, state: 'no-remote', stop: false };
  const fetch = git(run, root, ['fetch', '--quiet', remote, base]);
  if (!ok(fetch)) return { base, state: 'offline', stop: false, reason: fetch.stderr };
  const local = git(run, root, ['rev-parse', '--verify', '--quiet', `refs/heads/${base}`]);
  if (!ok(local)) return { base, state: 'no-local', stop: false };
  const counts = git(run, root, ['rev-list', '--left-right', '--count', `${base}...${remote}/${base}`]);
  if (!ok(counts)) return { base, state: 'no-remote-base', stop: false, reason: counts.stderr };
  const [ahead, behind] = counts.stdout.split(/\s+/).map(Number);
  if (ahead && behind) {
    return { base, state: 'diverged', ahead, behind, stop: true, reason: `${base} has ${ahead} commit(s) that ${remote}/${base} lacks, and lacks ${behind} of its commits. Reconcile it by hand before a branch is cut from it.`, fix: personFix(`${base} and ${remote}/${base} have diverged: the person reconciles ${base} by hand (look at the commits on both sides first), then the command runs again.`) };
  }
  if (ahead) return { base, state: 'ahead', ahead, behind: 0, stop: false, reason: `${base} has ${ahead} commit(s) that are not pushed; a branch cut from it carries them.` };
  if (!behind) return { base, state: 'even', ahead: 0, behind: 0, stop: false };
  if (!fastForward) return { base, state: 'behind', ahead: 0, behind, stop: false, fastForwarded: false };
  const current = git(run, root, ['branch', '--show-current']).stdout;
  const ff = current === base
    ? git(run, root, ['merge', '--ff-only', '--quiet', `${remote}/${base}`])
    : git(run, root, ['fetch', '--quiet', '.', `${remote}/${base}:${base}`]);
  if (!ok(ff)) return { base, state: 'behind', ahead: 0, behind, stop: true, fastForwarded: false, reason: `the fast-forward of ${base} failed: ${ff.stderr}`, fix: personFix(`git cannot fast-forward ${base} to ${remote}/${base}: the person reads what git says and settles it in the checkout without a force, then the command runs again.`) };
  return { base, state: 'behind', ahead: 0, behind, stop: false, fastForwarded: true };
}

/** True when the folder is a git repo without the remote `remote`: it ships on its local base (`localFinish`). */
export function isLocalRepo(root, { remote = 'origin', run = defaultRun } = {}) {
  const r = git(run, root, ['remote']);
  return ok(r) && !r.stdout.split(/\r?\n/).includes(remote);
}

// ---------------------------------------------------------------- ship facts

const json = (r) => { try { return ok(r) && r.stdout ? JSON.parse(r.stdout) : null; } catch { return null; } };

/**
 * The merge rules of the repo for `base`. `method` is the plan's method when the repo allows it,
 * else the first allowed of merge, rebase, squash: a merge commit keeps the commit of each step
 * on the base. A linear-history rule rules out a merge commit, so the order then starts at rebase.
 * `direct` is false when a rule needs a review
 * or a merge queue, so ship prints the one command instead of merging.
 */
export function shipFacts(root, base, { run = defaultRun, plan = readShipPlan(root) } = {}) {
  const repo = json(run('gh', ['repo', 'view', '--json', 'nameWithOwner,defaultBranchRef,mergeCommitAllowed,squashMergeAllowed,rebaseMergeAllowed,deleteBranchOnMerge'], { cwd: root }));
  if (!repo) return { ok: false, reason: 'gh repo view failed: gh is missing, not logged in, or the repo has no GitHub remote', fix: personFix('gh cannot read the repo: the person installs gh or signs in (gh auth login), or adds the GitHub remote, then the command runs again.') };
  const branch = base || repo.defaultBranchRef?.name || 'main';
  let allowed = MERGE_METHODS.filter((m) => repo[`${m === 'merge' ? 'mergeCommit' : `${m}Merge`}Allowed`]);
  const rules = json(run('gh', ['api', `repos/${repo.nameWithOwner}/rules/branches/${branch}`], { cwd: root })) ?? [];
  const facts = { requiredReviews: 0, requiredChecks: [], mergeQueue: false, linear: false, rulesets: rules.length };
  for (const r of Array.isArray(rules) ? rules : []) {
    if (r.type === 'pull_request') {
      facts.requiredReviews = Math.max(facts.requiredReviews, Number(r.parameters?.required_approving_review_count ?? 0));
      const only = r.parameters?.allowed_merge_methods;
      if (Array.isArray(only) && only.length) allowed = allowed.filter((m) => only.includes(m));
    }
    if (r.type === 'required_status_checks') facts.requiredChecks.push(...(r.parameters?.required_status_checks ?? []).map((c) => c.context));
    if (r.type === 'merge_queue') facts.mergeQueue = true;
    if (r.type === 'required_linear_history') facts.linear = true;
  }
  const classic = json(run('gh', ['api', `repos/${repo.nameWithOwner}/branches/${branch}/protection`], { cwd: root }));
  if (classic) {
    facts.requiredReviews = Math.max(facts.requiredReviews, Number(classic.required_pull_request_reviews?.required_approving_review_count ?? 0));
    facts.requiredChecks.push(...(classic.required_status_checks?.contexts ?? []));
    if (classic.required_linear_history?.enabled) facts.linear = true;
  }
  if (facts.linear) allowed = allowed.filter((m) => m !== 'merge');
  facts.requiredChecks = [...new Set(facts.requiredChecks)];
  const wanted = planMethodOf(plan);
  const method = wanted && allowed.includes(wanted) ? wanted : allowed[0] ?? null;
  return {
    ok: true, repo: repo.nameWithOwner, base: branch, allowed, method, planMethod: wanted,
    planMethodAllowed: wanted ? allowed.includes(wanted) : null,
    deleteBranchOnMerge: Boolean(repo.deleteBranchOnMerge), ...facts,
    direct: !facts.mergeQueue && facts.requiredReviews === 0,
  };
}

/**
 * The one command that merges a PR under these facts, by `method` when given (it must be an
 * allowed one), else by the method of the facts. It never deletes the branch: `finishShip` does
 * that after the merge, unless the person keeps the branch.
 */
export function mergeCommand(facts, pr, { method = null } = {}) {
  const m = method ?? facts?.method ?? null;
  if (!m || (method && !facts?.allowed?.includes(method))) return null;
  return facts.mergeQueue ? `gh pr merge ${pr} --auto --${m}` : `gh pr merge ${pr} --${m}`;
}

// ---------------------------------------------------------------- readiness gaps

/** The gaps that a script can see, each `{ code, task }`. An empty list is ready. */
/** The files under `.ai/workflows/` that the branch adds against its base, `origin/<base>` first. */
function addedRecordFiles(root, base, run) {
  for (const b of [`origin/${base}`, base]) {
    const r = git(run, root, ['diff', '--name-only', '--diff-filter=A', `${b}...HEAD`, '--', '.ai/workflows']);
    if (ok(r)) return String(r.stdout ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  }
  return [];
}

// `allowNoPlan` leaves out the no-plan gap: at ship, the missing-plan gate of the PR phase owns a
// missing plan, and only that gate offers the answer that the release is external.
// A repo with no remote has no GitHub gaps: it ships on its local base (`localFinish`).
export function readyGaps(root, { run = defaultRun, base = null, allowNoPlan = false } = {}) {
  const plan = readShipPlan(root);
  const gaps = [];
  if (!plan && !allowNoPlan) gaps.push({ code: 'no-plan', task: 'Write the ship plan: /wf project ship-plan init' });
  const local = isLocalRepo(root, { run });
  if (!local && !ok(run('gh', ['auth', 'status'], { cwd: root }))) gaps.push({ code: 'no-gh-login', task: 'Log in to GitHub: gh auth login' });
  else if (!local) {
    const facts = shipFacts(root, base, { run, plan });
    if (!facts.ok) gaps.push({ code: 'no-repo', task: `Give the repo a GitHub remote (${facts.reason})` });
    else {
      if (!facts.allowed.length) gaps.push({ code: 'no-merge-method', task: 'The repo allows no merge method for the base branch: change its settings' });
      if (facts.planMethod && !facts.planMethodAllowed) gaps.push({ code: 'plan-method-forbidden', task: `The ship plan merges by ${facts.planMethod}, which the repo does not allow (${facts.allowed.join(', ') || 'none'}): run /wf project ship-plan edit` });
    }
  }
  if (!local && plan && prShapeOf(plan) === 'stacked' && !ok(run('gh', ['stack', '--help'], { cwd: root }))) {
    gaps.push({ code: 'no-gh-stack', task: 'The ship plan asks for stacked PRs: gh extension install github/gh-stack' });
  }
  // A linked project keeps its records in the records repo: a PR that adds record files would
  // publish them in the product repo.
  const records = base && linkedProject(root) ? addedRecordFiles(root, base, run) : [];
  if (records.length) {
    gaps.push({ code: 'records-in-diff', task: `The branch adds ${records.length} record file(s) under .ai/workflows/ (${records.slice(0, 3).join(', ')}${records.length > 3 ? ', ...' : ''}). Remove them from the branch: git rm -r --cached -- .ai/workflows, then commit` });
  }
  return gaps;
}

// ---------------------------------------------------------------- finish

/**
 * After the PR merged: fetch, switch to the base, fast-forward it, delete the local branch, and
 * delete the remote branch when GitHub did not. A branch whose PR is not merged is kept, and so
 * is the branch when `keepBranch` is set.
 *
 * Before it switches or deletes anything, it checks that the merge holds the branch:
 * - with a PR, the PR is the one of `branch`, and the local branch has no commit that the PR
 *   head (or, when gh gives no head, the pushed branch) or the remote base lacks;
 * - with no PR, the branch is merged into `<remote>/<base>`.
 * A refused local delete keeps the remote branch too.
 */
export function finishShip(root, { branch, base, pr = null, remote = 'origin', run = defaultRun, deleteRemote = true, keepBranch = false } = {}) {
  if (!branch || !base || branch === base) return { ok: false, reason: 'finish needs a branch other than the base', fix: personFix('The checkout is on the base branch: finish runs for the branch of a merged PR. The person names the branch, or ships from it first.') };
  const state = pr ? json(run('gh', ['pr', 'view', String(pr), '--json', 'state,headRefName,headRefOid'], { cwd: root })) : null;
  if (pr && state?.state !== 'MERGED') return { ok: false, reason: `PR ${pr} is ${state?.state ?? 'not readable'}, not merged`, fix: personFix(`PR ${pr} is not merged: the person merges it on GitHub (or checks that gh is signed in when it is not readable), then finish runs again.`) };
  if (pr && state.headRefName && state.headRefName !== branch) return { ok: false, reason: `PR ${pr} is for ${state.headRefName}, not ${branch}`, fix: personFix(`PR ${pr} is the PR of ${state.headRefName}: the person names the PR of ${branch}, then finish runs again.`) };
  const steps = [];
  const fetch = git(run, root, ['fetch', '--quiet', '--prune', remote]);
  steps.push(['fetch', ok(fetch)]);
  const sha = (ref) => { const r = git(run, root, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]); return ok(r) && r.stdout ? r.stdout.trim() : null; };
  const within = (a, b) => ok(git(run, root, ['merge-base', '--is-ancestor', a, b]));
  const tip = sha(`refs/heads/${branch}`);
  const remoteBase = `${remote}/${base}`;
  if (pr) {
    // A commit made here after the last push is in no PR head: deleting the branch would lose it.
    const head = state.headRefOid || sha(`refs/remotes/${remote}/${branch}`);
    if (tip && !within(tip, remoteBase) && !(head && (tip === head || within(tip, head)))) {
      return { ok: false, steps, reason: `${branch} holds commits that PR ${pr} did not merge (local ${tip.slice(0, 8)}, PR head ${head ? head.slice(0, 8) : 'unknown'}). Push them and merge them, or move them to another branch first`, fix: personFix(`${branch} has commits that no merge holds: the person pushes and merges them, or moves them to another branch, then finish runs again. Nothing was deleted.`) };
    }
  } else {
    const ref = tip ?? sha(`refs/remotes/${remote}/${branch}`);
    if (!ref || !within(ref, remoteBase)) return { ok: false, steps, reason: `${branch} is not merged into ${remoteBase}, and no PR number proves a merge`, fix: personFix(`${branch} is not merged into ${remoteBase}: the person merges it, or gives the number of the PR that merged it, then finish runs again.`) };
  }
  const sw = git(run, root, ['switch', base]);
  if (!ok(sw)) return { ok: false, steps, reason: `git switch ${base} failed: ${sw.stderr}`, fix: personFix(`The checkout cannot move to ${base}: the person reads what git says and settles it without a stash or a force, then finish runs again.`) };
  const ff = git(run, root, ['merge', '--ff-only', '--quiet', `${remote}/${base}`]);
  if (!ok(ff)) return { ok: false, steps, reason: `${base} does not fast-forward to ${remote}/${base}: ${ff.stderr}. Reconcile it by hand.`, fix: personFix(`${base} does not fast-forward to ${remote}/${base}: the person reconciles it by hand, then finish runs again.`) };
  steps.push(['fast-forward', true]);
  if (keepBranch) return { ok: true, steps, base, branch, kept: true };
  // A squash or rebase merge leaves the branch unmerged in git's eyes: the merged PR is the proof.
  const del = tip ? git(run, root, ['branch', pr ? '-D' : '-d', branch]) : null;
  steps.push(['delete-local', Boolean(del && ok(del))]);
  if (del && !ok(del)) return { ok: false, steps, reason: `git branch -d ${branch} refused: ${del.stderr}. The branch stays here and on ${remote}`, fix: personFix(`git kept ${branch}: the person checks why git refused the delete before deleting it by hand.`) };
  if (deleteRemote) {
    const still = git(run, root, ['ls-remote', '--exit-code', '--heads', remote, branch]);
    if (ok(still)) steps.push(['delete-remote', ok(git(run, root, ['push', remote, '--delete', branch]))]);
  }
  return { ok: true, steps, base, branch };
}

/**
 * The finish of a repo with no remote: merge `branch` into the local `base` by `method` (`merge`
 * makes a merge commit with --no-ff), stay on the base, and delete the branch with `-d` unless
 * `keepBranch`. The tree must be clean. A conflict or a refused commit aborts the merge and goes
 * back to the branch, so nothing changes. A branch that the base already holds merges nothing, and
 * a workflow on the base itself (`branch-strategy` none or shared) only records the ship.
 * Returns `{ ok, steps, base, branch, mergeSha }`.
 */
export function localFinish(root, { branch, base, method = 'merge', run = defaultRun, keepBranch = false } = {}) {
  const sha = (ref) => { const r = git(run, root, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]); return ok(r) && r.stdout ? r.stdout.trim() : null; };
  if (!base || !sha(`refs/heads/${base}`)) return { ok: false, reason: `the base branch ${base ?? '(none)'} does not exist here`, fix: personFix('The workflow names no local base branch: the person sets base-branch in its index, then the command runs again.') };
  if (!MERGE_METHODS.includes(method)) return { ok: false, reason: `${method} is not a merge method (${MERGE_METHODS.join(', ')})`, fix: personFix('Run the merge again with --method merge, rebase or squash.') };
  const steps = [];
  if (!branch || branch === base) return { ok: true, steps, base, branch: base, mergeSha: sha(`refs/heads/${base}`), onBase: true };
  if (!sha(`refs/heads/${branch}`)) return { ok: false, steps, reason: `${branch} does not exist here, so no merge into ${base} can be proven`, fix: personFix(`The branch ${branch} is gone: the person checks that ${base} holds its work, then the command runs again from the base.`) };
  const dirty = git(run, root, ['status', '--porcelain', '--untracked-files=no']);
  if (!ok(dirty) || dirty.stdout) return { ok: false, steps, reason: `the tree has uncommitted changes (${dirty.stdout.split(/\r?\n/).slice(0, 3).join(', ')})`, fix: personFix('The checkout has uncommitted changes: the person commits them or sets them aside, then the command runs again. Nothing was merged.') };
  const from = git(run, root, ['branch', '--show-current']).stdout || null;
  const back = () => { if (from && from !== base) git(run, root, ['switch', from]); };
  const within = (a, b) => ok(git(run, root, ['merge-base', '--is-ancestor', a, b]));
  if (method === 'rebase' && !within(base, branch)) {
    const rb = git(run, root, ['rebase', base, branch]);
    if (!ok(rb)) {
      git(run, root, ['rebase', '--abort']);
      back();
      return { ok: false, steps, conflict: true, reason: `${branch} does not rebase onto ${base}: ${rb.stderr || rb.stdout}`, fix: personFix(`${branch} conflicts with ${base}: the person settles the conflict on the branch, then the command runs again. Nothing was merged.`) };
    }
    steps.push(['rebase', true]);
  }
  const sw = git(run, root, ['switch', base]);
  if (!ok(sw)) { back(); return { ok: false, steps, reason: `git switch ${base} failed: ${sw.stderr}`, fix: personFix(`The checkout cannot move to ${base}: the person reads what git says and settles it without a stash or a force, then the command runs again.`) }; }
  if (!within(branch, base)) {
    const mg = method === 'merge' ? git(run, root, ['merge', '--no-ff', '-m', `Merge branch '${branch}'`, branch])
      : git(run, root, ['merge', method === 'rebase' ? '--ff-only' : '--squash', branch]);
    const cm = ok(mg) && method === 'squash' ? git(run, root, ['commit', '-m', `Squash branch '${branch}'`]) : mg;
    if (!ok(cm)) {
      // As campaign aborts a merge: unmerged files are a conflict, else a refused commit.
      const unmerged = git(run, root, ['diff', '--name-only', '--diff-filter=U']).stdout.split(/\r?\n/).filter(Boolean);
      git(run, root, method === 'squash' ? ['reset', '--merge'] : ['merge', '--abort']);
      back();
      return { ok: false, steps, conflict: unmerged.length > 0, unmerged, reason: unmerged.length ? `${branch} conflicts with ${base} in ${unmerged.slice(0, 3).join(', ')}` : `the merge of ${branch} failed: ${cm.stderr || cm.stdout}`, fix: personFix(`The merge of ${branch} into ${base} stopped and was aborted: the person settles it on the branch (a conflict, or a commit hook that refused), then the command runs again.`) };
    }
  }
  steps.push(['merge', true]);
  const mergeSha = sha('HEAD');
  if (keepBranch) return { ok: true, steps, base, branch, mergeSha, kept: true };
  // A squash leaves the branch unmerged in git's eyes: the squash commit just made is the proof.
  const del = git(run, root, ['branch', method === 'squash' ? '-D' : '-d', branch]);
  steps.push(['delete-local', ok(del)]);
  return { ok: true, steps, base, branch, mergeSha, ...(ok(del) ? {} : { kept: true, reason: `git kept ${branch}: ${del.stderr}` }) };
}
