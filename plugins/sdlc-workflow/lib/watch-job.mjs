// The yolo watch as a job of the run: `wf.mjs watch start` and `wf_job { "op": "watch start" }`.
// The job runner starts it detached, out of the process tree of the caller (the MCP server, or a
// shell), so the watch outlives the call. The key of the job keeps one watch job per workflow: a
// second start while it runs returns that job. The watch lock keeps one watch per journal.
import { fileURLToPath } from 'node:url';

import { readFileSync } from 'node:fs';

import { listJobs, startJob } from './jobs.mjs';
import { driverLive } from './progress.mjs';
import { workflowDir } from './records-root.mjs';
import { findRunFile } from './run-files.mjs';

export const WATCH_JOB_NAME = 'watch';
/** A job watch lives until the run ends, or a day. */
export const WATCH_JOB_MINUTES = 24 * 60;
/** The offsets of the watch, saved at each poll: the next watch reads on from them. */
export const WATCH_STATE_FILE = '.watch-state.json';
/** A watch polls every few seconds: one that saved nothing for this long is gone. */
const WATCH_GONE_MS = 60 * 1000;
const SCRIPT = fileURLToPath(new URL('../scripts/yolo-watch.mjs', import.meta.url));

/** Start the watch of a workflow as a job, or return the watch job that runs. */
export function startWatchJob(root, slug, { driverPid = null, by = 'session', start = startJob } = {}) {
  const pid = Number(driverPid);
  const argv = [process.execPath, SCRIPT, root, slug, '--max-minutes', String(WATCH_JOB_MINUTES), ...(Number.isInteger(pid) && pid > 0 ? ['--driver-pid', String(pid)] : [])];
  return start(root, slug, { argv, key: `watch ${slug}`, by, name: WATCH_JOB_NAME, maxMs: (WATCH_JOB_MINUTES + 10) * 60_000 });
}

/**
 * Start the watch job of a workflow again when the one that its session started is gone (its limit,
 * a restart of the computer) and the run is still alive. The new watch reads on from the saved
 * offsets, so what happened in the gap comes once. Returns the new job, or null: no watch job was
 * started before, it runs, the session stopped it, another watch polls the run, or the run ended.
 */
export function keepWatchJob(root, slug, { now = Date.now(), start = startJob, live = driverLive } = {}) {
  const saved = findRunFile(root, slug, WATCH_STATE_FILE);
  let polled = 0;
  try { polled = Number(JSON.parse(readFileSync(saved, 'utf8')).polledAt) || 0; } catch { /* no state: the jobs decide */ }
  if (polled > now - WATCH_GONE_MS) return null;
  const last = listJobs(root, slug).find((j) => j.name === WATCH_JOB_NAME);
  if (!last || last.state === 'running' || last.stopped || Date.parse(last.startedAt) > now - WATCH_GONE_MS) return null;
  if (!live(workflowDir(root, slug), slug, { now })) return null;
  return startWatchJob(root, slug, { by: last.by ?? 'session', start });
}
