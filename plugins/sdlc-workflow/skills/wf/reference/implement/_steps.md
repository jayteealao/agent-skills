# Step commits, the steps table, and the test receipt

`implement.md` loads this file when `branch-strategy` is `dedicated` or `shared`. One implement agent runs the whole slice. An implement that hard-stops loses no committed work: the next run continues after the last committed step. A step commit means that the tree compiles, not that the slice works: the tests run once, for the slice. Verify reuses a green test run.

## Step commits

The step record is `<wf-dir>/steps.jsonl`. Only `wf.mjs step` writes it. Use it in place of a host task list. `<wf>` below is `node "<skill-dir>/scripts/wf.mjs"`.

1. Before the first step, run `<wf> step where "<projectRoot>" <slug> <slice-slug>`. It names the done steps, the step that ran last, and the next open step. Start at the next open step that it names. Do not do a done step again.
   - A step is done while its commit is in the history of the slice branch. The answer is the same in the main checkout and in a worktree.
   - A step whose commit a rebase replaced is `moved`, and stays done. A step whose commit left the branch is `dropped`, and is open again.
   - When `step where` says that the plan changed since the last complete run, the run starts at the next step that it names.
   - When `step where` says that the plan has no steps that the step record can read, stop. The plan must number its steps from 1, as numbered lines or as `### Step <n>` headings.
2. Before each step, run `<wf> step start "<projectRoot>" <slug> <slice-slug> <n> --title "<the step title of the plan>"`.
   - A step marked `(after-merge)`: when a verify runs beside you, take in its fix commits first, as your prompt says. With no verify beside you, the mark changes nothing.
3. After each plan step, run only the quick checks of the project on the files of that step: format, lint and type check (`cargo fmt --check`, `cargo clippy` or `cargo check`, `tsc --noEmit`, a compile task of the build). Run no test, no guard set, no measured run, no device or emulator check and no full build: they are slice checks. A steer, a project rule or a plan line that asks for one of them after each step moves it to the slice checks, where it runs once over every file the steps changed; it is never dropped. A step that the plan marks `(probe)` runs the one check that the plan names for it, and nothing else. The check of a probe step is quick: one narrow test or filter on the files of the step, within the slice-check budget of the test profile (`budget.slice`; 2 minutes when the profile sets none). It is never a full suite, a full build, a measured run or a device check. A probe check that runs longer is a slice check: run it after the last step. A project with no static check runs nothing. Then commit the step. Stage by path, per the commit rule of [../_workflow-rules.md](../_workflow-rules.md). The message is a conventional commit about the product, made from the plan step: `<type>: <what the step does>`, for example `feat: show the stall alert setting`. Pick the type that fits the step: `feat`, `fix`, `test`, `refactor` or `docs`. Name no slug, no slice, no step number and no finding id ([../_output-boundary.md](../_output-boundary.md)): `step done --sha` maps the commit to its step. Then run `<wf> step done "<projectRoot>" <slug> <slice-slug> <n> --sha HEAD`. When it returns a `next` that starts with "stop requested", the person asked the run to stop after this step: do not start the next step, write the implement record as it stands (`status: in-progress`), and return. The next run resumes at the next step.
   - The commit must move HEAD. When the commit fails, for example in a commit hook, `step done` refuses, because HEAD is still the commit before the step. Fix the cause and commit again.
   - For a step that changed no file, run `<wf> step done "<projectRoot>" <slug> <slice-slug> <n> --no-change`.
4. When you stop before the slice is done, run `<wf> step stop "<projectRoot>" <slug> <slice-slug> --kind <kind> --reason "<one line>"`. The kind is:
   - `fail`: the work failed, for example a check is still red after the last fix round while plan steps are still open. When every plan step is done, reds past the last round are no stop: they go forward to verify, per "The fix loop" below. This is the default. A stop that waits on the person is stored as `question`, whatever kind you give.
   - `gate`: a gate of the plan stops the run, as the plan says.
   - `question`: the step needs an answer of the person.

   Only `fail` stops count. After 2 `fail` stops of one slice, `step start` refuses a third run until the person decides: hold the question to split the slice. On a yes, cut it with `slice split` ([../slice.md](../slice.md)): a slice whose run of steps is stopped can be cut; the part named after it keeps what is built, and the new parts take the criteria that are not built yet. `step retry` clears the count.
5. After the final commit of the slice (step 9 of `implement.md`), run `<wf> step complete "<projectRoot>" <slug> <slice-slug> --sha HEAD`. It refuses while a plan step is open. When a step must stay undone, name it: `--skip <n>,<n> --reason "<why>"`. The steps table shows it as `skipped`.

