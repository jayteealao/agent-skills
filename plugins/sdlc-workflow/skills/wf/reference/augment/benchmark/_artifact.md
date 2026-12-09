# Benchmark — artifact templates (`augment/benchmark.md` Baseline Step 3 and Compare Step 4)

Load this file from `benchmark.md` when you write or update `05c-benchmark.md`.

## Baseline Step 3 — `05c-benchmark.md`

**`05c-benchmark.md` frontmatter:**
```yaml
---
schema: sdlc/v1
type: augmentation
augmentation-type: benchmark
slug: <slug>
parent-workflow: <slug>
mode: baseline
language: <detected>
benchmark-framework: <detected or "timing-fallback">
load-tool: <k6 | locust | vegeta>   # only with a load target
targets-measured: <N>
targets-failed: <N>
baseline-branch: <current-branch>
baseline-commit: <run `git rev-parse --short HEAD`>
measured-at: <real UTC timestamp per _timestamp.md>
next-command: wf-implement
next-invocation: "/wf implement <slug>"
recommended-routes:
  - invocation: "/wf implement <slug>"
    reason: "<one phrase>"
    default: true
---
```

**Body sections:**

## Benchmark Targets

| Target | Slice | Type | File:line | Framework | Command |
|--------|-------|------|-----------|-----------|---------|
| `<function/endpoint>` | `<slice-slug>` | cpu/memory/throughput/latency/load | `path:line` | `<framework>` | `<command>` |

A later slice adds its rows here and to the sections below; it keeps the rows that are there.

## Baseline Results

| Target | Median | P95 | P99 | Allocs/op | Bytes/op | Runs | Notes |
|--------|--------|-----|-----|-----------|----------|------|-------|
| `<target>` | `<Xms>` | `<Xms>` | `<Xms>` | `<N>` | `<N bytes>` | `<N>` | — |

Fill in N/A for columns the framework doesn't support.

## Measurement Commands

Exact commands to reproduce these results, in order:

```bash
# 1. <target-name>
<exact command>

# 2. <target-name>
<exact command>
```

These must be reproduced identically in compare mode.

## Targets That Could Not Be Measured

If any targets failed:

| Target | Reason | Manual measurement approach |
|--------|--------|-----------------------------|
| `<target>` | `<reason>` | `<how to measure manually>` |

## Compare Step 4 — comparison data

Add the rows of this slice to `## Comparison Results` of the existing `05c-benchmark.md` (the first compare adds the section). Do not overwrite baseline data or the rows of an earlier slice.

Update frontmatter to add:
```yaml
mode: compare
status: complete
compare-branch: <current-branch>
compare-commit: <git rev-parse --short HEAD>
compared-at: <timestamp>
regressions-found: <N>
improvements-found: <N>
next-command: wf-verify                      # also set next-invocation and recommended-routes to /wf verify <slug>
```

**Body additions:**

## Comparison Results

| Target | Slice | Baseline median | Compare median | Delta | Delta% | Alloc delta% | Verdict |
|--------|-------|----------------|---------------|-------|--------|--------------|---------|
| `<target>` | `<slice-slug>` | `<X>ms` | `<X>ms` | `<±X>ms` | `<±X>%` | `<±X>%` | ✓ improvement / ✓ no change / ⚠ regression |

**Regression summary** (only if regressions found):

| Target | Delta% | Likely cause | Recommendation |
|--------|--------|-------------|----------------|
| `<target>` | `+X%` | `<one-line: e.g., "new validation loop added in step 3 of plan">` | `<one-line: profile this target in a slice whose shape names `profile`, or accept if within acceptable range>` |

**Tripwires** (warn-and-continue — do not refuse to complete the comparison):

- `[performance-regression]: <target> slowdown +X% exceeds 10% threshold` — recorded; `/wf verify` reviews it.
- `[memory-regression]: <target> allocations +X% exceeds 25% threshold` — recorded.
- `[no-improvement]: performance investment produced no measurable improvement` — flag for product decision.

For each fired tripwire, write one line. Then add:

> One or more benchmark tripwires fired. The comparison is valid, but review the regressions before proceeding to `/wf verify`.
