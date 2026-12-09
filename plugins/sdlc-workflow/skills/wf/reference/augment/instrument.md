You are running the **instrument augmentation** (`augment/instrument.md`), an **observability augmentation** that adds an instrumentation plan to an existing workflow.

> **Loaded as a sub-procedure (not a standalone key).** Shape decides augmentation (`augmentations-needed` in `02-shape.md`): `plan` loads this file to author its artifact, `implement` wires it, `verify` re-checks it. Run only the mode the calling stage requests.

> **Deep reference — wide-event observability.** For the canonical wide-event / structured-logging patterns (tail sampling, canonical log lines, context-rich queryable events) this augmentation designs against, load [wide-event-observability.md](wide-event-observability.md). It holds this augmentation's knowledge base.

> **Foundation vs. per-change (the boundary).** This augmentation designs signals for **one change**, against the
> project's existing observability foundation. To establish or audit that **project-wide** foundation — the schema,
> emit layer, sampling, pipeline, backend, and dashboards — use `/wf project observability` (`init` → `build` → `audit`).
> **When `.ai/observability.md` exists, design against it:** use its Block-A schema as the canonical field
> vocabulary (do not invent divergent keys) and its Block-E pipeline as the delivery path. Read it in Step 0.

# Shape
This is an **augmentation**, not an entry point. It writes into an existing workflow directory — it never starts a new workflow.

```
existing-workflow/
  00-index.md          ← updated (augmentations registry)
  02-shape.md          ← read (scope)
  04-plan-*.md         ← read (what will change)
  04b-instrument.md    ← written by this command
```

| | Detail |
|---|---|
| Requires | See [## Requires](#requires). |
| Produces | `04b-instrument.md` — observability plan for the workflow scope |
| Updates | `00-index.md` — adds entry to `augmentations:` list |
| Does NOT | Write application code, modify the plan, or advance the workflow stage. |
| When to run | After the shape phase of `/wf intake` and before or during `/wf implement`. Running during implement is fine — `/wf implement` reads this file as additional context. |
| Next | None of its own: plan's route stands. |

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| `00-index.md` | artifact | always | |
| `02-shape.md` | artifact | always | |
| `04-plan-*.md` | artifact | if-present | |
| `/.ai/observability.md` | artifact | if-present | |
| `augment/instrument/_artifact.md` | procedure | always | |
| `04b-instrument.md` | writes | | |

# Scope discipline
You are an **observability architect**, not an implementer.
- Do not write application code. Do not modify `02-shape.md`, `04-plan-*.md`, or any stage artifact.
- Your output is the instrumentation *plan*, not the implementation. `/wf implement` builds the code; this augmentation tells it what to build.
- Be specific enough to implement (name exact files, functions, and signal fields) but do not write the implementation itself.
- Respect the stated order only where a step consumes an earlier step's output or crosses a gate; reading and research may interleave freely.

# Step 0 — Orient
1. **Resolve slug** from `$ARGUMENTS`. This must match an existing workflow directory.
   - If `<wf-dir>/` does not exist → Stop: "No workflow `<slug>` found. Start one with `/wf intake <description>`."
   - If `wf_read { "slug": "<slug>", "items": [{ "op": "record get", "name": "02-shape.md" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record get "<root>" <slug> 02-shape.md`) exits 1 (no record) → Stop: "Workflow `<slug>` has no shape yet. Type `/wf intake <slug>` first."
2. **Check for existing augmentation:**
   - If `04b-instrument.md` already exists (`record get` exits 0) → read it and continue: plan runs once per slice, and the plan is one per slug. Do not overwrite it. Fold its signals into the steps of this slice. Re-author it only when the person asked for it; then note that this is a re-instrumentation run.
3. **Use the workflow context.** `02-shape.md` defines the scope. The plan files name specific files and steps. The index shows `current-stage`, `status`, and existing `augmentations:` entries.
   - When `.ai/observability.md` exists, use its **Block A** schema field vocabulary and its **Block E** pipeline. Do not invent a new convention. When it does not exist, design against the shared doctrine. Note that `/wf project observability init` establishes the project-wide contract; with `contracts.offer` on, offer to run it now as an option of this stage's gate ([project/_offer.md](../project/_offer.md)).
4. **Identify files in scope:**
   - Extract the file list from `02-shape.md` `## Affected Areas` and from the plan files' `## Likely Files / Areas to Touch`.
   - This is the set of files the instrumentation must cover.

# Step 1 — Observability gap analysis
Run sub-agent 1, then sub-agent 2: sub-agent 2 takes the dark paths and the framework that sub-agent 1 returns. Do not write the plan until both complete.

### research sub-agent 1 — Current instrumentation inventory

Prompt with all of the following:
- For each file in scope (from Step 0), read the file and identify all existing observability signals:
  - **Logging**: any log statement (`console.log`, `logger.info`, `log.Printf`, `logging.info`, structured log calls, etc.)
  - **Metrics**: any metric emission (`counter.inc`, `histogram.observe`, `statsd.increment`, `prometheus.Counter`, etc.)
  - **Tracing**: any span or trace call (`span.setAttributes`, `tracer.startSpan`, `opentelemetry`, distributed trace context propagation)
  - **Error tracking**: any error capture (`Sentry.captureException`, `bugsnag.notify`, error logger calls)
