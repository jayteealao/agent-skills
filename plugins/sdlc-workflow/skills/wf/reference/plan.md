---
description: Write implementation plans, or review and fix them. The first call on a slice writes its plan. A later call reviews the plan against the current code and records, and fixes what it finds. Works on one slice, on all slices in parallel, or on feedback that the person gives.
argument-hint: <slug> [<slice> [guidance or fix instructions] | all]
---

You are running `/wf plan`, stage 4 of 9. It writes a step-by-step plan per slice, or reviews and fixes an existing one.

| | Detail |
|---|---|
| Produces | `04-plan.md` (master) + `04-plan-<slice-slug>.md` per planned slice |
| Next | `/wf implement <slug> <slice-slug>` |

## Card

- Research the code first. Then write a plan that a builder can follow step by step: each step names its files and its done check. Before a plan step calls a dependency, framework or SDK whose exact API you have not read in this repo, read its installed source with the `study-sources` skill, per [_source-study.md](_source-study.md). Do not plan from a remembered API.
- A slice has no more steps than the step limit of the project (`slices.maxSteps` of `.ai/sdlc-config.json`, default 20). Above it, route back to slice: `/wf slice` cuts the slice with `slice split` ([slice.md](slice.md)). `record put` of the plan also warns, without refusing, when the plan has more steps than the size label of the slice (a slice that outgrew its cut is one to split), and when its code files spread over many folders: tests and claims of other areas read them, and their reds come back to this slice. Split the slice by mechanism, or list the reads that other tests will see change under `## Slice Checks`. The slice is the unit that is tested: its tests run once, after the last step, because a test run in each step repeats the slice checks at the cost of a run per step. The done check of a step is a static check: the named files changed and the tree compiles. A step runs no test, [guard set](_long-runs.md), measured run or device check: put each one under `## Slice Checks`. When a steer, a project rule or the slice asks for a check after each step, write it once under `## Slice Checks`, over every file that the steps change (each crate, module or package that any step touches), so the slice checks cover all that the step checks would have caught. Mark a step `(probe)` only when the content of the next step depends on the result of one check, or when the later steps build on the step and a fault in it would cost them their work; name that check as its done check. The check of a probe step is quick: one narrow test or filter on the files of the step, within the slice-check budget of the test profile (`budget.slice`; 2 minutes when the profile sets none). It is never a full suite, a full build, a measured run or a device check.
- Settle an implementation-detail decision yourself and record it. Do not settle an intent-bearing decision (per [_decision-classes.md](_decision-classes.md)): run `decide answered` for its key, and when no live entry answers it, ask it. In a session, ask with the question tool ([_gate-question.md](_gate-question.md)). As a stage agent of a driver, hold it with `decide hold` and wait in `decide wait`, as your prompt says. Write `status: awaiting-input` only when no answer can come. Record each choice that you settle in `## Assumptions`, with the reason. A plan or a slice reserves a decision for the person only as [_decision-classes.md](_decision-classes.md) "A reservation needs the person's words" says.
- A slice check runs the tests of the slice, a guard set, a measured run or a device check. Its command names its filter: a test path, `-p <crate>`, `--tests <class>`, or the command that `wf_query { "op": "profile affected" }` (CLI: `wf.mjs profile affected`) prints. `record put` refuses a slice check that is a bare suite command of the profile. The receipt then runs the `fast` and `affected` suites of the test profile. Do not plan a `full` or `heavy` command, a push hook, or a command that takes longer than `budget.slice` of `wf_run { "op": "profile budget" }` (CLI: `wf.mjs profile budget`) (else the time box of the profile) as a slice check. Name it under `## Packet Checks` of the plan: the review runs it once for the packet. A long run is never a slice step ([_long-runs.md](_long-runs.md) L5): put it under `## Packet Checks` or a [boundary check](_long-runs.md), with its pilot measurement.
- Do not write product code, and do not edit files other than the plan records. Your only output is the plan records and the chat summary. Change a record body with `record draft` and `record put`, and several records with `wf_run` code, per [_records.md](_records.md).
- Done when `04-plan-<slice>.md` has `status: complete` and `has-blockers: false`.

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| `00-index.md` | artifact | always | |
| `02-shape.md` | artifact | always | |
| `decisions.yaml` | artifact | if-present | |
| `03-slice.md` | artifact | if-present | |
| `03-slice-<slice>.md` | artifact | if-present | |
| `04-plan.md` | artifact | if-present | Sibling Plans |
| `02b-design.md` | artifact | if-present | |
| `02c-craft.md` | artifact | if-present | |
| `design/_lane.md` | procedure | always | UX impact; The human rule |
| `design/_design-context.md` | procedure | mode:design | Design modes; Shared design laws |
| `plan/_design.md` | procedure | mode:design | |
| `plan/_research.md` | procedure | mode:research | |
| `plan/_augmentations.md` | procedure | mode:augmentations | |
| `plan/_parallel.md` | procedure | mode:parallel | |
| `plan/_review-fix.md` | procedure | mode:review-fix | |
| `plan/_verification-strategy.md` | procedure | mode:user-observable | |
| `runtime-adapters/_ladder.md` | procedure | mode:user-observable | |
| `augment/instrument.md` | procedure | mode:instrument | |
| `augment/experiment.md` | procedure | mode:experiment | |
| `augment/migrate.md` | procedure | mode:migrate | |
| `augment/benchmark.md` | procedure | mode:benchmark | |
| `augment/profile.md` | procedure | mode:profile | |
| `augment/tune.md` | procedure | mode:tune | |
| `augment/codemod.md` | procedure | mode:codemod | |
| `04-plan-<slice>.md` | writes | | |
| `04-plan.md` | writes | | |

