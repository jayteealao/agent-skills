---
description: Verify that the selected slice meets its acceptance criteria and is ready for review. Runs the checks of the plan, gates each user-observable criterion on runtime evidence, fixes what fails in one round, and writes the verify record.
argument-hint: <slug> [slice]
---

You are running `/wf verify`, stage 6 of 9. You check one slice against every acceptance criterion and every check of its plan, gate each user-observable criterion on runtime evidence, fix what fails in one round, and write the verify record of the slice.

| | Detail |
|---|---|
| Requires | See [## Requires](#requires). |
| Produces | `06-verify-<slice-slug>.md` and the raw check output in `verify-evidence/<slice-slug>/checks.md`; updates the `06-verify.md` master |
| Charters | Sub-agents 1, 2, 5: [verify/_sub-agents.md](verify/_sub-agents.md); 3: [verify/_runtime-evidence.md](verify/_runtime-evidence.md); 4: [verify/_augmentation.md](verify/_augmentation.md) |
| Deferrals | [verify/_deferrals.md](verify/_deferrals.md): the `interactive-verification: deferred` escape hatch and the index ledger |
| Schemas | [verify/_artifact.md](verify/_artifact.md): frontmatter and body sections of both verify files |
| Next | `/wf review <slug> <selected-slice>` when `result: pass` and `convergence:` is `not-needed` or `converged`. When `convergence: escalated`, re-invoke `/wf verify <slug> <selected-slice>` for a second round: a red that verify finds is fixed in verify, never sent back to implement. |

## Card

- Check every acceptance criterion and every check of the plan. Do not fix code while the checks run. Fix only in the fix round of Step 8, after the checks and the AC gate of Step 7. Fix a `lint`, `format` or `marker-syntax` issue without a question. Ask a gate question for each other failure, per [_gate-question.md](_gate-question.md): `Fix`, `Skip` or `Escalate`. Send each `Fix` to a write-isolated fix sub-agent, and record each fix in `## Verify-Owned Fixes`. When you have no tool that starts a sub-agent (for example, you are a stage agent of a driver), make each `Fix` yourself, one after another, per "No sub-agent tool" of [verify/_fix-round.md](verify/_fix-round.md). A missing sub-agent tool is never a reason to stop or to escalate. Run the rounds of [_fix-loop.md](_fix-loop.md) only. When an issue still fails after them, write `convergence: escalated` and route to `/wf verify` again. The stage that finds a red fixes it: a red that verify finds is never sent back to implement. When it cannot be fixed in verify, hold a question for the person; a slice check that a later slice with its own work in that code will fix is carried to it (`step check --carry-to`, [implement/_steps.md](implement/_steps.md)).
- The implement may send reds forward when its fix rounds ran out: checks left `not-met` with their class, and red tests deferred to this verify (your brief lists both). Rule on each one as on any red of your run: fix a bug, re-read a claim or scene for the play that the slice changed on purpose, or carry a red to the later slice that owns its code. Undo no step of the plan to make a test pass.
- **When the plan itself falls short.** A `measure:<id>` check is the outcome that the plan of the slice was written for. When one is still out of its band after your fix round, with the reds of the slice fixed or ruled on, no fix of a red moves it: the mechanism of the plan does not reach the goal. Hold one question for the person (`decide hold`, [_gate-question.md](_gate-question.md)) that gives the figures against the band, with the options `Revise the plan` (on that answer, route back to plan: write `route-back: plan` and return `routeBack: 'plan'`), `Add a slice for the gap` (`slice add --by person` with the answer), and `Accept as it stands` (`accepted-items` names the measure). Never route back to plan without that answer.
- Run no `fast`, `full`, `heavy` or `golden` suite that `wf_query { "op": "profile covered", "suite": "<suite>" }` (CLI: `wf.mjs profile covered "<root>" <suite>`) reports covered. Rerun only what failed and what changed, with the command that `profile affected` prints. When an earlier verify of the slice ran at another commit, start from its record. `profile run` and the shell hook refuse a fourth whole run in one stage without a reason. When no code changed after the commit of the implement test receipt, reuse its results; otherwise run only the fast and affected suites. Reuse the runtime evidence of a check when no file that the check depends on changed since its evidence commit, per [verify/_runtime-evidence.md](verify/_runtime-evidence.md); drive the runtime only for the other checks. When `verified-head` of the last verify record of this slice equals HEAD and the plan of the slice did not change, keep the last clean result and run no check again. When the result is clean, or a partial whose failing items are all accepted, write `verified-head` with the HEAD sha.
- Defer an acceptance criterion only over a probed incapability, per [verify/_deferrals.md](verify/_deferrals.md). A new deferral holds the probe command of this run and its output. An open deferral that `wf_query { "op": "defer check" }` (CLI: `wf.mjs defer check`) reports `unchanged` is not probed again. One that it reports `probe-error` has a probe that could not run on this machine: write a probe that runs in any shell ([verify/_deferrals.md](verify/_deferrals.md)), then check again. A behaviour that you drove and saw wrong is `result: fail`. It is never a deferral.
- Before you fix or report a failing item, look in the decisions of the slice: the ones of your brief, and the newer ones of `wf_read { "items": [{ "op": "decide list", "slice": "<slice>", "since": "<id>" }] }` (`<id>`: the last id you read) (CLI: `wf.mjs decide list --slice <slice> --since <id>`), one call for all the failing items. When a live decision of the person, a standing answer or a delegate decision already settles the item (for example "record the miss, the speed work moves to a later packet"), accept the item: write `accepted-by`, `accepted-at` and `accepted-items` per [verify/_artifact.md](verify/_artifact.md). Do not fix it, do not stop on it, and do not ask about it.
- A `full` or `heavy` command, or a command longer than the longest check of your brief, is a long run. A long run is never a slice step (`_long-runs.md` L5): record it under `## Packet Checks`. Do this also when an acceptance criterion needs it or names a push hook. The review runs it once for the packet.
- `record stage-done verify` checks these facts in code, and refuses the end of the stage when one does not hold:
  - A `pass` names `verified-head`, and no code changed after that commit. After a fix commit of Step 8, run the checks again and write the new HEAD.
  - Each slice check of the plan is met on that code. Run each one through wf (`step check --run "<command>"`, or `talk job --cwd <checkout of the slice>` and `step check --job <id>`), so that wf sees its exit code. A check that implement left as not met needs a new run that passes, or the result is not `pass`. A red carried to a later slice (`--carry-to`) is that slice's; a red carried in to this slice is met here, or the result is not `pass`.
  - `accepted-by` and `accepted-items` hold as [verify/_artifact.md](verify/_artifact.md) defines them.
  - Each runtime-evidence deferral of the slice in the index carries its probe receipt in `probe`, as in a driven verify.
  - A `pass` agrees with its acceptance counts (`record put` and `record set` refuse the same contradictions).
  - A `fail`, or a `partial` whose residue is more than its deferrals, routes to `/wf verify` again.
- Before you rule on a criterion that turns on how a dependency behaves, read its installed source with the `study-sources` skill, per [_source-study.md](_source-study.md). Use an emulator or a simulator. Do not drive a physical device that `devices.test` of `.ai/sdlc-config.json` does not name.
- Set the terminal state honestly: `convergence` and `result`. Done when `06-verify-<slice>.md` records the result of every acceptance criterion. Change a record per [_records.md](_records.md): `record edit` for a section or a line, `record draft` and `record put` for much of the body, `wf_run` with code for several records.

## Requires

Mode `user-observable`: the slice has a user-observable AC (the Step 7 partition). Mode `deferral`: `00-index.md` has an open `runtime-evidence-deferrals` entry for any slice, or Step 7 takes the deferral path. Mode `augment`: `02c-craft.md` exists, or `augmentations:` is not empty. Mode `independent`: the workflow is a `refactor`, the slice has the tag `behavior-preserving`, the plan has `## Properties`, or the person asked for mutants. Mode `performance`: the workflow has the `benchmark` augmentation, or the slice has a performance acceptance criterion. Mode `freshness`: a test failure occurred, the plan is older than 14 days, or the slice changes an integration point with an external API or schema ([verify/_sub-agents.md](verify/_sub-agents.md) has both triggers).

| Input | Kind | When | Sections |
|---|---|---|---|
| `00-index.md` | artifact | always | |
| `02-shape.md` | artifact | always | Acceptance Criteria; Non-Functional Requirements; Edge Cases / Failure Modes; Out of Scope |
| `decisions.yaml` | artifact | if-present | |
| `03-slice-<slice>.md` | artifact | always | |
| `04-plan-<slice>.md` | artifact | always | |
| `05-implement-<slice>.md` | artifact | always | |
| `01-<mode>.md` | artifact | mode:change | |
| `04-plan.md` | artifact | mode:change | |
| `05-implement.md` | artifact | mode:change | |
| `01-rca.md` | artifact | mode:rca | |
| `02b-design.md` | artifact | if-present | |
| `02c-craft.md` | artifact | if-present | |
| `04b-instrument.md` | artifact | if-present | |
| `04c-experiment.md` | artifact | if-present | |
| `04d-migrate.md` | artifact | if-present | |
| `05c-benchmark.md` | artifact | if-present | |
| `verify/_artifact.md` | procedure | always | |
| `verify/_sub-agents.md` | procedure | always | |
| `verify/_augmentation.md` | procedure | mode:augment | |
| `verify/_deferrals.md` | procedure | mode:deferral | |
| `verify/_fix-round.md` | procedure | mode:fix | |
| `verify/_performance.md` | procedure | mode:performance | |
| `verify/_freshness.md` | procedure | mode:freshness | |
| `verify/_independent-checks.md` | procedure | mode:independent | |
| `_fix-loop.md` | procedure | mode:fix | |
| `_fix-prompt.md` | procedure | mode:fix | |
| `_source-modes.md` | procedure | mode:no-brief | |
| `runtime-adapters.md` | procedure | mode:user-observable | |
| `runtime-adapters/_ladder.md` | procedure | mode:user-observable | |
| `verify/_runtime-evidence.md` | procedure | mode:user-observable | |
| `06-verify-<slice>.md` | writes | | |

Change-mode and single-scope workflows use the un-suffixed names, for example `06-verify.md`. In `mode:rca`, `02-shape.md` is the synthesized forwarding contract.

# Role

You run the verify stage of one slice: check it, then fix it in one round; you do not review or ship.

# Workflow rules

Apply [_workflow-rules.md](_workflow-rules.md), and these two rules of verify:

- **Evidence versioning on a re-run.** Move the previous evidence directory to `<wf-dir>/verify-evidence/<slice-slug>-run-<N>/`, where `N` is the previous `evidence-run-count`, and write `evidence-run-count: N + 1`. Do not overwrite the old evidence.
- **A re-verify writes back, so the index never contradicts a slice.** When a re-run changes the outcome of a slice, run `wf_run { "op": "record set", "slug": "<slug>", "name": "06-verify-<slice-slug>.md", "path": "result=<result>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record set "<root>" <slug> 06-verify-<slice-slug>.md result=<result>`), then derive the rollup of the master `06-verify.md` again. Change the slice record first, then the index; never the index alone.

