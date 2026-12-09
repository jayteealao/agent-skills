# Ship: the run sequence, Steps 1 to 10

Load this file from [ship.md](../ship.md) when the run sequence starts (`mode:release`): the readiness gate of Step 0 item 6 passed with `ok`, `acknowledged` or `amended-inline`, and the deferral gate of item 6.5 is clear. Steps 11 to 14 stay in ship.md.

Each step can run again on its own: detect the done state before you make the side effect.

## No remote (`local-ready`)

With the verdict `local-ready`, the repo has no remote: run no `git fetch`, `git push` or `gh` command. Skip 1.4, 1.6, Step 2, Steps 8 and 9, and 10.3; the collision check of 1.2 is `git tag -l` alone. Step 6 runs `ship merge` for every branch strategy, and Step 7 only tags the merge locally (no release).

## Step 1 — Pre-flight

1.1 **The branch and the tree.** Check that you are on `<branch>`, and read `git status --porcelain`. Other sessions leave uncommitted work in the same tree, so a dirty path alone does not stop the ship. Sort each dirty path into a class, and stop only on a path that needs the person:

   | Dirty path | Do |
   |---|---|
   | A file that the plugin seeded: a `CLAUDE.md` whose diff lies entirely inside the `<!-- sdlc:wf-rules-import -->` fence, an untracked `AGENTS.md` that holds only the `<!-- sdlc:wf-rules -->` fence, or `.ai/.wf-rules-seeded` | The memory seed wrote these; check by the diff that nothing lies outside the fences. Ask a gate question per [_gate-question.md](../_gate-question.md): commit as `chore(sdlc): seed wf rules` (Recommended), or gitignore the marker file. Do not just tell the person to commit or stash. |
   | The `.ai/` bookkeeping of the workflow | Follow the `artifactTracking` setting of `.ai/sdlc-config.json` (see `/wf project ship-plan init`). `tracked`: offer to commit the bookkeeping now as `chore(sdlc): workflow artifacts`. `ignored`: these paths should not be dirty; report the policy breach (likely a missing `.gitignore` block), and do not commit. Not set: ask once for this run, and write the answer (`tracked` or `ignored`) under `artifactTracking` in `.ai/sdlc-config.json`, as `ship-plan init` Step 3.5 does. |
   | The output of `ship-plan build`: a file whose diff carries the `# Added by wf ship-plan build` provenance comment | Do not commit it silently. Offer: route it to a review slice first (Recommended; stop with the `/wf intake <slug> fix …` seed), or accept it as it is, recorded in `## Pre-flight` as `unreviewed-build-output-accepted` with the file list. |
   | A path that a ship step writes (a version file, the changelog), or a path that the diff of the branch against its base changes | Stop, and ask the person to commit or stash it: the ship would carry or overwrite that change. |
   | Anything else | The path is not yours and the ship does not touch it. Do not stage it and do not stash it. List it in `## Pre-flight` as `not-of-this-ship`, and go on. |

   When the tree is clean, or every path is resolved, record `branch` and `head-sha-at-start: <git rev-parse HEAD>`.

1.2 **The version**, by `plan.version-bump-rule`:

   | Rule | The version |
   |---|---|
   | `git-cliff` | The output of `plan.version-bump-cmd` (default `git cliff --bumped-version`). |
   | `conventional-commits` | The project's bump tooling, held in `plan.version-bump-cmd` (for example `npx changeset version` or `npm version`). |
   | `manual` | The version confirmed in the round of Step 0 item 9. When that round did not run (a resumed run from before it), ask a gate question per [_gate-question.md](../_gate-question.md) with three bumps from the commit log: patch, minor and major. |
   | `fixed` | The output of `plan.version-bump-cmd` (for a deploy tagged by SHA, the short SHA). |
   | `changesets` or `release-please` | The tool's own workflow owns the version: read the version it made, and skip 1.3 and 1.5. |

   Check for a tag collision before the version is confirmed: `git tag -l "v<version>" "<version>"` returns nothing, and `gh release view` for the matching tag form returns 404. A hit means that the release identity of the branch is stale: stop, name the collision, and route to the bump decision rather than release an existing identity again. The answer of Step 0 item 9 confirms the version; when that round did not run, confirm it with the person before you apply it. Record `version` and `prior-version: <git describe --tags --abbrev=0 || echo "none">`.