`mode:design` rows apply when `design/_lane.md` says design is needed. An augmentation row applies when `augmentations-needed` of `02-shape.md` names its type. List in `modes:` each mode that you run (`research`, `augmentations`, `parallel`, `review-fix` and each augmentation type), so its row loads its file. A single-scope workflow writes only `04-plan.md`.

# Workflow rules
Apply [_workflow-rules.md](_workflow-rules.md), [_records.md](_records.md), [_decisions.md](_decisions.md) and the failure rule of [_host-invocation.md](_host-invocation.md). `<wf>` below stands for `node "<skill-dir>/scripts/wf.mjs"`.

# Step 0 — Orient
1. The first argument is the slug; the dispatcher refuses a call without one. The second argument, when given, is a slice-slug or the word `all`.
   - When `03-slice.md` exists and the second argument is neither `all` nor a slice of its roster, write no plan file and stop: *"Unknown slice `<name>` in `<slug>`. Did you mean `<best-match>`? Retry: `/wf plan <slug> <best-match> <text>`"*. The best match has a Levenshtein distance of 2 or less, or is a substring.
2. Read the index with `wf_read { "slug": "<slug>", "items": [{ "op": "record get", "name": "index" }] }` (CLI: `<wf> record get "<root>" <slug> index`). Take `current-stage`, `status`, `selected-slice` and `open-questions`.
3. Check the prerequisites:

   | Finding | Do |
   |---|---|
   | `record get` of `02-shape.md` exits 1 | Stop. Tell the person which command to run first. |
   | `record get` of `03-slice.md` exits 1 | A single-scope workflow: use single plan mode. |
   | A prerequisite shows `Status: Awaiting input` | Stop. |
   | `current-stage` is past plan | Say in chat that this is a re-run, and go on without asking: [_additive-write.md](_additive-write.md) snapshots the earlier revision and appends the `revisions:` ledger. |
   | The index shows `review-scope-confirmed: false` (the skip-to-plan path) | Set `review-scope-confirmed=true`, and `review-scope=slug-wide` unless `record list` names a `07-review*` record, in one `wf_run { "op": "record set", "slug": "<slug>", "name": "index", "path": ["review-scope-confirmed=true", "review-scope=slug-wide"] }` call (CLI: `<wf> record set "<root>" <slug> index review-scope-confirmed=true review-scope=slug-wide`). Ask nothing: there is one review per work packet. |

   Stack gate: Apply the plan column of the table in [runtime-adapters.md](runtime-adapters.md) → Stack gate.
4. When design is needed, read the design context: its `mode:design` row loads [plan/_design.md](plan/_design.md).