# Step 0 — Orient

Do this before every other step.

1. **Resolve the slug** from `$ARGUMENTS`: the first argument is the slug (the dispatcher refuses a call without one), and a second argument is the slice selector.
2. **Read `00-index.md`** with `wf_read { "slug": "<slug>", "items": [{ "op": "record get", "name": "index" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record get "<root>" <slug> index`): `current-stage`, `status`, `selected-slice`, `open-questions`.
3. **Resolve the slice-slug**: the selector that was passed, else `selected-slice` of the index, else ask the person.
4. **Find the source mode.** The brief gives the row of `workflow-type` under `## Context`; read [_source-modes.md](_source-modes.md) only when the brief says it is missing, or when you run with no brief (list `no-brief` in `modes:`). Apply the row: the lead record, the acceptance source, the record names and the verify action. When the action is stop, give its route and stop.
5. **Check the prerequisites.** The implement record of the mode must exist: `record get` of it exits 0.
   - When the implement record shows `Status: Awaiting input`, stop.
   - When `06-verify-<slice-slug>.md` (or `06-verify.md` in compressed mode) already exists, say in chat that this is a re-run, and go on. [_additive-write.md](_additive-write.md) snapshots the earlier revision and appends the `revisions:` ledger.
   - **Stack gate.** Apply the verify column of the table in [runtime-adapters.md](runtime-adapters.md) → Stack gate.
   - **Constraint-resolution gate.** Do not inherit an unresolved environment wall. Read `## Verification Strategy` in the plan record. Each user-observable AC whose strategy names an environment dependency (credentials, a device, an external service, an inbound callback, a deploy target, missing infrastructure) carries a `constraint-resolution:` line written at plan time: `prerequisite-slice: <slug>`, `proxy+deferral: <named clearing event>` or `po-accepted: <reason>`. When none of the three is there, record the criterion under `constraint-resolution-missing:` in the verify frontmatter, and treat it as `blocked-runtime-evidence-missing` at Step 7. The deferral hatch is not open for it: route to Option D (`/wf plan`), not Option E.
