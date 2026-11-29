// A stage prompt of the yolo driver carries only the clauses of its stage. The table of the
// clauses and the builders are extracted from yolo.js and run with stub rules; the whole driver
// then runs with a mock agent, and each stage prompt is checked for the commands of its clauses.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { extractFn as extractFrom } from '../../helpers/extract-fn.mjs';
import { driverSource } from '../../helpers/driver-source.mjs';
import { promptWords } from '../../evals/wf-prompts.mjs';

const src = driverSource('yolo.js');
const extractFn = (name) => extractFrom(src, name);

const STAGES = ['plan', 'implement', 'verify', 'review'];
const build = () => new Function(`
  const CONTEXT_RULE = 'C', OUTPUT_RULE = 'O', LONG_RULE = 'L', RESOURCE_RULE = 'R', JOBS_RULE = 'J'
  ${extractFn('clauseStages')}
  ${extractFn('clauseIn')}
  ${extractFn('workRulesFor')}
  ${extractFn('terminalFieldsOf')}
  return { clauseStages, clauseIn, workRulesFor, terminalFieldsOf }
`)();

test('each clause of the table names stages that the driver runs, and an unknown clause is an error', () => {
  const { clauseStages, clauseIn } = build();
  for (const [name, stages] of Object.entries(clauseStages())) {
    assert.ok(stages.length, `${name} names a stage`);
    for (const s of stages) assert.ok(STAGES.includes(s), `${name}: ${s}`);
  }
  assert.throws(() => clauseIn('no-such-clause', 'plan'), /no clause named/);
});

test('the plan gets no rule of build output or shared resources; the build stages get all of them, in order', () => {
  const { workRulesFor } = build();
  assert.equal(workRulesFor('plan'), 'CLJ');
  for (const s of ['implement', 'verify', 'review']) assert.equal(workRulesFor(s), 'COLRJ', s);
});

test('each stage returns its own terminal fields only', () => {
  const { terminalFieldsOf } = build();
  assert.equal(terminalFieldsOf('plan'), 'statusField');
  assert.equal(terminalFieldsOf('implement'), 'statusField');
  assert.match(terminalFieldsOf('verify'), /^convergence \+ result \+ deferrals/);
  assert.doesNotMatch(terminalFieldsOf('verify'), /verdict/);
  assert.match(terminalFieldsOf('review'), /^verdict \+ blockerCount/);
});

test('in a driven run, the commands of a stage clause reach only the prompts of its stage', async () => {
  const calls = await promptWords();
  const of = (label) => calls.find((c) => c.label === label)?.prompt ?? '';
  const plan = of('plan:a');
  const implement = of('implement:a');
  const verify = of('verify:b');
  const review = of('review');
  assert.ok(plan && implement && verify && review, calls.map((c) => c.label).join(' '));
  // The shared resources of the project: a build stage claims one, the plan runs no build.
  assert.ok(!plan.includes('talk resources'), 'the plan prompt names no resource claim');
  for (const p of [implement, verify, review]) assert.ok(p.includes('talk resources'));
  // The suite receipts: only verify reads what they cover.
  assert.ok(verify.includes('profile covered'));
  for (const p of [plan, implement, review]) assert.ok(!p.includes('profile covered'));
  // The step commands: only implement.
  assert.ok(implement.includes(' step where '));
  for (const p of [plan, verify, review]) assert.ok(!p.includes(' step where '));
});
