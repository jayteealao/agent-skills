---
description: The PR phase of ship. Turn the completed and reviewed work into a PR-ready handoff package with reviewer and QA context. Aggregates all complete slices of a slug by default; a `pr#N` or branch-name first argument aggregates every slug that shares that branch (batch mode) and reports which slugs are handoff-ready.
argument-hint: <slug|pr#N|branch>
---

You are running the PR phase of `/wf ship`, the first part of stage 8 of 9.

This phase packages the work, opens the PR, watches CI, decides readiness and writes `08-handoff.md` for each slug. Ship runs it first ([ship.md](ship.md) Step 0), and on `pr-readiness-verdict: ready` goes on to its go/no-go gate in the same run. `/wf handoff <slug>` is an alias of `/wf ship <slug>` that stays for this release only. Apply [_workflow-rules.md](_workflow-rules.md). `<wf>` below is `node "<skill-dir>/scripts/wf.mjs"`.

| | Detail |
|---|---|
| Produces | `08-handoff.md` per slug, covering all complete slices. In batch mode: one per slug on the branch, plus a single shared PR and the branch-level readiness keys on the lead slug. |

## Card

- Write the handoff package for a reviewer, push the branch and open the PR. Do not merge or deploy: ship does that after its go/no-go gate.
- Decide readiness only after CI reaches a terminal state and the bot reviews get their settle window. A `pending` snapshot is not a result. Do not hand CI to the host's PR monitor.
- Do not change code. Send a red CI check or a review thread that needs a code change to a diagnosis or fix sub-agent, per the fix-subagent contract of [_pr-ci-handoff.md](handoff/_pr-ci-handoff.md). A fix for red CI needs the person's approval. Only the compact result of the sub-agent comes back to you.
- Write every external text in product language, per [_output-boundary.md](_output-boundary.md).

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| `00-index.md` | artifact | always | |
| `02-shape.md` | artifact | always | Problem Statement; Documentation Plan |
| `03-slice.md` | artifact | always | |
| `05-implement-*.md` | artifact | always | Summary of Changes; Files Changed; Deviations from Plan; Known Risks / Caveats |
| `06-verify-*.md` | artifact | if-present | Acceptance Criteria Status; Adversarial Tests; Cross-Browser Delta; Friction Notes; Free Exploration Notes |
| `findings.yaml` | artifact | always | |
| `02b-design.md` | artifact | if-present | |
| `02c-craft.md` | artifact | if-present | Mock fidelity inventory |
| `04b-instrument.md` | artifact | if-present | |
| `04c-experiment.md` | artifact | if-present | |
| `04d-migrate.md` | artifact | if-present | |
| `05c-benchmark.md` | artifact | if-present | |
| `handoff/_handoff-config.md` | procedure | always | |
| `_ship-plan-readiness.md` | procedure | always | |
| `handoff/_pr-ci-handoff.md` | procedure | mode:pr | |
| `handoff/_pr-triage.md` | procedure | mode:pr | |
| `_host-surfaces.md` | procedure | mode:pr | PR monitor |
| `handoff/_batch.md` | procedure | mode:batch | |
| `handoff/_small.md` | procedure | mode:small | |
| `handoff/_repo-hooks.md` | procedure | mode:repo-hooks | |
| `handoff/_push-pr.md` | procedure | mode:pr | |
| `handoff/_pre-push.md` | procedure | mode:pr | |
| `handoff/_doc-only.md` | procedure | mode:doc-only | |
| `handoff/_reconcile.md` | procedure | mode:reconcile | |
| `handoff/_docs.md` | procedure | mode:docs | |
| `handoff/_augmentations.md` | procedure | mode:augment | |
| `handoff/_revise.md` | procedure | mode:revise | |
| `_source-modes.md` | procedure | mode:source-mode | |
| `08-handoff.md` | writes | | |

The modes of this table: `batch` when Step 0 resolves `scope: branch`; `small` when the index has `workflow-type: small`; `repo-hooks` when the repo root has a commitlint config (`.commitlintrc*`, `commitlint.config.{js,cjs}`), or the index has `public-surface:` or `docs-mirror:`. `pr` when `branch-strategy` is `dedicated` or `shared` and the repo has a remote; `doc-only` when it is `none`; `reconcile` when `03-slice.md` has a `defined` slice; `docs` when `docs-needed` of `02-shape.md` is `true`; `revise` when `08-handoff.md` exists; `source-mode` when `record list` does not settle the record names of a slug (Step 0 item 4). List each one that applies in `modes:`.

