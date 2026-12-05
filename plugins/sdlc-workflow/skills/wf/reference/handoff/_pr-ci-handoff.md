# Shared PR/CI handoff machinery (loaded on demand by `handoff.md`)

This file carries the GitHub-conditional machinery of the PR phase of `/wf ship`: the CI watch procedure (T5.0/T5.3) and the fix-subagent contract (7a CI-red + 7b triage). The PR comment triage loop (T5.1, step 7b) is in [handoff/_pr-triage.md](_pr-triage.md). `handoff.md` instructs you to read this file **in full** the moment the PR/CI path is active (`branch-strategy` is `dedicated`/`shared` and a `pr-number` is recorded). A local-branch handoff (`branch-strategy: none`) never loads it. Once loaded, follow every section below exactly; the same fidelity rules as the parent reference apply.

# The host's PR monitor

A host can have its own PR monitor, which fixes CI and answers review comments by itself. The "PR monitor" row of [_host-surfaces.md](../_host-surfaces.md) names it and its tools. Its default can tell a session to offer the monitor after it opens a PR, and not to poll CI. The person who runs ship asks for the PR phase's own CI watch and comment triage, so this phase keeps both:

1. Let the host show the PR, as the row says.
2. Do not offer, ask about, or turn on the host's PR monitor: not in a gate question, not in a wrap-up question or button, and not in a closing line. The monitor skips the diagnose-then-ask rule of [_ci-red-routing.md](_ci-red-routing.md) and the triage table, and a second fixer pushes to the same branch. When the monitor is already on for the PR, leave it on, and say once in the handoff report that it also acts on this PR.
3. Run the `## CI watch procedure` below in one CI-watch sub-agent. Do not hand the watch to the host.

# CI watch procedure (shared by T5.0 and T5.3)

A **bounded poll loop** that drives the PR's checks to a terminal state. Idempotent and resumable: re-invoking handoff re-enters the loop against whatever the current check state is. Run the loop in one read-only CI-watch sub-agent at **low** effort per [_subagents.md](../_subagents.md). The sub-agent runs steps 1–3, edits nothing, and returns only the outcome (`green`, `red` or `timed-out`), the failed or pending check names, and the poll count. The watch can take up to `max-wait-minutes`. Wait for the sub-agent's result before the next handoff step, and do not ask the person about CI while the watch runs.

One shell call ends long before `max-wait-minutes`. Never run the watch as one long call, and never in the background: start it as a job and wait for the job ([_talk.md](../_talk.md)). `wf_job { "op": "talk job", "slug": "<slug>", "as": "ship:slug-wide", "name": "ci-watch", "max-min": "<max-wait-minutes>", "command": "gh pr checks <pr-number> --watch --interval <poll-interval-seconds>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" talk job "<root>" <slug> --as ship:slug-wide --name ci-watch --max-min <max-wait-minutes> -- "gh pr checks <pr-number> --watch --interval <poll-interval-seconds>"`), then `... talk wait "<root>" <slug> --as ship:slug-wide --job <id>`, again at each "still waiting". The job ends at the ceiling by itself; a job that ended at its time limit is **timed-out**.

Inputs: `pr-number`; `ci-watch.poll-interval-seconds` (default 30); `ci-watch.max-wait-minutes` (default 30). The wall-clock bound is the user's hard ceiling; never exceed it silently.

1. **Read current state:** `gh pr view <pr-number> --json statusCheckRollup`. Partition `.statusCheckRollup[]`:
   - **pending** — `status` ∈ {`QUEUED`, `IN_PROGRESS`, `PENDING`, `WAITING`} (or `state` ∈ {`PENDING`, `EXPECTED`} for legacy commit-status contexts).
   - **failed** — terminal-failed: `conclusion` ∈ {`FAILURE`, `CANCELLED`, `TIMED_OUT`, `ACTION_REQUIRED`, `STARTUP_FAILURE`} (or `state: FAILURE`/`ERROR`).
   - **passed** — terminal-ok: `conclusion` ∈ {`SUCCESS`, `NEUTRAL`, `SKIPPED`} (or `state: SUCCESS`).
