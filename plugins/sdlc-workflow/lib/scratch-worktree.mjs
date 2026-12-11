// The scratch worktrees of a workflow: detached checkouts of another commit, where a stage runs a
// check on other code (the base commit before a slice, a release tag, a commit to bisect). They
// have one place, `.scratch/worktrees/<slug>/<name>/` in the project, so the stage and the yolo
// run end can find them and remove them.
//
// CAUTION: `git worktree remove --force` deletes through a junction or a symbolic link, into the
// files that the link names. The remove refuses a worktree that holds a link.
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, rmdirSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';

export const SCRATCH_WORKTREES = '.scratch/worktrees';
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const MAX_DIRS = 50_000;

// core.longpaths: a copy can hold build output deeper than the 260 characters of a Windows path,
// and without it the remove fails after git has already let go of the worktree.
function git(cwd, args) {
  const r = spawnSync('git', ['-c', 'core.longpaths=true', '-C', cwd, ...args], { encoding: 'utf8', windowsHide: true, timeout: 600_000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  return { ok: !r.error && r.status === 0, out: (r.stdout ?? '').trim(), err: (r.stderr ?? r.error?.message ?? '').trim() };
}
const slash = (p) => String(p).replace(/\\/g, '/').replace(/\/+$/, '');
/**
 * The real path of `p`: git prints real paths, and a root reached through a symbolic link, a
 * junction or a `subst` drive must still match them. A part of the path that does not exist yet
 * is joined to the real path of the part that does.
 */
function realOf(p) {
  let head = resolve(p);
  const tail = [];
  for (;;) {
    try { return join(realpathSync.native(head), ...tail); } catch { /* not there yet */ }
    const up = dirname(head);
    if (up === head) return resolve(p);
    tail.unshift(basename(head));
    head = up;
  }
}
const fold = (p) => { const s = slash(realOf(p)); return process.platform === 'win32' ? s.toLowerCase() : s; };
const within = (p, dir) => fold(p) === fold(dir) || fold(p).startsWith(`${fold(dir)}/`);

function checkName(kind, v) {
  if (!NAME_RE.test(String(v ?? ''))) throw new Error(`worktree: the ${kind} ${v} must match ${NAME_RE}`);
}

/** The folder of the scratch worktrees of a workflow, or of one of them. */
export function scratchWorktreeDir(root, slug, name = null) {
  checkName('slug', slug);
  if (name !== null) checkName('name', name);
  const dir = join(resolve(root), SCRATCH_WORKTREES, slug);
  return name === null ? dir : join(dir, name);
}

/** The worktrees of the repo: [{ path, head }]. */
export function worktrees(root) {
  const r = git(root, ['worktree', 'list', '--porcelain']);
  if (!r.ok) return [];
  return r.out.split(/\n\n+/).map((block) => {
    const w = {};
    for (const line of block.split('\n')) {
      const [k, ...v] = line.split(' ');
      if (k === 'worktree') w.path = resolve(v.join(' '));
      else if (k === 'HEAD') w.head = v[0];
    }
    return w;
  }).filter((w) => w.path);
}

/**
 * The links under a folder. The scan does not go below a folder with a CACHEDIR.TAG (a build
 * cache, such as a Cargo target folder), but a link right in it still counts. Returns
 * { links, complete }: `complete` is false when the scan stopped.
 */
export function linksUnder(dir) {
  const links = [];
  const stack = [dir];
  let seen = 0;
  while (stack.length) {
    if (seen++ >= MAX_DIRS) return { links, complete: false };
    const d = stack.pop();
    let entries = [];
    try { entries = readdirSync(d, { withFileTypes: true }); } catch { continue; }
    const cache = d !== dir && entries.some((e) => e.name === 'CACHEDIR.TAG');
    for (const e of entries) {
      if (e.name === '.git') continue;
      const p = join(d, e.name);
      let st;
      try { st = lstatSync(p); } catch { continue; }
      if (st.isSymbolicLink()) links.push(slash(relative(dir, p)));
      else if (st.isDirectory() && !cache) stack.push(p);
    }
  }
  return { links, complete: true };
}

/** Keep the scratch folder out of git: add `.scratch/` to .git/info/exclude when git does not ignore it. */
function ignoreScratch(root) {
  if (git(root, ['check-ignore', '-q', `${SCRATCH_WORKTREES}/x`]).ok) return;
  const gitDir = git(root, ['rev-parse', '--git-common-dir']);
  if (!gitDir.ok) return;
  const exclude = resolve(root, gitDir.out, 'info', 'exclude');
  mkdirSync(dirname(exclude), { recursive: true });
  appendFileSync(exclude, '\n.scratch/\n');
}

/** Delete a folder and all it holds; long paths and a file that is briefly busy are retried. */
function deleteTree(dir) {
  try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* checked below */ }
  return !existsSync(dir);
}

/**
 * Why the folder `dir` must not be deleted as the leftover of a scratch worktree, or null when it
 * may. A leftover is what a remove that failed half way leaves: git no longer lists it, and its
 * files are build output of a commit. It may be deleted only when it is a real folder inside
 * .scratch/worktrees/ of the project (not reached through a link), git lists no worktree there,
 * it is not a repository of its own (a .git folder, or a .git file whose git folder still
 * exists), and it holds no link.
 */
function leftoverProblem(root, dir) {
  const top = join(resolve(root), SCRATCH_WORKTREES);
  let st;
  try { st = lstatSync(dir); } catch { return 'it cannot be read'; }
  if (st.isSymbolicLink() || !st.isDirectory()) return 'it is not a plain folder';
  if (!within(dir, top) || fold(dir) === fold(top) || slash(relative(top, dir)).startsWith('..')) return `it is not inside ${SCRATCH_WORKTREES}`;
  if (worktrees(root).some((w) => within(w.path, dir))) return 'git lists a worktree there';
  const dotGit = join(dir, '.git');
  let g = null;
  try { g = lstatSync(dotGit); } catch { /* no .git: plain files */ }
  if (g) {
    if (!g.isFile()) return 'it holds a repository of its own (.git)';
    let text = '';
    try { text = readFileSync(dotGit, 'utf8'); } catch { return 'its .git file cannot be read'; }
    const m = /^gitdir:\s*(.+?)\s*$/m.exec(text);
    if (!m) return 'its .git file names no git folder';
    if (existsSync(resolve(dir, m[1]))) return `its .git file names the git folder ${m[1]}, which still exists`;
  }
  const scan = linksUnder(dir);
  if (scan.links.length) return `it holds links: ${scan.links.slice(0, 3).join(', ')}`;
  if (!scan.complete) return 'the link scan did not finish';
  return null;
}

/**
 * Make the scratch worktree `name` of a workflow at `commit`, detached. One that is already there
 * at the same commit is kept. The leftover folder of a remove that failed half way is deleted
 * first (see leftoverProblem). Returns { ok, path, commit, reused } or { ok: false, error }.
 */
export function addScratchWorktree(root, slug, name, commit) {
  const dir = scratchWorktreeDir(root, slug, name);
  const sha = git(root, ['rev-parse', '--verify', '--quiet', `${commit}^{commit}`]);
  if (!sha.ok || !sha.out) return { ok: false, error: `worktree: no commit ${commit}` };
  const have = worktrees(root).find((w) => fold(w.path) === fold(dir));
  if (have) {
    if (have.head === sha.out) return { ok: true, path: dir, commit: sha.out, reused: true };
    return { ok: false, path: dir, error: `worktree: ${dir} is at ${String(have.head).slice(0, 12)}, not ${sha.out.slice(0, 12)}. Remove it first.` };
  }
  if (existsSync(dir)) {
    const why = leftoverProblem(root, dir);
    if (why) return { ok: false, path: dir, error: `worktree: ${dir} exists but is not a worktree, and it is kept: ${why}. Look at it, then delete it.` };
    if (!deleteTree(dir)) return { ok: false, path: dir, error: `worktree: ${dir} is the leftover of an earlier copy, and it could not be deleted. Close what holds its files, then delete it.` };
  }
  ignoreScratch(root);
  const r = git(root, ['worktree', 'add', '--detach', dir, sha.out]);
  if (!r.ok) return { ok: false, path: dir, error: `worktree: git worktree add failed: ${r.err.split('\n')[0]}` };
  return { ok: true, path: dir, commit: sha.out, reused: false };
}

/** Delete the empty folders from `dir` up to, not including, `stop`. */
function pruneEmpty(dir, stop) {
  let d = dir;
  while (within(d, stop) && fold(d) !== fold(stop)) {
    try { if (readdirSync(d).length) return; rmdirSync(d); } catch { return; }
    d = dirname(d);
  }
}

/**
 * Remove the scratch worktrees of a workflow, or one of them. A worktree that holds a link, or
 * whose link scan did not finish, is kept and reported. Returns { removed, refused, failed }.
 */
/**
 * The side branches of a workflow that hold commits that HEAD does not have: the fix branch of a
 * verify that ran beside the next slice (`verify/<slug>/<slice>`), and the branch of a slice that
 * was built in a scratch copy (`side/<slug>/<slice>`), and the branch of a fixer of a fan-out
 * (`fix/<slug>/<slice>/<group>`; its slice is `<slice>/<group>`). A run that stopped can leave one. The
 * next run takes its commits in before any other work, so no fix and no step is left behind.
 * Returns [{ branch, kind, slice, ahead }].
 */
export function leftoverBranches(root, slug) {
  const out = [];
  for (const kind of ['verify', 'side', 'fix']) {
    const refs = git(root, ['for-each-ref', '--format=%(refname:short)', `refs/heads/${kind}/${slug}/`]);
    if (!refs.ok) continue;
    for (const branch of refs.out.split(/\r?\n/).filter(Boolean)) {
      const n = git(root, ['rev-list', '--count', `HEAD..${branch}`]);
      const ahead = n.ok ? Number(n.out) : 0;
      if (ahead > 0) out.push({ branch, kind, slice: branch.slice(`${kind}/${slug}/`.length), ahead });
    }
  }
  return out;
}

export function removeScratchWorktrees(root, slug, name = null) {
  const scope = scratchWorktreeDir(root, slug, name);
  const out = { removed: [], refused: [], failed: [] };
  for (const w of worktrees(root)) {
    if (!within(w.path, scope)) continue;
    const scan = linksUnder(w.path);
    if (scan.links.length || !scan.complete) {
      out.refused.push({ path: w.path, reason: scan.links.length ? `it holds links: ${scan.links.slice(0, 3).join(', ')}` : 'the link scan did not finish' });
      continue;
    }
    // A copy with a change that is not committed holds work that is nowhere else: it is kept and reported.
    const dirty = git(w.path, ['status', '--porcelain', '--untracked-files=no']);
    const changed = dirty.ok ? dirty.out.split(/\r?\n/).filter(Boolean).map((l) => l.slice(3)) : null;
    if (changed === null || changed.length) {
      out.refused.push({ path: w.path, reason: changed === null ? 'git could not read its state' : `it holds ${changed.length} change${changed.length === 1 ? '' : 's'} that are not committed: ${changed.slice(0, 3).join(', ')}` });
      continue;
    }
    const r = git(root, ['worktree', 'remove', '--force', w.path]);
    if (r.ok) { out.removed.push(w.path); continue; }
    const reason = r.err.split('\n')[0] || 'git worktree remove failed';
    // git can fail half way (a path too long, a file that is busy) after the checks above passed:
    // the rest of the folder is deleted here, so no leftover blocks the next add. A locked
    // worktree stays locked. The links are scanned again, as the delete must never follow one.
    const again = existsSync(w.path) ? linksUnder(w.path) : { links: [], complete: true };
    if (!/locked/i.test(r.err) && !again.links.length && again.complete && deleteTree(w.path)) out.removed.push(w.path);
    else out.failed.push({ path: w.path, reason });
  }
  git(root, ['worktree', 'prune']);
  // The leftover folders of an earlier remove that failed half way: git lists them no more.
  let names = [];
  if (name !== null) names = existsSync(scope) ? [scope] : [];
  else {
    try { names = readdirSync(scope, { withFileTypes: true }).filter((e) => e.isDirectory() || e.isSymbolicLink()).map((e) => join(scope, e.name)); } catch { names = []; }
  }
  const listed = worktrees(root);
  for (const dir of names) {
    if (listed.some((w) => within(w.path, dir))) continue;
    const why = leftoverProblem(root, dir);
    if (why) out.refused.push({ path: dir, reason: `it is not a worktree, and ${why}` });
    else if (deleteTree(dir)) out.removed.push(dir);
    else out.failed.push({ path: dir, reason: 'the leftover folder could not be deleted' });
  }
  pruneEmpty(scope, join(resolve(root), '.scratch'));
  return out;
}
