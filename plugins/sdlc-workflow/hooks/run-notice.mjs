#!/usr/bin/env node
/**
 * hooks/run-notice.mjs — SessionStart: where each workflow run stands, with what to do about it.
 *
 * lib/progress.mjs `runState` classes each run of the project with its record, its journal and
 * its stop request, and `runNotices` words it:
 *   - live: its driver lives (host alive, or the journal still moves): the session restores its
 *     watch and starts no new driver;
 *   - awaiting input: it waits on a question of the person, which the notice names;
 *   - stopped on purpose: named, never resumed on its own;
 *   - confirmed dead: resumed only by the session that launched it, through the launch claim of
 *     the staging (scripts/stage-yolo-driver.mjs). A dead run with no end in its journal gets an
 *     inferred end, so no later reader takes it for live.
 * A run of another session gets one line. At a compaction only the runs of this session are
 * named, and a run that records no session (an older plugin started it) gets a line and is not
 * resumed. The session start also writes the session file of its host process
 * (.ai/run/session-<hostPid>.json), from which `progress set` learns the session of a run.
 *
 * Claude Code shows the text to the person (systemMessage) and gives it to the model
 * (additionalContext). The Codex adapter (hooks/session-start.mjs) and the pi bridge run this
 * hook and give its text to the model. Always exits 0: a session start must never fail on a notice.
 */
import { existsSync } from 'node:fs';

import { noteFor } from '../lib/artifact-inbox.mjs';
import { agentHostOf, runNotices, writeSessionFile } from '../lib/progress.mjs';
import { hostProcess } from '../lib/proc.mjs';
import { workflowsRoot } from '../lib/records-root.mjs';
import { outputSessionStart, projectRootFromInput } from '../lib/hook-utils.mjs';
import { readStdinJson } from '../lib/stdin.mjs';

export { runNotices };

/**
 * The notice text for a project, or null when no run needs a word. `source: 'compact'` names only
 * the runs of `sessionId` and the live or dead runs that record no session.
 */
export function runNotice(projectRoot, { source = 'startup', ...opts } = {}) {
  return runNotices(projectRoot, { ...opts, own: source === 'compact' }).text;
}

async function main() {
  if (process.env.CLAUDE_PLUGIN_INSTALL === '1') return;
  if (process.env.SDLC_DISPATCH_ACTIVE === '1') return;
  const input = (await readStdinJson()) ?? {};
  const projectRoot = projectRootFromInput(input);
  if (!existsSync(workflowsRoot(projectRoot))) return;
  const sessionId = typeof input.session_id === 'string' && input.session_id ? input.session_id : null;
  const source = typeof input.source === 'string' ? input.source : 'startup';
  // The session of this host process, for `progress set` of a driver that this session starts.
  if (sessionId) {
    try {
      const h = hostProcess();
      if (h) writeSessionFile(projectRoot, { hostPid: h.pid, sessionId, agentHost: agentHostOf(), source });
    } catch { /* the host variable still names the session */ }
  }
  // The comments on artifacts that wait since before this session, or that its context lost.
  const text = [runNotice(projectRoot, { sessionId, source }), noteFor(projectRoot, sessionId, source === 'compact' ? 'compact' : 'start', { fresh: false })].filter(Boolean).join('\n') || null;
  if (text) outputSessionStart({ systemMessage: text, additionalContext: text });
}

const isMain = process.argv[1] && /run-notice\.mjs$/.test(process.argv[1].replace(/\\/g, '/'));
if (isMain) main().catch(() => {}).finally(() => process.exit(0));
