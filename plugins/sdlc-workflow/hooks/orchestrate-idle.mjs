#!/usr/bin/env node
// Stop hook (Claude Code): the lead of an orchestrate run that ends its turn while the run is idle
// (no unit runs, nothing is planned, and the run neither is finished nor waits for the person)
// is held once for each idle period, with the next call of the run. A lead that waits on an
// agent or on the person ends its turn freely. The hook never fails the turn: any error lets it end.
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { emitStopBlock, findProjectRoot, readEvent } from './_adapter.mjs';
import { isMainModule } from '../lib/proc.mjs';
import { workflowDir, workflowsRoot } from '../lib/records-root.mjs';

function main() {
  const event = readEvent();
  // A turn that this hook held already goes on to its end: a hold never loops.
  if (!event || event.stop_hook_active) return;
  const session = String(event.session_id ?? '').trim();
  if (!session) return;
  const root = findProjectRoot(event.cwd);
  const slug = leadRunOf(root, session);
  if (slug) held(root, slug, session);
}

/**
 * The slug of the orchestrate run whose run file names this session, or null. It reads the
 * records folder of the project: its .ai/workflows, or the records repo it is linked to.
 */
export function leadRunOf(root, session) {
  const wfRoot = workflowsRoot(root);
  if (!existsSync(wfRoot)) return null;
  for (const slug of readdirSync(wfRoot)) {
    const runFile = join(wfRoot, slug, 'orchestrate', 'run.yaml');
    if (!existsSync(runFile)) continue;
    // A cheap look first: only the run whose lead is this session is read in full.
    if (readFileSync(runFile, 'utf8').includes(session)) return slug;
  }
  return null;
}

async function heldAsync(root, slug, session) {
  const { run } = await import('../scripts/orchestrate.mjs');
  const { parse } = await import('../lib/yaml.mjs');
  const { writeFileAtomic } = await import('../lib/atomic-write.mjs');
  const r = parse(readFileSync(join(workflowDir(root, slug), 'orchestrate', 'run.yaml'), 'utf8')) ?? {};
  if (r.lead?.session !== session) return;
  const state = run(['state', root, slug]);
  const idle = state?.['idle-since'];
  if (!idle) return;
  const mark = join(root, '.ai', 'run', slug, 'orchestrate-idle.json');
  let seen = null;
  try { seen = JSON.parse(readFileSync(mark, 'utf8')).idle; } catch { seen = null; }
  if (seen === idle) return;
  mkdirSync(join(root, '.ai', 'run', slug), { recursive: true });
  writeFileAtomic(mark, `${JSON.stringify({ idle, at: new Date().toISOString() })}\n`);
  const next = state.next ?? {};
  emitStopBlock(`The orchestrate run ${slug} is idle since ${idle}: no unit runs and nothing is planned, and it is not finished. ${next.do ?? ''}${next.call ? ` Next: ${next.call}` : ''} When the run waits for something outside it, say so in one line and end the turn.`);
}

function held(root, slug, session) {
  heldAsync(root, slug, session).catch(() => {});
}

if (isMainModule(import.meta.url)) {
  try { main(); } catch { /* the turn ends */ }
}