1.3 **Apply the version** to every `version-source-of-truth` file. Read each file first, and skip it when it already holds `version`. When a file changed, stage each file that this step changed by its path, `git add -- <file> ...`, then commit with `git commit -m "build: bump version to <version>"`.

1.4 **Check the required secrets.** For each entry of `plan.ci-pipeline.required-secrets[]`, read its `updatedAt` with `gh secret list --json name,updatedAt --jq '.[] | select(.name=="<NAME>") | .updatedAt'` (gh's own `--jq`; no `jq` or `grep` is needed). An empty output means that the secret does not exist. When `(now - updatedAt).days` is above `plan.ci-pipeline.secrets-staleness-threshold-days`, warn the person; the person may go on, and the run records the warning.

1.5 **Regenerate the changelog** by `plan.version-bump-rule`. Skip it when the changelog already holds `<version>`. For `git-cliff`, look for a `cliff.toml` first: with no repo config, `git cliff --output CHANGELOG.md` replaces the whole file with a default-format commit dump. With no `cliff.toml` and an existing curated CHANGELOG, prepend an entry in the file's own style instead of regenerating the file; `git cliff --unreleased --strip header` is safe input for the draft. Then stage the changelog by its path, `git add -- <changelog-file>`, and commit with `git commit -m "docs: update changelog for <version>"`. Record `pre-flight-status: pass`, or `warn` with the reasons when a secret was stale.

1.6 **Push the release commits.** The PR phase pushed the branch before 1.3 and 1.5, so the merge of Step 6 would leave their commits out. Skip this item when `branch-strategy` is `none`.
   - Run `git fetch origin <branch>` and `git rev-list --count origin/<branch>..<branch>`. When the count is `0` and `release-commits-sha` is empty, 1.3 and 1.5 made no commit: record `release-commits-ci: skipped` and go on.
   - When the count is not `0`, run `git push origin <branch>` (never a force push), and record `release-commits-sha: <git rev-parse <branch>>`.
   - With a `pr-number`, and when `release-commits-ci` is not `green`, watch CI on the PR again with the `# CI watch procedure` of [_pr-ci-handoff.md](../handoff/_pr-ci-handoff.md), as T5.3 of the PR phase does. The pushed commits start CI again, so do not reuse the result of the PR phase. Record `release-commits-ci: <green | red | timed-out>`.
   - green: go on. timed-out: set `status: awaiting-input`, list the pending checks, and stop; the next `/wf ship <slug>` resumes here and does not push again. red: set `status: awaiting-input` and stop with the failing checks, because the Go/No-Go of Step 5 needs green CI. Do not fix code here.

## Step 2 — Publish dry-run (when `plan.ci-pipeline.publish-dry-run-cmd` is set)

When the plan has no `ci-pipeline.publish-dry-run-cmd`, set `publish-dry-run-passed: skipped` and go to Step 3. Step 2 is always safe to run again.

2.1 Run `plan.ci-pipeline.publish-dry-run-cmd`, and capture stdout and stderr.

2.2 Check the post-conditions of the artifact by `ship-meaning`:

   | `ship-meaning` | Post-condition |
   |---|---|
   | `publish` (Maven Central, Sonatype) | The POM has groupId, artifactId, version, name, description, url, licenses, developers and scm, and the `.asc` signature files exist. |
   | `publish` (npm) | `package.json` has `name`, `version`, `repository` and `license`, and `npm pkg fix --dry-run` finds no manifest issue. |
   | `publish` (pypi) | `twine check dist/*` passes. |
   | `publish` (container-image) | `docker manifest inspect` returns a multi-arch list when one is expected. |
   | `merge-only`, `deploy-*` | No manifest check: the build command succeeded. |

2.3 Record `publish-dry-run-passed: true`. On a failed post-condition, record `false` with the post-condition, set `status: awaiting-input`, and stop.

## Step 3 — Rollout questions (per run, never asked again)

Skip this step when `go-nogo`, `rollout-strategy` and `merge-strategy` are already set. 3.1–3.3 use the `prefetched-answers:` of Step 0 item 9. Ask here only when that round did not run (a run resumed from before it), or a pre-flight result made an answer wrong, and then only that one.

3.1 **The rollout strategy.** The default is `plan.rollout-strategy`. The fallback is a single-select gate question per [_gate-question.md](../_gate-question.md), header "Rollout", question "Confirm rollout strategy for this release?", with options built from the plan and an "Override" choice.

3.2 **The release window** (free text): timing, blackout windows, on-call coverage.

3.3 **The stakeholder and compliance overrides of this run** (free text): a sign-off beyond the plan's list? Record every answer with `decide add --stage ship` per [_decisions.md](../_decisions.md), with the `run-id` in the answer text.

## Step 4 — Freshness pass, delta only

Step 4 only reads, so it is safe to run again.

4.1 Find the last successful run: of the `09-ship-run-*.md` records (`record list`, then `record get`), the latest `created-at` with `status: complete` and a `go-nogo` that is not `no-go`. Read its `## Freshness research delta`.

4.2 Run web-research sub-agents again only for the areas that changed since that run:
   - platform health: only on a change of the deployment target, or when the last run is more than 30 days old;
   - dependency security: only when `package.json`, `pyproject.toml`, `Cargo.toml` or the equivalent changed since the `head-sha-at-start` of the last run;
   - CI/CD config: only when `.github/workflows/*.yml` or other CI files changed.

4.3 With no prior successful run, run all three. Merge the findings into `## Freshness research delta`.

## Step 5 — Go/No-Go

5.0 **Destroy gate** (the release applies infrastructure). Run `## Ship gate` of [infra.md](../runtime-adapters/infra.md) before each apply, a resumed run too: the preview of an earlier run never stands for this one. No hit: record `infra-destroy: none`. A hit, or a stack with no destroy pattern: the list is every address that a hit names, sorted, one per line (a stack with no pattern: `<stack>: no machine-readable preview`), and the key is `infra-destroy:<run-id>:<hash>`, with `<hash>` the first 12 characters of `git hash-object --stdin` of the list. Ask one gate question, "The apply destroys or replaces: <list>. Apply?", options `Apply` and `Stop`, and record it with `decide add --key <that key> --by person`. Only an answer of the person under that exact key covers the apply: never an answer of another key (an earlier run, an earlier preview), a standing answer, a steer or a delegate. `Stop` is a No-go. With no person to answer (an unattended ship), a hit or a stack with no destroy pattern stops the run (`status: awaiting-input`).

Skip this step when `go-nogo` is already set. Ask a gate question per [_gate-question.md](../_gate-question.md), header "Go/No-Go", question "Based on readiness, dry-run, and freshness, what is the go/no-go decision?", with the options `Go` (proceed with merge and deployment; all checks pass), `Conditional go` (proceed with caveats, recorded below) and `No-go` (do not merge; return to fix blockers). On `no-go`, set `status: complete` and `go-nogo: no-go`, skip Steps 6–10, and write the run artifact (Step 13). The PR stays open.

## Step 6 — Merge (when `plan.ship-meaning` includes merging and `go-nogo` is not `no-go`)

With `local-ready` (no remote), whatever the `branch-strategy`, run 6.1 with `merge`, `rebase` and `squash` allowed, `merge` first, then `<wf> ship merge "<root>" <slug> --method <merge-strategy>` (with `--keep-branch` when `branch-after-merge` is `keep`): it merges into the local base, deletes the branch, records `merge-sha` and marks the workflow shipped; a workflow on the base itself (`none`, or `shared` on the base) has nothing to merge, so 6.1 does not ask and `ship merge` only records the ship. Skip 6.0, 6.3 and 6.4, and record `merge-sha` from its output. Otherwise, skip this step when `branch-strategy` is not `dedicated`, and first check whether the PR is merged: `gh pr view <pr-number> --json state,mergeCommit,mergedAt`. When `state` is `MERGED`, set `merge-sha` to its `mergeCommit.oid`, and go to 6.4: the person or a merge queue merged it, and the local end is still open. On this path, when `branch-after-merge` is not set, run 6.4 with `--keep-branch` and say that the branch stays, because nobody chose to delete it. This endpoint has no `merged` field; asking for one is an error.

6.0 **Check GitHub's own merge gate first**: `gh pr view <pr-number> --json mergeable,mergeStateStatus`. On `BLOCKED` (usually unresolved review threads under `required_conversation_resolution`) or `CONFLICTING`, stop, name the cause, and route back to the thread triage and the rebase of the PR phase.

6.1 **How to merge.** Skip this item when `merge-strategy` and `branch-after-merge` are already set. The question has the standing-answer key `ship-merge`, so follow "Standing answers" of [_gate-question.md](../_gate-question.md) before you ask:
   - **A live answer of this workflow.** When `<wf> decide answered "<root>" <slug> --key ship-merge` exits 0, use that answer and do not ask.
   - **A standing answer.** Otherwise run `<wf> standing check "<root>" ship-merge`. When it exits 0, use the method and the branch choice of the standing answer, and do not ask. Record it with `decide add --key ship-merge --kind answer --stage ship --by "standing rule"`, and report it to the person in one chat line, as that section says.
   - When the method of the answer is not in `allowed` of Step 0 item 1.7, the answer cannot apply: ask the question, and say why.
   - **Otherwise ask** a gate question per [_gate-question.md](../_gate-question.md), header "Merge", question "How should `<branch>` merge into `<base-branch>`, and what happens to `<branch>` after?". The options: first `method` of Step 0 item 1.7 with the branch deleted here and on GitHub (Recommended); then the same method with the branch kept; then each other method of `allowed`, with the branch deleted. When `deleteBranchOnMerge` is `true`, the keep option says that GitHub still deletes the remote branch and only the local branch stays. The Go/No-Go answer does not answer this question: ask it even after a Go. Record the answer with `decide add --key ship-merge --stage ship`, then make the standing-answer offer of that section.

   Set `merge-strategy: <method>`, one of `merge`, `rebase` and `squash`, and `branch-after-merge: <delete | keep>` in the run artifact.

6.2 **Merge.** Run `<wf> ship merge "<root>" <slug> --method <merge-strategy>`. It merges by that method and never deletes the branch.
   - Exit 3: it printed the one command that merges the PR, because a review is required or a merge queue merges it. Give the person that command, set `status: awaiting-input`, and stop. The next `/wf ship <slug>` resumes here.
   - A stacked list ([campaign.md](../campaign.md), "Ship") merges its stack with `gh stack merge <top pr-number> --yes --<method>`. That merge is all or nothing over every layer below the top.
   - When GitHub refuses the method despite a clean gate ("This branch can't be rebased"), do not switch silently. Report the refusal, and offer the fallbacks: for `rebase` on a linear branch, a fast-forward push of `HEAD` to `<base-branch>` gives the same history, and GitHub marks the PR merged; otherwise another enabled method, with its effect on the history named. Each fallback needs the person's explicit go.
   - Another failure: follow the failure rule of [_host-invocation.md](../_host-invocation.md).

6.3 **Record `merge-sha`.** Run `gh pr view <pr-number> --json mergeCommit`, and record `merge-sha: <mergeCommit.oid>`. Read it from the PR, not from the local base: the local base moves to the merge only in 6.4.

6.4 **The local end.** Run `<wf> ship finish "<root>" <slug>`, with `--keep-branch` when `branch-after-merge` is `keep`. It checks that the PR is merged, fast-forwards the local base, switches to it, deletes the branch here and on the remote when GitHub did not (with `--keep-branch`, neither), and marks each roster slug `shipped`, with `/wf retro <slug>` next. When it prints `not finished`, show the reason; the base and the branch stay as they are. A hotfix made in a separate checkout (`worktree` in its index) runs `ship finish` in that copy (`"checkout": "<path>"`), never in the active checkout, whose work it would switch away; then it removes the copy: `wf_act { "op": "worktree remove", "slug": "<slug>", "name": "hotfix" }`.

6.5 **The obligations after ship** (when `merge-sha` is set). They live in `_project/obligations.yaml`, keyed by source and kind, so a second run adds nothing; `/wf status` shows each one when it is due. For each roster slug:
   - **A removal with `retire-when`** (the last packet of a deprecation or a replacement): `campaign write` added its obligation (source `<list>/work/<packet>`, kind `retire`). Find its id with `wf_query { "op": "obligation list", "open": true }` (CLI: `node "<skill-dir>/scripts/wf.mjs" obligation list "<root>" --open`), and link it to this slug: `wf_run { "op": "obligation link", "workflow": "<slug>", "id": "<id>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" obligation link "<root>" <id> --workflow <slug>`).
   - **What this ship fulfils:** `wf_run { "op": "obligation satisfy", "workflow": "<slug>", "commit": "<merge-sha>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" obligation satisfy "<root>" --workflow <slug> --commit <merge-sha>`) marks each obligation linked to the slug satisfied, with the merge as evidence.
   - **An experiment** (`04c-experiment.md`): its readout, due `min-runtime` after the ship: `wf_run { "op": "obligation add", "source": "<slug>/04c-experiment", "kind": "experiment-readout", "what": "read out the experiment of <slug>", "owner": "<owner>", "due": "<the ship day plus min-runtime>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" obligation add "<root>" --source <slug>/04c-experiment --kind experiment-readout --what "read out the experiment of <slug>" --owner "<owner>" --due <the ship day plus min-runtime>`). Then the same call with `--kind flag-removal --what "remove the <flag-name> flag" --after "readout done: <slug>"` and no due date: the readout triggers it.
   - **A flag that this release turns on and no experiment reads** (Block E of the ship-plan names it): `--kind flag-removal`, due at the date the ship-plan names, else 30 days after the ship.

   The owner is the one that the ship-plan names for the service, else `person`. Report each obligation added or satisfied in one line of the chat return.

