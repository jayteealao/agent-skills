# Output boundary & shared context
Apply `intake/_intake-context.md`: the External Output Boundary and the workflow-registry and slug rules. Do not restate them here.

You are running `/wf intake optimize`. An optimize slug changes code toward one number. Its lifecycle replaces shape and plan with a metric spec, and the loop of `/wf loop optimize` writes the slice and the implement artifacts.

# Pipeline
`01-optimize` (intake) → `02-optimize-spec` → **[the person confirms the spec]** → `/wf loop optimize` (the loop → `03-slice`, `05-implement-optimize`) → `/wf verify <slug> optimize` → `/wf review` → `/wf ship` → `/wf retro`

| | Detail |
|---|---|
| Requires | See [## Requires](#requires). |
| Produces (this command) | `01-optimize.md` (`type: intake`, the brief), `02-optimize-spec.md` (`type: optimize-spec`), a conformant `00-index.md` (`type: index`, `workflow-type: optimize`), and the registry row. |
| Gate | The person confirms the spec. The choice of metric is the largest risk of the loop. |
| Next | `/wf loop optimize <slug>`. On a host with no optimize driver, the next step is `/wf loop goal <slug>`. |

Optimize is standalone only. It roots its own slug, so it never attaches to an existing slug as a compressed slice.

A model-eval metric fits as well as a time or a size: an accuracy, an F1, a loss or a pass rate that an eval script prints for a fixed eval set, with a fixed seed. The holdout is then a split of the data that the eval set does not hold.

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| the code that the metric exercises | artifact | always | |
| `00-index.md` | artifact | on-resume | |
| `01-optimize.md` | artifact | on-resume | |
| `02-optimize-spec.md` | artifact | on-resume | |
| `decisions.yaml` | artifact | if-present | |
| `intake/_intake-context.md` | procedure | always | |
| `intake/_change-mode-tail.md` | procedure | always | |
| `intake/_intake-provenance.md` | procedure | always | |
| `intake/_intake-provenance-consume.md` | procedure | mode:from | |
| `01-optimize.md` | writes | | |
| `02-optimize-spec.md` | writes | | |

# Step 0 — Orient

1. Resolve the slug:
   - When the argument names an existing workflow whose index has `workflow-type: optimize`, this is a resume. Read `00-index.md`, `01-optimize.md` and `02-optimize-spec.md` with `wf_read { "slug": "<slug>", "items": [{ "op": "record get", "name": "<name>" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record get "<root>" <slug> <name>`) (per [_records.md](../_records.md); `index` names the index), then continue at the first step whose artifact is absent or not confirmed.
   - Otherwise, this is a new optimize workflow.
2. Name it per "New slug" of [_intake-context.md](_intake-context.md), with the form `optimize-<short-description>`.
3. Apply `_intake-provenance.md`. A `from <source-slug>` token seeds the objective from the source.
4. Apply the stack policy of `_change-mode-tail.md`. The one-line stack confirm rides the Step 1 question round. Set `ux-impact: none` unless the metric measures a user surface.
5. Branch: ask per [_gate-question.md](../_gate-question.md), with the options `Create dedicated branch (recommended)` and `Use current branch`. On a dedicated branch, run the base check first (`wf_query { "op": "base check", "base": "<base>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" base check "<root>" --base <base>`), [_workflow-rules.md](../_workflow-rules.md)); then run `git checkout -b optimize-run/<slug>`. Do not name the branch `optimize/<slug>`: the loop uses that name for its trunk.

# Step 1 — Brief → `01-optimize.md` (`type: intake`)

Ask per [_gate-question.md](../_gate-question.md), in one round:

