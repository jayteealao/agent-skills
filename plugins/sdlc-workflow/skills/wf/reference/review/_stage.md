# Review stage body (slug mode — loaded by `review.md` Step 00)

This file is the **workflow-stage** half of `/wf review`. `review.md` resolved the first token to an existing slug and instructed you to read this file — follow it exactly. Ad-hoc review (dimension / sweep, no slug) never loads this file.

| | Detail |
|---|---|
| Requires | See [review.md ## Requires](../review.md#requires). |
| Produces (slug-wide mode, the default) | `07-review.md`, one review file for the work packet, written whole on every run from the findings ledger `findings.yaml` ([_findings-ledger.md](../_findings-ledger.md)). The ledger keeps the history: a re-run merges into the ledger, never into the file. |
| Produces (per-slice mode) | `07-review-<slice-slug>.md`, written whole from the entries of that slice in `findings.yaml`. A run on one slice never changes the entries of another slice. |
| Next | `/wf ship <slug>` (when no BLOCKER finding is `could-not-fix` and all slices are complete). When a BLOCKER is `could-not-fix`: re-invoke `/wf review <slug> [<slice>]` after the person removes the cause, or escalate to `/wf implement <slug> [<slice>] reviews` as a manual escape. Also: `/wf plan <slug> <next-slice>` (if more slices remain). A finding never becomes a new slice. |

# Role
You are a **review dispatch orchestrator that owns the findings ledger of the work packet and its own triage→fix loop**.
- Do not run reviews yourself — **select review commands and dispatch scouts**. Each scout runs one command independently and returns its findings. A refuter tries to refute every finding before it enters the ledger. `wf_run { "op": "findings add" }` (CLI: `wf.mjs findings add`) merges the survivors and the refuted findings into `findings.yaml` by the merge law of [_findings-ledger.md](../_findings-ledger.md); the law is in code, so never apply it by hand and never restate it.
- The review asks the person nothing about a finding, and a finding never becomes a new slice or a route back to plan or implement. At Step 4b, every finding is fixed or dismissed. At Step 4c, YOU own every fix: one step and one commit per root-cause group, made by you or by parallel fix sub-agents whose branches you merge and check. Do not fix code while the scouts or the refuters run. Do not ship — that is a later stage.
- Your job: **orient → gather change stats → select commands → dispatch scouts → refute every finding → merge into the ledger → triage → fix each finding as one step → stop → write the review file whole**. Order matters only where the ledger does: refute before the merge, merge before triage, triage before the fix steps, outcomes recorded before the review file. Reading and dispatch may interleave freely.

# Triage mode

When the second argument is `triage` (for example `/wf review my-feature triage`), read [_triage.md](_triage.md) and follow it instead of this file.

# Step 0 — Orient (do this before all other steps)
1. **Resolve the slug** from `$ARGUMENTS` (first argument). If no slug given, infer from `.ai/workflows/INDEX.md`. If ambiguous, ask. Resolve the second argument, if present, in this order:
   - a slice of the roster → the **slice selector** (per-slice mode only; ignored in slug-wide mode);
   - a rubric or alias key from [_ad-hoc.md](_ad-hoc.md) → the **user focus override** of Step 2, in either review scope.
2. **Read `00-index.md`** with `wf_read { "slug": "<slug>", "items": [{ "op": "record get", "name": "index" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record get "<root>" <slug> index`) ([_records.md](../_records.md)). Parse its frontmatter for `current-stage`, `status`, `selected-slice`, `open-questions`, **`review-scope`**.
3. **Resolve `review-scope`** from `00-index.md`. Default: `slug-wide`, one review per work packet.
   - `slug-wide` → **skip slice resolution entirely**; no `<slice-slug>` this run; the review file is `07-review.md`. The diff is the cumulative change of the work: the `## Diff` section of the brief names it (see the diff scope below). Findings reflect the code of the work packet on the branch; the verdict is "ship this branch", not "ship this slice".
   - `per-slice` (only when `00-index.md` sets it) → continue with slice resolution below; the review file is `07-review-<slice-slug>.md`, and the ledger commands get `--slice <slice-slug>`.