## Step 7 — Tag + release (when `plan.ci-pipeline.release-trigger == tag-on-main`, `ship-meaning != merge-only`, and `merge-sha` is set)

Tag only merged work. With `local-ready`, run only `git tag v<version> <merge-sha>` (skip it when the tag exists), record `release-tag`, and go to Step 10: no release, no watch. When `branch-strategy` is not `dedicated` and the repo has a remote, Step 6 did not run: when a `pr-number` is recorded and `gh pr view <pr-number> --json state,mergeCommit` gives `MERGED`, set `merge-sha` to its `mergeCommit.oid`. With no `merge-sha`, skip Steps 7 and 8, and say that the work is not merged yet.

When `git rev-parse "v<version>"` finds the tag, record `release-tag: v<version>` and go to Step 8.

7.1 Write the release notes into a file in the system's temp folder (`node -p "require('os').tmpdir()"`; do not assume `/tmp`): `git cliff --latest --strip header > <tmp>/release-notes-<run-id>.md`, or the notes generator that the plan names.

7.2 Run `gh release create v<version> --target <base-branch> --notes-file <tmp>/release-notes-<run-id>.md`.

7.3 Record `release-tag: v<version>`.

## Step 8 — Release workflow watch (when `plan.ci-pipeline.release-workflow-file` is set)