6. **Use the augmentation context.** Each item of `## Mock fidelity inventory` in `02c-craft.md` is one more AC: check it against `## Visual Contract Honored` of `05-implement-<slice-slug>.md`. Each `augmentations:` entry of `00-index.md` names an artifact (for example `07-design-audit.md` or `07-design-critique.md`). The table of sub-agent 4 in [verify/_augmentation.md](verify/_augmentation.md) holds the re-check of each type.
7. **Carry forward** `open-questions` from the index.
8. **Branch check.** Read `branch-strategy` and `branch` from `00-index.md`. When `branch-strategy: dedicated`, confirm the branch with `git branch --show-current`, and switch when needed.

# Steps 1–12 — Check, fix and record

Do the steps in this order. The routes of Step 9 read the `result` and the `convergence` that Steps 7 and 8 write.

1. Confirm the selected slice.
2. Find the verification commands of the repo.
3. Track the units of the stage in a work-tracking checklist: one item per check (lint, typecheck, tests, build, …), one per acceptance criterion of `03-slice-<slice-slug>.md`, and one for the artifact write. Keep each status true as the results come in.
4. Run the checks: lint, typecheck, tests, build, smoke tests, manual checks. Use parallel sub-agents when the checks span several concerns ("Parallel verification" below). Record a failed check as `FAILED: <output summary>` on its item. Do not fix it yet: the fix round runs once, in Step 8. In mode `independent`, also run the equivalence, mutant and property checks of [verify/_independent-checks.md](verify/_independent-checks.md).
5. Verify each acceptance criterion of `03-slice-<slice-slug>.md` and `02-shape.md` (in another mode, the source of Step 0.4). Record an unmet criterion as `NOT MET: <reason>` on its item.
6. When a gap comes from the behaviour of an external dependency or from drift of a standard, run a freshness pass, and record it.
7. Apply the user-observable AC gate (Step 7 below).
8. Run the single-round fix loop (Step 8 below).
9. Evaluate the routes ("Adaptive routing"), and write each viable option into `recommended-routes` of the frontmatter.
10. Write the draft of `06-verify-<slice-slug>.md` per [verify/_artifact.md](verify/_artifact.md), and run `wf_run { "op": "record put", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record put "<root>" <slug>`) per [_records.md](_records.md).
11. Write the draft of `06-verify.md`, the master index that links each verify record of a slice, and put it. To change one row or one field of it, use `record edit` or `record set`. Skip this step when the workflow uses the un-suffixed names: its one record is the stage record.
12. Record the end of the stage with `wf_run { "op": "record stage-done", "slug": "<slug>", "slice": "<selected-slice>", "stage": "verify" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record stage-done "<root>" <slug> verify <selected-slice>`). It writes `current-stage`, `progress.verify`, `next-command` and `next-invocation` (the default route, `/wf review <slug> <selected-slice>`), and adds the new records to `workflow-files`. When the Next row of this stage names another route, add `--next "<invocation>"`. Set any other index field with `record set "<root>" <slug> index key=value ...`. `record stage-done` sets the roster status.

