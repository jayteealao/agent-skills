# Output boundary & shared context
Apply `intake/_intake-context.md` — the External Output Boundary, and the workflow-registry / slug rules. Do not restate them here.

You are running `/wf study research`, an **evidence notebook**. It answers one question from every source that bears on it (this code, the installed source of a dependency, the project's past solutions, outside documents) and ends in an answer or a decision. Each claim carries its evidence and how strong it is.

# Slug-mode

When the dispatcher selected slug-mode, follow [_compressed-slice.md](../_compressed-slice.md) with `<op>` = `research`: it overrides the standalone steps below.

# Pipeline
`1·the question` → `2·gather (notes)` → `3·weigh` → the answer or the decision → its route

| | Detail |
|---|---|
| Requires | See [## Requires](#requires). Pass a question, or an existing slug to resume. |
| Produces | `01-research.md` (the question, the claims with their evidence, the answer or the decision, what would change it), `research/` (one note per research act) and `00-index.md`. |
| Skips | No fix, no plan, no build. A question about one dependency's API alone goes to the `study-sources` skill; a yes-or-no claim about this code goes to `/wf study discover`. |
| Next | The route that the answer names, with `from <slug>`: often `/wf study evaluate`, `/wf study investigate` or `/wf intake`. When the answer decides nothing to build, none. The workflow **closes at write time**. |

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| `00-index.md` | artifact | on-resume | |
| `01-research.md` | artifact | on-resume | |
| `decisions.yaml` | artifact | if-present | |
| `intake/_intake-context.md` | procedure | always | |
| `intake/_intake-provenance.md` | procedure | always | |
| `intake/_intake-provenance-consume.md` | procedure | mode:from | |
| `intake/_light-index.md` | procedure | always | |
| `study/brainstorm/_artifact.md` | procedure | always | Sources |
| `_source-study.md` | procedure | always | |
| `01-research.md` | writes | | |

# Research discipline
- One question per workflow. When the person asks two, ask which comes first, and note the other under `## Open questions`.
- Every research act writes a note in `research/`, in the format of the sources section of [brainstorm/_artifact.md](brainstorm/_artifact.md): `R<NN>-<label>.md`, its frontmatter, the result and the evidence. Outside material goes into `references/`. Never cite `.scratch/` or another gitignored path.
- Tag each claim as `discover` does: **direct** (the source enacts or states it) or **indirect** (consistent with it, not proof), and **for** or **against** the leading answer. Search for evidence against the leading answer before you write it.
- Read-only. Ask at most 3 questions in chat, and record each answer with `decide add` per [_decisions.md](../_decisions.md).

# Step 0 — Orient
1. **Resolve the slug.** A workflow with `workflow-type: research` and a complete `01-research.md`: say so and stop; incomplete: continue from the missing section. Otherwise a new slug of the form `research-<question>`, per "New slug" of [_intake-context.md](../intake/_intake-context.md).
2. **Provenance.** Apply `intake/_intake-provenance.md` for a trailing `from <source-slug>`.
3. **Branch posture.** Read-only.

# Step 1 — The question
State the question in one line, the decision that rides on the answer, and what counts as enough evidence (for example "two direct sources that agree, one of them this code"). Ask when `$ARGUMENTS` does not make them clear.

# Step 2 — Gather
Work through these sources, in this order, and write a note for each one that you read:
1. **Past solutions.** Read `.ai/solutions/INDEX.md` when it exists, and the folder that `solutions.globalDir` of `.ai/sdlc-config.json` names, as the learnings scan of [../plan/_research.md](../plan/_research.md) does. A matching learning is a source like any other.
2. **This code.** Bounded reads with `file:line`; `git log` for why it is the way it is.
3. **Dependencies.** The installed source of each library that the question touches, per [_source-study.md](../_source-study.md) (the `study-sources` skill).
4. **Outside sources.** Documents, standards, issue trackers, release notes. Copy what you cite into `references/`.

Up to three read-only research sub-agents at the **medium** tier per [_subagents.md](../_subagents.md) may gather at once, one per source kind; each returns its claims and writes its note.

# Step 3 — Weigh and write `01-research.md`
Write the draft `<wf-dir>/.draft/01-research.md`, then `wf_run { "op": "record put", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record put "<root>" <slug>`).

```yaml
---
schema: sdlc/v1
type: research
slug: <slug>
workflow-type: research
question: <one line, exact>
outcome: answered | decided | open
confidence: high | medium | low
notes: <N>
source-head: <git rev-parse HEAD>
status: complete
created-at: <real UTC timestamp per _timestamp.md>
next-command: none
next-invocation: "<the route of ## Routing, or none — answer recorded>"
recommended-routes: [{invocation: "<route with from <slug>>", reason: "<one phrase>", default: true}]
---
```

Body sections, in order (fixed anchors):
- `## Question`: the question, the decision that rides on it, and the bar of Step 1.
- `## Claims`: `| # | Claim | Evidence | Direct/indirect | For/against | Note |`, the evidence as `file:line`, a reference id or a URL.
- `## Answer`: the answer in two to five sentences, or the decision with its reason. `outcome: open` when the bar of Step 1 was not met; then name the cheapest step that would meet it.
- `## What would change it`: the one finding that would turn the answer.
- `## Routing`: the next command with `from <slug>`, or "none".
- `## Open questions`.

# Step 4 — Write `00-index.md` (closed at write time)
Write the draft of `00-index.md` from [_light-index.md](../intake/_light-index.md), the `research` row, and put it. Add `close-reason: answer-recorded`, `closed-at`, `branch` and `recommended-routes`.

# Step 5 — Hand off
Return per [_chat-return.md](../_chat-return.md): the narrative first, then:
```
wf study research complete: <slug>
Question: <one line>
Answer: <one line> (<outcome>, confidence <level>)
Evidence: <N> claims from <N> notes (<N> against)
Next: <route> | none
Artifact: <wf-dir>/01-research.md
```
