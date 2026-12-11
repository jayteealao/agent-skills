# Independent checks: equivalence, mutants, properties

These checks do not take the tests of the slice on trust. Each one is bounded by the check budget: `budget.slice` of `wf_run { "op": "profile budget" }` (CLI: `wf.mjs profile budget`), else twice the time of the `fast` suite. A check that reaches its time stops, and the record says how far it got.

## When each one runs

| Check | Runs when |
|---|---|
| Equivalence | The workflow is a `refactor`, or the slice has the tag `behavior-preserving`. Never in `simplify` (it edits no code) or `update-deps` (it writes its own verify record). |
| Mutants | The person asked for them, for this slice or for the project. Never by default. |
| Properties | The plan of the slice has `## Properties`. |

When any of them runs, list `independent` in `modes:` of the verify record.

## Equivalence

The old code and the new code get the same inputs, and give the same outputs.

1. Find the base: the commit before the first step of the slice, the `base` field of `wf_query { "op": "profile affected" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" profile affected "<root>" --json`).
2. Make a scratch worktree `base-<slice>` at the base, per [../_scratch-worktree.md](../_scratch-worktree.md). The equivalence run never touches the live checkout, its receipts or `verified-head`.
3. Pick the targets that the slice changed: pure functions, or the input and output of a CLI or a service. Take the inputs from the test fixtures, the examples of the docs, or sample requests. Leave out a target whose output depends on the clock, randomness or the network, unless you can fix the seed or the clock.
4. Run each target on both checkouts with one small driver, and compare the outputs. Normalize only what the plan says may change (a renamed field, a new log line).
5. A difference that the plan does not name is a line of `## Issues Found`, with the input and both outputs. The fix round of Step 8 takes it.
6. Remove the worktree before the stage writes its record.

## Mutants

A mutant is one small fault put into a changed function. A test that fails kills it. A mutant that no test kills shows a gap in the tests.

1. Run `wf_query { "op": "profile affected" }` (CLI: `wf.mjs profile affected "<root>"`). Mutants run only that command. When it prints no command, mutants cannot run:
   - "no narrower set is known for this runner": write `mutants: not available for this runner`.
   - "no test to run": write `mutants: no test reaches the change`.
   Do not run the whole suite instead. The whole runs of a stage are counted, and `profile run` refuses the <!-- n:WHOLE_RUN_BLOCK_AT -->fourth without a reason.
2. Make a scratch worktree `mutants-<slice>` at HEAD.
3. For each changed function, make at most 3 mutants, 12 in all, one at a time: flip a comparison, drop a branch, return early, return the boundary value, swap two arguments, or remove a call with a side effect. Run the affected command in the worktree, note killed or survived, and put the file back.
4. Record `mutants: <killed> of <made> killed`, and each survivor with `file:line`, the fault, and the test that should have caught it. A survivor in code that an acceptance criterion covers is a line of `## Issues Found`: the fix round adds the test that kills it. Any other survivor is a note.
5. Remove the worktree.

## Properties

A property is a rule that holds for every input, checked on many generated inputs.

- **Plan** writes `## Properties` only for these kinds of code: parsers, codecs and serializers, state machines, schedulers, pricing and maths, normalizers, and idempotent transforms. One line each: `` - <name>: <the rule> (<the inputs>) ``, for example `decode(encode(x)) == x` for any record, or `normalize(normalize(s)) == normalize(s)`. CRUD, UI and config code get no section and no note on why.
- **Implement** writes each property as a test with the property library of the stack (fast-check, Hypothesis, proptest, jqwik, `testing/quick`). Keep each shrunk counterexample that a run finds as a plain example test.
- **Verify** runs the properties with the slice checks, and records `properties: <passed> of <n>`. A failing property is a line of `## Issues Found`, with its shrunk counterexample.

## The record

Write `## Independent Checks` in the verify record, one line per check that ran or could not run: `equivalence: <n> targets, <same | n differ>`, `mutants: <killed> of <made> killed` (or why they did not run), `properties: <passed> of <n>`, each with its time.
