# Verify sub-agent charters

`verify.md` Step 4 dispatches these charters per [../_subagents.md](../_subagents.md). Children may build, boot, and drive; they never edit source. Each returns evidence; the parent composes the artifact and the verdict. Inject the live `steer` entries in scope into every prompt ([../_decisions.md](../_decisions.md)).

This file holds sub-agents 1, 2, and 5. Two charters have their own file, because they apply only in some runs:

- Sub-agent 3, Interactive & Runtime-Truth Verification: [_runtime-evidence.md](_runtime-evidence.md). Load it when the slice has a user-observable AC.
- Sub-agent 4, Augmentation Re-verification: [_augmentation.md](_augmentation.md). Load it when `02c-craft.md` exists or `augmentations:` is not empty.

### Functional sub-agent 1 — Static Analysis & Build

Prompt the agent with all of the following.

**Lint and format.** Detect the linters from config files (`.eslintrc*`, `biome.json`, `ruff.toml`, `.golangci.yml`, `Cargo.toml [lints]`). Run them (`npm run lint`, `ruff check .`, `golangci-lint run`, `cargo clippy`). Report pass/fail, errors vs warnings, and which errors sit in files this slice changed vs pre-existing.

**Type checking.** Detect the type system (`tsconfig.json`, `mypy.ini`, `pyright`, the Go or Rust compiler); run it (`npx tsc --noEmit`, `mypy .`, `go build ./...`, `cargo check`); report pass/fail and slice-affected vs pre-existing errors.

**Build.** Run the project build (`npm run build`, `go build ./...`, `cargo build`, `make`); report success/failure, warnings, and the output artifact.

**Performance gate (only with the `benchmark` augmentation or a performance acceptance criterion).** Without one of them, do not build the base branch and do not compare build times. Record `metric-bundle-size-delta-pct: skipped — no performance criterion`.
- **Bundle size (web):** compare the output artifact size against the base branch in a scratch worktree, per the scratch worktree rule of [_workflow-rules.md](../_workflow-rules.md): `wf_act { "op": "worktree add", "slug": "<slug>", "name": "base-<slice-slug>", "commit": "<base-branch>" }` (CLI: `wf.mjs worktree add "<root>" <slug> base-<slice-slug> <base-branch>`), build there, measure the size of both output folders, then `wf_act { "op": "worktree remove", "slug": "<slug>", "name": "base-<slice-slug>" }` (CLI: `wf.mjs worktree remove "<root>" <slug> base-<slice-slug>`). The working tree's in-progress state stays untouched. A size increase ≥ 20% in any chunk is HIGH. Record `metric-bundle-size-delta-pct`.
- **Build time delta:** wall-clock time of the current build vs the base-branch build (from the worktree comparison, else CI cache statistics). An increase ≥ 30% is a WARN.
- **Startup time (service/CLI):** measure the cold start: time one request to `/health` after a fresh start. An increase ≥ 15% vs the base branch is HIGH.
- If the worktree comparison is impossible, record `metric-bundle-size-delta-pct: skipped — <reason>` and the absolute artifact size.

**Security scanning (every slice).**
- **Dependency CVEs:** `npm audit --audit-level=high`, `cargo audit`, `pip-audit`, `go list -json -m all | nancy sleuth`, or the project's equivalent. New critical/high CVEs introduced by this slice are BLOCKER.
- **Secret detection:** `git diff <base-branch>...HEAD | trufflehog --stdin` or `gitleaks detect --source=. --log-opts="<base>..<head>"` when available; otherwise grep the diff for API key, secret, password, token, and credential assignments in string literals. Any finding is BLOCKER.
- **SAST:** `semgrep --config=auto` on touched files when semgrep is installed; report new HIGH+ findings in slice-modified files.
- Report `security-scan-result: pass | fail | skipped` (`skipped` only when no tooling is installed and no pattern matched). New findings are BLOCKER regardless of the convergence verdict.