1. **The objective.** What number moves, and why does it matter?
2. **The metric command.** Which command prints the number? The last line of its standard output is one number, or a JSON object with the number under one key. A command that does the measured work several times after one start prints a JSON array of numbers there: the loop uses their median as the value of the run.
3. **The direction.** Is lower better, or higher?
4. **The guard.** Which command must exit 0 after every change? It is the narrowest command that proves the metric still holds (the tests of the code that the metric exercises), not the whole suite: the guard runs after every trial. Run the `full` suite once, before `optimize finish`, with `profile run`. When the objective keeps results unchanged and the guard compares outputs (a golden file, a hash, byte-equal output), write `results: unchanged` in the spec: an exact trial then needs only `min-gain`. Ask no question for it; the person confirms it with the spec. When the objective lets results change (`results: may-change`), ask in the same round for the compare command (its last line is one JSON object of named statistics, each a number or `{ "mean": n, "se": n }`) and for a command that proves a change leaves results unchanged, if one exists (`exact.command`).
5. **The stack confirm**, from Step 0.
6. **The commit type**, only in a repo of typed commit subjects. Before the round, read the last 100 subjects of the branch: `git log -100 --no-merges --format=%s`. When 80% or more read `<type>(<scope>)?: <subject>` (`fix: …`, `perf(sim): …`), ask which type the loop's commits use, and recommend `perf` for a time or a size metric. Write the answer as `commit-type` in the spec. Otherwise ask nothing and leave the field out. The baseline makes the same read and refuses a typed repo whose spec has no `commit-type`.

Write the draft `<wf-dir>/.draft/01-optimize.md` with this frontmatter, and the body sections `## Objective`, `## Metric`, and `## Guard`, then run `wf_run { "op": "record put", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record put "<root>" <slug>`):

```yaml
---
schema: sdlc/v1
type: intake
slug: <slug>
workflow-type: optimize
status: complete
stage-number: 1
created-at: "<iso-8601>"
updated-at: "<iso-8601>"
tags: [optimize]
refs:
  index: 00-index.md
  next: 02-optimize-spec.md
next-command: wf-optimize
next-invocation: "/wf loop optimize <slug>"
---
```

# Step 2 — Prove the commands

1. Run the metric command once from the project root. The last line of its standard output must parse as one number, as a JSON array of numbers, or as JSON with the named key. When the line does not parse, show the output and ask again.
2. Run the guard once. The guard must exit 0. When the guard fails, report the failure and end the run. A loop cannot start from a red guard.
3. Record the time of each run. The spec's `trial-timeout` must be larger than the time of the guard plus `repeat` metric runs.
4. Run `wf_job { "op": "optimize metric-check", "slug": "<slug>", "cmd": "<the metric command>" }` (CLI: `node "<skill-dir>/scripts/optimize.mjs" metric-check "<projectRoot>" <slug> --cmd "<the metric command>"`), with `--key <key>` when the brief names one. It runs the metric 5 times, writes nothing, and prints `spread`, `noise`, `threshold` and `instrument`. With `metric.paired`, the noise of a paired block is usually much smaller than this spread. Show the person the numbers beside `metric.min-gain`, so the person sets the smallest gain to keep with them.
5. When the result has `warnings`, show each one before the spec. A coarse metric moves in steps, and its keep threshold is only a few steps wide: the loop then cannot tell a small gain from the next step. Propose a metric command that does more work in one run, or that reads a finer counter.

# Step 3 — Spec → `02-optimize-spec.md` (`type: optimize-spec`)

