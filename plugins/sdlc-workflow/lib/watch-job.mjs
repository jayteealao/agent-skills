// The yolo watch as a job of the run: `wf.mjs watch start` and `wf_job { "op": "watch start" }`.
// The job runner starts it detached, out of the process tree of the caller (the MCP server, or a
// shell), so the watch outlives the call. The key of the job keeps one watch job per workflow: a
// second start while it runs returns that job. The watch lock keeps one watch per journal.
import { fileURLToPath } from 'node:url';

import { startJob } from './jobs.mjs';

export const WATCH_JOB_NAME = 'watch';
/** A job watch lives until the run ends, or a day. */
export const WATCH_JOB_MINUTES = 24 * 60;
const SCRIPT = fileURLToPath(new URL('../scripts/yolo-watch.mjs', import.meta.url));

/** Start the watch of a workflow as a job, or return the watch job that runs. */
export function startWatchJob(root, slug, { driverPid = null, by = 'session', start = startJob } = {}) {
  const pid = Number(driverPid);
  const argv = [process.execPath, SCRIPT, root, slug, '--max-minutes', String(WATCH_JOB_MINUTES), ...(Number.isInteger(pid) && pid > 0 ? ['--driver-pid', String(pid)] : [])];
  return start(root, slug, { argv, key: `watch ${slug}`, by, name: WATCH_JOB_NAME, maxMs: (WATCH_JOB_MINUTES + 10) * 60_000 });
}