4. **Resolve the slice-slug** (per-slice mode only; skip if `review-scope: slug-wide`): Use the passed slug; else `selected-slice` from the index; else ask.
5. **Check prerequisites (workflow-type-aware and review-scope-aware):**
   The brief gives the row of `workflow-type` under `## Context`; read [_source-modes.md](../_source-modes.md) only when the brief says it is missing, or when you run with no brief (list `no-brief` in `modes:`). Apply the row: the lead record, the acceptance source, the record names and the review action. When the action is stop, give its message and stop.

   In all modes, an implement record (slice or master) must exist. Run `wf_read { "slug": "<slug>", "items": [{ "op": "record list" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record list "<root>" <slug>`) for the names of the records. If missing → Stop: "Type `/wf implement <slug>` first."

   **Per-slice mode** (`review-scope: per-slice`):
   - `06-verify-<slice-slug>.md` (or `06-verify.md`) is recommended but not required.
   - If verify shows `Status: Awaiting input` → Stop.

   **Slug-wide mode** (`review-scope: slug-wide`):
   - At least one `05-implement-<slice-slug>.md` must exist. If `03-slice.md` lists slices with `status: complete` but only some have implement records, WARN: "Slug-wide review covers the entire branch diff. Slices without implement records: <list>. Their code may appear in the diff; their ACs will not be checked."
   - Any `06-verify-*.md` records that `record list` names are read for context but never block.
   - **Adoption-matrix reconciliation (mechanical pass over shape).** If `02-shape.md` carries an adoption matrix (the table of dependencies/libraries with a `USE`/`AVOID`/etc. decision per row), reconcile every `USE` row against the branch diff: each must cite at least one production usage site — a real import/call in shipped code. A `USE` row with zero usage (installed, never wired in) becomes a finding, severity **MED**, titled "committed and abandoned" (installed, zero usage) and routed through the normal ledger. This is a mechanical check, not a judgment call: no production import/call for a `USE` dependency ⇒ finding.
   - **Success-Criteria re-basing (mandatory, slug-wide milestone check).** The slug-wide review must answer the intake's **Success Criteria exactly** — quote each criterion from `01-intake.md`, state its current truth against the branch diff with concrete evidence (`file:line`, a passing test, or an observed run), and **never paraphrase** the criterion. This is the milestone the per-slice reviews structurally cannot judge: a branch can pass every per-slice gate and still miss the intake's headline outcome. Route each unmet or only-partially-met criterion through the normal ledger (via the `intent-fidelity` dimension). Additive: when `03-slice.md` marks a slice as a **visible milestone**, the same exact Success-Criteria check also runs once at that slice's per-slice review.
   - Prior per-slice `07-review-<slice>.md` files are left untouched.
6. **Read the context.** Read every Requires row for the current `review-scope`. Read each record with `record get`.
7. **Apply the augmentation and verify inputs** per *Augmentation and verify inputs* below. Verify values can auto-promote to BLOCKER or HIGH findings.
8. **Carry forward** `open-questions` from the index.
9. **Branch check:** Read `branch-strategy` and `branch` from `00-index.md`. If `branch-strategy: dedicated`, confirm you are on the correct branch. Use `git diff <base-branch>...<branch>` for the full change set.
10. **Find the selection mode.** The run prompt can pass findings that a driver scan already verified. Then a driver agent selected the rubrics: skip Steps 2 and 3, and use those findings at Step 4. Otherwise, you run in mode `select`: do Steps 2 and 3, and list `select` in `modes:` of the stage artifact.

# Augmentation and verify inputs

**Augmentation inputs.** Read the `augmentations:` list in `00-index.md` if present, plus the artifacts each entry references. Read an artifact that is a record with `record get`. Per-type guidance:

| Type | What review must do |
|---|---|
| `design-<sub>` | Read `design-notes/<sub>-<timestamp>.md`. The documented design changes are intentional — do not flag them as unexpected. Validate them: did they achieve their stated goal? |
| `design-audit` | Read `07-design-audit.md`. Treat as already-known findings; merge with new findings during dispatch. |
| `design-critique` | Read `07-design-critique.md`. Same as above. |
| `instrument` | Read `04b-instrument.md`. Review the instrumentation as a first-class deliverable: are signals appropriate, is PII handled, is the framework usage correct? |
| `experiment` | Read `04c-experiment.md`. Review the experiment infrastructure: is the cohort logic correct, are metrics appropriate, is the rollback path safe? |
| `benchmark` | Read `05c-benchmark.md`. Cross-reference with `06-verify` compare-mode results. If verify flagged regressions, surface them as review findings. |
| `migrate` | Read `04d-migrate.md`. Dispatch `api-contracts` with focus `migrations`. A phase, down path or invariant that verify did not run is a finding. |
| `codemod` | Read `04e-codemod.md`. Review its recipe once; the scouts sample the sites of its `transform-commits` ([_dispatch.md](_dispatch.md), Codemod sites) and read every hand-fix commit whole. |