# Step 0 — Orient

Do these before every other step.

1. **Resolve the first argument** (a slug, `pr#N`, a branch name, or none) with `<wf> target "<root>" <arg> --json`. A slug wins over a branch.
   - `scope: slug`: a single-slug handoff, `handoff-scope: slug`.
   - `scope: branch`: a batch handoff, `handoff-scope: branch`.
   - `ambiguous: true`: ask the person which of its `slugs`.
   - `error`: stop and show it.

   When the output for a single slug lists `siblings` (other slugs on its branch), warn the person: a single-slug verdict on a shared branch goes stale when a sibling moves the branch. Recommend `/wf ship pr#N` or the branch name. Go on only when the person confirms.
2. **Build the roster.** The roster is the `slugs` of the `target` output: `[<slug>]` for a single slug, and for a batch every slug whose `branch` is the resolved branch. Record it as `branch-slugs:`.
3. **Read the index of each roster slug** with `<wf> record get "<root>" <slug> index`: `current-stage`, `status`, `selected-slice`, `open-questions`, `branch-strategy`, `branch`, `base-branch`, `review-scope`, and any `handoff-lead:`. The review scope follows `reviewScopeOf` in `lib/lifecycle-done.mjs`: the `review-scope` key wins; with no key, the scope is `per-slice` only when `07-review-<slice>.md` records exist and `07-review.md` does not, else `slug-wide`.

   With `branch-strategy: none` (`mode:doc-only`), check it against what this run packages per [handoff/_doc-only.md](handoff/_doc-only.md).
3a. **Batch only: elect the lead slug** per [handoff/_batch.md](handoff/_batch.md). A single slug is its own lead.
3b. **A small-path slug** (`workflow-type: small`): run the steps of [handoff/_small.md](handoff/_small.md) before item 4.
4. **Resolve the scope of each slug.** The record names of a slug are the ones that `<wf> record list "<root>" <slug>` prints; the Record names cell of the row of `workflow-type` in [_source-modes.md](_source-modes.md) explains them (mode `source-mode`). With no `03-slice.md`, the roster is one entry, `selected-slice` (else the slug), and the records are un-suffixed (`05-implement.md`, `06-verify.md`, `07-review.md`). Otherwise read `03-slice.md` with `<wf> record get "<root>" <slug> 03-slice.md`, and collect every slice with `status: complete` or `status: in-progress`.

   Reconcile a stale roster first when `03-slice.md` has a `defined` slice (`mode:reconcile`): its row loads [handoff/_reconcile.md](handoff/_reconcile.md). Do not skip a slug silently, and do not fix it silently.

   A slug with no implemented slice after this is not handoff-ready: record "no implemented slices" in the roster report and do not package it. The batch goes on.
5. **Check the prerequisites of each roster slug.** `<wf> record list "<root>" <slug>` shows which records exist; `record get` reads one. A slug that fails a check is `not-ready`, with the reason, and is not packaged. In single-slug mode that stops the run; in batch mode, report the slug in the roster and go on with the ready slugs.

   | Check | Runs when | The slug is not-ready when | Tell the person |
   |---|---|---|---|
   | Implement | always | the implement record of a slice in scope is missing: `05-implement-<slice-slug>.md`, or `05-implement.md` in an un-suffixed mode | "Type `/wf implement <slug> <slice>` for missing slices." |
   | Intent risk | always | `intent-risks` of the index (absent is empty) has an entry with `status: open` | "An unadjudicated intent-risk means shape never resolved a load-bearing ambiguity — type `/wf intake <slug> shape` to adjudicate it (shape Step 7a: `adjudicated` or `carried`)." |
   | Per-slice review | the review scope is `per-slice` | `07-review-<slice-slug>.md` is missing for a slice in scope, or it has `verdict: dont-ship` or `metric-findings-blocker` (open blockers only) above 0 | Missing: "Type `/wf review <slug> <slice>` for each slice." Failing: name the slices; the fix is `/wf implement <slug> <slice> reviews`. |
   | Slug-wide review | the review scope is `slug-wide` | `07-review.md` is missing, or it has `verdict: dont-ship` or `metric-findings-blocker` above 0 | Missing: "Type `/wf review <slug>` first." |

   This phase never adjudicates an intent risk. A `carried` risk is legal: show it in the PR body and in `## Reviewer Focus Areas`. When a slug already has a ship run (`09-ship-run-*.md`), warn before you overwrite its package.
