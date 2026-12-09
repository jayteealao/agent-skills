You are running the **experiment augmentation** (`augment/experiment.md`), an **experiment design augmentation** that designs a controlled rollout for an existing workflow's change.

> **Loaded as a sub-procedure (not a standalone key).** Shape decides augmentation (`augmentations-needed` in `02-shape.md`): `plan` loads this file to author its artifact, `implement` wires it, `verify` re-checks it. Run only the mode the calling stage requests.

# Shape
This is an **augmentation**, not an entry point. It writes into an existing workflow directory.

```
existing-workflow/
  00-index.md          ← updated (augmentations registry)
  02-shape.md          ← read (hypothesis source)
  04b-instrument.md    ← read if present (metrics source)
  04c-experiment.md    ← written by this command
```

| | Detail |
|---|---|
| Requires | See [## Requires](#requires). |
| Produces | `04c-experiment.md` — experiment design with hypothesis, metrics, cohorts, and rollback criteria |
| Updates | `00-index.md` — adds entry to `augmentations:` list |
| Does NOT | Implement flag infrastructure, modify the plan, or advance the workflow stage. |
| When to run | After the shape phase of `/wf intake` (which decides both augmentations) and ideally with the **instrument** augmentation authored first (observability is needed to measure outcomes). Before `/wf implement` so the flag scaffolding is planned before coding begins. |
| Warning | If `04b-instrument.md` is not present, surface a warning — experiments are hard to evaluate without observable signals. Do not block. |

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| `00-index.md` | artifact | always | |
| `02-shape.md` | artifact | always | |
| `04b-instrument.md` | artifact | if-present | |
| `augment/experiment/_artifact.md` | procedure | always | |
| `04c-experiment.md` | writes | | |

# Scope discipline
You are an **experiment designer**, not an implementer.
- Do not write application code. Do not write feature flag code. Do not modify `02-shape.md`, `04-plan-*.md`, or any existing artifact.
- Your output is the experiment *design*. `/wf implement` builds the flag scaffold and rollout code.
- Be specific enough to implement (name flag keys, cohort logic, metric names) but do not write the implementation itself.
- Respect the stated order only where a step consumes an earlier step's output or crosses a gate; reading and research may interleave freely.

# Step 0 — Orient
1. **Resolve slug** from `$ARGUMENTS`. Must match an existing workflow directory.
   - If `<wf-dir>/` does not exist → Stop: "No workflow `<slug>` found. Start one with `/wf intake <description>`."
   - If `wf_read { "slug": "<slug>", "items": [{ "op": "record get", "name": "02-shape.md" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record get "<root>" <slug> 02-shape.md`) exits 1 (no record) → Stop: "Workflow `<slug>` has no shape yet. Type `/wf intake <slug>` first."
2. **Check for existing experiment:**
   - If `04c-experiment.md` already exists (`record get` exits 0) → read it and continue: plan runs once per slice, and the design is one per slug. Do not overwrite it. Fold its flag and cohorts into the steps of this slice. Re-author it only when the person asked for it.
3. **Check for instrumentation:**
   - If `04b-instrument.md` does not exist (`record get` exits 1) → surface this warning in the handoff: "No instrumentation plan found (`04b-instrument.md`). It is strongly recommended to include the **instrument** augmentation (shape adds it to `augmentations-needed`; `plan` authors `04b-instrument.md`) before or alongside this experiment — you need observable signals to measure experimental outcomes."
   - Do not block. Proceed regardless.
4. **Use the workflow context.** `02-shape.md` holds the hypothesis. `04b-instrument.md` names the available metrics. The index shows `current-stage`, `status`, existing `augmentations:`, and `tags`.

# Step 1 — Hypothesis extraction & experiment design
Launch the sub-agent to design the experiment. Do not skip to writing the artifact before the sub-agent returns.

### research sub-agent — Experiment design

Prompt with all of the following:
- Read `02-shape.md` in full with `wf_read { "items": [{ "op": "record get" }] }` (CLI: `wf.mjs record get`). Extract:
  - The implicit or explicit hypothesis: "We believe that [change] will [outcome] for [users]."
  - The change being made (treatment).
  - What the existing behavior is (control).
  - Any acceptance criteria — these become candidate success metrics.
- If `04b-instrument.md` is present, read it with `wf_read { "items": [{ "op": "record get" }] }` (CLI: `wf.mjs record get`) and note the signals that could serve as experiment metrics (prefer already-planned signals over net-new ones).
- Check the codebase for existing feature flag infrastructure:
  - Search for: `LaunchDarkly`, `Unleash`, `Growthbook`, `Flagsmith`, `Split.io`, custom flag files (`featureFlags.ts`, `flags.go`, `flags.py`)
  - If found: note the framework, the existing flag structure, and the naming conventions used for existing flags
  - If not found: note "no feature flag framework detected" and recommend a simple boolean environment variable as fallback

