#!/usr/bin/env node
// Stop hook (Claude Code, Codex, pi): the person sent comments on an artifact while the session
// worked. The turn that ends is held once for them, with a note that says how to read them. The
// same comments hold no second turn. The hook never fails the turn: any error lets it end.
import { emitStopBlock, findProjectRoot, readEvent } from './_adapter.mjs';
import { noteFor } from '../lib/artifact-inbox.mjs';
import { isMainModule } from '../lib/proc.mjs';

export function main(event = readEvent()) {
  // A turn that a hook held already goes on to its end: a hold never loops.
  if (!event || event.stop_hook_active || event.agent_id) return null;
  const session = String(event.session_id ?? '').trim();
  if (!session) return null;
  const text = noteFor(findProjectRoot(event.cwd), session, 'stop');
  if (text) emitStopBlock(text);
  return text;
}

if (isMainModule(import.meta.url)) {
  try { main(); } catch { /* the turn ends */ }
}
