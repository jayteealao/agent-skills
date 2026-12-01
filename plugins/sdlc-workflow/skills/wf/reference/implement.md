---
description: Implement one selected planned slice, one plan step and one commit at a time. Writes the implementation record of the slice, with cross-links to its slice definition and its plan. `reviews` fixes the open review findings of the ledger instead.
argument-hint: <slug> [slice-slug|reviews]
---

You are running `/wf implement`, stage 5 of 9. You build one planned slice in the order of its plan steps, commit each step, write the test receipt, and write the implementation record of the slice.

| | Detail |
|---|---|
| Requires | See [## Requires](#requires). |
| Produces | `05-implement-<slice-slug>.md`, and updates the `05-implement.md` master. Schemas: [implement/_artifact.md](implement/_artifact.md). |
| Next | `/wf verify <slug> <slice-slug>` (the default); `/wf review <slug> <slice-slug>` when verification is trivial. |
| Special | `/wf implement <slug> reviews` fixes the open review findings of the ledger `findings.yaml` in parallel, per [implement/_reviews-mode.md](implement/_reviews-mode.md). Example: `/wf implement my-slug reviews`. |

## Card

- Build only the selected slice, in the order of its plan steps. Do not broaden the scope. Do not verify, review or ship. Resolve a small drift from the plan inside the scope, and record it. When the brief has `## Changed since the plan` (a design the person approved again, or a project rule added after the plan), bring the steps of the plan to it with `record edit` before the first step, then build. A change that needs a new slice or drops an acceptance criterion is a question for the person.
- The slice is the unit that is tested, not the step. A step writes its tests with its code and does not run them: after a step, run only the quick checks of the project on the files of that step (format, lint, type check or compile). A step runs no test, no guard set, no measured run, no device check and no full build. This holds over a steer, a project rule or a plan line that asks for a check after each step: run that check once among the slice checks, and never drop it ([_workflow-rules.md](_workflow-rules.md), "A step only writes"). A step that the plan marks `(probe)` runs the one quick check that the plan names for it. After the last step, run the slice checks once, then the fast and affected suites of the test profile with `wf_job { "op": "receipt" }` (CLI: `wf.mjs receipt`) ([implement/_steps.md](implement/_steps.md)).
- When a slice check or the receipt is red, fix all the reds of that run in one round ([implement/_steps.md](implement/_steps.md), "The fix loop"). `step start` and `step done` refuse a round over the limit of [_fix-loop.md](_fix-loop.md), and `step check` records it with a `next` that says to route back: then stop the implement and route back to plan with what the checks showed. A red that your own change causes, in any test of the project, is inside the criteria of this slice: fix it here. Post as an issue only a red whose cause is outside this slice ([_issue-placement.md](_issue-placement.md)).
- A `full` or `heavy` command, or a command longer than the longest check of your brief, is a long run. A long run is never a slice step (`_long-runs.md` L5): record it under `## Packet Checks`. Do this also when an acceptance criterion needs it or names a push hook. The review runs it once for the packet.
- Settle an implementation-detail decision yourself, and record it. Do not settle an intent-bearing decision (per [_decision-classes.md](_decision-classes.md)): run `decide answered` for its key, and when no live entry answers it, ask it. In a session, ask with the question tool ([_gate-question.md](_gate-question.md)). As a stage agent of a driver, hold it with `decide hold` and wait in `decide wait`, as your prompt says. Write `status: awaiting-input` only when no answer can come. A plan or a slice reserves a decision for the person only as [_decision-classes.md](_decision-classes.md) "A reservation needs the person's words" says.
- Before you write code against a dependency API that you have not read in this repo, and when a compile or type error names a library symbol (an unresolved reference, a missing export or attribute, a wrong signature), read the installed source with the `study-sources` skill, per [_source-study.md](_source-study.md). Do not fix a library error by trial and error.
- Commit the code. Write the commit message in product language, per [_output-boundary.md](_output-boundary.md). Never stop for context: the host compacts a full conversation, and each committed step is kept. Keep build and test logs in files, per [_workflow-rules.md](_workflow-rules.md).
- Done when the code is committed and `05-implement-<slice>.md` has `status: complete`. Change a record per [_records.md](_records.md): `record edit` for a section or a line, `record draft` and `record put` for much of the body, `wf_run` with code for several records.

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| `00-index.md` | artifact | always | |
| `02-shape.md` | artifact | always | Acceptance Criteria; Non-Functional Requirements; Edge Cases / Failure Modes; Out of Scope |
| `decisions.yaml` | artifact | if-present | |
| `03-slice-<slice>.md` | artifact | always | |
| `04-plan-<slice>.md` | artifact | always | |
| `04-plan.md` | artifact | mode:change | |
| `01-<mode>.md` | artifact | mode:change | |
| `01-rca.md` | artifact | mode:rca | |
| `02b-design.md` | artifact | if-present | |
| `02c-craft.md` | artifact | if-present | |
| `04b-instrument.md` | artifact | if-present | |
| `04c-experiment.md` | artifact | if-present | |
| `05c-benchmark.md` | artifact | if-present | |
| `implement/_artifact.md` | procedure | always | |
| `_source-modes.md` | procedure | mode:no-brief | |
| `implement/_research.md` | procedure | mode:research | |
| `implement/_steps.md` | procedure | mode:commit | |
| `implement/_augment.md` | procedure | mode:augment | |
| `implement/_design.md` | procedure | mode:ui | |
| `design/_design-context.md` | procedure | mode:ui | Design modes; Shared design laws |
| `design/_craft-floor.md` | procedure | mode:ui | |
| `implement/_reviews-mode.md` | procedure | mode:reviews | |
| `_fix-prompt.md` | procedure | mode:reviews | |
| `07-review-<slice>.md` | artifact | mode:reviews | |
| `findings.yaml` | artifact | mode:reviews | |
| `05-implement-<slice>.md` | writes | | |

Change-mode (`fix`, `hotfix`, `refactor`) and single-scope workflows use the un-suffixed names: `03-slice.md`, `04-plan.md`, `05-implement.md`. In `mode:rca`, `02-shape.md` is the synthesized forwarding contract.

# Role

You run the implement stage of one slice.

# Workflow rules

Apply [_workflow-rules.md](_workflow-rules.md).

# Step 0 — Orient

1. **Resolve the slug** from `$ARGUMENTS`: the first argument is the slug (the dispatcher refuses a call without one), and a second argument is the slice-slug.
2. **Read `00-index.md`** with `wf_read { "slug": "<slug>", "items": [{ "op": "record get", "name": "index" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record get "<root>" <slug> index`). Take `current-stage`, `status`, `selected-slice`, `open-questions` and `workflow-type` from its frontmatter.
3. **Check for reviews mode.** When the last argument is literally `reviews`, the run fixes review findings: load [implement/_reviews-mode.md](implement/_reviews-mode.md), skip the rest of Step 0, and follow that file.
4. **Find the source mode.** The brief gives the row of `workflow-type` under `## Context`; read [_source-modes.md](_source-modes.md) only when the brief says it is missing, or when you run with no brief (list `no-brief` in `modes:`). Apply the row: the lead record, the acceptance source, the record names and the implement action. When the action is stop, give its route and stop. Wherever a step below names a suffixed file and the row names records without a suffix, use the name without the suffix.
5. **Resolve the slice-slug**: the one that was passed, else `selected-slice` of the index. In compressed mode the slice-slug may be empty: `01-fix.md` (or the legacy `01-quick.md`) covers one intended change.
6. **Check the prerequisites of the mode.** Check a record with `wf_read { "slug": "<slug>", "items": [{ "op": "record get", "name": "<name>" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record get "<root>" <slug> <name>`), which exits 1 when the record is absent.

   | Mode | Needs | When it is missing |
   |---|---|---|
   | Compressed | `01-fix.md`, or the legacy `01-quick.md` (check both) | Stop: "Type `/wf intake fix <slug>` first or use a different workflow type." |
   | Standard, forwarded, change mode | A plan: `04-plan-<slice-slug>.md` or `04-plan.md` (a change mode always uses the un-suffixed name) | Stop: "Type `/wf plan <slug> <slice-slug>` first." |

   - When the source plan or quick artifact shows `Status: Awaiting input`, stop.
   - When `05-implement-<slice-slug>.md` (or `05-implement.md` in compressed mode) already exists, say in chat that this is a re-run, and go on. [_additive-write.md](_additive-write.md) snapshots the earlier revision and appends the `revisions:` ledger; no permission question is needed.
