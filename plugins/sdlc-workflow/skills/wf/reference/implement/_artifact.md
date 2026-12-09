# Implement artifacts

`implement.md` Steps 7 and 8 write these two records. Write the draft of each record to `<wf-dir>/.draft/<name>`, then run `wf_run { "op": "record put", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record put "<root>" <slug>`) ([_records.md](../_records.md)). Frontmatter is the machine-readable state; the body is the contract and the working record.

## `05-implement.md` (master index)

```yaml
---
schema: sdlc/v1
type: implement-index
slug: <slug>
status: in-progress
stage-number: 5
created-at: "<iso-8601>"
updated-at: "<iso-8601>"
slices-implemented: <N>
slices-total: <N>
metric-total-files-changed: <N>
metric-total-lines-added: <N>
metric-total-lines-removed: <N>
tags: []
refs:
  index: 00-index.md
  plan-index: 04-plan.md
next-command: wf-verify
next-invocation: "/wf verify <slug> <slice-slug>"
recommended-routes:
  - invocation: "/wf verify <slug> <slice-slug>"
    reason: "<one phrase>"
    default: true
---
```

Body, as `# Implement Index`: `## Cross-Slice Integration Notes` (bullets).

## `05-implement-<slice-slug>.md` (per-slice implementation record)

```yaml
---
schema: sdlc/v1
type: implement
slug: <slug>
slice-slug: <slice-slug>
status: complete
stage-number: 5
created-at: "<iso-8601>"
updated-at: "<iso-8601>"
metric-files-changed: <N>
metric-lines-added: <N>
metric-lines-removed: <N>
metric-deviations-from-plan: <N>
metric-review-fixes-applied: 0
commit-sha: "<sha or empty if branch-strategy is none>"
files-modified: [<path>, ...]   # every code path this slice changed; the sibling check of a later implement and the verify augmentations read it
modes: []                       # `ui` when the slice builds UI (implement.md)
tags: []
refs:
  index: 00-index.md
  implement-index: 05-implement.md
  slice-def: 03-slice-<slice-slug>.md
  plan: 04-plan-<slice-slug>.md
  siblings: [05-implement-<other>.md, ...]
  verify: 06-verify-<slice-slug>.md
next-command: wf-verify
next-invocation: "/wf verify <slug> <slice-slug>"
recommended-routes:            # Option A verify (default); Option B review, when applicable
  - invocation: "/wf verify <slug> <slice-slug>"
    reason: "<one phrase>"
    default: true
---
```

Body, as `# Implement: <slice-name>`, in order:
- `## Summary of Changes` — bullets.
- `## Files Changed` — `path: what changed and why`, one line per file.
- `## Shared Files (also touched by sibling slices)` — bullets.
- `## Notes on Design Choices` — bullets.
- `## Verification Seams Built` — the seams that the plan's `## Verification Strategy` named so `verify` can observe each user-observable AC (seeded fixtures, fixed clocks, test ids, test config, test hooks, an authorized tool install). List each as `<AC id / text> → <seam built> at <file:line> (enables <tool / method> to observe it)`. Else write "None needed — [reason]."
- `## Visual Contract Honored (only if `02c-craft.md` was present)` — for each `## Component map` row that the slice uses, `<key> — imported at <file:line> | made at <file:line>`; for each item in `02c-craft.md` → `## Mock fidelity inventory`, `<inventory item> — honored at <file:line> | deviation: <what differs and why>`. When `02c-craft.md` names `boards:`, add one line per board key of the slice: `<key> (design/r<N>/boards/<key>.png) — honored at <file:line> | deviation: <what differs and why>`.
- `## Deviations from Plan` — a "planned API not found" deviation names the source that shows the absence (a `node_modules/` or vendored path, a failing repro, an upstream issue), never just "the API did not work".
- `## Anything Deferred` — capabilities deferred by shape's Round 5 restraint or the plan's ladder, plus any `sdlc-debt:` shortcut, each with its ceiling and upgrade path.
- `## Known Risks / Caveats` — each `sdlc-debt:` shortcut whose ceiling is live in shipped code (a global lock, an O(n²) scan, a hard-coded value).
- `## Freshness Research` — source, relevance, takeaway.
- `## Review Fixes Applied` — reviews mode only, one line per finding: `<finding ID> — fixed | could-not-fix: <reason>`.
- `## Packet Checks` — the long runs outside the slice steps (`_long-runs.md` L5): command and result, one line each.
- `## Steers honoured` — `<D-id> — how the slice honours it`, per late steer or person's answer a step listed. `step complete` refuses without one, or while a request lacks a `done:`/`cannot:` reply.
- `## Steps` (last) — the steps table of [_steps.md](_steps.md).