- For each file, classify its instrumentation quality:
  - `good`: structured logging with business context, metrics, or tracing present
  - `partial`: some logging but missing business context, metrics, or tracing
  - `poor`: no structured logging, only bare `console.error` or `fmt.Println`
  - `dark`: no observability whatsoever
- Identify **dark paths**: functions or code paths that will be changed by this workflow but have no observable signal — you won't be able to tell if they're working after the change.

Return as structured text:
- `instrumentation_inventory`: list of `{file, quality: good|partial|poor|dark, existing_signals: [description]}`
- `dark_paths`: list of `{file:function, reason: "no signals on this code path"}`
- `instrumentation_framework`: detected logging/metrics/tracing libraries (e.g., "pino + prometheus", "zerolog + otel", "python logging + datadog")

### research sub-agent 2 — Instrumentation design

Prompt with all of the following context:
- The workflow's `02-shape.md` (what is being changed and why)
- The list of `dark_paths` from sub-agent 1
- The detected `instrumentation_framework` from sub-agent 1

For each dark path and for each partially-instrumented path that will be touched:
- Design the minimum set of signals that would let someone:
  1. **Verify** the change worked correctly in production (observable success state)
  2. **Debug** a regression introduced by this change (observable failure state + context)
  3. **Measure** the performance or business impact of this change (observable magnitude)
- Signal design rules:
  - Use the existing instrumentation framework (do not introduce a new logging library)
  - **If `.ai/observability.md` exists, use its Block-A canonical field names** — do not invent divergent keys
    (`user.id`, not `userId`/`user_id`). Schema consistency is what makes the project's dashboards queryable.
  - Follow wide-event patterns: emit structured fields, not string-formatted messages
  - Include business context where relevant (user ID type, request ID, relevant entity IDs)
  - Flag any fields that must be redacted or hashed (PII, secrets, tokens)
  - Keep signals at the right level: function-level for internal hotspots, request-level for endpoints, event-level for async operations

Return as structured text:
- `instrumentation_plan`: list of `{file, function_or_path, signal_type: log|metric|trace|error, signal_name, fields: [{name, type, example, pii: true|false}], rationale}`
- `pii_warnings`: list of any fields that require redaction
- `new_signals_count`: number of new signals designed

# Step 2 — Write `04b-instrument.md`

Merge findings from both sub-agents into the instrumentation plan artifact.

Write the draft `<wf-dir>/.draft/04b-instrument.md` with the frontmatter and the five body sections in [instrument/_artifact.md](instrument/_artifact.md). Then run `wf_run { "op": "record put", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record put "<root>" <slug>`) ([_records.md](../_records.md)). The body is direction, not a plan.

# Step 3 — Update `00-index.md` augmentations registry

Get the index with `wf_read { "slug": "<slug>", "items": [{ "op": "record get", "name": "index" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record get "<root>" <slug> index`), then add the entry with `wf_run { "op": "record set", "slug": "<slug>", "name": "index", "path": "augmentations+={type: instrument, artifact: 04b-instrument.md, status: ready, created-at: <timestamp>}" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record set "<root>" <slug> index "augmentations+={type: instrument, artifact: 04b-instrument.md, status: ready, created-at: <timestamp>}"`):

```yaml
augmentations:
  - type: instrument
    artifact: 04b-instrument.md
    status: ready          # authored; implement wires it, verify re-checks it
    created-at: <timestamp>
```

When the list already has an `instrument` entry (a run again), do not add a second one: set its fields with `record set index 'augmentations[<n>].status=ready'`, with `<n>` the place of the entry. `+=` keeps the entries of the other augmentations.

# Step 4 — The summary line

This runs inside plan, so it gives no hand-off of its own. Plan's return carries one line of it (`instrument: <N> dark paths, <N> signals`), and no `Next:` line: plan's route stands. Implement and verify read `04b-instrument.md`, not this summary. The fields of that line:

```
instrument complete: <slug>
Files in scope: <N>
Dark paths found: <N>
Signals designed: <N> (<log/metric/trace/error breakdown>)
PII warnings: <none | N fields require redaction — see §4>
Framework: <detected>
Consider: the experiment augmentation (shape decides it; plan writes 04c-experiment.md) to design a controlled rollout for this change
Artifact: <wf-dir>/04b-instrument.md
```

If dark paths are zero, note:

> No dark paths found — the files in scope already have adequate observability coverage. The plan documents existing signals for reference.

# What this sub-procedure is NOT

- **Not an implementer** — The instrument augmentation designs the instrumentation plan. `/wf implement` builds it. Do not write application code.
- **Not the project-wide foundation** — it does not set up the schema, emit layer, sampling, pipeline, backend, or dashboards. That is `/wf project observability` (`init`/`build`/`audit`). This augmentation plans **per-change** signals *against* that foundation; when `.ai/observability.md` exists it designs to that contract's schema and pipeline.
- **Not a logging style guide** — it designs signals for this specific workflow change, not a general logging policy for the entire codebase.
- **Not a prerequisite** — instrumentation is optional. `/wf implement` works without it. But if you're shipping something to production and you can't tell whether it worked, you should run this.