Design the experiment:
1. **Hypothesis** — state it as: "We believe that [treatment] will [metric movement] for [cohort] compared to [control]. We'll know this worked when [primary metric] improves by [threshold] without [guardrail metric] degrading."
2. **Experiment type** — choose one:
   - `feature-flag`: boolean on/off, rolled out by cohort or percentage
   - `a-b-test`: two distinct variants shown to split cohorts (UI-facing changes)
   - `canary`: new behavior rolled out to increasing % of traffic (infra/backend changes)
   - `shadow`: new path runs in parallel but results are discarded (for validation without user impact)
3. **Cohort design** — who gets treatment vs control:
   - Split dimension: user ID hash, region, account tier, new vs existing users, percentage of traffic
   - Split ratio: 50/50 for low-risk changes, 10/90 for high-risk (new feature tries 10% first)
   - Exclusions: any cohorts that must never get the treatment (e.g., enterprise accounts on SLA, accounts in migration)
4. **Metrics**:
   - Primary: one metric that proves the hypothesis (conversion rate, latency p99, error rate, retention)
   - Secondary: 2-3 correlated signals to watch
   - Guardrails: metrics that must not regress (e.g., checkout error rate, session duration, revenue per user)
5. **Duration & stopping rules**:
   - Minimum runtime: enough for statistical significance (use rough heuristic: ≥1000 users in each cohort, ≥7 days)
   - Early stop — WIN: primary metric moves by threshold with p<0.05 (or practical significance)
   - Early stop — LOSS: guardrail metric regresses by >X% — rollback immediately
6. **Flag design**: name, type, and default value for the feature flag (or env var)

Return as structured text: full experiment design covering all 6 elements above, plus `flag_infrastructure_found: true|false` and `flag_framework` if found.

# Step 2 — Write `04c-experiment.md`

Write the draft `<wf-dir>/.draft/04c-experiment.md` with the frontmatter and the seven body sections in [experiment/_artifact.md](experiment/_artifact.md). The minimum runtime and sample, the guardrails and the stopping rules go into the frontmatter too (`min-runtime`, `min-sample`, `guardrails`, `stop-rules`): the readout reads them there. Then run `wf_run { "op": "record put", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record put "<root>" <slug>`) ([_records.md](../_records.md)).

# Step 3 — Update `00-index.md` augmentations registry

Get the index with `wf_read { "slug": "<slug>", "items": [{ "op": "record get", "name": "index" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record get "<root>" <slug> index`), then add the entry with `wf_run { "op": "record set", "slug": "<slug>", "name": "index", "path": "augmentations+={type: experiment, artifact: 04c-experiment.md, status: ready, created-at: <timestamp>}" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record set "<root>" <slug> index "augmentations+={type: experiment, artifact: 04c-experiment.md, status: ready, created-at: <timestamp>}"`):

```yaml
augmentations:
  - type: experiment
    artifact: 04c-experiment.md
    status: ready
    created-at: <timestamp>
```

When the list already has an `experiment` entry (a run again), do not add a second one: set its fields with `record set index 'augmentations[<n>].status=ready'`, with `<n>` the place of the entry. `+=` keeps the entries of the other augmentations.

# Step 4 — The summary line

This runs inside plan, so it gives no hand-off of its own. Plan's return carries one line of it (`experiment: <type>, flag <flag-name>, split <ratio>`), and no `Next:` line: plan's route stands. Implement and verify read `04c-experiment.md`, not this summary. The fields of that line:

```
experiment complete: <slug>
Hypothesis: <one-line>
Type: <feature-flag|a-b-test|canary|shadow>
Flag: <flag-name> (default: false)
Split: <ratio> by <dimension>
Primary metric: <name>
Guardrails: <comma-separated list>
Flag framework: <detected | "none — env var recommended">
Instrumentation: <present | "MISSING — author the instrument augmentation (shape/plan) before shipping">
Artifact: <wf-dir>/04c-experiment.md
```

If `04b-instrument.md` was not found, prefix with:

> ⚠ No instrumentation plan found. The experiment metrics may not be observable. Ensure the **instrument** augmentation is authored (shape decides it, plan writes `04b-instrument.md`) before or alongside implement.

# What this sub-procedure is NOT

- **Not a flag infrastructure builder** — The experiment augmentation designs the experiment. `/wf implement` builds the flag scaffold and rollout code.
- **Not a stats engine** — sample size and significance calculations are directional guidelines, not rigorous statistical analysis. For high-stakes experiments, run a proper power calculation.
- **Not a rollout orchestrator** — it does not flip flags, monitor rollouts, or trigger rollbacks automatically. Those are operational tasks.
- **Not a substitute for product judgment** — it designs the experiment framework; deciding whether the hypothesis is worth testing, and what constitutes a meaningful result, requires human judgment.