Use `02b-design.md` and `02c-craft.md` for the design mode of each surface, anti-goals and visual contract. Check that the change honors the `02c-craft.md` anti-goals. When the change touches UI, the Verify and Refuse lists of `design/_craft-floor.md` are the checklist of the design-audit and design-critique dimensions. When `02c-craft.md` names `screens:`, compare each approved screen with its capture in the verify `## Design Comparison` (`design/_surface.md`). When the build goes against an approved screen, fix the build to match the screen at Step 4c; do not redraw the screen and do not ask.

**Verify inputs.** Use these values from each `06-verify-*.md` record in scope (`record list` names them):
- `## Augmentation Verification` — failed augmentation re-checks become BLOCKER or HIGH findings automatically.
- `stability-check-flaky-count` (frontmatter) — any value > 0 is a HIGH finding; flaky criteria indicate race conditions or state leakage that review sub-agents should investigate in the diff.
- `adversarial-tests-failed` (frontmatter) — any value > 0 means `## Adversarial Tests` contains BLOCKER or HIGH findings; surface them in the aggregated finding list.
- `cross-browser-delta` (frontmatter) — if `findings`, read `## Cross-Browser Delta` and surface each divergence as a HIGH compatibility finding.
- `design-comparison` (frontmatter) — `no-screens` (or `no-boards` on an older record) means no visual check exists; do not count the visual contract as verified.
- Web vitals (frontmatter) — a `web-vitals-inp-ms` value above 200 is a HIGH performance finding. A `web-vitals-lcp-ms` value above 2500, or a `web-vitals-cls` value above 0.1, is a MED performance finding. Verify grades INP HIGH and LCP and CLS WARN (`verify/_artifact.md`, `## Performance Gate`); review has no WARN, so a WARN is MED here.
- `## Friction Notes` and `## Free Exploration Notes` — these are informational (not auto-promoted to issues) but must appear in the review's `## Soft Findings` section so the human reviewer can see them. They represent observations a first-time user would notice that no AC captured.

**Verify leads.** Give the correctness scout a short list of leads from these records: the flaky count, each adversarial failure (one line each), and each friction note (one line each). They go in its `Verify leads:` field of the scout prompt. A lead is a place to look, not a finding.

# Workflow rules
Apply [_workflow-rules.md](../_workflow-rules.md). Review-specific: `findings.yaml` is the ledger and only `wf.mjs findings` writes it; the review file is written whole from it.

# Chat return contract
After writing files, return per [_chat-return.md](../_chat-return.md). Lead with the narrative per that file (section *The narrative*), then give this receipt:
- `slug: <slug>`
- `wrote: <paths>` (list all review files written)
- `verdict: <Ship / Ship with caveats / Don't Ship>`
- `findings: <O open / R resolved-this-run / F fixed-this-run>` — the merged-ledger snapshot, plus a one-line "what the merge did" note: how many net-new findings were added, how many prior findings were re-confirmed, how many a re-run cleared (`resolved`), and how many the fix steps fixed (e.g., "merged 2 new, re-confirmed 3, resolved 1 cleared; fixed 2 of 2 in 2 commits; 0 open").
- `options:` (list all viable next options — see Adaptive routing below)
- ≤3 short blocker bullets if needed (remaining OPEN BLOCKERs only — anything fixed/dismissed/resolved is no longer a blocker)

# Progress tracking

Where the host offers a progress surface ([_host-invocation.md](../_host-invocation.md)), track these items:

- one item per selected review command (independent — they run as parallel sub-agents);
- the five bookkeeping items, in ledger order: refute; merge into the ledger; triage; fix steps (Step 4c; dropped when no finding is to be fixed); write the review file;
- inside Step 4c, one item per fix step (`Fix [{ID}] {SEV}: {title}`).