5. Design gate. Apply the human rule of [design/_lane.md](design/_lane.md): when design is needed and not settled, stop with `status: awaiting-input`, and route to `/wf design <slug>`. Plan never writes `02c-craft.md`. Write `## Design Components` per the `plan` duty of the lane.
6. Find the planning mode. Run `wf_read { "slug": "<slug>", "items": [{ "op": "record list" }] }` (CLI: `<wf> record list "<root>" <slug>`) to see which plan records exist, then take the first row that matches:

   | | Arguments and records | Mode |
   |---|---|---|
   | a | `all`, and `04-plan.md` exists with linked per-slice plans | review-all |
   | b | `all`, and no plan exists | parallel plan |
   | c | a slice-slug with text after it, and `04-plan-<slice-slug>.md` exists | directed fix |
   | d | a slice-slug with no text after it, and `04-plan-<slice-slug>.md` exists | auto-review |
   | e | a slice-slug and no plan | single plan |
   | f | no second argument | Use `selected-slice` from the index. When it is missing and slices exist, choose the best first slice from `03-slice.md`, or ask the person. Then apply (d) or (e). |
   | g | no slices | Single plan mode for the whole shaped spec. When `04-plan.md` exists, auto-review (d). |

   In single plan mode (e), the text after the slice-slug is planning guidance: record and use it per [plan/_research.md](plan/_research.md) → Planning guidance.
7. Check the sibling plans: read the `## Sibling Plans` table in `04-plan.md`, or, when it is missing, the `files:` and `edges:` of each `04-plan-<slice-slug>.md`. Read a sibling plan in full with `record get` of `04-plan-<slice-slug>.md` when one of these holds:
   - It shares a file with the `## Likely Files / Areas to Touch` of this slice, or with the files of the draft plan.
   - One of its `edges` touches such a file.
   - This slice lists it in `depends-on`.

   Repeat the check after the research, against the files of the draft plan. When this slice needs another slice built first, add the order: `wf_run { "op": "campaign slice-order", "slug": "<slug>", "slice": "<this slice>", "after": "<the other slice>", "why": "<the reason>", "word-add": "add" }` (CLI: `node "<skill-dir>/scripts/campaign.mjs" slice-order "<root>" <slug> add --slice <this slice> --after <the other slice> --why "<the reason>"`).
8. Carry `open-questions` forward from the index.

# The run, in order
1. Take the planning mode of Step 0, item 6.
2. Run the mode:

   | Mode | Do |
   |---|---|
   | single plan | Run the research and the discovery ([plan/_research.md](plan/_research.md), `mode:research`), and the augmentations when `augmentations-needed` of `02-shape.md` names a type ([plan/_augmentations.md](plan/_augmentations.md), `mode:augmentations`). Merge the research into `## Current State`, `## Likely Files / Areas to Touch` and `## Freshness Research`. Write a minimal plan that a builder can run, as the draft of `04-plan-<slice-slug>.md`, and put it. Get the master `04-plan.md`, update it, write its draft and put it. |
   | parallel plan | Follow [plan/_parallel.md](plan/_parallel.md) (`mode:parallel`). Only you write `04-plan.md`. |
   | directed fix, auto-review, review-all | Follow [plan/_review-fix.md](plan/_review-fix.md) (`mode:review-fix`), under [_additive-write.md](_additive-write.md): the body stays the current truth, and a plan that does not change gets no snapshot and no ledger entry. |

