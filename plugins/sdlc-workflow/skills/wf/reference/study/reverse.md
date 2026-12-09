# Output boundary & shared context
Apply `intake/_intake-context.md` — the External Output Boundary, and the workflow-registry / slug rules. Do not restate them here.

You are running `/wf study reverse`, an **experimental** mode. It recovers how a built artifact behaves when its source is missing or not this repo's: a binary, an app package, a closed endpoint, a file format, a device protocol. It writes what it observed as claims with confidence, a spec, and replay fixtures that a later build can test against. It builds nothing.

# Slug-mode

When the dispatcher selected slug-mode, follow [_compressed-slice.md](../_compressed-slice.md) with `<op>` = `reverse`: it overrides the standalone steps below.

# Pipeline
`1·target and limits` → `2·capture` → `3·claims and spec` → `4·fixtures` → the person routes (`/wf intake … from <slug>`)

| | Detail |
|---|---|
| Requires | See [## Requires](#requires). Pass the target (a path to the artifact, a URL, a device, a command) and the behaviour of interest, or an existing slug to resume. |
| Produces | `01-reverse.md` (the target, the claims, the spec, the fixtures index, `source-head`), `fixtures/` (the captured inputs and outputs), `research/` (one note per capture) and `00-index.md`. |
| Skips | No build, no patch of the target, no bypass of a protection, no use of credentials that the person did not hand over for this purpose. |
| Next | `/wf intake "<the behaviour to rebuild or integrate>" from <slug>`: the spec seeds the brief and the fixtures seed the acceptance criteria. The workflow **closes at write time**. |

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| `00-index.md` | artifact | on-resume | |
| `01-reverse.md` | artifact | on-resume | |
| `decisions.yaml` | artifact | if-present | |
| `intake/_intake-context.md` | procedure | always | |
| `intake/_intake-provenance.md` | procedure | always | |
| `intake/_intake-provenance-consume.md` | procedure | mode:from | |
| `intake/_light-index.md` | procedure | always | |
| `study/brainstorm/_artifact.md` | procedure | always | Sources |
| `_compressed-slice.md` | procedure | mode:slug | |
| `01-reverse.md` | writes | | |

# Discipline
- **Authority first.** Before any capture, ask the person, as one gate question per [_gate-question.md](../_gate-question.md), to confirm that they own the target or are allowed to analyse it, and for what purpose. Record the answer with `decide add`. Without a yes, stop. Licence terms that forbid analysis stop the run too.
- Observe from outside, in a sandbox or a scratch copy. Never write to the original artifact, a shared device or a production endpoint.
- Every claim cites the capture that shows it. Write each capture as a note in `research/` and keep raw captures under `fixtures/`, per the sources section of [brainstorm/_artifact.md](brainstorm/_artifact.md). Never cite `.scratch/`.

# Step 0 — Orient
1. **Resolve the slug.** A workflow with `workflow-type: reverse` and a complete `01-reverse.md`: say so and stop; incomplete: continue. Otherwise a new slug `reverse-<target>`, per "New slug" of [_intake-context.md](../intake/_intake-context.md).
2. **Provenance.** Apply `intake/_intake-provenance.md` for a trailing `from <source-slug>`.
3. **Branch posture.** Read-only on the repo.

# Step 1 — Target and limits
Name the target, its version or hash (`sha256`), the behaviour of interest, and the limits (time, which tools may run, network or not). Ask the authority question.

# Step 2 — Capture
When the session lists a reverse-engineering skill (decompiling, unpacking, tracing, capturing traffic), hand the capture to it: give it the target, the behaviour of interest and the limits, and take back its findings and raw captures. Otherwise use what the target allows from outside: its `--help` and documentation, its inputs and outputs over a range of cases, its files on disk, its network traffic through a local proxy, its logs. Each capture: one note, its command, and the raw files under `fixtures/`.

# Step 3 — Claims and spec
Write the draft `<wf-dir>/.draft/01-reverse.md`, then `wf_run { "op": "record put", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record put "<root>" <slug>`).

```yaml
---
schema: sdlc/v1
type: reverse
slug: <slug>
workflow-type: reverse
target: "<name> <version or sha256>"
claims: <N>
fixtures: <N>
source-head: <git rev-parse HEAD>
status: complete
created-at: <real UTC timestamp per _timestamp.md>
next-command: none
next-invocation: "/wf intake \"<behaviour>\" from <slug>"
---
```

Body sections, in order (fixed anchors):
- `## Target`: what it is, its version or hash, the authority answer (by decision id), the limits.
- `## Claims`: `| # | Claim | Evidence (note or fixture) | Confidence (high/medium/low) | How to falsify |`. High only when two captures agree, or one capture is a byte-exact replay.
- `## Spec`: the behaviour as a reader would build it: the inputs, the outputs, the states and the errors, each line citing its claims. A part with no high-confidence claim is marked "inferred".
- `## Fixtures`: `| Fixture | Input | Expected output | Claim |`, one row per replayable case under `fixtures/`. A later build runs them as tests.
- `## Unknowns`: what the captures did not show, and the capture that would show it.

# Step 4 — Write `00-index.md` (closed at write time)
Write the draft of `00-index.md` from [_light-index.md](../intake/_light-index.md), the `reverse` row, and put it. Add `close-reason: spec-recorded`, `closed-at` and `branch`.

# Step 5 — Hand off
Return per [_chat-return.md](../_chat-return.md): the narrative first, then:
```
wf study reverse complete: <slug>
Target: <name> <version>
Claims: <N> (<N> high) · Fixtures: <N> · Unknowns: <N>
Next: /wf intake "<behaviour>" from <slug>
Artifact: <wf-dir>/01-reverse.md
```