A slice that is complete starts again at step 1 when a later stage sends it back with the same plan. A slice whose plan changed starts at the next step that `step where` names.

## The steps table

The implementation record `05-implement-<slice-slug>.md` ends with a `## Steps` table: one row per step of the plan's `## Step-by-Step Plan`, in plan order.

| Step | Title | Result | Commit |
|---|---|---|---|
| `<n>` | `<the step title of the plan>` | `done`, `deviated` or `skipped` | `<the short sha of its step commit>` |

- Take each sha from `<wf> step where "<projectRoot>" <slug> <slice-slug> --json`: its `done` list, or its `lastRun` after `complete`. A step that an earlier run committed keeps the sha of that run. A `moved` step takes its new sha.
- `deviated` means the step was done in a different way than the plan says. Give the reason in `## Deviations from Plan`.
- `skipped` is a step that `complete --skip` named. Give its reason in `## Deviations from Plan`.
- A step with no commit gets `—` in Commit.

## The slice checks

A step runs no test. After the commit of the last step, and before the receipt, run the slice checks, each once:

1. The tests that the slice wrote or changed, and the tests that cover the files of the slice.
2. Each check under `## Slice Checks` of the plan: a guard set, a measured run, a device check.

When the plan has `## Properties`, write each as a test with the stack's property library, and keep each shrunk counterexample as an example test. A suite over the check budget does not start: run the narrower set that the refusal names.

Keep the output of each run in a file, per [../_workflow-rules.md](../_workflow-rules.md). A long run is not a slice check: it stays a packet check ([../_long-runs.md](../_long-runs.md) L5).

### Record each check

Run each slice check through wf, on committed code, so that wf sees its exit code. wf records the result and the commit:

```
node "<skill-dir>/scripts/wf.mjs" step check "<root>" <slug> <slice-slug> --name "<the check, as the plan names it>" --run "<its command>"
```

- A check over <!-- n:CHECK_RUN_MINUTES -->8 minutes is a job ([../_talk.md](../_talk.md)): start it with `talk job`, wait for its end, then give `--job <the id>` in place of `--run`.
- `--run` and `--job` refuse while a planned file of the slice has a change that is not committed: commit it first. A change outside the planned files (an IDE folder, the local settings of another session) does not refuse: the check is recorded, and its proof names each such file with its hash. Do not stage or stash those files to make the check run. A plan that names no files counts every change as work of the slice. A job takes the state of the tree when it starts.
- A check that could not run for a fault of the environment (an emulator that did not boot, a device that is gone) is `--env-fault "<what failed>"`, in place of `--run`, `--job` and `--result`. It is recorded as `not-run` with the reason, and it is never a fix round. It still blocks the end of the stage until the check runs.
- The command runs in a POSIX shell, in a login shell that reads the profile of the person: Git Bash on Windows. The result names the shell. A check whose shell did not find a command is `not-met`, also when it exited 0: `if rg ...; then exit 1; fi` passes when `rg` is missing.
- You cannot record `met` by your word. Record by hand only a check that did not pass (`--result not-met --sha HEAD`) or did not run (`--result not-run`).

| Result | Meaning | Effect |
|---|---|---|
| `met` | The check ran and passed. | None. |
| `not-met` | The check ran and did not pass, and the fix loop did not make it pass. | The stage can end. Verify must rule on the check. A delegate decision never waives it. |
| `not-run` | The check did not run. | `record stage-done implement` refuses, unless the line of the check in the plan says `(optional)` and you give `--optional`. It also refuses while a check of the plan has no result under its name. |

