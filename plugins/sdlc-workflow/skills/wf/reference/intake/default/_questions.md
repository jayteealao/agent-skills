# Product-owner question batches (Step 3 of `intake/default.md`)

Ask focused product-owner questions in two batches: substance first (Batch B), process second (Batch A). Ask Batch B first: the branch and appetite answers are better informed after the PO has described the work.

**Batch B — Freeform substance questions (in chat — ASK THESE first):**
Ask freeform questions covering the areas below. 2–5 is typical, but the count is need-driven, not fixed: keep asking (in small batches, building on earlier answers) while the desired outcome is vague, a success criterion is not yet falsifiable, or a mentioned constraint is uncaptured, and stop the moment those are pinned down. Never pad to reach a count; park anything the PO cannot answer now in `open-questions` (`status: awaiting-input`) instead of pressing. **Ground questions in the Step 3 research findings where relevant**: "the code already has X — does this request replace it or extend it?" beats asking the PO to describe what the code already answers. Cover:
- desired outcome and who benefits
- concrete success criteria
- explicit non-goals
- timeline, compliance, operational, or platform constraints
- already-decided technical constraints or vendor choices
- **stack confirmation** (always include this): summarize the Step 1 `stack:` block in one or two human-readable lines and ask: *"I detected this is a `<platforms>` repo using `<ui>` + `<build>`, with `<testing>` for tests and `<observability>` for logging. Available session tooling that looks relevant: `<top 3-5 skills/MCP by name>`. Anything missing, wrong, or off-limits for this task?"* Record the corrections in the person's exact words with `decide add` per [_decisions.md](../../_decisions.md). After the answer arrives, update the `stack:` block in `00-index.md` (add/remove entries to match reality) and set `stack.user-confirmed: true`. In the same question, state the `ux-impact` value in plain words ("This changes how people use `<surface>`, so a design step runs after shape — right?") and set `ux-impact-confirmed: true` after the answer. This is the descriptive contract: detection proposes, the PO disposes. Do **not** use the detected stack to recommend an implementation approach at this stage; that conversation belongs in shape.

**Batch A — Structured process questions (gate questions — asked AFTER Batch B):**
Ask these as gate questions per [_gate-question.md](../../_gate-question.md) (adjust based on what is already known from `$ARGUMENTS` and Batch B).

**The path, before Question 0.** Read the `small-path:` line of the dispatch:
- `auto`: estimate the slices with the rules of [slice.md](../../slice.md). A **well-defined** job (no open question after Batch B; the request or a spec answers the acceptance checks) of **at most two slices** takes the small path with no Question 0: record `decide add --stage intake --key path --answer "Small path (<N> slices)" --by stage`, then run [intake/small.md](../small.md) now. Its return says `small path: <N> slices`, so the person can still say "full lifecycle". Any other job gets Question 0.
- `ask` (`intake.smallPath: "ask"`): ask Question 0.
- `off`, or no line (a driver run, a work packet): the full lifecycle, with no Question 0.

Ask Question 0 first and alone.
```
Question 0:
  question: "Which path should this work take?"
  header: "Path"
  options:
    - label: "Full lifecycle"
      description: "Shape, slices and a plan, then implement, verify, review and ship."
    - label: "Small path"
      description: "Implement and verify now, up to two slices, one commit each on <commit-on branch>, one note. Review and ship only if you want a PR."
  multiSelect: false
```
Put "(Recommended)" on the small path only when the job needs at most two slices and no open question remains. Record the answer with `decide add --stage intake --key path`. When the person chose the small path, ask no other Batch A question: load [intake/small.md](../small.md) and run it now. It replaces items 4 to 9 of `intake/default.md` and the shape phase.
```
Question 1:
  question: "What branch strategy should this workflow use?"
  header: "Branch"
  options:
    - label: "Dedicated (Recommended)"
      description: "New feature branch, PR at handoff, rebase+merge at ship. Best for tracked, reviewable work."
    - label: "Shared"
      description: "Commits on current branch, no PR created. Good for quick fixes on an existing branch."
    - label: "None"
      description: "No git management. Workflow artifacts only, you handle commits yourself."
  multiSelect: false

Question 2:
  question: "What is the appetite for this work?"
  header: "Appetite"
  options:
    - label: "Small"
      description: "A few hours. Single file or minor change. No slicing needed."
    - label: "Medium"
      description: "A day or two. Multiple files, may benefit from slicing."
    - label: "Large"
      description: "Multiple days. Definitely needs slicing and incremental delivery."
  multiSelect: false
```
Record the appetite answer as `appetite:` in the index with `wf_run { "op": "record set", "slug": "<slug>", "name": "index", "path": "appetite=<answer>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record set "<root>" <slug> index appetite=<answer>`) (per [_records.md](../../_records.md)); it is machine-read downstream (shape scales its pre-mortem horizon by it; slice reads it for slice-count expectations).

**Review scope is not a question:** one review per work packet. `00-index.md` carries `review-scope: slug-wide` with `review-scope-confirmed: true`. Only `/wf intake <slug> amend` changes it.

If the user chose "Dedicated" for branch strategy, follow up (in chat or as a second gate question) for:
- Preferred branch name (default: `feat/<slug>`)
- Base branch (default: `main` or `master`, whichever exists)