6. **Fingerprint guard and roster report.** For each ready slug, compute `handoff-fingerprint`: a stable digest of the packaged commit range (`git merge-base HEAD origin/<base-branch>`..`HEAD`, limited to the slug's slices where you can tell), the slices in scope with their statuses, and the `verdict` of each review in scope. Compare it with the value in the slug's `08-handoff.md` (`<wf> record get "<root>" <slug> 08-handoff.md`). With no stored value, the action is `package`. Else (`mode:revise`) apply the guard of [handoff/_revise.md](handoff/_revise.md) → The fingerprint guard: `skip-unchanged`, `re-check` or `package`; it skips only the packaging.

   Then print the roster report, before any packaging:

   | Slug | Stage | Review verdict | Open blockers | Fingerprint | Action |
   |---|---|---|---|---|---|
   | `<slug>` | implement/review/handoff | ship / dont-ship | N | fresh / changed / new | package / re-check / skip-unchanged / not-ready: <reason> |

   Only a `package` row is packaged. A `re-check` row runs only steps 7a–7d and 8–10.
6.7. **Ship-plan readiness (gate).** Load [_ship-plan-readiness.md](_ship-plan-readiness.md) and follow it in full, with caller `handoff` and the commit range `git merge-base HEAD origin/<base-branch>`..`HEAD`. This is the one plan gate of a ship run; run Step R0 as its "At ship" rule says.
   - A missing plan, or drift that the person did not acknowledge, stops the run before packaging and routes to `/wf project ship-plan init` or `/wf project ship-plan edit` through `recommended-next-*` of the index. Write no partial `08-handoff.md`, but do write `resume-orientation` (Step R3.5 of the pre-check).
   - `ok`, `acknowledged`, `amended-inline` and `not-applicable` go on to packaging and the PR. With `not-applicable`, ship stops after the PR is ready (ship Step 0.6).
   - Stamp the returned `ship-plan-readiness` into the frontmatter of `08-handoff.md`. In batch mode the lead owns the one check.
   - Skip this item only when an earlier run in this session resolved it to `ok` or `not-applicable` and nothing in the change surface of Group 2 moved since.
7. **Use the verify inputs** of each packaged slug. From each `06-verify-<slice-slug>.md`, put these in `## Reviewer Focus Areas`: for `stability-check-flaky-count` above 0, "N criteria showed intermittent behaviour during verification — may indicate race conditions"; for `adversarial-tests-failed` above 0, the failures listed in `## Adversarial Tests`; for `cross-browser-delta: findings`, the list in `## Cross-Browser Delta`; for `web-vitals-inp-ms` above 200, "interaction responsiveness measured above threshold"; and a non-empty `## Friction Notes` or `## Free Exploration Notes`, under a "Soft Observations" subsection.
8. **Use the augmentation inputs.** With `augmentations:` in the index, or `02b-design.md` or `02c-craft.md` (`mode:augment`), its row loads [handoff/_augmentations.md](handoff/_augmentations.md): the design inputs, and the words of each augmentation in `## Augmentations Applied` and `## Reviewer Focus Areas`.

9. **Carry forward** `open-questions` from the index (in batch mode, the union across the roster).

# Chat return contract

When ship continues past this phase, this receipt opens ship's chat return: do not end the turn here. Apply the early-stop guard of [_autonomy-guards.md](_autonomy-guards.md) before you end the turn. After you write the files, return per [_chat-return.md](_chat-return.md): the narrative, then this receipt:
- `scope: <slug|branch>`, `slug: <slug>` (the lead in batch mode) and, in batch mode, the roster report (one row per slug: package / skip-unchanged / not-ready)
- `wrote: <path>` (one line per packaged slug)
- `pr: <url>` and `pr-readiness-verdict: <ready|awaiting-input|blocked>`
- `options:` (every viable next option, per Adaptive routing)
- up to 3 short blocker bullets, when there are blockers

# Procedure

A single-slug scope runs these steps as written. A branch scope splits them into two layers, per [handoff/_batch.md](handoff/_batch.md). Run the steps in order.

1. **Read the branch strategy** from the index: `branch-strategy`, `branch`, `base-branch`, and the optional keys of [_handoff-config.md](handoff/_handoff-config.md). An absent key skips its step silently.
2. **Track the handoff sequence**, one progress step per label. Record a step with nothing to run as skipped, with its reason, not as done.

   The labels and their steps: T1 3, T2 4, T3 5, T3.5–T3.7 5b, T3.8 5e, T4 and T5 7, T5.0 7a, T5.1 7b, T5.2 7c, T5.3 7d, T6 10.

   T4 (the push) runs only after T3.8 (the local pre-push gate) passes. T5.1 (the triage) waits for T5.0 (the CI watch).
3. **Read the Requires inputs** (T1).
4. **Summarize** the problem, solution, affected areas, verification evidence, risks and follow-ups for a reviewer (T2).
5. **Write the Diátaxis docs (T3).** Read `## Documentation Plan` of `02-shape.md`. With `docs-needed: true` (`mode:docs`), its row loads [handoff/_docs.md](handoff/_docs.md). With `docs-needed: false`, skip T3, and write "No documentation changes".
5b. **T3.5–T3.7: the repo hooks.** In the mode `repo-hooks`, run the steps of [handoff/_repo-hooks.md](handoff/_repo-hooks.md): commitlint, public-surface drift and doc-mirror regen. Otherwise record `commitlint-status: skipped`, `public-surface-drift: skipped` and `docs-mirror-status: skipped`.
5e. **T3.8: the local pre-push gate.** When `branch-strategy` is `none`, skip this step and record `pre-push-checks-status: skipped`. Otherwise its `mode:pr` row loads [handoff/_pre-push.md](handoff/_pre-push.md): resolve the check list, run each check, take the fix path on a blocking failure, validate the workflow files, and record `pre-push-checks-status` and `pre-push-fix-rounds`. Do not push while a blocking failure is unresolved.

6. **Freshness pass.** When the release depends on current external platform guidance or vendor changes, run a targeted freshness pass.
7. **Push, and create or update the PR (T4, T5).** With `branch-strategy` `dedicated`, or `shared` (push, and no PR in single-slug scope), run the mode `pr`: its row loads [handoff/_push-pr.md](handoff/_push-pr.md), with the push, the PR (create, refresh, or a closed one), the PR template and the other branch strategies. With `none`, or a repo with no remote (`ship ready` answers `local: true`), skip T4 through T5.3: the handoff document is the deliverable.
7a–7d. **T5.0–T5.3: watch CI, triage the comments, rebase, watch again, and decide the verdict.** With a `pr-number` and `branch-strategy` `dedicated` or `shared`, run the mode `pr`: its rows load [handoff/_pr-ci-handoff.md](handoff/_pr-ci-handoff.md), whose "The CI watch steps (7a to 7d)" hold the steps, the `readiness-verdict` table and the `pr-readiness-verdict` of the branch, and [handoff/_pr-triage.md](handoff/_pr-triage.md).

7e. **No PR.** With no `pr-number` (`branch-strategy: none`, or `shared` with no PR), steps 7a–7d do not run. Write `readiness-verdict: not-applicable`, `pr-readiness-verdict: not-applicable` and `readiness-reason: "no PR; the handoff document is the deliverable"`. With no remote, write `local-ready` in both verdicts instead: ship merges into the local base.
8. **Evaluate the adaptive routing** (below), and write every viable option into the `recommended-routes` frontmatter.
9. **Update the index of each roster slug** in one call: `<wf> record set "<root>" <slug> index current-stage=ship progress.ship=in-progress next-command=<command> next-invocation=<invocation>`, plus `handoff-lead=<lead>` in batch mode. A follower also sets `readiness-via=<lead>/08-handoff.md`. An older index with a `progress.handoff` key: see [handoff/_revise.md](handoff/_revise.md) → An older index.
10. **Write `08-handoff.md` (T6)** for each packaged slug: write the draft `<wf-dir>/.draft/08-handoff.md` (additive write, ledger entry and `handoff-fingerprint`), then run `<wf> record put "<root>" <slug>`. The lead's artifact carries the readiness keys and `pr-readiness-verdict`; a follower's carries `readiness-via` and the copied `pr-readiness-verdict`. Do not write a `skip-unchanged` or a `not-ready` slug. A `re-check` slug rewrites only its readiness keys and the T5.0–T5.3 keys, with `<wf> record set "<root>" <slug> 08-handoff.md <key>=<value> ...`: no snapshot and no ledger entry.

# Adaptive routing

Offer every option that applies:
- **Option A (default): continue to the gate in this run.** When `pr-readiness-verdict` is `ready` and the PR is open, return to [ship.md](ship.md) Step 0 and go on to the go/no-go gate. A later `/wf ship <slug>` (or `/wf ship pr#N` for a batch) resumes at that gate.
- **Option B: skip to retro**, `/wf retro <slug>`, when the work ships entirely outside this workflow and the handoff document is the final deliverable.
- **Option C: package the remaining slugs or slices first.** Run `/wf ship pr#N` again, or `/wf plan|implement <slug> <next-slice>`. Use it when the roster shows `not-ready` slugs, or when `03-slice.md` shows slices still at `status: defined` that have no implement or verify record on disk. Do not ship until `pr-readiness-verdict` is `ready`.
- **Option D: fix**, `/wf implement <slug> <selected-slice>`. Use it when writing the handoff showed that a slice is wrong or incomplete.

# Artifacts

Write the draft of `08-handoff.md` with this frontmatter, and put it. `wf_query { "op": "stamp", "slug": "<slug>", "type": "handoff" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" stamp handoff --slug <slug>`) prints its required fields, each with its allowed values; the template adds the optional fields.