**`sdlc-debt:` marker hygiene (this slice's diff only).** Run `git diff <base-branch>...HEAD | grep -nE 'sdlc-debt:'`. A marker is **well-formed** when it names a ceiling (the known limitation: global lock, O(n²) scan, naive heuristic, hard-coded value) and an upgrade path; a bare marker is LOW. A marker is **recorded** when the shortcut appears in `05-implement-<slice-slug>.md` `## Anything Deferred` or `## Known Risks / Caveats`; an unrecorded marker is invisible debt, MED. Verify validates freshly written markers, not the repo's debt backlog (that is retro's reconcile and `/wf intake simplify codebase`). Report `debt-markers-found`, `debt-markers-malformed`, `debt-markers-unrecorded`; malformed or unrecorded markers enter the Step 7.6 fix loop (Fix = make it well-formed and record it; the shortcut itself stays).

### Functional sub-agent 2 — Test Execution

Prompt the agent with all of the following.

**Test receipt.** Run `wf_job { "op": "receipt", "slug": "<slug>", "slice": "<slice-slug>", "check": true }` (CLI: `node "<skill-dir>/scripts/wf.mjs" receipt "<root>" <slug> <slice-slug> --check`). When it prints `receipt reusable:` (the receipt passed, no code changed in a commit after its `sha`, and each change of its `dirty` list keeps its hash), the commands it names count as run green: report them with `source: receipt <sha>`, and run only the checks below that the receipt does not cover. When it prints `receipt stale:` or `no receipt`, ignore the receipt.

**Unit tests.** Run the command that `profile affected` prints for the files of the slice, with verbose output. Run no whole suite that `profile covered` reports covered; the `full` suite runs at the packet end ([../_long-runs.md](../_long-runs.md), Terms). Report total/passed/failed/skipped, failures with full error output, and duration.

**Integration tests.** Run an integration suite only when the `affected` suite of the test profile names it (`wf_query { "op": "profile show" }` (CLI: `wf.mjs profile show`)). Run it with verbose output; report the same counts; note flaky tests (recent skip/unskip patterns in git log).

**Coverage (when a run already made it).** Report coverage for the files this slice changed from a coverage report that a run of this slice already wrote; flag new code paths at 0%. Do not start a coverage pass in verify.

**Skipped-gating-spec mapping (a skip is a missing-evidence event, not a green).** A spec that did not execute (guard exit, `.skip`/`.todo`, missing env or secret, filtered out) produced no evidence for the AC it gates and cannot inherit the suite's green. Map every skipped spec to its AC and record `skipped-gating-specs: [{spec, ac, precondition}]` (`precondition` = the unmet reason, such as `E2E_ADMIN_USER_EMAIL` unset). The AC gate (Step 7.5) routes each such AC through another rung, a deferral with a probe receipt, or `blocked-runtime-evidence-missing`.

**Other slices.** Do not run the suites of other slices again. The `full` suite of the packet end ([../_long-runs.md](../_long-runs.md), Terms) finds a regression in an earlier slice. Record `cross-slice-regressions-found: 0`.

### Web research sub-agent 5 — Freshness: Dependencies, AC Staleness, and Standards Drift

Launch when any of these holds: a test failure occurred; the plan is older than 14 days (`created-at` in `04-plan-<slice-slug>.md`); the slice modifies an integration point with an external API or schema.

**Dependency drift.** For each failure, check whether the failing library or API released breaking changes since the plan was written; search for known test-compatibility issues with the project's dependency versions; check whether fixtures or mock data reference external schemas or APIs that changed.

**AC staleness (when plan age > 14 days or the slice touches external integrations).** For each AC naming an external API, schema, protocol, or third-party service, search for breaking changes or deprecations since the plan's `created-at`. Flag stale criteria `ac-stale: true` with a one-line change description; staleness is not a verify failure, it surfaces under `## Freshness Research` and routes to `/wf plan` (Option E) when the drift is material. Record `ac-staleness-checked: true | false` and `ac-stale-count: <N>`.
