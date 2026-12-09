// Closing a workflow: find the open workflows whose branch is merged, and close one.
//
// The next /wf call after a merge asks the person whether to close each such workflow; the
// dispatch prints a `close-ask:` line per workflow. A workflow is merged when its PR is merged on
// GitHub (a squash merge leaves no trace in git), or, with no PR, when its branch tip is in the
// base and its implement stage is complete. The answer of a PR check is cached on this machine for
// a while, so the call stays fast. The dispatch reads only that cache (`offline`), and a
// background check refreshes a stale answer for the next call. A person who says no is not asked again.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { keepRounds } from './design-versions.mjs';
import { personFix } from './fix.mjs';
import { listPackets } from './packet-scope.mjs';
import { sdlcHomeDir } from './home.mjs';
import { defaultRun } from './last-mile.mjs';
import { INDEX_NAME, frontmatterOfDoc, setFields, writeDoc } from './records.mjs';
import { workflowDir } from './records-root.mjs';
import { TERMINAL_WORKFLOW_STATUSES } from './workflow-index.mjs';

const CHECK_TTL_MS = 15 * 60_000;
const nowIso = (d = new Date()) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');
const cachePath = () => join(sdlcHomeDir(), 'merge-checks.json');

function readCache() {
  try { return JSON.parse(readFileSync(cachePath(), 'utf8')); } catch { return {}; }
}
function writeCache(cache) {
  try {
    mkdirSync(dirname(cachePath()), { recursive: true });
    writeFileSync(cachePath(), `${JSON.stringify(cache, null, 2)}\n`);
  } catch { /* a cache that cannot be written only costs a check */ }
}

const isOpen = (fm) => {
  const s = String(fm?.status ?? '');
  return !TERMINAL_WORKFLOW_STATUSES.has(s);
};