Skip this step when `release-workflow-conclusion: success` is already set.

8.1 Find the run: `gh run list --workflow=<plan.ci-pipeline.release-workflow-file> --limit 10 --json databaseId,event,headSha,headBranch,status,conclusion`, and take the run whose `headSha` is the commit of the tag or `merge-sha`. Do not filter by `--branch`: a run that a tag push starts has the tag as its head branch.

8.2 Run `gh run watch <databaseId> --exit-status` (the `databaseId` of that workflow run, not the ship `run-id`), bounded by the `ci-watch` wait setting of the index ([_handoff-config.md](../handoff/_handoff-config.md)). On the bound, set `status: awaiting-input` and stop; the next `/wf ship <slug>` resumes the watch.

8.3 Record `release-workflow-run-id: <id>` and `release-workflow-conclusion: <success | failure | cancelled>`.

8.4 **On a failure**, match the failure log against `plan.recovery-playbooks[].triggers[]` (regex, case-insensitive). Ask each step of a matched playbook as a gate question per [_gate-question.md](../_gate-question.md) ("Apply this step?"). Record `recovery-actions-taken: [<playbook-id>, ...]`. Step 8 may run again after the recovery. When no playbook matches, warn the person, and ask whether to abort or to go on by hand.

## Step 9 — Post-publish polling loop (when `plan.post-publish-checks` is non-empty)