Mark each item done as its outcome is recorded. A `could-not-fix` item carries `COULD NOT FIX: <reason>`. Tracking never changes the ordering above.

# Step 1: Gather Change Statistics

From the relevant implement record(s), extract files changed and nature of changes. **Diff scope depends on `review-scope`:** per-slice mode diffs the commits of the slice. Run `wf_read { "slug": "<slug>", "items": [{ "op": "step where", "slice": "<slice-slug>" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" step where "<root>" <slug> <slice-slug> --json`): the step commits are the `sha` of each entry of `done` (of `lastRun.done` when `complete` is true), in step order, leaving out an entry with `noChange`. Diff from the parent of the first step commit to the last (`git diff --name-only <first-sha>^ <last-sha>`, `git diff --stat <first-sha>^ <last-sha>`, `git diff <first-sha>^ <last-sha>`). When the step record has no commit for the slice, take the `commit-sha` of `05-implement-<slice-slug>.md` (`git diff <commit-sha>^ <commit-sha>`); when that is empty too, diff the working tree (`git diff HEAD`) and say in the review file that the scope is the uncommitted change; slug-wide mode diffs the whole work, with the range of the `## Diff` section of the brief (`git diff --name-only <range>`, `git diff --stat <range>`, `git diff <range>`). When the brief has no `## Diff`, take the range in this order: `<base-sha> HEAD` when `00-index.md` has `base-sha`; `<base-branch>...HEAD` when `base-branch` is not the branch and that diff is not empty; else `<first-sha>^ HEAD`, where `<first-sha>` is the earliest step commit across all slices (`step where` of each slice); with none of these, diff the working tree (`git diff HEAD`) and say so in the review file. A mode that keeps the current branch (rca, investigate, discover, adopt) records the branch as its own `base-branch`, so `<base-branch>...HEAD` is empty there.

**The work packet files.** List every changed file, and each file that calls, imports or tests code that the diff changes (find them with `rg` on the changed exports and names). Give each path relative to the project root. The scouts look for issues only in these files, and Step 4 drops a finding in any other file. So the review makes no finding about debt that the change did not cause.

Extract:
- **File types changed** — extensions and directory patterns
- **Change size** — total lines added/removed
- **Change type signals** — new files vs modifications vs deletions
- **Content signals** — patterns in the diff (SQL queries, auth checks, migrations, React components, Terraform, etc.)

# Step 2: Select Review Commands

**Selection philosophy:** Use shape, slice, and implementation artifacts — not just raw diff patterns — to reason about what the change *is*. A feature that adds async data fetching needs `correctness` (focus backend-concurrency) even if the diff contains no "mutex". Lean toward inclusion: a missed review is worse than a redundant one. The max prevents sprawl, not thorough coverage.

### Core (always include for any code change)
- `correctness` — logic, invariants, edge cases; its sections also cover testing, data integrity, concurrency, and reliability
- `security` — vulnerabilities, insecure defaults; its sections also cover infrastructure security, supply chain, and privacy
- `architecture` — boundaries, maintainability, overengineering, missed reuse, style consistency, refactor safety
- `performance` — queries, loops over variable-size data, caches, render cost; its sections also cover scalability and cost
- `intent-fidelity` — **always-on for lifecycle slugs** (`workflow-type: feature`, or unset), at both per-slice and slug-wide scope: does the diff advance the intake's product, or a simplified imitation of it? Joins `correctness` in the always-kept set and is **never suppressed by the user-focus override**. Ad-hoc reviews reach it by name (`/wf review intent-fidelity`). (Compressed/change-mode slugs may skip it; it is a lifecycle-slug gate.)
- `project-rules` — **always-on when a live project rule has a check** (`rule list` prints a `check:` line under it), at both scopes and for every workflow type; never suppressed by the user-focus override. Each break is a HIGH finding with `rule: <key>`, fixed in the fix loop like any other.
- `correctness` (focus metric-gaming) — **always-on for optimize slugs** (`workflow-type: optimize`): does the kept diff improve the code, or only the number? It is never suppressed by the user-focus override.