/** Why the branch of one workflow counts as merged, or null. */
export function mergedReason(root, fm, { run = defaultRun, cache = {}, key = null, now = Date.now(), offline = false, stale = null } = {}) {
  const branch = String(fm?.branch ?? '').trim();
  const base = String(fm?.['base-branch'] ?? '').trim();
  if (!branch || !base || branch === base || fm['close-declined-at']) return null;
  const pr = fm['pr-number'];
  if (pr) {
    const hit = key ? cache[key] : null;
    if (hit && hit.pr === pr && (hit.state === 'MERGED' || now - Date.parse(hit.at) < CHECK_TTL_MS)) return hit.state === 'MERGED' ? `PR ${pr} is merged` : null;
    // Offline, a stale answer waits for the background check: no network call here.
    if (offline) { stale?.push(key); return null; }
    const r = run('gh', ['pr', 'view', String(pr), '--json', 'state'], { cwd: root });
    let state = null;
    try { state = r.status === 0 ? JSON.parse(r.stdout).state : null; } catch { state = null; }
    // A failed check (gh missing, logged out, offline) is cached too, so the next calls in the
    // time to live start no new check.
    if (key) cache[key] = { pr, state, at: new Date(now).toISOString() };
    return state === 'MERGED' ? `PR ${pr} is merged` : null;
  }
  if (fm.progress?.implement !== 'complete') return null;
  const ref = run('git', ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${base}`], { cwd: root }).status === 0 ? `origin/${base}` : base;
  if (run('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], { cwd: root }).status !== 0) return null;
  return run('git', ['merge-base', '--is-ancestor', branch, ref], { cwd: root }).status === 0 ? `${branch} is in ${ref}` : null;
}

/**
 * The open workflows whose branch is merged: `[{ slug, reason }]`. With `offline`, a PR whose
 * cached answer is stale is not checked; `stale` collects its key, and the caller starts the
 * background check (`wf.mjs close-check`).
 */
export function closeCandidates(root, workflows, { run = defaultRun, now = Date.now(), offline = false, stale = null } = {}) {
  const cache = readCache();
  const before = JSON.stringify(cache);
  const out = [];
  for (const w of workflows) {
    const fm = w.frontmatter ?? {};
    if (w.classification === 'invalid' || !isOpen(fm)) continue;
    const slug = w.directorySlug ?? w.slug;
    const reason = mergedReason(root, fm, { run, cache, key: `${root}::${slug}`, now, offline, stale });
    // A list with open packets is not offered: its close would be refused.
    if (reason && !listPackets(w.workflowDir ?? workflowDir(root, slug)).some((p) => !['done', 'dropped'].includes(p.state))) out.push({ slug, reason });
  }
  if (JSON.stringify(cache) !== before) writeCache(cache);
  return out;
}

/**
 * Close a workflow: the close record `99-close.md` and the index fields. With `decline`, only
 * record that the person said no, so the question does not come back.
 */
export function closeWorkflow(root, slug, { reason = 'merged', note = null, decline = false, now = new Date() } = {}) {
  const dir = workflowDir(root, slug);
  const fm = frontmatterOfDoc(dir, INDEX_NAME);
  if (!fm) return { ok: false, reason: `no workflow ${slug}` };
  if (decline) {
    setFields(dir, INDEX_NAME, { 'close-declined-at': nowIso(now) });
    return { ok: true, declined: true };
  }
  if (!isOpen(fm)) {
    // A close by hand (cancel, defer, supersede) writes its own record and index fields, then
    // runs this op: the draft rounds go to the history here, as on the close of a merge.
    const rounds = keepRounds(root, slug);
    return { ok: true, closed: false, reason: `${slug} is already ${fm.status}`, ...(rounds ? { rounds } : {}) };
  }
  // A list closes after its packets: `campaign close` closes one packet, not the list.
  const openPackets = listPackets(dir).filter((p) => !['done', 'dropped'].includes(p.state)).map((p) => p.key);
  if (openPackets.length) {
    return {
      ok: false, reason: `${slug} is a list with ${openPackets.length} open packet(s): ${openPackets.slice(0, 5).join(', ')}${openPackets.length > 5 ? ', …' : ''}`,
      openPackets,
      fix: personFix(`The list ${slug} still has open packets: the person finishes each (/wf campaign ${slug}) or drops it (campaign close <packet-key> dropped), then closes the list.`),
    };
  }
  const progress = fm.progress && typeof fm.progress === 'object' ? fm.progress : {};
  const done = Object.entries(progress).filter(([, v]) => v === 'complete' || v === 'skipped').map(([k]) => k);
  const open = Object.entries(progress).filter(([, v]) => v !== 'complete' && v !== 'skipped').map(([k]) => k);
  const at = nowIso(now);
  writeDoc(dir, '99-close.md', {
    frontmatter: {
      schema: 'sdlc/v1', type: 'close-record', slug, 'workflow-type': fm['workflow-type'] ?? 'standard',
      'close-reason': reason, 'superseded-by': fm['pr-url'] || 'n/a', 'last-stage-reached': fm['current-stage'] ?? null,
      'stages-completed': done, 'stages-incomplete': open, 'had-open-branch': false, branch: fm.branch || 'none',
      'had-open-pr': false, 'pr-url': fm['pr-url'] || 'none', 'unmerged-commits': 0, 'closed-at': at,
      'next-command': 'none', 'next-invocation': 'none — workflow closed',
      'recommended-routes': [{ invocation: `/wf status ${slug}`, reason: 'the record of the closed workflow', default: true }],
    },
    body: `## Work Completed\n\n${done.map((s) => `- ${s}`).join('\n') || '- none'}\n\n## Work Not Completed\n\n${open.map((s) => `- ${s}`).join('\n') || '- none'}\n\n## Reason & Context\n\n${note ?? `Closed after the merge: ${reason}.`}\n\n## Revival Instructions\n\nNot applicable — closed permanently.\n`,
  });
  const files = Array.isArray(fm['workflow-files']) ? fm['workflow-files'] : [];
  setFields(dir, INDEX_NAME, {
    status: 'closed', 'close-reason': reason, 'closed-at': at,
    'next-invocation': 'Done', ...(files.includes('99-close.md') ? {} : { 'workflow-files': [...files, '99-close.md'] }),
  });
  // The design draft rounds go to the workflow's history, not away.
  const rounds = keepRounds(root, slug);
  return { ok: true, closed: true, ...(rounds ? { rounds } : {}) };
}