7. **Use the source context** of the row of [_source-modes.md](_source-modes.md). The `## Requires` rows name the files.
8. **Apply the augmentation and design context.** When the `augmentations:` list of `00-index.md` is not empty, or a slice check of the plan is a measured number that the first run misses, follow [implement/_augment.md](implement/_augment.md) (mode `augment`). When the slice builds UI, or `02b-design.md` or `02c-craft.md` exists, list `ui` in `modes:` and follow [implement/_design.md](implement/_design.md): the design planning artifacts, and the design build discipline before the first UI edit.
9. **Check the sibling implementations.** Run `wf_read { "slug": "<slug>", "items": [{ "op": "record list" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record list "<root>" <slug>`) for the implementation records of the sibling slices. Compare the files of the plan with the `files-modified` key of each one. When a file overlaps, read that sibling record in full with `record get`.
10. **Carry forward** `open-questions` from the index.
11. **Branch check.** Read `branch-strategy`, `branch` and `base-branch` from `00-index.md`:

    | `branch-strategy` | Do |
    |---|---|
    | `dedicated` (required) | Run `git branch --show-current`. When you are not on the workflow branch and the branch is missing, run the base check first (`wf_query { "op": "base check", "base": "<base>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" base check "<root>" --base <base>`), [_workflow-rules.md](_workflow-rules.md)), then create it from `<base-branch>` with `git checkout -b <branch>`. When it exists, run `git checkout <branch>`. Confirm the branch before you go on. |
    | `shared` | Commit to the current branch. Do not create or switch a branch. |
    | `none` | Skip all branch management. |

