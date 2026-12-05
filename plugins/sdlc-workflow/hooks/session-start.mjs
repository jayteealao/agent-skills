#!/usr/bin/env node
// hooks/session-start.mjs — Codex SessionStart adapter.
//
// On a trusted SessionStart (startup|resume|clear) it:
//   1. seeds the /wf rules kernel (hooks/seed-memory.mjs) THROUGH runPolicy, so
//      the spawn carries SDLC_HOST=codex — the only way the shared entrypoint can
//      tell it is not on Claude Code. It is never invoked
//      directly from codex.hooks.json for that reason;
//   2. runs the one-time removal of the old hub and tray from this machine
//      (hooks/machine-cleanup.mjs). After the first clean run it only checks a
//      marker file;
//   3. tells the model where each workflow run stands (hooks/run-notice.mjs), with
//      the source and the session of the start, so a run of this session is
//      watched again or resumed and a run of another session is only named.
//
// A `compact` source runs only step 3: a context compaction is not a session
// start, but the session must learn again of the runs it launched. Always
// exits 0 — a session start must never block a session.

import {
  emitAdditionalContext,
  findProjectRoot,
  parseHookArgs,
  readEvent,
  resolveLayout,
  runPolicy,
} from './_adapter.mjs';

function main() {
  // A dispatched read-only sub-agent (consult skill) boots a session in this repo
  // and must not seed or clean up. Same isolation sentinel seed-memory honors.
  if (process.env.SDLC_DISPATCH_ACTIVE === '1') return;

  const args = parseHookArgs();
  const layout = resolveLayout(args);
  const event = readEvent() ?? {};
  const compact = event.source === 'compact';
  const projectRoot = findProjectRoot(event.cwd);

  if (!compact && process.env.SDLC_DISABLE_MEMORY_SEED !== '1') {
    runPolicy(layout.runtimeRoot, 'seed-memory', { cwd: projectRoot, hook_event_name: 'SessionStart' }, {
      cwd: projectRoot,
      timeoutMs: 8000,
    });
  }

  if (!compact) {
    runPolicy(layout.runtimeRoot, 'machine-cleanup', { cwd: projectRoot, hook_event_name: 'SessionStart' }, {
      cwd: projectRoot,
      timeoutMs: 20000,
    });
  }

  // 3. Where each workflow run stands, with what to do about it. On Codex the notice goes to the
  //    model, which tells the person.
  const notice = runPolicy(layout.runtimeRoot, 'run-notice', { cwd: projectRoot, hook_event_name: 'SessionStart', source: event.source ?? 'startup', session_id: event.session_id ?? null }, {
    cwd: projectRoot,
    timeoutMs: 8000,
  });
  try {
    const text = JSON.parse(notice.stdout.trim() || '{}').systemMessage;
    if (text) emitAdditionalContext('SessionStart', text);
  } catch { /* a notice never blocks a session */ }
}

try { main(); } finally { process.exit(0); }