- A check must run on the last code of the slice. A check that ran before a later code commit is stale, and counts as `not-run`. A commit that changes only prose or the records does not make a check stale.
- A measured run is a check: take it again after the last commit that changes behaviour, or record it `not-met` with its figures in `--note`. Each shared measure that the slice affects is a check `measure:<id>`: give `--name measure:<id>` alone, and wf runs its command and judges the value it prints (the last number, or `<field>: <n>`) against its band. Measures that one command prints are judged from one job in one call: one `--name` each, with `--job <id>`. A measure command that ran longer than <!-- n:CHECK_RUN_MINUTES -->8 minutes as a job is refused with `--run`: run it as a job again.
- A red test that is known (a flaky test, a red that is not this slice's) is named once: `--known "<test>" --reason "<why>"` with the `--job` or `--run` that shows it red. It stays a known red of the slice, in every brief and the status, until `carried drop`. A run whose only red tests are known reds meets its check, and the proof names them: the run is not made again for them.
- A red that an earlier slice caused is `not-met` with `--carried-from <the base commit of the slice> --base-job <id>`. The job ran the same check in a scratch worktree at the base commit and failed there. With no such job, the red belongs to this slice.
- The stage that finds a red fixes it. One exception: a later open slice that has its own work in the code of the red may take it. Record the red with `--carry-to <slice> --reason "<its work in that code>"` (and `--red "<binary_id> <test>"` for a test: one call for each test, and each test may go to its own slice) (`<slug>:<slice>` for a slice of another workflow). wf writes the red and a note into that slice. It is no fix round here, and verify does not count it here. The verify of that slice does not pass until it records the same check met. A red is never carried to a closed slice, or to one that this slice depends on.
- The plan lists the checks. A check is a bullet that names its command in a code span; a bullet with no command is prose, not a check. Each check needs its own record: `record stage-done implement` refuses while fewer checks are recorded than the plan lists.
- Run `step check "<root>" <slug> <slice-slug>` with no `--name` to see what still blocks the end of the stage.

## The fix loop

When a slice check or the receipt is red:

1. Read every failure of the run. Fix all of them in one round. You choose how many commits the round makes. Each is a `fix:` commit about the product; it is not a plan step and gets no `step done`.
2. Run again only the checks that failed, and the tests of the changed files with the command that `wf_query { "op": "profile affected" }` (CLI: `wf.mjs profile affected "<root>"`) prints. Never the whole suite between fixes. When they pass, run all the slice checks and the receipt once more.

One round is steps 1 and 2. The limit counts the rounds of the slice over all its reds ([../_fix-loop.md](../_fix-loop.md), "Round budgets"). Only a required check that is still red counts (an environment fault never does), and a revised plan starts the count again. Past the limit, `step start` and `step done` refuse a fourth round, and the reds go **forward** to the verify of the slice, which classes them and has its own fix loop:

1. Record each check that is still red `not-met`, its class in `--note`: own bug, claim re-read for the new play, or carry (`--carry-to`).
2. Settle each red test of the receipt in `red-tests` as `deferred`, `fixed-by: verify`, with its `class`.
3. End the stage with `record stage-done implement`.

When plan steps are still open, stop instead: `<wf> step stop "<projectRoot>" <slug> <slice-slug> --kind fail --reason "<the red checks>"`. Do not rerun a check when no code changed since it passed. A fix never undoes a plan step to make a test pass: that red goes forward as `not-met`.

A red test that `flaky list` names (it failed and passed at one commit) is not a fix round. Ask the person, with the quarantine as one option, as the CI-red question of [../handoff/_ci-red-routing.md](../handoff/_ci-red-routing.md) does; on that pick, run `flaky quarantine` as it says, and settle the test in `red-tests` as `ignored` with the expiry as the reason.

## The test receipt

After the slice checks pass, run `wf_job { "op": "receipt", "slug": "<slug>", "slice": "<slice-slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" receipt "<root>" <slug> <slice-slug>`). It runs the implement suites of the test profile at HEAD, and writes `.test-receipt-<slice-slug>.json` only when every suite passed:

```json
{ "sha": "<the final commit sha>", "commands": ["<each suite command that ran green on that tree>"], "result": "pass", "at": "<ISO time>", "dirty": [{ "path": "<a tracked file outside .ai that HEAD lacks>", "hash": "<its blob hash, or null when deleted>" }] }
```

A tracked change outside `.ai` that is not yours, such as a stray `.gitignore` edit, does not stop the receipt: the receipt names it in `dirty`. When the test profile has no suite for implement, the command prints `receipt: none (no suite in the profile)` and exits 0: go on, and do not ask the person for a suite, because setup asks once for the project. When it exits 1, a suite failed: fix it in the fix loop. A suite that a green run already covers at this code is not run again. Implement leaves no red test behind: `record stage-done implement` refuses a red suite at HEAD unless `red-tests` of the implement record settles each red test as `{ test, outcome: removed|ignored, reason }` or `{ test, outcome: deferred, fixed-by: <the slice or the event that fixes it> }`. Do not write the receipt file by hand. Verify reuses it while no code changed in a commit after `sha` and each `dirty` file keeps its hash; any other change makes it stale ([../verify/_sub-agents.md](../verify/_sub-agents.md), "Test receipt").
