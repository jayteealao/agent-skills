# Output boundary & shared context
Apply `intake/_intake-context.md` — the External Output Boundary, and the workflow-registry / slug rules. Do not restate them here.

You are running `/wf study evaluate`, a **build-or-buy evaluation**. It is `/wf study investigate` with two additions: the person weights the criteria first, and the options include outside ones (a library, a service, a product) beside the ways to build it here. Like investigate, it never picks: the person does.

# Slug-mode

When the dispatcher selected slug-mode, follow [_compressed-slice.md](../_compressed-slice.md) with `<op>` = `evaluate`: it overrides the standalone steps below.

# Pipeline
`1·need and criteria` → `2·options (build and outside)` → `3·score and compare` → the person picks (`# Pick`) → the route of `## Routing`

| | Detail |
|---|---|
| Requires | See [## Requires](#requires). Pass the need ("an audit log for the admin actions"), an existing slug to resume, or `<slug> <option>` to record a pick. |
| Produces | `01-evaluate.md` (the need, the weighted criteria, the option cards, the comparison with a weighted score, the routing) and `00-index.md`. No `02-shape.md`. |
| Skips | No build, no purchase, no sign-up, no install. Outside options are read, never adopted. |
| Next | The person picks: `/wf study evaluate <slug> <option> [reason]`. A build option routes like investigate (`/wf intake fix …` or `/wf intake … from <slug>`); an outside option routes to `/wf intake "use <name> for <need>" from <slug>`. |

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| `00-index.md` | artifact | on-resume | |
| `01-evaluate.md` | artifact | on-resume | |
| `decisions.yaml` | artifact | if-present | |
| `intake/_intake-context.md` | procedure | always | |
| `intake/_intake-provenance.md` | procedure | always | |
| `intake/_intake-provenance-consume.md` | procedure | mode:from | |
| `intake/_light-index.md` | procedure | always | |
| `study/investigate.md` | procedure | always | Effort rubric; Sketching discipline; Pick |
| `study/investigate/_research.md` | procedure | always | |
| `study/investigate/_artifact.md` | procedure | always | |
| `_compressed-slice.md` | procedure | mode:slug | |
| `01-evaluate.md` | writes | | |

The effort rubric, the sketching discipline and the pick closure of [investigate.md](investigate.md) hold here unchanged, with `evaluate` in place of `investigate`.

# Step 0 — Orient
1. **Resolve the slug.** As Step 0 of [investigate.md](investigate.md), with `workflow-type: evaluate` and `01-evaluate.md`. A token after the slug that names an option is **pick mode**: go to `# Pick`. A new slug has the form `evaluate-<need>`.
2. **Provenance.** Apply `intake/_intake-provenance.md` for a trailing `from <source-slug>` (a map or a research workflow seeds the need and the area).
3. **Branch posture.** Read-only.

# Step 1 — The need and the criteria
Ask at most 3 questions, and stop when the options can be scored:
1. **The need.** What it must do, for whom, and the area of the code it lands in.
2. **The criteria and their weights** (the opening question of this mode). Offer the usual ones, filled in for this need: fit to the need, cost over a year (money and upkeep), time to first use, lock-in and exit cost, security and data residency, licence, maturity and support, and the team's skill. The person picks up to six and gives each a weight; the weights sum to 100. Record the answer with `decide add`.
3. **Constraints**: anything off-limits (a licence, a budget, a vendor, a hosting rule).

# Step 2 — Options
Run the three sub-agents of [investigate/_research.md](investigate/_research.md) as investigate runs them, with these changes to the prompts:
- **Option generator:** include the ways to build it here and the outside options: at least one library or framework, and one hosted service or product when one exists. Give each outside option its name, its version or plan, and its source (the registry page, the repo, the vendor's docs).
- **Tradeoff characterizer:** add to each card a score from 1 to 5 on each weighted criterion, with one line of evidence. For an outside option, read its real source or docs before scoring it: the `study-sources` skill for a library ([../_source-study.md](../_source-study.md)), the vendor's pricing and terms pages for a service. A score with no evidence is `?`, never a guess.

# Step 3 — Synthesize and write `01-evaluate.md`
Synthesize as Step 3 of [investigate.md](investigate.md) (constraint cross-check, cap of 3 full cards), then write the body per [investigate/_artifact.md](investigate/_artifact.md) with these changes:
- After `## Problem & constraints`, add `## Criteria`: `| Criterion | Weight | What a 5 means |`.
- Each option card adds `- **Kind:** build | library | service | product`, and for an outside option `- **Source:**`, `- **Cost:**` and `- **Exit:**` (what leaving it takes).
- `## Side-by-side comparison` adds one row per criterion (the 1–5 score) and a last row, **Weighted score** (the sum of weight × score ÷ 5, out of 100; a `?` counts 0 and the cell says so). The status-quo column stays.
- The weighted score informs; it does not pick. Say so under the table.

Frontmatter: the frontmatter of `01-investigate.md` (Step 3 of [investigate.md](investigate.md)) with `type: evaluate`, `workflow-type: evaluate`, `criteria: [{name, weight}]`, and `next-invocation: "/wf study evaluate <slug> <option>"`. Write the draft `<wf-dir>/.draft/01-evaluate.md`, then `wf_run { "op": "record put", "slug": "<slug>" }`.

# Step 4 — Write `00-index.md`
As Step 4 of [investigate.md](investigate.md), from the `evaluate` row of [_light-index.md](../intake/_light-index.md). The workflow stays open until the person picks.

# Step 5 — Hand off
As Step 5 of [investigate.md](investigate.md), with the first line `wf study evaluate complete: <slug>` and each option line ending in its kind and weighted score.

# Pick — decision closure
Follow `# Pick` of [investigate.md](investigate.md) with the `evaluate` row of "Closure" in [_light-index.md](../intake/_light-index.md). An outside option prints `/wf intake "use <name> for <need>" from <slug>`.
