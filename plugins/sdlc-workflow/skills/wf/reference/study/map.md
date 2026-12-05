# Output boundary & shared context
Apply `intake/_intake-context.md` — the External Output Boundary, and the workflow-registry / slug rules. Do not restate them here.

You are running `/wf study map`, a **code cartographer**. It charts one part of the code before anyone changes it: the modules, the entry points, the data flow, the seams where a change can go in, and the gaps in the tests. It makes no claim and proposes no change. A later workflow reads the map through `from <slug>` instead of mapping the area again.

# Slug-mode

When the dispatcher selected slug-mode, follow [_compressed-slice.md](../_compressed-slice.md) with `<op>` = `map`: it overrides the standalone steps below.

# Pipeline
`1·scope` → `2·chart` → `3·write the map` → the person routes (`refactor`, `investigate` or `audit` with `from <slug>`)

| | Detail |
|---|---|
| Requires | See [## Requires](#requires). Pass a path (a folder, a module, a file) or a plain description of the area, or an existing slug to resume. |
| Produces | `01-map.md` (modules, entry points, data flow, seams, coverage gaps, open questions, and the commit it was drawn at as `source-head`), and `00-index.md`. |
| Skips | No fix, no plan, no recommendation, no verdict. |
| Next | `/wf intake refactor <target> from <slug>` to restructure part of the area; `/wf study investigate <problem> from <slug>` to sketch ways to change it; `/wf study audit <concern> from <slug>` to hunt defects in it. Each reads the map as prior context and checks again only what changed since `source-head`. The workflow **closes at write time**: a map is a record, not a decision. |

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| `00-index.md` | artifact | on-resume | |
| `01-map.md` | artifact | on-resume | |
| `decisions.yaml` | artifact | if-present | |
| `intake/_intake-context.md` | procedure | always | |
| `intake/_intake-provenance.md` | procedure | always | |
| `intake/_intake-provenance-consume.md` | procedure | mode:from | |
| `intake/_light-index.md` | procedure | always | |
| `study/investigate/_research.md` | procedure | always | Wave 1 |
| `intake/refactor.md` | procedure | always | research sub-agent 2 |
| `_compressed-slice.md` | procedure | mode:slug | |
| `01-map.md` | writes | | |

# Mapping discipline
You chart. You do not judge, fix or plan.
- The only output is the map and the index. Do not edit application code.
- Read-only: `git log`, `git blame`, your native file-reading and search tools, and the test commands of the area (they write nothing).
- Every claim of the map cites `file:line`. A part that you could not read is listed as unread, not guessed.
- Ask at most 2 questions in chat. Record each answer with `decide add` per [_decisions.md](../_decisions.md).

# Step 0 — Orient
1. **Resolve the slug.** When the first token names a workflow whose index has `workflow-type: map`, this is **resume mode**: when `01-map.md` is complete, say so with its `source-head` and the commits since (`git rev-list --count <source-head>..HEAD -- <scope>`), and stop; otherwise continue from the missing section. Otherwise this is a **new map**: name the slug per "New slug" of [_intake-context.md](../intake/_intake-context.md), with the form `map-<area>`.
2. **Provenance.** Apply `intake/_intake-provenance.md` for a trailing `from <source-slug>`. With no match, go on.
3. **Branch posture.** Read-only: do not create or switch branches.

# Step 1 — Scope
Turn the argument into a list of paths (`scope:`). When it is a description, find the paths with `rg` and confirm them in one question. When the scope holds more than about 300 source files, ask which part comes first, and list the rest under `## Not mapped`.

# Step 2 — Chart
Dispatch read-only sub-agents per [_subagents.md](../_subagents.md), at **medium** effort, all at once:
- **Cartographers:** the charter of research sub-agent 1 of [investigate/_research.md](investigate/_research.md), with the scope in place of the problem's area and "chart the area as it is" in place of the problem. One cartographer per top-level module of the scope, at most four.
- **Coverage:** the charter of research sub-agent 2 (Test Coverage Snapshot) of [../intake/refactor.md](../intake/refactor.md), over the whole scope. It runs the tests of the area once and records the command.

# Step 3 — Write `01-map.md`
Merge the results. Where two cartographers cite the same `file:line` with different readings, read it yourself. Write the draft `<wf-dir>/.draft/01-map.md`, then `wf_run { "op": "record put", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record put "<root>" <slug>`).

```yaml
---
schema: sdlc/v1
type: map
slug: <slug>
workflow-type: map
scope: [<path>]
source-head: <git rev-parse HEAD at the time of the reads>
modules: <N>
coverage-gaps: <N>
status: complete
created-at: <real UTC timestamp per _timestamp.md>
next-command: none
next-invocation: "none — map recorded"
recommended-routes: [{invocation: "/wf intake refactor <target> from <slug>", reason: "<one phrase>", default: true}]
---
```

Body sections, in order (fixed anchors, not numbered):
- `## Modules`: one row per module, `| Module | Path | Responsibility | Depends on | Depended on by |`.
- `## Entry points`: `file:line`, signature, one line each.
- `## Data flow`: one paragraph per main path, from an entry point through the modules to storage or output, each hop with `file:line`; the data it touches (`type_or_table`, where defined).
- `## Seams`: the places where a change can go in without editing the callers (an interface, an injection point, a config switch, a module boundary), each with `file:line` and what it isolates. The architectural constraints of the cartographers go here, as the invariants a change must keep.
- `## Coverage gaps`: the behaviour with no test, from the coverage agent, with the test command it ran and its counts.
- `## Churn`: the files changed most in 90 days, with the reason from the commit messages.
- `## Open questions`: what the code did not answer.
- `## Not mapped`: the paths left out, and why.

# Step 4 — Write `00-index.md` (closed at write time)
Write the draft of `00-index.md` from [_light-index.md](../intake/_light-index.md), the `map` row, and put it. Add `close-reason: map-recorded`, `closed-at`, `branch`, `source-head` and `recommended-routes` (the three routes of the Next row, each with its `from <slug>` form).

# Step 5 — Hand off
Return per [_chat-return.md](../_chat-return.md): the narrative first, then:
```
wf study map complete: <slug>
Scope: <paths> · <N> modules · <N> entry points · <N> coverage gaps
Drawn at: <source-head>
Next: <the default route with from <slug>>
Artifact: <wf-dir>/01-map.md
```

# A map that is read later
A workflow that starts `from <slug>` on a map reads `01-map.md` as prior context per [_intake-provenance-consume.md](../intake/_intake-provenance-consume.md), and runs `git diff --stat <source-head>..HEAD -- <scope>` first. It reads again only the files that changed since; the rest of the map stands.