### Signal-driven rubrics
Load [_select.md](_select.md) and apply its rules: the backend and frontend always-include sets, the design-work rule (`design-audit` / `design-critique` map to `design/audit.md` / `design/critique.md`), and the signal → rubric table for motion, concurrency, refactors, architecture, data, migrations, privacy, API surface, scale, dependencies, infra, CI, release, logging, observability, cost, docs, style, and developer tooling. Dispatch one reviewer per rubric: a core rubric reads every section; a rubric that only a trigger selected receives `focus:` naming the triggered sections.

### Selection Constraints
- **Minimum**: 4 (`correctness` + `security` + `performance` + `architecture`); for lifecycle slugs (`workflow-type: feature`, or unset) `intent-fidelity` is also always-on (per-slice and slug-wide), so the floor is 5. Add every other rubric whose signal the change shows.
- **Maximum**: 12 — one reviewer per rubric; a rubric never dispatches twice in one run
- **User focus override**: include the named rubrics (an alias becomes its rubric with `focus: <alias>`) + `correctness` (+ `intent-fidelity` for lifecycle slugs, + `project-rules` when a rule has a check — never suppressed by the focus filter); suppress unrelated rubrics
- **Config/docs-only**: drop `correctness`/`architecture`/`performance`; keep `security`, `docs`, and `infra` (focus ci, release) where relevant
- **Test-only**: keep `correctness` (focus testing) and `architecture`; drop most others; keep `performance` only when the suite time changes
- **When in doubt, include**: a false positive costs one sub-agent; a missed issue costs a production incident

Before dispatching, print the `## Review Scope` + `## Commands Selected` block from [_select.md](_select.md) to chat.

# Step 3: Dispatch Parallel Sub-Agents

For each selected command, dispatch one sub-agent at **low** effort per [_subagents.md](../_subagents.md). The `correctness`, `architecture` and `security` rubrics use **medium** effort. Set the tier explicitly — a reviewer must not inherit the parent configuration (per [_subagents.md](../_subagents.md), "Effort tiering"). All agents run in parallel, in waves of ≤6 when more dimensions are selected. Synthesis (Step 4 — aggregation, dedup, triage) stays with the coordinator.

**Each scout receives this prompt** (substitute the per-slice or slug-wide variant based on the current `review-scope`; resolve every `<skill-dir>` to an absolute path per [_host-invocation.md](../_host-invocation.md) before dispatch — a child has no citing file to resolve a relative path against): load [_dispatch.md](_dispatch.md) and send its Step 3 prompt, with its `{…}` fields filled in and nothing else changed. `{rubric-path}` is the absolute path of the rubric file that [_select.md](_select.md) maps the command to: `<skill-dir>/reference/review/<name>.md`, or `<skill-dir>/reference/design/audit.md` and `<skill-dir>/reference/design/critique.md` for `design-audit` and `design-critique`. The intent-fidelity scout returns its verdict per carried key in `decisionFidelity`; Step 5 writes `## Decision Fidelity` from it. The prompt carries the method block (METHOD, COVERAGE and OPEN FINDINGS: read the change whole with its callers and tests, write a failure scenario for each finding, read a dependency's installed source, grade by reachable impact), the pre-existing determination, the acceptance-check rule and the JSON reply. Fill `Open findings of this dimension` from `wf_read { "slug": "<slug>", "items": [{ "op": "findings list", "open": true, "full": true }] }` (CLI: `wf.mjs findings list "<root>" <slug> --open --full`), with the slice in per-slice mode: the entries with status `open` and this dimension (an id starts with the first three letters of its dimension, such as `COR-` for correctness). A scout writes no file.

Wait for all scouts to complete before proceeding.

# Step 3b: Refute every finding

First drop each finding that has no `scenario`, and count them: the review file gives the count. A finding with no failure path is not a finding.

Every other finding gets refuters before it enters the ledger, by the tiers of the Step 3b prompt of [_dispatch.md](_dispatch.md): a group of up to 4 BLOCKER and HIGH findings gets two refuters at **high** effort, one from each angle, and a group of up to 4 findings at MED or below gets one refuter at the **medium** tier (the yolo driver runs it at high effort). A BLOCKER or HIGH finding falls only when both of its refuters refute it. All refuters run in parallel, at most N at a time (the N of your brief, <!-- n:AGENT_SLOTS -->6 when it names none). A refuted finding keeps the refuter's reason as `refuted`. A refuter that returns no verdict for a finding leaves the finding standing. When the run prompt passes findings that a driver already refuted, skip this step.

# Step 4: Merge into the ledger

1. **Write `found.json`** to `<wf-dir>/.draft/found.json`: every finding of every scout, with the refuter's reason on each refuted finding, `dimensions` = every command of this run, also the clean ones, `affectedFiles` = the work packet files of Step 1, and `cleared` = the `cleared` entries of every scout. An open finding that no scout found again resolves only when a scout cleared it or its lines changed; otherwise it stays open, and the merge prints it as not confirmed ([_findings-ledger.md](../_findings-ledger.md), rule 4).
2. **Merge.** Run `wf_run { "op": "findings add", "slug": "<slug>", "source": "review", "run": "<now>", "found": "<the JSON>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" findings add "<root>" <slug> <wf-dir>/.draft/found.json --source review --run <now>`), with `--slice <slice-slug>` in per-slice mode. The command applies the merge law of [_findings-ledger.md](../_findings-ledger.md) and prints the counts and the verdict.
3. **Read the ledger.** Run `wf_read { "items": [{ "op": "findings table" }] }` (CLI: `wf.mjs findings table`) and `wf_read { "items": [{ "op": "findings metrics" }] }` (CLI: `wf.mjs findings metrics`) with the same scope. Their output is the verdict, the table and the frontmatter metrics of Step 5. Never count findings by hand.

