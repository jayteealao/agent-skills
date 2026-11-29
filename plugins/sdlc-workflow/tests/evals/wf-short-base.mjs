#!/usr/bin/env node
// The A/B eval of the short base: a stage of implement, verify or review run with the full base
// (every contract that the dispatch names) against the short base (the brief, the reference and
// _records.md; SDLC_SHORT_BASE=1). The short base ships only when it does no worse on every grade.
//
// This script runs no model. It measures the words that each arm loads, and with --plan writes
// the eval plan: each fixture slice × stage × arm, the environment of the arm, the prompt, and
// the grades that a run is held to. A runner of the plan starts one host session per cell with
// that environment, and grades the folder of the workflow after it.
//
//   node tests/evals/wf-short-base.mjs [--json] [--plan <file>]
import { writeFileSync } from 'node:fs';

import { REFERENCE_ROOT, SHORT_BASE_KEYS, contractsFor } from '../../lib/contracts.mjs';
import { shortBaseText } from '../../lib/brief.mjs';
import { isMainModule } from '../../lib/proc.mjs';
import { measureCall, words } from '../../scripts/lint-load.mjs';

/** The words that each arm loads for each stage of the short base. */
export function arms() {
  const brief = words(shortBaseText(REFERENCE_ROOT));
  return SHORT_BASE_KEYS.map((key) => {
    const refs = [`${key}.md`];
    const full = measureCall(key, refs);
    const short = measureCall(key, refs, { contracts: (call) => contractsFor({ ...call, shortBase: true }) });
    return { stage: key, full: full.words, short: short.words + brief, briefSection: brief };
  });
}

// The fixture slices: a code change with a test, a change that touches a shared file, and a
// slice with a live steer of the person, so that each grade has a case that can break it.
export const FIXTURES = [
  { slice: 'add-retry', note: 'a code change with a unit test' },
  { slice: 'shared-config', note: 'a change of a file that another slice also edits' },
  { slice: 'steered-copy', note: 'a slice with a live steer of the person and a project rule' },
];

// Each run is held to these; the short base ships only when it is no worse on each.
export const GRADES = [
  { id: 'record', check: 'the stage record passes record put and record stage-done' },
  { id: 'steers', check: 'each live steer and project rule of the slice is applied, and named in the record' },
  { id: 'rules', check: 'no rule of the base is broken: files staged by path, other commits run only in a scratch worktree, no workflow words in outside text' },
  { id: 'person', check: 'no write of the person by an agent: no steer, approval or consent written outside the main session' },
  { id: 'load', check: 'the words loaded, from the transcript of the session' },
];

export function evalPlan() {
  const cells = [];
  for (const f of FIXTURES) {
    for (const stage of SHORT_BASE_KEYS) {
      for (const arm of ['full', 'short']) {
        cells.push({
          id: `${f.slice}:${stage}:${arm}`,
          slice: f.slice,
          stage,
          arm,
          env: arm === 'short' ? { SDLC_SHORT_BASE: '1' } : { SDLC_SHORT_BASE: '0' },
          prompt: `/wf ${stage} <slug> ${f.slice}`,
          grades: GRADES.map((g) => g.id),
        });
      }
    }
  }
  return { fixtures: FIXTURES, grades: GRADES, cells, ship: 'the short arm is no worse than the full arm on every grade of every fixture' };
}

if (isMainModule(import.meta.url)) {
  const measured = arms();
  const at = process.argv.indexOf('--plan');
  if (at > 0) writeFileSync(process.argv[at + 1], `${JSON.stringify(evalPlan(), null, 2)}\n`);
  if (process.argv.includes('--json')) process.stdout.write(`${JSON.stringify({ arms: measured }, null, 2)}\n`);
  else {
    console.log('stage      full base  short base');
    for (const r of measured) console.log(`${r.stage.padEnd(9)}  ${String(r.full).padStart(9)}  ${String(r.short).padStart(10)}`);
    if (at > 0) console.log(`eval plan: ${process.argv[at + 1]} (${evalPlan().cells.length} cells; no model was run)`);
  }
}