1. Read the code that the metric exercises. Propose `allowed-paths` from that code. Propose `off-limits` for the metric, guard and holdout files and their fixtures: the script adds those files, but name them so the person sees them.
2. Ask how long the loop can run, per [_gate-question.md](../_gate-question.md): that time is `budget.wall-clock`, and `budget.trials` stays `null`. Say what the time buys, from the times of Step 2: one trial takes the guard, `2 × repeat + 2` metric runs with pairing, and several minutes for its agents. The machine must stay quiet for the measurements of the whole run. A run of a day or more is `24h` or `3d`. With no time limit (`wall-clock: null`), the loop goes on until `max-extra` plateau rounds in a row find nothing: recommend a time limit for the first run on a project. Propose the branch rounds from the table below.
3. Read the commit hooks of the project: `lefthook.yml`, `.pre-commit-config.yaml` and `.husky/`. Every trial commit passes these hooks, and a hook that refuses a commit rejects the trial. When a hook checks the format, propose that formatter as `format` (for example `cargo fmt --all` for a `cargo fmt --check` hook). The loop runs it on each change before the commit.
4. When the build of the stack writes to a folder that one environment variable moves, propose `shared-build` with that variable: `CARGO_TARGET_DIR` for a Rust workspace. Each branch of a round has its own worktree, and the shared folder spares each new worktree a cold build. Leave it out for other stacks.
5. Propose `profile`. When the project has a profiler or timer counters that print the share of each part of the work, write that command. Otherwise propose `profile: agent`: a profiler agent then adds counters in a probe worktree before the first trial and before each round. Leave it out only when the person declines.
6. Propose a holdout: a second command that prints the same kind of number, and that the proposer never sees. It shows a change that fits only the inputs of the metric. A useful holdout does other work than the metric: other inputs, another configuration or another size, so that its run takes other code paths. A holdout that differs only in a seed or a count runs the same workload. Run `metric-check` again with `--holdout "<the holdout command>"`, and show its `warnings`. Leave the holdout out only when the person declines.
7. Ask the person to confirm or edit the spec, per [_gate-question.md](../_gate-question.md). Show the whole frontmatter.
8. Write the draft of `02-optimize-spec.md` and put it. Write `confirmed-by` with the person's name only after the person confirms. Until then, write `status: draft` and `confirmed-by: null`, and end the run.

| Field | Default | Meaning |
|---|---|---|
| `metric.repeat` | 5 | Runs for each measurement. The noise floor is half the spread of the baseline runs; from 3 trial blocks on, it follows their spread, up or down |
| `metric.min-gain` | `2%` | The smallest gain to keep, absolute or percent. A keep also needs a gain above 2 × noise |
| `results` | none | `unchanged` when the guard proves every result unchanged: a paired trial then needs only `min-gain`. `may-change`: the person accepts changed results once, at finish, from the table of `compare.command` |
| `metric.paired` | `true` for a new spec | Compare each trial with the best of its lane in turns. A block takes `2 × repeat + 2` metric runs, and it cancels the drift of the machine |
| `metric.coarse-steps` | 20 | The metric is coarse when its baseline values tie and the keep threshold is narrower than this many steps of the metric |
| `metric.step-floor` | 3 | The smallest gain that a coarse metric can keep, in steps. `0` turns it off |
| `metric.target` | `null` | When the kept value reaches it, the loop is complete |
| `budget.trials` | `null` for a new spec | The most trials, trunk and branch together. `null`: no count; the wall clock is the budget. A spec with no `trials` field has 60 |
| `budget.plateau` | 8 | Trunk trials in a row with no keep that open a branch round |
| `budget.wall-clock`, `budget.tokens`, `budget.trial-timeout` | `6h`, `null`, `10m` | The other limits |
| `budget.propose-time` | `15m` | The time of one proposer. Its builds and benchmarks run only as probes, under the measure lock. At twice this time, its probes refuse, and it returns its best hypothesis |
| `branch-rounds.at` | `[0%, 33%, 66%]` | The share of `budget.trials` used at which a round opens. When the wall clock allows fewer trials, the share is of that smaller number. With no trial count, it is the share of `budget.wall-clock`. `[]` turns the rounds off |
| `branch-rounds.branches` | 4 | Branches of each round |
| `branch-rounds.branch-trials` | 6% of `budget.trials`, at least 3 | Trials of each branch |
| `branch-rounds.max-extra` | 2 | The plateau rounds in a row with no gain that stop the loop. A plateau round with a winner sets the count back to 0 |
| `branch-rounds.merge` | `consider` | After a round, consider a merge of the other kept branches into the trunk. `off` keeps only the winner |
| `branch-rounds.prune` | `on` | A branch with no keep that trails the leader gives its other trials to a new fork of the leader. `off` keeps every branch to the end of the round |
| `width` | 1 | Trunk proposals for each batch. Measurement stays serial |
| `checkpoint-every` | 5 | Trunk trials between two holdout checks |
| `ablate` | `on` | Before the commits of finish, revert each kept change alone and measure what it still gives. `off` commits the changes with no check |
| `format` | `null` | A command that formats each change before its commit. Propose it from the commit hooks |
| `commit-type` | none | The type of the loop's commit subjects, for example `perf`. Only in a repo of typed subjects (Step 1) |
| `shared-build` | `null` | The variable that moves the build folder. The loop sets it to one folder for every worktree |
| `profile` | `null` | A command that prints the profile as JSON lines, or `agent` for the profiler agent. The proposers start from it |