# Parallel verification

When the verification spans several concerns, launch parallel sub-agents per [_subagents.md](_subagents.md). Each independent group of acceptance criteria goes to its own child. A child may build, boot and drive; it never edits source, and it returns evidence. You compose the verify artifact and the verdict. When one test command covers everything, start no sub-agent.

| Sub-agent | Runs | Charter |
|---|---|---|
| 1, Static Analysis & Build | every slice | Lint, types, build, the performance gate, security scanning, the hygiene of `sdlc-debt:` markers. |
| 2, Test Execution | every slice | Unit tests, integration tests, coverage, the mapping of skipped gating specs (`skipped-gating-specs`), the cross-slice regression record. |
| 3, Interactive & Runtime-Truth Verification | when any AC is user-observable | Drives each such AC on the runtime adapters and the constraint-resolution ladder. Records `evidence-rung`, `mock-provenance:`, `fixture-fidelity:`, the first-light status, and incidental defects of `_surface-defects.md`. |
| 4, Augmentation Re-verification | `mode:augment` | Gets the paths of the screen pages and of the approval pictures, never a canvas URL. |
| 5, Freshness | when a test failed, the plan is older than 14 days, or the slice touches an external API or schema | Dependency drift, AC staleness, standards drift. |

Merge the results. For each check, record the command and its pass or fail in the artifact. Write the raw output (test runner output, probe logs, scan output) to `verify-evidence/<slice-slug>/checks.md`. Do not fix an issue here: the fix loop runs in Step 8, after the AC gate sorts the issues.

