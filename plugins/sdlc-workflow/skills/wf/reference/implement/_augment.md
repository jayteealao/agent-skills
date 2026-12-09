# Implement: the augmentation context

`implement.md` Step 0, item 8, loads this file in mode `augment`: when the `augmentations:` list of `00-index.md` is not empty, or when a slice check of the plan is a measured number that the first run misses (list `augment` in `modes:`).

For each entry of the `augmentations:` list of `00-index.md`, do what its type says:

| Type | Artifact | What implement does |
|---|---|---|
| `design-<sub>` (for example `design-harden`, `design-colorize`) | `design-notes/<sub>-<timestamp>.md` | The design code was applied in an earlier pass. Keep the documented changes. |
| `design-audit` | `07-design-audit.md` | Resolve each "critical" or "high" finding. |
| `design-critique` | `07-design-critique.md` | Apply the recommendations of the critique where they conflict with the default choices. |
| `instrument` | `04b-instrument.md` | Build the instrumentation signals of the plan. Each dark-path entry has a designed signal: add its log, metric or trace call to the code you build, with the framework that the artifact names. |
| `experiment` | `04c-experiment.md` | Wire up the experiment: the feature flag, the cohort split and the metric instrumentation of the artifact, with both the variant path and the control path. |
| `benchmark` | `05c-benchmark.md` | Note the baseline numbers of this slice's targets; the build may not regress them. `verify` runs the compare again (it loads `augment/benchmark.md` in compare mode). |
| `migrate` | `04d-migrate.md` | Build the phases of `augment/migrate.md` in order, each as its plan step, with the down migration beside the up one. |
| `tune` | `05d-tune.md` | Read this slice's `## Loop: <slice>` section, not the frontmatter (it holds the latest slice). Run the rounds of `augment/tune.md`: one lever per round, the harness as a slice check after the round's step, until the target is met, the budget is spent, or the number stalls. |

**Start a tune loop yourself** when a slice check of the plan is a measured number and the first run misses it:
1. Write the draft of `05d-tune.md` per `augment/tune.md`, with the metric, the target and the harness of that step in a section for this slice (when the record exists, add the section and keep the others), and run `wf_run { "op": "record put", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record put "<root>" <slug>`) per [../_records.md](../_records.md).
2. Register it in the `augmentations:` list of the index with `type: tune`: `record set "<root>" <slug> index "augmentations+={type: tune, artifact: 05d-tune.md, status: in-progress}"` (the status of the entry: `augment/tune.md`).
3. Run the rounds.