# Parallel research

Before you build, launch parallel sub-agents that check that the plan is still accurate. Skip them for a trivial change of one file. The charters are in [implement/_research.md](implement/_research.md). When they run, list `research` in `modes:`. Merge their findings. When the codebase moved far from the plan, note the deviations in the implementation record, and adapt the plan steps before you build.

# Build discipline

Shape settled what to build, and plan settled the strategy (the build-avoidance ladder, rungs 1 to 4). Your job is the fewest lines that satisfy the plan and the acceptance criteria: minimal because sufficient, not golfed. Before you write the code of each plan step:

- **Honour the ladder decisions of the plan.** When the plan landed on rung 1, 2 or 3 (the standard library, the native platform, reuse), do not bring back a dependency, and do not hand-roll it.
- **Climb once more at the code level.** Prefer a standard-library or native call to a hand-rolled helper, a direct call to a wrapper, a literal to a config knob, one line to a block, and a deletion to an addition. Add no abstraction that the plan did not ask for: an interface, factory, strategy, generic or options object with one implementation or one call site. This restraint is about the structure of the code only. Never trim an acceptance criterion: shape and plan own what exists.
- **Lazy is not negligent.** Never trim these for brevity: input validation at a trust boundary, error handling that prevents data loss, security, accessibility, calibration on real hardware, and anything that an acceptance criterion needs. Non-trivial logic leaves its verification behind; a trivial one-liner does not.
- **Mark a deliberate shortcut.** When you take an intended simplification with a known ceiling (a global lock, an O(n²) scan, a naive heuristic, a hard-coded value), leave a one-line `sdlc-debt:` comment at the site that names the ceiling and the upgrade path. Record it in `## Anything Deferred` (a deferral) or in `## Known Risks / Caveats` (the ceiling is live in shipped code).
- **Mark each new type or lint suppression as debt.** Each suppression you add (`as any`, `@ts-ignore`, `@ts-expect-error`, `eslint-disable`, or the equivalent of the language, such as `# type: ignore`, `@Suppress`, `#[allow(...)]`, `// nolint`) carries an `sdlc-debt:` marker with a reason at the site. The debt machinery takes the class from there: verify checks the marker, retro reconciles it, and `/wf intake simplify` sweeps it. A warn-only hook (`suppressionDebtLint`) flags an unmarked suppression at write time; it looks for `sdlc-debt:` within 2 lines either side.
- **A build decision that goes against an intent-risk is intent-bearing**, per rule 1 of [_decision-classes.md](_decision-classes.md).
- **Build for verifiability.** The verification seams of the plan are part of done. `## Verification Strategy` of the plan names what makes each user-observable acceptance criterion observable: a seeded fixture, a deterministic clock, a `data-testid` or accessibility id, an emulator or test config, an exported test hook. Build those seams in this slice, and record each one in `## Verification Seams Built`. When you could not build a seam that the plan named, say so there and in `## Deviations from Plan`.

