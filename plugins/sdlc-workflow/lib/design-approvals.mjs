// The approval on the canvas. `approvable` says for a workflow whether its screens can be
// approved now and why not, from the same gate as the approval in the chat. `startApproval` takes
// the click of the person, holds it against the files, and records it in the background.
import { Worker } from 'node:worker_threads';
import { approvalKeys, clickToEnd, contractWaits, systemStay } from './design-approve.mjs';
import { changedSince, newestChange } from './design-fingerprint.mjs';
import { DEVICES, readClicks, writeClick } from './design-clicks.mjs';
import { readChecks } from './design-records.mjs';
import { listScreens, readManifest, undrawnScreen } from './design-surface.mjs';
import { isWorkflowSlug, versionName } from './design-versions.mjs';
import { Refusal, agentFix } from './fix.mjs';
import { INDEX_NAME, frontmatterOfDoc, readDoc } from './records.mjs';
import { workflowDir } from './records-root.mjs';

/** A page that changed this short a time ago may still be under the pen of an agent. */
export const SETTLE_MS = 3000;

const some = (keys) => `${keys.slice(0, 3).join(', ')}${keys.length > 3 ? ` and ${keys.length - 3} more` : ''}`;

/**
 * Whether the screens of a workflow can be approved on the canvas: `{ workflow, ready, why, screens,
 * check }`, or null when nothing of the workflow waits for an approval. `why` is a sentence for
 * the person, null when it is ready. `check` is `none`, `old` (a page changed after it) or `fresh`.
 */
export function approvable(root, slug, { checks = readChecks(root) } = {}) {
  if (!isWorkflowSlug(slug)) return null;
  const dir = workflowDir(root, slug);
  const index = frontmatterOfDoc(dir, INDEX_NAME);
  if (!index || index.status === 'closed') return null;
  const screens = Object.entries(readManifest(root).screens).filter(([, s]) => (s.workflows ?? []).includes(slug)).map(([key]) => key);
  if (!screens.length) return null;
  const click = clickToEnd(root, slug);
  const contract = readDoc(dir, '02c-craft.md');
  const fm = contract?.frontmatter ?? null;
  const no = (why) => ({ workflow: slug, ready: false, why, screens, check });
  const check = !checks?.at ? 'none' : newestChange(root, screens) > Date.parse(checks.at) + 1000 || screens.some((k) => !(checks.screens ?? []).includes(k)) ? 'old' : 'fresh';
  // An approval that ended part way goes on with the next click.
  if (click && fm && fm['answered-at'] !== click.at) return { workflow: slug, ready: true, resume: true, why: null, screens: click.screens, check };
  if (!fm) return no('The agent did not write the design contract yet. It does that before it asks for the approval.');
  if (!contractWaits(contract)) return null;
  const undrawn = listScreens(root, { workflow: slug, withHtml: true }).filter((s) => !s.exists || undrawnScreen(s.html, s.key, s.title ?? s.key)).map((s) => s.key);
  if (undrawn.length) return no(`Not drawn yet: ${some(undrawn)}.`);
  const { causes } = systemStay(root, slug, screens);
  if (causes.length) return no(`${causes.length} ${causes.length === 1 ? 'cause' : 'causes'} of the design system checks must be repaired first: ${some(causes)}.`);
  return { workflow: slug, ready: true, why: null, screens, check };
}

// The runs of this process, so that two clicks make one approval.
const running = new Set();
const WORKER = new URL('./design-approve-worker.mjs', import.meta.url);
const stoppedRun = (reason, defect = undefined) => ({ ok: false, reason, fix: agentFix('Press Approve again. When it stops again, read the errors log of the design server.'), ...(defect ? { defect } : {}) });
const inWorker = (root, slug, click, options) => new Promise((ok) => {
  let w = null;
  const end = (r) => ok(r);
  try { w = new Worker(WORKER, { workerData: { root, slug, click, options } }); } catch (e) { end(stoppedRun('the approval did not start', String(e))); return; }
  w.once('message', end);
  w.once('error', (e) => end(stoppedRun('the approval stopped on an error of the design server', String(e?.stack ?? e))));
  w.once('exit', () => end(stoppedRun('the approval stopped before its end')));
});

/** The clicks of a repo as the canvas reads them. */
export const readApprovals = (root) => readClicks(root);

/**
 * Take the click of Approve for a workflow. `seen` holds the fingerprints of what the person saw
 * (design-fingerprint.mjs). Returns `{ started, run, done }`, where `done` resolves when the
 * approval is recorded; `{ started: false, run }` when a run of this workflow goes on; or
 * `{ started: false, reason }` when the approval cannot be taken.
 */
export function startApproval(root, { workflow, screens, seen, device }, { now = new Date(), options = {}, run: work = inWorker, log = () => {} } = {}) {
  const id = `${root}\n${workflow}`;
  if (running.has(id)) return { started: false, run: readClicks(root)[workflow] };
  const held = readClicks(root)[workflow];
  if (held?.status === 'running') return { started: false, run: held };
  const a = approvable(root, workflow);
  if (!a) return { started: false, reason: `Nothing of ${workflow} waits for an approval.` };
  if (!a.ready) return { started: false, reason: a.why };
  let click = null;
  if (a.resume) click = readClicks(root)[workflow];
  else {
    // The manifest can name a page that is gone: the keys come from the gate of the approval itself.
    let keys = [];
    try { keys = approvalKeys(root, workflow); } catch (e) { if (e instanceof Refusal) return { started: false, reason: e.message }; throw e; }
    const sent = Array.isArray(screens) ? screens.map(String) : [];
    if (sent.length !== keys.length || keys.some((k) => !sent.includes(k))) return { started: false, reason: `The screens of ${workflow} changed since you looked. Look at them again, then approve.` };
    const moved = changedSince(root, keys, seen);
    if (moved.screens.length || moved.sheets) {
      return { started: false, reason: `${moved.screens.length ? `${some(moved.screens)} changed` : 'The shared styles changed'} since you looked. Look again, then approve.` };
    }
    if (now.getTime() - newestChange(root, keys) < SETTLE_MS) return { started: false, reason: 'A screen changed a moment ago. Look at it, then approve.' };
    click = { at: now.toISOString(), device: DEVICES.includes(device) ? device : 'another-device', screens: keys, seen: { screens: Object.fromEntries(keys.map((k) => [k, seen.screens[k]])), sheets: seen.sheets } };
  }
  running.add(id);
  const run = { at: click.at, device: click.device, screens: click.screens, seen: click.seen, status: 'running', serverPid: process.pid };
  try { writeClick(root, workflow, run); } catch (e) { running.delete(id); throw e; }
  const done = work(root, workflow, click, options).catch((e) => stoppedRun('the approval stopped on an error of the design server', String(e?.stack ?? e))).then((r) => {
    if (r.defect) log(r.defect);
    const end = r.ok ? { status: 'done', version: versionName(r.version), next: r.next, remaining: r.remaining ?? [], pictures: r.pictures ?? 0 } : { status: 'failed', reason: r.reason };
    running.delete(id);
    return writeClick(root, workflow, { ...run, ...end, endedAt: new Date().toISOString() });
  });
  return { started: true, run, done };
}