2. **Decide:**
   - any **failed** → return **red** (with the failed check names). Stop watching; a red check will not go green on its own.
   - no failed and no pending → return **green**.
   - else (some pending, none failed) → if the elapsed wall-clock since the watch started ≥ `max-wait-minutes`, return **timed-out** (with the pending names); otherwise wait without `sleep`: run `gh pr checks <pr> --watch` as a `talk job` and wait on it with `wf_wait`, then go to step 1.
3. The job above runs `gh pr checks --watch`: it blocks until the checks finish and exits non-zero on a failure, and its `--max-min` is the `max-wait-minutes` ceiling. When the job ends at its time limit, take the snapshot decision of step 2. Steps 1–2 are the fallback where `gh pr checks --watch` is missing, and the source of truth for the partition rules.

Record `ci-watch-rounds: <N polls>` and the terminal outcome in handoff frontmatter (`ci-watch-conclusion`). Never report `green` off a snapshot that still contains pending checks; that is precisely the bug this procedure exists to prevent.

# Fix-subagent contract (shared by 7a CI-red and 7b triage)

Every code fix in handoff is delegated to a subagent so the orchestrator context stays clean and the orchestrator-discipline rule (no code changes by the orchestrator) holds. This contract conforms to the shared fix-loop invariants in [_fix-loop.md](../_fix-loop.md). Dispatch one sub-agent per fix at **medium** effort per [_subagents.md](../_subagents.md), required on every dispatch (the effort pin follows [_fix-loop.md](../_fix-loop.md) rule 3):

- `description`: 3–5 words, for example `"fix CI failure"` or `"fix review thread"`.
- `prompt`: the prompt of [_fix-prompt.md](../_fix-prompt.md), with its `[handoff]` lines, and with its `[code bug]` lines for a code bug. Fill `Prohibitions in the suggested fix` with each prohibition of the diagnosis, unchanged.

**Self-check is a command, not a promise.** "No new lint/type errors" is unenforceable as prose, so the orchestrator fills `Check command` with a real command:
- When `pre-push-checks:` is configured ([_handoff-config.md](_handoff-config.md)), pass the check(s) whose scope covers the fix's files.
- Absent that config, pass the narrowest gate the fix's own file type implies: the repo's formatter for a formatting fix, its linter for the language of the edited file, the single test file for a test fix.
- If nothing narrow exists, say so explicitly in the prompt (`Check command: none available: state what you verified by hand`) rather than leaving the line to be answered decoratively.

**`Method: deviated` is never auto-accepted.** The orchestrator surfaces it to the user *before* the push, quoting the diagnosis's own words next to what the subagent actually did (rule 5 in [_fix-loop.md](../_fix-loop.md)). When the diagnosis carried an explicit prohibition and the deviation touches it, that is a **hard stop**.

The subagent commits but does **not** push; the orchestrator pushes once after a batch (triage step 7) so a single CI run covers all fixes in the iteration. After the subagents return, the orchestrator re-runs the `## CI watch procedure` to confirm the fixes are green (in T5.3).

# Docs drift (before the push of step 7)

Run `wf_query { "op": "docs-drift check", "base": "<base-branch>" }` (CLI: `wf.mjs docs-drift check "<root>" --base <base-branch>`). Each `definite` row is a doc that names a path, symbol or flag the diff deletes, renames or removes: fix the doc on the docs path (the T3 docs of [_docs.md](_docs.md), or one docs commit), and list it in `## Documentation Changes`. List the `mentions` (a doc names an edited path) under `## Documentation Changes` as "to check" only. Neither blocks the push.

# The CI watch steps (7a to 7d)

The steps of [handoff.md](../handoff.md) `# Procedure` that run with a PR (`mode:pr`), after the push and the PR of step 7.