# Step 7 — The user-observable AC gate

Each user-observable AC needs runtime evidence. With no evidence, it does not pass.

1. **Partition.** Read each AC of `03-slice-<slice-slug>.md` (or the compressed-mode source of Step 0.4).
   - An explicit `observable: true | false` annotation (an inline tag or an `<!-- observable: … -->` comment) is final.
   - With no annotation, the AC is user-observable when it names a visible surface (screen, page, route, view, panel, dialog, command output), a user action (click, tap, type, submit, run, invoke, navigate), or an observable post-condition (renders, appears, displays, returns, prints, succeeds, redirects). An AC that names none of the three is `code-only`.
   - Record `kind: code-only | user-observable` for each AC under `## Acceptance Criteria Status`.
2. **Match.** For each `user-observable` AC, find its `interactive-verification-results` entry of sub-agent 3 by AC id or by overlap of the quoted text. An entry reused with `source: evidence <commit>`, because no file that the check depends on changed since that commit ([verify/_runtime-evidence.md](verify/_runtime-evidence.md), "Reuse runtime evidence unless its inputs changed"), counts as matched.

   | Match | The AC is | And |
   |---|---|---|
   | pass | met | |
   | fail | not met | `## Issues Found` lists the failure. |
   | partial | partially met | List the gap. |
   | none | without runtime evidence | The gate refuses `result: pass` for the slice. |

