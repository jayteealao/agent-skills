You are running the **benchmark augmentation** (`augment/benchmark.md`), a **performance benchmarking wrapper** that runs twice in the lifecycle — once before implement to record a baseline, and once after to measure the delta.

> **Loaded as a sub-procedure (not a standalone key).** Shape decides augmentation (`augmentations-needed` in `02-shape.md`): `plan` loads this file to author its artifact, `implement` wires it, `verify` re-checks it. Run only the mode the calling stage requests.

# Shape
This is a **wrapper**, not an entry point and not a standalone workflow. It writes `05c-benchmark.md` into an existing workflow directory.

```
existing-workflow/
  00-index.md          ← updated (augmentations registry)
  02-shape.md          ← read (scope + performance targets)
  04-plan-*.md         ← read (what is changing)
  05c-benchmark.md     ← written (baseline) / updated (compare)
```

# Two modes

| Mode | When to run | What it does |
|------|-------------|--------------|
| **baseline** | Before `/wf implement` | Identifies benchmark targets, runs benchmarks on current code, records numbers |
| **compare** | After `/wf implement`, before or during `/wf verify` | Runs same benchmarks on modified code, calculates delta, flags regressions |
| **auto-detect** (default) | Either time | If no `05c-benchmark.md` exists → baseline. If baseline exists with no comparison → compare. |

**Mode (set by the calling stage, not by the invocation):**
- auto-detect — if no `05c-benchmark.md` exists → baseline; if a baseline exists with no comparison → compare
- baseline — `plan` loads this file in baseline mode before implement (re-baseline after a major change). Plan runs once per slice, and `05c-benchmark.md` is one per slug: when it exists already, a later slice adds its own targets to the baseline and keeps the numbers that are there. It never measures again a target that has a comparison.
- compare — `verify` loads this file in compare mode after implement, for the targets of its slice

**Per slice.** Each target row names its slice (`Slice` column). The plan of each slice adds its targets and sets the index entry back to `mode: baseline`, `status: ready`; the verify of that slice compares them and sets `mode: compare`, `status: complete`. So implement and verify of every slice find a baseline entry, not only the first.

| | Detail |
|---|---|
| Requires | See [## Requires](#requires). |
| Produces | `05c-benchmark.md` (baseline run) or updated `05c-benchmark.md` (compare run) |
| Updates | `00-index.md` — adds entry to `augmentations:` list (baseline), sets its `mode: compare` and `status: complete` (compare) |
| Does NOT | Write application code, modify the plan, or advance the workflow stage. |
| Next | None of its own: the calling stage's route stands. |

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| `00-index.md` | artifact | always | |
| `02-shape.md` | artifact | always | |
| `04-plan-*.md` | artifact | if-present | |
| `05c-benchmark.md` | artifact | mode:compare | |
| `augment/benchmark/_artifact.md` | procedure | always | |
| `05c-benchmark.md` | writes | | |

# Measurement discipline
You are a **performance analyst**, not an optimizer.
- Do not modify application code. Do not rewrite benchmarks to make them faster.
- Benchmarks must be run on the **actual code** as it currently exists — not on hypothetical or refactored versions.
- If no benchmark framework exists, construct ad-hoc timing measurements using shell commands or language built-ins. Document the measurement method so it can be reproduced exactly in compare mode.
- Do not mutate database state, send real API calls to production, or otherwise cause side effects. Benchmarks must be safe to run in a development environment.
- Follow the steps below in order. Mode-specific sections are labeled clearly.

# Step 0 — Orient
1. **Resolve slug** from first argument. Must match an existing workflow directory.
   - If `<wf-dir>/` does not exist → Stop: "No workflow `<slug>` found."
   - If `wf_read { "slug": "<slug>", "items": [{ "op": "record get", "name": "02-shape.md" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record get "<root>" <slug> 02-shape.md`) exits 1 (no record) → Stop: "No shape found for `<slug>`. Type `/wf intake <slug>` first."
2. **Resolve mode:**
   - If the calling stage names a mode, use it: `plan` names `baseline`, `verify` names `compare`.
   - If no mode is named → auto-detect:
     - No `05c-benchmark.md` (`record get` exits 1) → baseline mode.
     - `05c-benchmark.md` has a target of this slice with no row in `## Comparison Results` → compare mode.
     - Every target of this slice has a comparison → WARN: "Benchmark already has baseline and comparison data for this slice; the calling stage must name `baseline` or `compare`. Stopping." Stop.
