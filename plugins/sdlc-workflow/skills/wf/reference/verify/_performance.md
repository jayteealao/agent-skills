# Verify: the performance gate of sub-agent 1

[_sub-agents.md](_sub-agents.md) gives this charter to sub-agent 1 in mode `performance`: with the `benchmark` augmentation or a performance acceptance criterion.

**Performance gate (only with the `benchmark` augmentation or a performance acceptance criterion).** Without one of them, do not build the base branch and do not compare build times. Record `metric-bundle-size-delta-pct: skipped — no performance criterion`.
- **Bundle size (web):** compare the output artifact size against the base branch in a scratch worktree, per the scratch worktree rule of [_workflow-rules.md](../_workflow-rules.md): `wf_act { "op": "worktree add", "slug": "<slug>", "name": "base-<slice-slug>", "commit": "<base-branch>" }` (CLI: `wf.mjs worktree add "<root>" <slug> base-<slice-slug> <base-branch>`), build there, measure the size of both output folders, then `wf_act { "op": "worktree remove", "slug": "<slug>", "name": "base-<slice-slug>" }` (CLI: `wf.mjs worktree remove "<root>" <slug> base-<slice-slug>`). The working tree's in-progress state stays untouched. A size increase ≥ 20% in any chunk is HIGH. Record `metric-bundle-size-delta-pct`.
- **Build time delta:** wall-clock time of the current build vs the base-branch build (from the worktree comparison, else CI cache statistics). An increase ≥ 30% is a WARN.
- **Startup time (service/CLI):** measure the cold start: time one request to `/health` after a fresh start. An increase ≥ 15% vs the base branch is HIGH.
- If the worktree comparison is impossible, record `metric-bundle-size-delta-pct: skipped — <reason>` and the absolute artifact size.