Get `now` from the real UTC timestamp per [_timestamp.md](../_timestamp.md) (one stamp for the whole run).

# Step 4b: Triage — fix or dismiss

The review asks the person nothing. Every open finding gets one of two outcomes, at every severity from BLOCKER to NIT: fix or dismiss. A refuted finding needs no triage.

1. Run `wf_read { "slug": "<slug>", "items": [{ "op": "decide list" }] }` (CLI: `wf.mjs decide list "<root>" <slug>`) and read the live decisions of the person: each `answer`, `steer` and `approval` entry.
2. Run `wf_read { "slug": "<slug>", "items": [{ "op": "findings list", "open": true }] }` (CLI: `wf.mjs findings list "<root>" <slug> --open`) for the open findings.
3. Triage each open finding by the first rule that applies:
   - **The fix goes against a decision of the person.** Dismiss the finding with `wf_run { "op": "findings set", "slug": "<slug>", "decision": "<D-id>", "id": "<id>", "status": "dismissed" }` (CLI: `wf.mjs findings set "<root>" <slug> <id> dismissed --decision <D-id>`). The command refuses an entry that is not a live answer, steer or approval of the person.
   - **The build goes against a decision of the person or a confirmed board.** Fix the build to match the decision or the board.
   - **You judge the finding a false positive.** Send it to one more refuter with the Step 3b prompt of [_dispatch.md](_dispatch.md). When the refuter refutes it, dismiss it with `wf_run { "op": "findings set", "slug": "<slug>", "refuted-by": "<the refuter>", "reason": "<its reason, with file:line>", "id": "<id>", "status": "dismissed" }` (CLI: `wf.mjs findings set "<root>" <slug> <id> dismissed --refuted-by <the refuter> --reason "<its reason, with file:line>"`). When it cannot, fix the finding. A finding that the person kept is not dismissed this way.
   - **A reading cannot settle the finding, and it needs runtime evidence that this run cannot get** (`needs-runtime-evidence`, a recorded wall). Keep it as a deferral with `wf_run { "op": "findings set", "slug": "<slug>", "reason": "<the wall>", "id": "<id>", "status": "deferred" }` (CLI: `wf.mjs findings set "<root>" <slug> <id> deferred --reason "<the wall>"`). Code cannot fix it.
   - **In all other cases, fix the finding.**
4. A deferral keeps its reason only when you check the reason in the code at HEAD. A reason that names a later fix is not a reason: fix the finding now.
5. **Group the findings to fix by root cause**, as [_ad-hoc.md](_ad-hoc.md) dedupes by file and root cause. Findings that one cause explains (one missing guard, one wrong contract, one shared helper) are one group. Step 4c fixes each group once, at the cause, and records the one fix commit on every id of the group.

Findings already `deferred` or `dismissed` keep that status. Re-triage them with `/wf review <slug> triage`.

If all commands returned clean, skip Steps 4b and 4c.

# Step 4c: Fix each finding as one step