3. Evaluate the [Adaptive routing](#adaptive-routing). Write every viable option into the `recommended-routes` frontmatter.
4. Write the draft of each plan record, and put it.
5. Record the end of the stage: `wf_run { "op": "record stage-done", "slug": "<slug>", "slice": "[<slice-slug>]", "stage": "plan" }` (CLI: `<wf> record stage-done "<root>" <slug> plan [<slice-slug>]`). Give the slice for a plan of one slice, and no slice for a plan of every slice. It writes the index fields of the stage, with the default route `/wf implement <slug> <slice-slug>`; for another route, add `--next "<invocation>"`.
6. Whenever a per-slice plan changes, rebuild the `## Sibling Plans` table of the master.

# Adaptive routing
Write every viable option as one `recommended-routes` entry, with its reason:

| Option | Invocation | When |
|---|---|---|
| A: Implement (default) | `/wf implement <slug> <slice-slug>` | The plan is complete. Recommend a compaction first. |
| B: Implement all, in sequence | `/wf implement <slug> <first-slice-slug>` | Every slice is planned. |
| C: Revisit slice | `/wf slice <slug>` | The slice boundaries are wrong. |
| D: Revisit shape | `/wf intake <slug> shape` | The spec is incomplete or contradicts itself. |

# Chat return contract
After you write the files, return per [_chat-return.md](_chat-return.md): the narrative, then the receipt: `slug:`, `wrote:` (every plan file), `options:` (every viable next option of Adaptive routing), and at most 3 blocker bullets, when needed.

# Artifacts

`04-plan.md` (the master index). Frontmatter: `schema: sdlc/v1`, `type: plan-index`, `slug:`, `status: complete`, `stage-number: 4`, `created-at:`, `updated-at:`, `planning-mode: <single|all>`, `slices-planned:`, `slices-total:`, `implementation-order: [<slice-slug>, …]`, `conflicts-found:`, `tags: []`, `refs:` (`index: 00-index.md`, `slice-index: 03-slice.md`), `next-command: wf-implement`, `next-invocation: "/wf implement <slug> <first-slice-slug>"`, `recommended-routes:` (Option A `/wf implement <slug> <first-slice-slug>` with `default: true`; Option C `/wf slice <slug>` when cohesion issues exist). Body: `# Plan Index`, then:
- `## Sibling Plans`: one row per existing `04-plan-<slice-slug>.md`: `| Slice | Files | Edges | Depends on |`. Files lists each `files[].path` of its frontmatter, Edges each `edges[]` entry as `from → to (kind)`, and Depends on copies the `depends-on` of the slice from `03-slice.md`.
- `## Slice Plan Summaries` (for each slice: the strategy and the key risk), `## Cross-Cutting Concerns`, `## Integration Points Between Slices`, `## Recommended Implementation Order` (with the reasons), `## Conflicts Found`, `## Freshness Research`.

`04-plan-<slice-slug>.md` (the per-slice plan). Frontmatter:

```yaml
---
schema: sdlc/v1
type: plan
slug: <slug>
slice-slug: <slice-slug>
status: complete
stage-number: 4
created-at: "<iso-8601>"
updated-at: "<iso-8601>"
metric-files-to-touch: <N>
metric-step-count: <N>   # record put counts the steps of the body and writes this
has-blockers: false
revision-count: 0   # every write sets this to the number of revisions: entries
revisions: []   # reason-centric ledger per _additive-write.md; one entry per re-run that changed the plan
tags: []
files: []      # Step F: each file that the plan changes
edges: []      # Step F: each cross-file link that the change depends on
stack-source: <confirmed|unconfirmed-auto-detect>   # from 00-index.md stack.user-confirmed; downstream stages may refuse `unconfirmed-auto-detect`
refs: { index: 00-index.md, plan-index: 04-plan.md, slice-def: 03-slice-<slice-slug>.md, siblings: [04-plan-<other>.md], implement: 05-implement-<slice-slug>.md }
next-command: wf-implement
next-invocation: "/wf implement <slug> <slice-slug>"
recommended-routes:            # Adaptive routing options A–D, when applicable
  - invocation: "/wf implement <slug> <slice-slug>"
    reason: "<one phrase>"
    default: true
---
```

Body sections, in order:
- `# Plan: <slice-name>`, then `## Current State`.
- `## Simplicity Ladder` and `## Applied Learnings`: from the research, per [plan/_research.md](plan/_research.md) → The research sections. A plan that ran no research keeps them as they are.
- `## Likely Files / Areas to Touch`: `path/or/module: why`.
- `## Proposed Change Strategy`. When an NFR is the reason for a mechanism choice, quote its charter ranking from the `## Non-Functional Requirements` of `02-shape.md` (`yields-to: C<n>` or `outranks: C<n> (PO-ratified)`). An unranked NFR that narrows a charter commitment is intent-bearing: classify it per [_decision-classes.md](_decision-classes.md) and route it to the person; on an autonomous run it is a stop condition.
- `## Design Components`, only when design is needed: per [plan/_design.md](plan/_design.md) → Design Components.
- A step that leaves a hook comment for a later packet names the packet by its key (`packet <key>`), never by its order number, and the slice record lists it in `hooks` ([slice.md](slice.md)).
- Plan a step "regenerate the golden files" only in the slice whose change needs new golden files; else the review makes them once for the packet. Each regeneration costs hours, and `profile run golden` refuses it in any other slice.
- `## Step-by-Step Plan`: one numbered item per step, in work order. Each step names its files and its done check: `` 1. **<title>** — files: `<path>`. Done when: `<static check>` passes. `` The done check is the cheapest static check on the files of the step, never a test run (Card). A probe step has the mark `(probe)` and one check: `` 4. **<title>** (probe) — files: `<path>`. Done when: `<the one check>` passes. `` A step that makes stored results again (snapshots, golden results, pins) or takes a measurement has the mark `(after-merge)` after its title: `` 5. **<title>** (after-merge) — files: … ``. Before that step, implement merges the fix commits of the verify that runs beside it ([implement/_steps.md](implement/_steps.md), "Step commits", item 2). `record put` refuses a plan that has more steps than the limit, or a step whose done check runs a test without the mark `(probe)`.
- `## Slice Checks`: each check that the slice runs once, after its last step: the tests of the slice, and each guard set, measured run or device check of the slice, one line each as `` - <name>: `<command>` ``, with `(optional)` after the name of a check that may stay unrun. A bullet with no command in a code span is not a check: `record put` warns about it. Keep prose out of the list. Implement runs them before the receipt ([implement/_steps.md](implement/_steps.md), "The slice checks").
- `## Packet Checks`: each check that is too slow for a slice step (the Card), with its pilot measurement for a long run. The review runs each one once for the packet.
- `## Properties`, only when the slice changes a parser, a codec or serializer, a state machine, a scheduler, pricing or maths, a normalizer, or an idempotent transform: one rule per line that holds for every input, per [verify/_independent-checks.md](verify/_independent-checks.md) → Properties. Other code gets no section and no note.
- `## Handover` (required): the exact files and symbols to change (`path` → `symbol()`), the test command, and the decisions already made, each with its source.
- `## Verification Strategy`: see [Verification Strategy](#verification-strategy) below.
- `## Test / Verification Plan`:
  - `### Automated checks`: lint and typecheck, unit, integration.
  - `### Interactive verification (human-in-the-loop)`: for each user-observable criterion, the exact drive, per [plan/_verification-strategy.md](plan/_verification-strategy.md) → The interactive drive. With no interactive verification, write "Automated only — [reason]".
- `## Risks / Watchouts`, `## Dependencies on Other Slices`, `## Assumptions`, `## Blockers`, `## Freshness Research`. Write no `## Revision History`; the revisions live in the `revisions:` ledger.

## Verification Strategy
Take the acceptance criteria and their `verify:` stubs from `03-slice-<slice-slug>.md`. With no user-observable criterion, write "No user-observable AC — automated only." Otherwise its `mode:user-observable` row loads [plan/_verification-strategy.md](plan/_verification-strategy.md): one row per user-observable criterion, the force-scope rule (a hard gate: the plan is not complete while a named environment dependency has no `constraint-resolution:` line) and the rules for outcome metrics, mandated mitigations and tooling.

## Step F — The files and edges of the plan
Each per-slice `04-plan-<slice-slug>.md` carries `files:` and `edges:` in its frontmatter. The master `## Sibling Plans` table and the plan freshness check of the yolo driver read them. A plan that changes no file sets `files: []` and `edges: []`.

- `files:`: one entry for each file that the plan changes: `path` and `status` (`new | modified | deleted | external`).
- `edges:`: one entry for each cross-file link that the change depends on: `from`, `to`, and `kind` (`import | replaces | calls | extends | crosses-service`). An edge names files.

Do not write `modules`, `loc`, `delta`, `imports`, `planned_change`, `history` or `lanes`; older plans carry them.
