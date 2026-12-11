// Settle, then prove once.
//
// A stage that fixes things settles first: it fixes the open causes and gets the answers to its
// held questions, and runs only cheap screens meanwhile (`profile affected`, the `fast` suite, the
// checks of the touched code). The work of a slice is settled when
//
//   - no held question of the slice (or of the whole workflow) waits for its answer, and
//   - no fix branch of the slice (`fix/<slug>/<slice>/<group>`) holds work that HEAD lacks.
//
// A run that proves (a whole run of the `full`, `heavy` or `golden` suite, a whole run of any suite
// over the long budget, a job of the command of a measure) on work that is not settled is stale
// before it ends: wf refuses it unless the call gives a reason, and the reason is recorded in the
// count file of the workflow (.ai/run/<slug>/suite-runs.jsonl, event `unsettled`).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { appendRecord } from './atomic-write.mjs';
import { heldQuestions } from './decide-wait.mjs';
import { AI_DIR, RUN_DIR, runDir } from './records-root.mjs';
import { COUNT_FILE, WHOLE_SUITES, wholeSuiteOf } from './suite-runs.mjs';
import { expectedRun, overLongBudget } from './test-profile.mjs';

/** The suites whose whole run proves: never a screen while the work is not settled. */
export const PROVE_SUITES = ['full', 'heavy', 'golden'];

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const norm = (c) => String(c ?? '').replace(/\s+/g, ' ').trim();

/** The fix branches of a slice (of every slice when `slice` is null) that HEAD of `checkout` does not hold. */
export function openFixBranches(checkout, slug, slice = null) {
  const prefix = `refs/heads/fix/${slug}/${slice ? `${slice}/` : ''}`;
  const r = spawnSync('git', ['-C', checkout, 'for-each-ref', '--no-merged', 'HEAD', '--format=%(refname:short)', prefix], { encoding: 'utf8', windowsHide: true });
  return r.status === 0 ? r.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean) : [];
}

/**
 * Whether the work of a slice is settled: { settled, held: [keys], branches: [names] }.
 *
 * @param {string} dir the folder of the workflow
 * @param {object} o
 * @param {string} o.slug
 * @param {string|null} [o.slice] null: every held question and fix branch of the workflow counts
 * @param {string|null} [o.checkout] the checkout whose HEAD the fix branches join; null reads no branch
 */
export function settledState(dir, { slug, slice = null, checkout = null } = {}) {
  let held = [];
  try { held = heldQuestions(dir).filter((q) => !slice || !q.slice || q.slice === slice).map((q) => q.key); } catch { held = []; }
  const branches = checkout ? openFixBranches(checkout, slug, slice) : [];
  return { settled: !held.length && !branches.length, held, branches };
}

/** True when a whole run of `suite` proves: a prove suite, or a whole run over the long budget. */
export function provesSuite(profile, suite) {
  if (PROVE_SUITES.includes(suite)) return true;
  return WHOLE_SUITES.includes(suite) && overLongBudget(profile, expectedRun(profile, suite).seconds);
}

/** The live measure whose command `command` is, or null. */
export function measureOfCommand(measures, command) {
  const c = norm(command);
  return c ? (measures ?? []).find((m) => m && m.state !== 'ended' && norm(m.proof?.command) === c) ?? null : null;
}

/**
 * What a command line proves, in words, or null when it is a screen: a whole run of a suite that
 * proves (`wholeSuiteOf`), or the command of a live measure.
 */
export function provingRun(profile, measures, command) {
  const suite = wholeSuiteOf(profile, command);
  if (suite && provesSuite(profile, suite)) return `the whole run of the ${suite} suite`;
  const m = measureOfCommand(measures, command);
  return m ? `the run of the measure ${m.id}` : null;
}

/** What is still open, in words. */
export function openLine(state) {
  return [
    state.held.length ? `the held question${state.held.length > 1 ? 's' : ''} ${state.held.join(', ')} still wait${state.held.length > 1 ? '' : 's'} for an answer` : null,
    state.branches.length ? `the fix branch${state.branches.length > 1 ? 'es' : ''} ${state.branches.join(', ')} ${state.branches.length > 1 ? 'are' : 'is'} not merged` : null,
  ].filter(Boolean).join(', and ');
}

/** The refusal text of a proving run on work that is not settled. `run`: what would run; `how`: how to give the reason. */
export function unsettledMessage(run, state, how = '--reason "<why it runs now>"') {
  return `${run} proves the work of the stage, and the work is not settled: ${openLine(state)}. Its result would be stale before it ends. Screen meanwhile (profile affected, the fast suite, the checks of the touched code), and run it once when the work is settled; when it must run now, give ${how}`;
}

/** Record a proving run that started on work that was not settled, with its reason. Returns the line, or null. */
export function noteUnsettled(root, slug, { stage = null, slice = null, via, command, reason, state }, { now = nowIso() } = {}) {
  const line = { at: now, event: 'unsettled', stage, slice, via, command: norm(command), reason: String(reason ?? '').trim(), ...(state?.held?.length ? { held: state.held } : {}), ...(state?.branches?.length ? { branches: state.branches } : {}) };
  try {
    if (!existsSync(join(root, AI_DIR, RUN_DIR))) appendRecord(join(root, AI_DIR, RUN_DIR, '.gitignore'), '# The files of this machine: never committed.\n*\n');
    appendRecord(join(runDir(root, slug), COUNT_FILE), `${JSON.stringify(line)}\n`);
  } catch { return null; }
  return line;
}