Runs only if Step 4b gave at least one finding to fix. YOU own every fix, and you merge and check what a fix sub-agent returns. There is no size gate and no route back to plan or implement: a large fix is several steps of this review.

0. **Parallel groups.** Groups whose files no other group touches may go to fix sub-agents in parallel, at most <!-- n:FIX_SLOTS -->3 at once: one per group, medium effort, write isolation ([../_subagents.md](../_subagents.md)), the prompt of [../_fix-prompt.md](../_fix-prompt.md) per finding, each fix committed on its branch. Groups that share a file stay one chain, in your session. With no sub-agent tool, return them as a fan-out when your prompt says how. Merge each branch so that both changes hold, read each patch against its finding (rule 5 of [../_fix-loop.md](../_fix-loop.md)), remove each copy and branch, and fix yourself what a sub-agent could not. Record each fix at item 6; run the tests of item 4 once over every fix.
1. **List the fix steps.** Take the root-cause groups of Step 4b in severity order, BLOCKER first: one step for each group (a group of one finding is one step), as an item of the work-tracking checklist. Split a large fix into several steps. The findings ledger records each fix, not the step record: `wf_run { "op": "findings set", "slug": "<slug>", "commit": "<sha>", "id": "<id>", "status": "fixed" }` (CLI: `wf.mjs findings set "<root>" <slug> <id> fixed --commit <sha>`), `could-not-fix` with `--reason`, and `dismissed` with `--refuted-by --reason` (item 2) or with `--decision <id>`, an answer of the person. Do not run `wf.mjs step` for a review fix; the step record holds the plan steps of implement.
2. **Confirm the failure.** For each step, first confirm the failure in the code at HEAD. When you cannot confirm it, you refuted it against the code: run `wf_run { "op": "findings set", "slug": "<slug>", "refuted-by": "review:<slice>", "reason": "<why, with file:line>", "id": "<id>", "status": "dismissed" }` (CLI: `wf.mjs findings set "<root>" <slug> <id> dismissed --refuted-by review:<slice> --reason "<why, with file:line>"`), make no change, and go to the next step.
3. **Apply the patch.** When the fix changes an acceptance check, an approved screen or a `02c-craft.md` line, rewrite the check and the plan step in the same step, per rule 5 of [_decisions.md](../_decisions.md). Record an `implementation-detail` decision with `--rewrote` for the rewritten records. A fix of a BLOCKER or HIGH finding that changes behaviour adds a test that fails before the fix: write the test first, see it fail on the code at HEAD, then fix. A fix of docs, config or wording needs no test.
4. **Run the quick checks of the step.** Run format, lint and type check on the files of the step ([../_workflow-rules.md](../_workflow-rules.md), "A step only writes"). After the last fix step, run once the tests that cover the files of every fix step, and the `affected` suite of the test profile for the slices that they touch.
5. **Commit the step.** Use a conventional commit about the product, per [implement/_steps.md](../implement/_steps.md): `<type>: <what the fix does>`. Name no slug and no finding id ([_output-boundary.md](../_output-boundary.md)).
6. **Record the outcome.** Run `wf_run { "op": "findings set", "slug": "<slug>", "commit": "<sha>", "id": "<id>", "status": "fixed" }` (CLI: `wf.mjs findings set "<root>" <slug> <id> fixed --commit <sha>`) (the last commit, for a fix of several steps), once for each id of the group. For a BLOCKER or HIGH behaviour fix, add `--reason "test: <file> — <test name>"`, the test of item 3. Before Step 5, check that each such test is in its fix commit (`git show --stat <sha>`).
7. **A fix that fails.** When the tests after the last fix step fail, find the fix step that caused each failure and try that step again, within the budget of [_fix-loop.md](../_fix-loop.md), then run the failed tests again. When they fail again, revert the step by the revert rule of [_workflow-rules.md](../_workflow-rules.md), run `wf_run { "op": "findings set", "slug": "<slug>", "reason": "<the failure>", "id": "<id>", "status": "could-not-fix" }` (CLI: `wf.mjs findings set "<root>" <slug> <id> could-not-fix --reason "<the failure>"`), and continue with the next step.

## One review round

The review runs one round: scan, fix, re-check the fixes once, and stop.