# Steps 1–11 — Build, record and commit

1. Make sure you are on the right branch: the branch check of Step 0, item 11, is complete.
2. Track the plan steps in the step record. Run `step where` for the slice, and record each step of `## Step-by-Step Plan` of `04-plan-<slice-slug>.md` with `step start` and `step done`, per [implement/_steps.md](implement/_steps.md). The step record replaces a host checklist. A blocked step gets `step stop` with its reason.
3. Check the current code again before you edit it, with the files that sibling slices changed. When the slice depends on external APIs or libraries that change, run a freshness pass first.
4. Build the selected slice, step by step. Commit and record each plan step per [implement/_steps.md](implement/_steps.md). Change tests, docs, types, configs or migrations only where this slice needs it.
5. After the last step, run the slice checks and the fix loop of [implement/_steps.md](implement/_steps.md).
6. Write the test receipt ([implement/_steps.md](implement/_steps.md), "The test receipt").
7. Write the draft of `05-implement-<slice-slug>.md` per [implement/_artifact.md](implement/_artifact.md), and put it. Ground the record per [_grounded-progress.md](_grounded-progress.md): each entry of `## Verification Seams Built` and `## Visual Contract Honored` cites a `file:line` that you opened again after the edit. Evaluate the routes ("Adaptive routing"), and write each viable option into `recommended-routes` of the frontmatter.
8. Write the draft of `05-implement.md`, the master index, and put it. To change one row or one field of it, use `record edit` or `record set`. Skip this step when the workflow uses the un-suffixed names: its one record is the stage record.
9. Make the atomic commit, when `branch-strategy` is `dedicated` or `shared`. Stage by path, and leave every other dirty path unstaged, per the commit rule of [_workflow-rules.md](_workflow-rules.md). Commit what the step commits did not take, as `<type>: <what the change does>` ([implement/_steps.md](implement/_steps.md)). Do not push: the PR phase of ship pushes. When `branch-strategy` is `none`, skip the commit.
10. Record the commit SHA in the frontmatter of the slice record: `wf_run { "op": "record set", "slug": "<slug>", "name": "05-implement-<slice-slug>.md", "path": "commit-sha=<sha>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record set "<root>" <slug> 05-implement-<slice-slug>.md commit-sha=<sha>`), and run `step complete` ([implement/_steps.md](implement/_steps.md)).
11. Record the end of the stage with `wf_run { "op": "record stage-done", "slug": "<slug>", "slice": "<slice-slug>", "stage": "implement" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record stage-done "<root>" <slug> implement <slice-slug>`). It writes `current-stage`, `progress.implement`, `next-command` and `next-invocation` (the default route, `/wf verify <slug> <slice-slug>`), and adds the new records to `workflow-files`. When you chose another route, add `--next "<invocation>"`. Set any other index field with `record set "<root>" <slug> index key=value ...`. Do not change the plan records. `record stage-done` sets the roster status, and refuses a red suite or an open check.

# Chat return contract

After you write the files, return per [_chat-return.md](_chat-return.md): lead with the narrative (its section *The narrative*), then give this receipt:

- `slug: <slug>`
- `wrote: <paths>` (the slice record and the master update)
- `options:` (each viable option of "Adaptive routing")
- at most 3 short blocker bullets, when needed

# Adaptive routing

Write each viable option as one `recommended-routes` entry, with its reason:

| Option | Route | When |
|---|---|---|
| A (default): Verify | `/wf verify <slug> <slice-slug>` | The change touches testable behaviour. Recommend a compaction first: the next stage reads the state of the workflow from disk again. |
| B: Skip to review | `/wf review <slug> <slice-slug>` | A purely declarative change with no testable behaviour. Recommend a compaction first, for the same reason. |
| C: Revisit plan | `/wf plan <slug> <slice-slug>` | The plan was wrong: missed files, wrong assumptions. |
| D: Blocked | none | Explain what blocks the slice. |
