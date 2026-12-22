#!/usr/bin/env node
// hooks/stop-artifacts.mjs — Codex Stop adapter for the comments on artifacts.
// Host adapter only: read the Codex event and run the SAME policy Claude Code
// runs — hooks/artifact-comments.mjs — with SDLC_HOST=codex. The policy prints
// its own block when comments wait; this adapter passes it on unchanged.

import {
  findProjectRoot,
  parseHookArgs,
  readEvent,
  resolveLayout,
  runPolicy,
} from './_adapter.mjs';

function main() {
  const layout = resolveLayout(parseHookArgs());
  const event = readEvent();
  if (!event || !event.session_id || event.stop_hook_active) return;
  const cwd = findProjectRoot(event.cwd);
  const r = runPolicy(layout.runtimeRoot, 'artifact-comments', { ...event, cwd }, { cwd, timeoutMs: 8000 });
  if (r.status === 0 && r.stdout.trim()) process.stdout.write(r.stdout);
}

try { main(); } finally { process.exitCode = 0; }