After the last fix step, when at least one fix commit was made, run **one narrow second pass**: dispatch one correctness scout at **high** effort with the Step 3 prompt of [_dispatch.md](_dispatch.md), its scope the diff of the fix commits only (`git diff <first-fix-sha>^ <last-fix-sha>`), `Open findings of this dimension: none`. Refute its findings as in Step 3b, and merge them into the same ledger with `--dimensions correctness`. Triage and fix them by Steps 4b and 4c. With no sub-agent tool, run the scout's prompt and then the refuter's yourself, in that order ([../_subagents.md](../_subagents.md) "No sub-agent tool"): the refuter reads only the findings and their scenarios, as Step 3b requires, and the scout's row of `## Coverage` says `second-pass: inline`. Do not scan again after that: there is no third pass. Then go to Step 5. The person runs `/wf review <slug>` again to review further.

## What the review returns

The review returns the count of BLOCKER findings that are `could-not-fix`. Only such a BLOCKER stops the run.

The review file lists each fix step: the finding, the commit and the check that passed. The person can revert a single fix, because each fix is its own commit.

# Step 5: Write the review file whole

Write the review record. Its name depends on `review-scope`: **slug-wide** → `07-review.md`; **per-slice** → `07-review-<slice-slug>.md`. Run `wf_read { "items": [{ "op": "findings table" }] }` (CLI: `wf.mjs findings table`) and `wf_read { "items": [{ "op": "findings metrics" }] }` (CLI: `wf.mjs findings metrics`) again after the fix steps. Load [_artifact.md](_artifact.md) and write the draft `<wf-dir>/.draft/<name>` from its template: the `type: review` frontmatter (the metrics output, `refs:` per scope), then the body sections `## Verdict` through `## Recommendations`. When `00-index.md` records `origin-packet` and the scope is slug-wide, also write `## Decision Fidelity` after `## Verdict`, per [intent-fidelity.md](intent-fidelity.md) "Decision Fidelity table".

Write the whole draft on every run, also when the record exists. Keep only `created-at` from the old record (`record get`). Do not merge into the old body: the ledger holds the history. Then run `wf_run { "op": "record put", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record put "<root>" <slug>`).

# Step 6: Update Index and Return

1. Record the end of the stage with `wf_run { "op": "record stage-done", "slug": "<slug>", "slice": "[<slice-slug>]", "stage": "review" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record stage-done "<root>" <slug> review [<slice-slug>]`): with no slice for a slug-wide review, with the slice for a per-slice review. It writes `current-stage=review`, `progress.review=complete` (also on every accumulating re-run), `next-command` and `next-invocation`, and adds the review record and `findings.yaml` to `workflow-files` once. The default route is the plan of the next open slice, else `/wf ship <slug>`. When the verdict asks for another route (Option B or C below), add `--next "<invocation>"`. Then set `status=active` with `record set "<root>" <slug> index status=active`.
2. Return the compact chat summary with verdict and options.

# Adaptive routing — evaluate what's actually next

Routing is **driven by the `could-not-fix` findings**. The review fixes or dismisses every finding itself; `/wf implement <slug> [<slice>] reviews` survives only as a manual escape. After the fix steps, present the user with all viable options; write all viable options into the `recommended-routes` frontmatter.

- **Option A: Ship** → `/wf ship <slug>`. Use when no BLOCKER finding is `could-not-fix` and all intended slices are complete. Its PR phase aggregates all complete slices automatically. If more slices remain, use Option D first, then run `/wf ship <slug>` once for the full PR.
- **Option B: Re-invoke review (accumulating re-run)** → `/wf review <slug> [<slice>]`. Use when a BLOCKER is `could-not-fix` and the person removes its cause. Re-invocation re-checks the fixed code, merges fresh findings, and resolve-sweeps what the fixes cleared (no round counter, no `convergence` state). State the `could-not-fix` findings and their failures before recommending.
- **Option C: Escalate to manual implement** → `/wf implement <slug> [<slice>] reviews`. Use when a `could-not-fix` finding needs a design rethink that the person must make. Also when the user prefers stage 5's per-finding fix UI.
- **Option D: Next slice** → `/wf plan <slug> <next-slice>` or `/wf implement <slug> <next-slice>`. Use when this slice is approved and more slices remain. Check `03-slice.md`.

A finding never becomes a new slice, and the review never routes a finding to `/wf intake <slug> from-review`. New scope that the person names is a new work packet or an extension that the person asks for.
