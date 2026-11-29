#!/usr/bin/env node
// The words that an agent loads to run each /wf call: the measure of scripts/lint-load.mjs
// (SKILL.md, the contracts that the dispatch names for the call, the reference and its always
// procedure rows), with its budget. `--all-contracts` counts every contract of the Role table for
// each call instead, the load of a run that reads them all. Not a test.
//
//   node tests/evals/wf-load.mjs [--json] [--all-contracts]
import { existsSync } from 'node:fs';

import { CONTRACTS } from '../../lib/contracts.mjs';
import { BUDGET_PATH, loadTable, measureAll, readBudget } from '../../scripts/lint-load.mjs';

const every = () => CONTRACTS.map((c) => ({ file: c.file, sections: [] }));
const measured = measureAll(process.argv.includes('--all-contracts') ? { contracts: every } : {});
const budget = existsSync(BUDGET_PATH) ? readBudget() : {};

if (process.argv.includes('--json')) process.stdout.write(`${JSON.stringify({ measured }, null, 2)}\n`);
else {
  console.log(loadTable(measured, budget));
  for (const r of measured) {
    console.log(`\n${r.name}: ${r.parts.map((p) => `${p.file}${p.sections ? ` (${p.sections.join('; ')})` : ''} ${p.words}`).join(', ')}`);
    for (const m of r.missing) console.error(`missing: ${r.name} ${m}`);
  }
}
