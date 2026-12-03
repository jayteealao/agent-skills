# Review stage — the review file template (Step 5 of `_stage.md`)

Load this file from `_stage.md` Step 5. It holds the `07-review[-<slice-slug>].md` template. The record is written whole on every run, as a draft that `wf_run { "op": "record put" }` (CLI: `wf.mjs record put`) writes ([_records.md](../_records.md)), from the findings ledger `findings.yaml` ([_findings-ledger.md](../_findings-ledger.md)). Take every count from `wf_read { "items": [{ "op": "findings metrics" }] }` (CLI: `wf.mjs findings metrics`) and the findings table from `wf_read { "items": [{ "op": "findings table" }] }` (CLI: `wf.mjs findings table`), with the scope of the run. Never count findings by hand.

## The template

```yaml
---
schema: sdlc/v1
type: review
slug: <slug>
review-scope: <slug-wide|per-slice>
slice-slug: <slice-slug or "" if slug-wide>
status: complete
stage-number: 7
created-at: "<iso-8601>"        # the first run's timestamp — keep it from the old record
updated-at: "<iso-8601>"        # this run's timestamp
# The next 14 fields are the output of `wf_read { "items": [{ "op": "findings metrics" }] }` (CLI: `wf.mjs findings metrics`), unchanged:
verdict: <ship|ship-with-caveats|dont-ship>
commands-run: [correctness, security, ...]
metric-commands-run: <N>
metric-findings-total: <N>
metric-findings-raw: <N>
metric-findings-blocker: <N>     # handoff's blocker gate reads this field
metric-findings-high: <N>
metric-findings-med: <N>
metric-findings-low: <N>
metric-findings-nit: <N>
metric-findings-pre-existing: <N>
metric-findings-resolved: <N>
metric-findings-fixed: <N>       # ship's release notes read it
fix-steps: <N>                   # the fix steps this review committed; status shows it beside the step limit
metric-findings-total-ever: <N>
fix-commit: "<SHA | null>"       # the last fix commit of this run, if any
modes: [select]                  # the modes of THIS run (review.md ## Requires); omit the key when none applies
tags: []
refs:
  index: 00-index.md
  findings: findings.yaml
  # Slug-wide mode:
  shape: 02-shape.md
  slice-index: 03-slice.md
  implements: [05-implement-<slice-1>.md, 05-implement-<slice-2>.md, ...]
  verifies: [06-verify-<slice-1>.md, 06-verify-<slice-2>.md, ...]
  # Per-slice mode (replace the four slug-wide keys above with these):
  slice-def: 03-slice-<slice-slug>.md
  implement: 05-implement-<slice-slug>.md
  verify: 06-verify-<slice-slug>.md
next-command: <key of the default route>
next-invocation: "/wf <key> <slug> [<slice>]"   # equals the default route's invocation
recommended-routes:              # every viable option from _stage.md Adaptive routing; exactly one default
  - invocation: "/wf ship <slug>"
    reason: "<one phrase>"
    default: true
  - invocation: "/wf review <slug> [<slice>]"
    reason: "<one phrase>"
---
```

# Review

## Verdict

**{Ship / Ship with caveats / Don't Ship}**

{3-4 sentence rationale. Name the most critical finding. State whether any blockers exist. Say what this run did: the net-new, seen-again and resolved counts that `findings add` printed, and how many findings the refuters refuted.}

## Decision Fidelity

Only when `00-index.md` records `origin-packet` and the scope is slug-wide; omit it otherwise. One row per carried decision of the origin work packet, in the order of the work packet file, per [intent-fidelity.md](intent-fidelity.md) "Decision Fidelity table". The campaign walk reads this table.

| Key | Verdict | Evidence | Approval |
|---|---|---|---|
| {key} | {honored / narrowed / dropped} | {file:line} | {{entry id}: {key} approved / —} |

## Domain Coverage

| Domain | Command | Status |
|--------|---------|--------|
| {domain} | `{command}` | {Clean / Issues / Blockers} |

## Coverage

What each scout checked, from its `checked` and `notChecked`. One row per scout, the second-pass scout of the fix commits included. A scout with no findings and an empty `checked` list did not look: write "did not look" in its row.

| Scout | Checked | Not checked (why) | Findings |
|-------|---------|-------------------|----------|
| {dimension} | {the sections, or "did not look"} | {what: why, or —} | {count} |

Under the table, one line each:
- `Dropped with no scenario: {n}`: the findings that Step 3b dropped because they gave no failure scenario.
- `Not confirmed: {ids, or none}`: the open findings that no scout found again and that the merge did not confirm gone. They stay open.

## Findings

{The output of `wf_read { "items": [{ "op": "findings table" }] }` (CLI: `wf.mjs findings table`), unchanged: open rows first, then the closed rows (resolved, refuted, fixed, dismissed) for history.}

## Open Findings (Detailed)

One section per open BLOCKER and HIGH finding of this scope, from its ledger entry:

### {ID}: {issue} [{SEVERITY}]

**Location:** `{file}:{line}` | **Source:** {dimension}{, and each wording of `also-issues`}
**Evidence:** {evidence}
**Fix:** {fix}
**Confidence:** {confidence} | **Surfaced:** {surfaced-at} | **Last seen:** {last-seen-at}

## Fix Status

Present once any finding of this scope has status `fixed` or `could-not-fix`. One row per fix step, in commit order: the finding, its commit and the check that passed. The person can revert a single fix, because each fix is its own commit.

| ID | Sev | Status | Commit | Check | Notes |
|----|-----|--------|--------|-------|-------|
| {ID} | {SEV} | fixed / could-not-fix | {SHA or —} | {the test or suite that passed; for a BLOCKER or HIGH behaviour fix, the test that failed before the fix} | {the reason of a could-not-fix, or a one-line summary; the ids fixed by the same root-cause commit} |

## Soft Findings

Informational observations that are not findings: each verify `## Friction Notes` and `## Free Exploration Notes` entry, with its source file. Write "None" when there are none.

## Recommendations

### Must Fix
{The open BLOCKER and HIGH findings, and each `could-not-fix` finding with its reason}

### Should Fix
{The open MED findings}

### Deferred
{The `deferred` findings with their reasons — re-triage later via `/wf review <slug> triage`}

### Consider
{The open LOW and NIT findings}