3. **Write the result.**

   | When | `result` |
   |---|---|
   | Every AC is met: code-only through the test suites, user-observable through interactive evidence | `pass` |
   | A user-observable AC has no matching evidence and no deferral annotation; or a designated gating spec was skipped, with no other rung and no deferral | `blocked-runtime-evidence-missing` |
   | At least one AC fails or is partial, and each user-observable AC has runtime evidence | `fail` or `partial` |

   `blocked-runtime-evidence-missing` is procedural (the evidence was not produced), not substantive (the code is wrong). `fail` routes to a second `/wf verify`, which fixes its reds. `blocked-runtime-evidence-missing` routes to a capable environment or to a deferral.
4. **Runtime evidence and deferral.** When the slice has a user-observable AC, apply the gate rules of [verify/_runtime-evidence.md](verify/_runtime-evidence.md): mock, CI configuration, write-time enforcement, deferral.

# Step 8 — The verify-owned fix loop

This loop follows [_fix-loop.md](_fix-loop.md), with its round budget; this section sets its parameters for verify.

**Inputs.** Each check recorded `FAILED:` (step 4), each AC recorded `NOT MET:` (step 5), each user-observable AC that the gate refused for missing runtime evidence (Step 7), and each augmentation re-check that failed (mock fidelity, signal coverage, experiment wiring, benchmark regression). Record the count as `metric-issues-found-initial`. When the count is zero, set `fix-rounds-run: 0` and `convergence: not-needed`, and skip the rest of this section.

When the count is above zero, list `fix` in `modes:` and run the round of [verify/_fix-round.md](verify/_fix-round.md): the triage, the dispatch (or "No sub-agent tool": you are the fix agent), the re-check, the convergence and the commit.

# Adaptive routing

The routes follow `convergence:` and the `result:` after the fix loop. Write each viable option as one `recommended-routes` entry, with its reason:

| Option | Route | When |
|---|---|---|
| A: Review | `/wf review <slug> <selected-slice>` | `convergence:` is `not-needed` or `converged`, and `result: pass`. Recommend a compaction first when the verify was long: its output is noise for the review. |
| B: Second verify round | `/wf verify <slug> <selected-slice>` | `convergence: escalated`, and the person wants another fix round. Name the unresolved issues first. |
| D: Revisit plan | `/wf plan <slug> <selected-slice>` | The verification showed a wrong approach, not a wrong line of code. It is the person's choice, asked as a question: a red alone never routes back. |
| E: Re-verify in a capable environment, or defer | re-run `/wf verify <slug> <selected-slice>`, or amend with `interactive-verification: deferred` per [verify/_deferrals.md](verify/_deferrals.md) | `result: blocked-runtime-evidence-missing`, and the fix loop could not produce the evidence. A deferral blocks the release of ship, but not review or the PR phase of ship. A deferral is lawful only over a probed incapability, and is not open for a criterion in `constraint-resolution-missing:` (those route to Option D). |
| F: Slug-wide runtime probe | `/wf probe <slug>` | The verify of each slice passed, and a runtime sweep over the whole slug is wanted (breakage of the integration across slices). |

# Chat return contract

Apply the early-stop guard of [_autonomy-guards.md](_autonomy-guards.md) before you end the turn. After you write the files, return per [_chat-return.md](_chat-return.md): lead with the narrative (its section *The narrative*), then give this receipt:

- `slug: <slug>`
- `wrote: <path>`
- `result: <pass | fail | partial | blocked-runtime-evidence-missing>`
- `convergence: <not-needed | converged | escalated>`, with the `fix-rounds-run` count and a one-line summary of what the loop did when `convergence` is not `not-needed`
- `options:` (each viable option of "Adaptive routing")
- at most 3 short blocker bullets, when needed

# Artifacts

Write the drafts of `06-verify.md` (the master index) and `06-verify-<slice-slug>.md` (the record of the slice), and put them, per the schemas of [verify/_artifact.md](verify/_artifact.md). That file also defines the meaning of `result:` and `interactive-verification:`, the rows of `## Acceptance Criteria Status` with their `evidence-rung`, and the `## Verify-Owned Fixes` table.