7a. **T5.0: watch CI to green, then settle the reviews.** Skip this step when `branch-strategy` is neither `dedicated` nor `shared`, or no `pr-number` is recorded. Otherwise use the `# CI watch procedure` and the `# Fix-subagent contract` above: steps 7a–7d run them. Read the wait settings (`ci-watch:`, `review-settle:`; the defaults are in [_handoff-config.md](_handoff-config.md)). Then run the CI watch procedure on `pr-number`:

   | Outcome | Do |
   |---|---|
   | green (every check `SUCCESS`, `NEUTRAL` or `SKIPPED`) | Record `ci-watch-conclusion: green`. Settle the reviews per `## Settle reviews` in [_ci-red-routing.md](_ci-red-routing.md): bots only, bounded. Record `bot-reviews-landed`, `bot-review-status` and `review-settle-elapsed-seconds`. |
   | timed-out (checks still pending when the wait bound ran out) | Record `ci-watch-conclusion: timed-out`, set `readiness-verdict: awaiting-input`, list the pending checks in `live-checks-pending`, and stop: write the artifact through steps 8–10. `/wf ship <slug>` resumes: with the range unchanged, the fingerprint guard marks the slug `re-check`, and the watch runs again. |
   | red (one or more checks failed for good) | Apply [_ci-red-routing.md](_ci-red-routing.md): a diagnose-only sub-agent, routing by class and `converges`, one gate question, then a fix, a structural fix, a re-run or a stop. It records `ci-watch-fix-rounds` and `ci-fix-rounds-by-class:`. `ci-watch.max-fix-rounds` bounds the product-bug and test-defect rounds only. |
7b. **T5.1: the PR comment triage loop.** Run the loop of [handoff/_pr-triage.md](_pr-triage.md). Record `triage-iterations`, `triage-fixes-applied`, `triage-fixes-skipped`, `triage-deferred-thread-ids` and `has-deferred-comments`. Skip this step when step 7 skips T5.1, or no `pr-number` is recorded.
7c. **T5.2: rebase onto the base.** Run this step only when `branch-strategy` is `dedicated`. Run `git fetch origin <base-branch>`. When `git merge-base --is-ancestor origin/<base-branch> HEAD` exits 0, record `rebase-status: fast-forward` and `rebase-onto-sha: <git rev-parse origin/<base-branch>>`, and go to step 7d. Otherwise run `git rebase origin/<base-branch>`:
   - **Conflicts:** record `rebase-status: conflicts` and run `git rebase --abort`. Stop: print the conflicting files, recommend `/wf implement <slug> <slice>`, set `readiness-verdict: blocked`, and go to step 9. T5.3 stays pending.
   - **Clean:** run `git push --force-with-lease origin <branch>`. When the lease fails (the branch moved during the T5.1 triage), fetch again and retry once. When the second push also fails, record `rebase-status: lease-failure`, stop, and recommend running this phase again. Otherwise record `rebase-status: rebased-clean` and `rebase-onto-sha`.