```yaml
---
schema: sdlc/v1
type: handoff
slug: <slug>
slice-slugs: [<slug-1>, <slug-2>, ...]
handoff-mode: <aggregate|single-slice>
handoff-scope: <slug|branch>
status: complete
stage-number: 8
created-at: "<iso-8601>"
updated-at: "<iso-8601>"
revisions: []
handoff-fingerprint: "<digest of packaging inputs>"
handoff-lead: "<lead-slug>"
branch-slugs: [<slug-1>, <slug-2>, ...]
readiness-via: "<lead-slug>/08-handoff.md"
pr-readiness-verdict: <ready | blocked | awaiting-input | not-applicable>
pr-title: "<suggested PR title>"
pr-url: "<url or empty if branch-strategy is not dedicated>"
pr-number: <N or 0>
branch: "<branch name>"
base-branch: "<target branch>"
has-migration: <true|false>
has-config-change: <true|false>
has-docs-changes: <true|false>
docs-generated: [<list of doc paths written or updated>]
ship-plan-readiness: <ok | acknowledged | amended-inline | not-applicable>
ship-plan-amended-blocks: [<letter>, ...]
ship-plan-version-before-after: "<N>→<M>"
commitlint-status: <pass | warn | fail | skipped>
public-surface-drift: <none | regenerated | drift-without-regen | skipped>
docs-mirror-status: <up-to-date | regenerated | skipped>
# the keys of steps 5e and 7a–7d (pre-push-*, workflow-validation, triage-*, rebase-*, ci-*, bot-*, review-settle-*, live-*): handoff/_pr-ci-handoff.md, "The frontmatter keys of the PR steps"
readiness-verdict: <ready | blocked | awaiting-input | not-applicable>
readiness-reason: "<one line: the cause of readiness-verdict>"
tags: []
refs:
  index: 00-index.md
  slice-index: 03-slice.md
  implements: [05-implement-<slug-1>.md, 05-implement-<slug-2>.md, ...]
  reviews: [07-review-<slug-1>.md, ...]
next-command: ship
next-invocation: "/wf ship <slug>"
recommended-routes:
  - invocation: "/wf ship <slug>"
    reason: "<one phrase>"
    default: true
---
```