3. **Use the workflow context.** `02-shape.md` names the performance-sensitive areas. The plan files name the files and functions that change. In compare mode, `05c-benchmark.md` names the exact targets to run again.

# Load targets

A target of type `load` measures a service under concurrent traffic, not one call. Shape names it in `## Augmentation Plan` ("benchmark: load") when an acceptance criterion is about concurrency, throughput or latency under load. It runs in both modes, beside the other targets.

- **The tool** comes from the stack: `k6` (a `*.js` script), `locust` (a `locustfile.py`), or `vegeta` (a targets file). Use the one the repo has; else pick the one of the stack's language, and record it as `load-tool`.
- **The service** runs per the `service` adapter ([../runtime-adapters/service.md](../runtime-adapters/service.md)): Bootstrap, then the load, then Tear down. Run it on a local or scratch service only, never on a shared or production host.
- **The profile** of each target: the route, the concurrency (virtual users), the duration (at least 60 seconds after a 10-second warm-up) and the request mix. Record it in `## Measurement Commands`, so that compare runs it the same way.
- **The numbers:** requests per second, p50, p95 and p99 latency, and the error rate. Write them in `## Load Results`: `| Target | VUs | Duration | RPS | p50 | p95 | p99 | Errors |`.
- **The thresholds** come from the acceptance criterion, else the defaults: p95 and p99 may not rise more than 10%, and the error rate may not pass 1%. In compare mode, a load target past a threshold is a regression.

# ━━━━━━━━━━━━━━━━━━━━━━
# BASELINE MODE
# ━━━━━━━━━━━━━━━━━━━━━━

## Baseline Step 1 — Identify benchmark targets

### research sub-agent — Benchmark target discovery

Prompt with all of the following:
- Read `02-shape.md` and any `04-plan-*.md` records with `wf_read { "items": [{ "op": "record get" }] }` (CLI: `wf.mjs record get`) (`wf_read { "items": [{ "op": "record list" }] }` (CLI: `wf.mjs record list`) names them). Identify the functions, endpoints, operations, or modules that:
  - Are explicitly named in the shape's `## Affected Areas` section
  - Are performance-sensitive (called frequently, latency-critical, or processing-heavy)
  - Will be modified by this workflow (from the plan)
- Detect the benchmark framework by reading: `package.json` (look for `vitest`, `jest`, `tinybench`, `benchmark` in devDependencies or scripts), `go.mod` (no special package needed — `testing.B` is built-in), `pyproject.toml` or `requirements.txt` (look for `pytest-benchmark`), `Cargo.toml` (look for `criterion`).
- Search for existing benchmark files: `**/*.bench.ts`, `**/*_bench_test.go`, `**/*_test.py` with `@pytest.mark.benchmark`, `**/*.bench.rs`, `**/bench/**`, `**/benches/**`.
- For each benchmark target:
  - If an existing benchmark covers it → record the benchmark command and target name.
  - If no benchmark exists → propose a minimal benchmark (a direct function call timed N times).
- Check for benchmark scripts in `package.json` (`"bench"`, `"benchmark"`, `"perf"`).

Return as structured text:
- `language`: detected primary language
- `benchmark_framework`: detected framework (or "none — will use timing fallback")
- `existing_benchmarks`: list of `{file, target_name, command}`
- `proposed_benchmarks`: list of `{target_function, file:line, proposed_command, type: cpu|memory|throughput|latency|load}`
- `benchmark_command`: the single command to run all benchmarks (or a list of commands)

## Baseline Step 2 — Run benchmarks

Run the benchmark commands identified in Step 1. Rules:
- **Warm up**: run each benchmark at least 3 times and discard the first run (cold-start effects).
- **Minimum iterations**: 10 runs minimum per target. Use the framework's auto-sizing if available.
- **Capture both CPU time and memory allocation** if the framework supports it (e.g., Go `-benchmem`, Vitest `bench` with memory reporter).
- **Record exact commands** so compare mode can reproduce them identically.

If benchmarks fail to run (missing dependency, build error, missing test fixtures):
- Document the failure in the artifact.
- Record "manual measurement required" for that target.
- Do not block — write the artifact with whatever ran successfully.

## Baseline Step 3 — Write `05c-benchmark.md` (baseline)

Write the draft `<wf-dir>/.draft/05c-benchmark.md` with the baseline frontmatter and body sections in [benchmark/_artifact.md](benchmark/_artifact.md) → *Baseline Step 3*. Then run `wf_run { "op": "record put", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record put "<root>" <slug>`) ([_records.md](../_records.md)).