```yaml
---
schema: sdlc/v1
type: optimize-spec
slug: <slug>
status: confirmed
objective: "<the objective>"
confirmed-by: "<the person>"
confirmed-at: "<iso-8601>"
metric:
  command: "<command>"
  key: null
  direction: lower
  unit: "<unit>"
  target: null
  repeat: 5
  min-gain: 2%
  paired: true
guard:
  command: "<command>"
results: unchanged   # or may-change with exact and compare below; leave the line out otherwise
# exact: { command: "<command>" }     # may-change only, optional
# compare: { command: "<command>" }   # may-change only, required
holdout:
  command: null
  tolerance: 1%
allowed-paths: ["<glob>"]
off-limits: ["<glob>"]
budget:
  trials: null
  plateau: 8
  wall-clock: 6h
  tokens: null
  trial-timeout: 10m
  propose-time: 15m
branch-rounds:
  at: [0%, 33%, 66%]
  branches: 4
  branch-trials: 3
  max-extra: 2
  merge: consider
  prune: on
width: 1
checkpoint-every: 5
ablate: on
format: null
commit-type: perf   # only in a repo of typed commit subjects; leave the line out otherwise
shared-build: null
profile: agent
created-at: "<iso-8601>"
updated-at: "<iso-8601>"
tags: [optimize]
refs:
  index: 00-index.md
  intake: 01-optimize.md
next-command: wf-optimize
next-invocation: "/wf loop optimize <slug>"
---
```

The body is the prose that every proposer reads: what the code does, where the time or the score goes, and the ideas that the person wants tried or avoided.

# Step 4 — Index and registry

Write the draft of `00-index.md` from the index template of `_change-mode-tail.md`, with these values, and put it:

- `title: "Optimize: <objective>"`, `workflow-type: optimize`, `tags: [optimize]`, `current-stage: implement`, `stage-number: 5`. The loop is the implement stage of this lifecycle.
- `selected-slice: optimize` and one slice, `optimize`, with `status: defined` and `complexity: m`.
- `review-scope: per-slice`.
- `workflow-files`: `00-index.md`, `01-optimize.md`, `02-optimize-spec.md`.
- `progress`: `intake: complete`, `design: skipped`, `slice: not-started`, `plan: skipped`, and every later stage `not-started`.
- `design-skip-reason: "an optimize loop changes code toward a metric; it draws no surface"`.
- `next-command: wf-optimize` and `next-invocation: "/wf loop optimize <slug>"`. On a host with no optimize driver, the next step is `/wf loop goal <slug>`: the goal contract carries the loop ([optimize.md](../optimize.md), "Without the driver").

# Step 5 — Hand off

End with the dispatcher's summary block. The narrative says the metric and its baseline run, the guard, the allowed paths, the budget and the branch rounds, and that the person confirmed the spec. `Next: /wf loop optimize <slug>`; on a host with no optimize driver, `Next: /wf loop goal <slug>`.