The outcomes of T3.5–T5.3 live only in the frontmatter keys. The body sections, in order:
- `## PR Title Options` (numbered), `## Summary`, `## Problem`, `## Solution`.
- `## Augmentations Applied`, only when `augmentations:` is not empty: per [handoff/_augmentations.md](handoff/_augmentations.md) → The section.
- `## Affected Areas`, `## Verification Evidence`, `## Manual Test Notes`, `## Migration / Config / Rollout Notes`, `## Risks / Caveats`, `## Documentation Changes` (for each doc: its Type, one of reference, how-to, tutorial, explanation or readme; its Path; and What it covers; or "None — [reason from shape docs plan]"), `## Follow-Up Work`, `## Reviewer Focus Areas` (name here any `actions/setup-*` pin that does not resolve).
- `## Reviewer Comments Triaged`: T5.1 fills it, per [_pr-ci-handoff.md](handoff/_pr-ci-handoff.md) → The frontmatter keys of the PR steps; empty with no PR.
- `## Freshness Research`: Source, Why it matters and Takeaway for each entry.

# Additive-write contract
`08-handoff.md` can be revised. When this phase runs again on an existing `08-handoff.md`, list `revise` in `modes:`: its row loads [handoff/_revise.md](handoff/_revise.md), per [_additive-write.md](_additive-write.md). The readiness keys are overwritten on every run and never revised in the ledger.