## Baseline Step 4 — Update `00-index.md` augmentations registry

Add the entry to the index: `wf_run { "op": "record set", "slug": "<slug>", "name": "index", "path": "augmentations+={type: benchmark, artifact: 05c-benchmark.md, mode: baseline, status: ready, created-at: <timestamp>}" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record set "<root>" <slug> index "augmentations+={type: benchmark, artifact: 05c-benchmark.md, mode: baseline, status: ready, created-at: <timestamp>}"`).

`mode` is the run kind (`baseline` or `compare`), and `status` is the completion (`ready`, then `complete`). When `augmentations:` already has a benchmark entry (an earlier slice or run), set its fields with `record set index 'augmentations[<n>].mode=baseline' 'augmentations[<n>].status=ready'` (with `<n>` the place of the entry) rather than add a second one.

# ━━━━━━━━━━━━━━━━━━━━━━
# COMPARE MODE
# ━━━━━━━━━━━━━━━━━━━━━━

## Compare Step 1 — Read baseline

Read `05c-benchmark.md` in full with `wf_read { "slug": "<slug>", "items": [{ "op": "record get", "name": "05c-benchmark.md" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record get "<root>" <slug> 05c-benchmark.md`). Extract:
- The targets of this slice from "## Benchmark Targets" that have no comparison row yet — these are the only targets to measure.
- All commands from "## Measurement Commands" — run these exactly as recorded.
- All baseline numbers from "## Baseline Results".

Do not add new targets or change commands. Compare mode must be a faithful reproduction of baseline mode.

## Compare Step 2 — Run benchmarks

Run every command from the baseline's "Measurement Commands" section exactly as recorded. Same warm-up, same iteration count, same flags.

For targets that previously "Could Not Be Measured": attempt again. If still failing, record the continued failure.

## Compare Step 3 — Calculate delta

For each measured target, calculate:
- `delta_ms` = `compare_median` − `baseline_median`
- `delta_pct` = `(compare_median − baseline_median) / baseline_median × 100`
- `alloc_delta_pct` = same calculation for allocations/op
- `regression` = true if `delta_pct > +10%` (slowdown) or `alloc_delta_pct > +25%`
- `improvement` = true if `delta_pct < -10%` (speedup)

## Compare Step 4 — Update `05c-benchmark.md` with comparison data

Add the rows of this slice to `## Comparison Results` (the section on the first compare) with `record edit`, and the comparison frontmatter with `record set`, per [benchmark/_artifact.md](benchmark/_artifact.md) → *Compare Step 4*. Do not overwrite baseline data. Then set the benchmark entry of the index: `record set index 'augmentations[<n>].mode=compare' 'augmentations[<n>].status=complete'`.

# The summary line (both modes)

This runs inside a stage (plan for the baseline, verify for the compare), so it gives no hand-off of its own. The stage's return carries one line of it (`benchmark: <N> targets, <N> regressions`), and no `Next:` line: the stage's route stands. The fields of that line:

**Baseline mode.**
```
benchmark baseline complete: <slug>
Language: <language>, framework: <framework>
Targets measured: <N> (<N> failed)
Branch: <branch> @ <commit>
Re-baseline: re-run `plan` (it re-authors the baseline), or load this file in baseline mode
Artifact: <wf-dir>/05c-benchmark.md
```

**Compare mode.**
```
benchmark compare complete: <slug>
Targets compared: <N>
Regressions: <N> (<list target names>) | none
Improvements: <N> (<list target names>) | none
Largest delta: <target> <±X%>
Tripwires: <none | comma-separated>
Artifact: <wf-dir>/05c-benchmark.md
```

If regressions found, prefix compare summary with:

> ⚠ Performance regression(s) detected. Review before verifying — see §Regression summary in artifact.

# What this sub-procedure is NOT

- **Not a profiler** — The benchmark augmentation measures aggregate time and allocations at the function/endpoint level. For flamegraphs and call-graph analysis, use the `augment/profile.md` sub-procedure: `plan` runs it when `augmentations-needed` of `02-shape.md` names `profile`. `/wf probe` does not profile.
- **Not a soak or capacity test** — a `load` target runs for minutes against a local service. It finds a regression under load; it does not size production or find a leak that takes hours.
- **Not a CI gate** — it is a developer workflow tool. Integrating benchmark regression detection into CI is a separate infrastructure concern.
- **Not a profiling substitute** — if a regression is found but the cause is unclear, find the hotspot before you fix it: the slice that fixes it names `profile` in `augmentations-needed`, and its plan runs `augment/profile.md`.