Each check has its own `status`: `pass`, `fail`, `skip` or `pending`. Resume from the last `pending` check, and do not poll a `pass`, `fail` or `skip` check again.

9.1 For each check that is not yet `pass`, fill in the variables from the run state: `$VERSION`, `$PACKAGE`, `$IMAGE`, `$GROUP`, `$ARTIFACT`, `$NAMESPACE`, `$DEPLOYMENT`, `$HOST`, and `$SHA`, the short form of `merge-sha`. Run `cmd`, compare the result with `expect`, and record `{ kind, status, observed-at, evidence }`.
   - A check that did not run records `skip`, never `pass`, whatever its exit code: a smoke script that exits 0 and prints "…not set — skipping" is a skip, and so is a check that does not apply to this ship, with the reason in `evidence`.
   - `pass` needs positive evidence of the checked behaviour. The ship summary lists the skips on their own.

9.2 Loop with `plan.poll-interval-seconds` between the passes (each wait a `talk job` that `wf_wait` waits on, never a `sleep`), bounded by `plan.propagation-window-max-minutes`.

9.3 When every check is `pass`, the step is done. When the bound runs out, set `status: awaiting-input`, list the pending checks, and stop; the next invocation resumes the polling.

9.4 When the confirmed `rollout-strategy` is `staged` or `canary` and `plan.rollout-stages` is not empty, list `rollout` in `modes:` and walk the stages per [_rollout.md](_rollout.md): each stage holds for the person, with the dashboards of `.ai/observability.md`, and the walk ends with the flags to remove.

## Step 10 — Post-release version bump (when `plan.post-release-version != none`)

Skip each `version-source-of-truth` file that already holds the post-release version.

10.1 Compute the next development version with `plan.post-release-version-cmd`.

10.2 Apply it to every `version-source-of-truth` file. Stage each file that this step changed by its path, `git add -- <file> ...`, then commit with `git commit -m "build: bump to <next-dev-version>"`.

10.3 **Push** with `git push origin <base-branch>`, gated like the merge of Step 6: a push to the base branch cannot be taken back, so it needs the person's go. Use `prefetched-answers.post-release-push` of Step 0 item 9, and push only on `go`. Ask here only when that round did not run, or a pre-flight result made the answer wrong. After the push, record `post-release-bump-sha: <git rev-parse HEAD>`.
