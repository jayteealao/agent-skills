#!/usr/bin/env node
// hooks/answer-codex.mjs — Codex PostToolUse adapter on request_user_input and
// request_user_input_async. Host adapter only: read the Codex event and run the SAME policy
// Claude Code runs — hooks/answer-event.mjs — with SDLC_HOST=codex. The policy's note, the
// witness id of the logged answer, goes to the agent as PostToolUse additionalContext. Never
// blocks; never prints a decision.

import { emitAdditionalContext, findProjectRoot, parseHookArgs, readEvent, resolveLayout, runPolicy } from './_adapter.mjs';

/** The additionalContext lines that a policy printed. */
function contextOf(stdout) {
  const out = [];
  for (const line of String(stdout ?? '').split(/\r?\n/)) {
    if (!line.trim().startsWith('{')) continue;
    try {
      const text = JSON.parse(line)?.hookSpecificOutput?.additionalContext;
      if (typeof text === 'string' && text.trim()) out.push(text.trim());
    } catch { /* not a JSON line */ }
  }
  return out;
}

function main() {
  const layout = resolveLayout(parseHookArgs());
  const event = readEvent();
  if (!event) return;
  const cwd = findProjectRoot(event.cwd);
  const res = runPolicy(layout.runtimeRoot, 'answer-event', { ...event, cwd }, { cwd, timeoutMs: 8000 });
  const notes = contextOf(res.stdout);
  if (notes.length) emitAdditionalContext('PostToolUse', notes.join('\n\n'));
}

try { main(); } finally { process.exit(0); }