7d. **T5.3: the final readiness re-watch.** Run this step only when a `pr-number` is recorded. The triage fixes (step 7b) and the force-push of the rebase (step 7c) start CI again, so do not reuse the T5.0 result.
   a. **Watch CI again** with the `## CI watch procedure`.
      - timed-out: set `readiness-verdict: awaiting-input`, record the pending checks in `live-checks-pending`, and stop: write the artifact through steps 8–10. Running this phase again resumes the watch.
      - red: run [_ci-red-routing.md](_ci-red-routing.md) once. When the failure stays (the person declines, or the bound is reached), set `readiness-verdict: blocked` and write the artifact.
      - green: go on.
   b. **Capture the review snapshot** with `gh pr view <pr-number> --json reviewDecision,statusCheckRollup,mergeable,mergeStateStatus`: GitHub's own merge gate, which the verdict reads. Record `live-review-decision`, `live-checks-failing` and `live-checks-pending` (the `name` of each failed and each pending check of `.statusCheckRollup[]`), `live-merge-state` and `live-mergeable`; the template under Artifacts lists their values. Then run the unresolved-threads query of T5.1 once more. Reply to and resolve each thread of `triage-fixed-threads` that is still open (step 7 of [handoff/_pr-triage.md](_pr-triage.md)). A thread that is still open in fact keeps the verdict out of `ready`. Do not resolve a thread only to clear the merge state.
   c. **Compute the `readiness-verdict` of each slug.** It is a property of the PR: it lives on the lead's artifact, and each follower copies it.

      | Verdict | When |
      |---|---|
      | `ready` | `live-review-decision` is `APPROVED`, or null when no reviewer is required; `live-checks-failing` is empty; `live-merge-state` is `CLEAN` or `UNSTABLE`; `live-mergeable` is not `CONFLICTING`; `commitlint-status` is not `fail`; `pre-push-checks-status` is not `fail`; `public-surface-drift` is not `drift-without-regen`; `rebase-status` is `fast-forward`, `rebased-clean` or `skipped`; `has-deferred-comments` is false. `UNSTABLE` means that only checks that are not required fail: record their names in `live-checks-failing-nonrequired`, so ship sees them. |
      | `awaiting-input` | Checks are still pending, deferred comments exist, a required human reviewer has not answered (`REVIEW_REQUIRED`), or `live-merge-state` is `BLOCKED` after the thread re-check. Record the cause in `readiness-reason`. This phase records the missing approval and returns control. |
      | `blocked` | A hard failure of the `ready` criteria: checks still fail after the re-watch, `CHANGES_REQUESTED`, `live-mergeable: CONFLICTING`, drift without regen, rebase conflicts, or deferred 🔴 blockers. |
   c2. **Compute `pr-readiness-verdict`**, the verdict of the branch that ship gates on: the logical AND over the roster, `ready` only when the PR's `readiness-verdict` is `ready` and every slug on the branch is ready to package. When a roster slug is `not-ready`, it is `awaiting-input`, or `blocked` when that slug's review is `dont-ship`. In single-slug scope on a branch that no other slug shares, `pr-readiness-verdict` equals `readiness-verdict`. Write `pr-readiness-verdict` and `handoff-lead` onto the lead's `08-handoff.md`. Each follower sets `readiness-via: <lead>/08-handoff.md` and copies `pr-readiness-verdict`.

# The frontmatter keys of the PR steps

The keys that steps 5e and 7a–7d write into the frontmatter of `08-handoff.md`, with their values:

```yaml
pre-push-checks-status: <pass | fixed | fail | timed-out | skipped | not-configured>
pre-push-fix-rounds: <N>
workflow-validation: <ok | findings | skipped>
triage-iterations: <N>
triage-fixes-applied: <N>
triage-fixes-skipped: <N>
triage-deferred-thread-ids: [<id>, ...]
has-deferred-comments: <true | false>
rebase-status: <fast-forward | rebased-clean | conflicts | lease-failure | skipped>
rebase-onto-sha: "<sha of origin/<base-branch> at rebase time>"
ci-watch-conclusion: <green | red | timed-out | skipped>
ci-watch-rounds: <N>
ci-watch-fix-rounds: <N>
ci-fix-rounds-by-class: { product-bug: <N>, test-defect: <N>, flaky-or-infra: <N>, non-convergent: <N>, preexisting-unrelated: <N> }
bot-reviews-landed: [<login>, ...]
bot-review-status: { <login>: <landed | declined: <reason> | absent> }
review-settle-elapsed-seconds: <N>
live-review-decision: <APPROVED | CHANGES_REQUESTED | REVIEW_REQUIRED | null>
live-checks-failing: [<check-name>, ...]
live-checks-pending: [<check-name>, ...]
live-checks-failing-nonrequired: [<check-name>, ...]
live-merge-state: <CLEAN | UNSTABLE | BLOCKED | DIRTY | BEHIND | ...>
live-mergeable: <MERGEABLE | CONFLICTING | UNKNOWN>
pre-push-checks-skipped: [{ step: "<run step>", reason: "<why auto-detect skipped it>" }]
```

The body section that T5.1 fills:

- `## Reviewer Comments Triaged`, which T5.1 fills; it is empty when `branch-strategy` is `none` or no PR exists. A table `| Source | File:Line | Severity | Summary | Action |`, where `Action` is `fixed (sha=<short-sha>)`, `applied (sha=<short-sha>)`, `deferred`, `declined` or `noted`. Cite commit SHAs only.
