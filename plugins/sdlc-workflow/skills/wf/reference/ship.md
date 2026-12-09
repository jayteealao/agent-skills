---
description: The last mile. Run the PR phase (the handoff package, the PR and the CI watch), then a release by the project's `.ai/ship-plan.md`. Reads the plan, makes a run-id, and walks the idempotent 13-step run sequence (pre-flight → publish dry-run → rollout → freshness delta → go/no-go → merge → tag → workflow watch → post-publish poll → post-release bump → index update → run artifact). A run that stopped part way resumes at the step that failed. A `pr#N` or branch first argument ships every slug on the branch as one run, all or nothing. Refuses to start unless readiness is `ready`.
argument-hint: <slug|pr#N|branch> [environment|announce|rollback] [<run-id>]
---

You are running `/wf ship`, stage 8 of 9.

Ship runs in three parts, in one run: the PR phase ([handoff.md](handoff.md)) packages the work, opens the PR and watches CI; the go/no-go gate (Step 5) waits for the person; then ship merges and releases by the ship plan. A second `/wf ship` call resumes at the gate. `<wf>` below is `node "<skill-dir>/scripts/wf.mjs"`.

| | Detail |
|---|---|
| Requires | See [## Requires](#requires). The PR phase writes `08-handoff.md`; the gate needs its `readiness-verdict: ready` (single slug) or `pr-readiness-verdict: ready` (batch). |
| Produces | `08-handoff.md` (the PR phase), `09-ship-run-<run-id>.md` (one per release, on the lead slug), and a refreshed `09-ship-runs.md` for each roster slug (a follower carries a `shipped-via` pointer). An old `09-ship.md` is read-only. The schemas are in [ship/_run-artifact.md](ship/_run-artifact.md). |
| Next | `/wf retro <slug>` (go) or `/wf implement <slug> <slice>` (blockers) |

## Card

- Run the PR phase first ([handoff.md](handoff.md)). Its fingerprint guard makes an unchanged, ready package a no-op.
- Follow `.ai/ship-plan.md` as a contract. Do not edit it. To change the plan, the person runs `/wf project ship-plan edit`.
- Each step can run again. A step that is already done is a no-op and a note, never a second side effect.
- Do not fix code. When a blocker needs a code change, route to `/wf implement <slug> <slice>`.
- Do not ship while a runtime-evidence deferral is open.

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| `/.ai/ship-plan.md` | artifact | if-present | |
| `00-index.md` | artifact | always | |
| `08-handoff.md` | artifact | always | |
| `findings.yaml` | artifact | always | |
| `decisions.yaml` | artifact | if-present | |
| `09-ship-run-*.md` | artifact | on-resume | |
| `_ship-plan-readiness.md` | procedure | always | |
| `ship/_run-artifact.md` | procedure | always | |
| `ship/announce.md` | procedure | mode:announce | |
| `ship/rollback.md` | procedure | mode:rollback | |
| `ship/_release.md` | procedure | mode:release | |
| `ship/_resume.md` | procedure | mode:resume | |
| `ship/_batch.md` | procedure | mode:batch | |
| `ship/_rollout.md` | procedure | mode:rollout | |
| `09-ship-run-*.md` | writes | | |

Read only the frontmatter of `08-handoff.md` and of each review master.

# Workflow rules

Apply [_workflow-rules.md](_workflow-rules.md), and these rules of ship:
- The run artifacts live under `<wf-dir>/`; `09-ship-runs.md` is the run index of the workflow. The ship plan is `.ai/ship-plan.md` at the repo root, not under `.ai/workflows/`: one plan serves the whole project.
- When a step cannot finish, set `status: awaiting-input`, record what blocks it, and stop. The next invocation resumes there.
- Each step checks its done state first: pre-flight is a no-op when the version is applied, the merge when the PR is merged, the tag when the tag exists; polling resumes from the last `pending` check.
- A `09-ship.md` of an old workflow is read-only history. The next release writes a `09-ship-run-<run-id>.md`.

# Step 0 — Orient

1. **Resolve the first positional** (a slug, `pr#N`, a branch name, or none) with `<wf> target "<root>" <arg> --json`, as the PR phase does ([handoff.md](handoff.md) Step 0): `scope: slug` is a single-slug ship, `ship-scope: slug`; `scope: branch` is a batch ship, `ship-scope: branch`; with `ambiguous: true`, ask which of its `slugs`; on an `error`, stop and show it. The roster (`branch-slugs`) is the `slugs` of the output. The lead is the `handoff-lead:` that the PR phase recorded, else the first roster slug in alphabetical order. The lead owns the one `09-ship-run-<run-id>.md`; each follower gets a `shipped-via` pointer. In batch mode the shortcuts `announce` and `rollback` act on the lead's run: one run per branch.
1.5. **The announce shortcut.** When the second positional is exactly `announce`, load [ship/announce.md](ship/announce.md), run only the announce phase for `<slug>`, and stop. Do not run the run sequence.
1.6. **The rollback shortcut.** When the second positional is exactly `rollback`, load [ship/rollback.md](ship/rollback.md), run only that phase for `<slug>`, and stop. Do not run the run sequence. The optional third positional is `<run-id>`; the default is the latest run in `09-ship-runs.md` with `status: complete` and a `go-nogo` that is not `no-go`. The rollback phase refuses a paused (`awaiting-input`) run.
1.7. **The merge facts.** Skip this item when the repo has no remote (`git remote` lists no `origin`). Otherwise run `<wf> ship facts "<root>" --base <base-branch> --json`, with the `base-branch` of the index. It reads the rulesets, the branch protection and the merge methods of the repo:
   - `method` is the default method of Step 6: the plan's method when the repo allows it, else the first allowed of `merge`, `rebase` and `squash`.
   - `allowed` lists the methods that the person can pick instead.
   - `deleteBranchOnMerge: true`: GitHub deletes the remote branch at the merge, whatever ship does.
   - `direct: false`: a required review or a merge queue is in the way, so Step 6 gives the person the one command.
   - `planMethodAllowed: false`: the plan merges by a method that the repo refuses; item 4 reports it as a gap.
2. **The plan is the person's.** Ship never writes `.ai/ship-plan.md`. To author it, the person runs `/wf project ship-plan init [--from-template <kind>]`.
3. **Resolve the environment**: the optional second positional `staging` or `production` overrides the plan's default; otherwise use the first entry of `ship-plan.ship-environments[]` when the plan exists.
4. **The scripted gaps, with no plan gate.** Run Step R0 of [_ship-plan-readiness.md](_ship-plan-readiness.md) with the no-plan gap left out: `<wf> ship ready "<root>" <slug> --allow-no-plan` (the `allowNoPlan` option of `readyGaps`). Every other gap is a gate: stop with the gap and its person task. A missing plan is not a gap here. The PR phase (item 6) runs the plan gates once, in its Step 0 item 6.7: the missing-plan gate, with *Shipping is external*, and the plan-drift gate. A missing plan routes to `/wf project ship-plan init --from-template <kotlin-maven-central | npm-public | pypi | container-image | server-deploy | library-internal | android-play | ios-appstore | desktop-signed>`. With `contracts.offer` on, that gate offers to write the plan now, and the go/no-go gate offers to edit a block that this ship changed ([project/_offer.md](project/_offer.md)).
5. **Read `00-index.md`** of each roster slug with `<wf> record get "<root>" <slug> index`: `current-stage`, `status`, `branch-strategy`, `branch`, `base-branch`, `pr-url`, `pr-number`, `augmentations:` and `handoff-lead:`. In batch mode the roster shares one branch and one PR, so these fields must agree; when they differ, stop and report it.
6. **The PR phase, then the readiness gate, all or nothing across the roster.** Ship acts on one PR: every roster slug ships, or none does.
   - **A resumed run first.** Run the resume detection of item 8 now, before the PR phase.
   - **The PR phase.** Load [handoff.md](handoff.md) and run it now, in this run, with the same first positional. Its fingerprint guard (handoff Step 0, item 6) skips the packaging of an unchanged range; when the stored verdict is not `ready`, the CI watch and the readiness check still run again. Then read `08-handoff.md` again with `<wf> record get "<root>" <slug> 08-handoff.md` (in batch mode, the lead's: `record get "<root>" <lead> 08-handoff.md`).
   - **The readiness gate.** Read `readiness-verdict` (single slug), or `pr-readiness-verdict` of the lead (batch: the AND over the branch):

     | Verdict | Do |
     |---|---|
     | `ready` | Go on. |
     | `local-ready` | The repo has no remote. Go on, and push nothing: Step 6 merges into the local base, Step 7 only runs `git tag v<version> <merge-sha>`, and Steps 2, 8, 9 and 10.3 do not run. |
     | `not-applicable` | The PR phase recorded no `pr-number` (`branch-strategy: none`, or `shared` with no PR), so there is no PR to merge. Stop, write no run artifact, and run `record set "<root>" <slug> index next-command=retro "next-invocation=/wf retro <slug>"`. |
     | missing or another value, single slug | Stop with the receipt of the PR phase: "The PR is not ready: readiness-verdict is `<verdict>`. Resolve the blockers above, then type `/wf ship <slug>`." |
     | another value, batch | Stop, and print the roster report (which slugs are ready, from the lead's `branch-slugs` and the state of each slug). Say: "Ship is all-or-nothing per PR. `pr-readiness-verdict` is `<verdict>` — bring every slug ready first: `/wf ship pr#N`." Do not ship the ready subset. |
   - Parse `pr-url`, `pr-number`, `branch`, `base-branch` and `has-deferred-comments` from the lead's handoff. When `has-deferred-comments` is `true`, warn the person before you go on.
   - **The plan verdict.** Parse `ship-plan-readiness` from the lead's handoff. When this run wrote or re-checked `08-handoff.md` (the fingerprint guard did not skip it), that stamp is the readiness stamp of this run: use it, and do not run the plan gates a second time. When the stamp is from an earlier run, run Steps R1 to R4 of [_ship-plan-readiness.md](_ship-plan-readiness.md) now, with caller `ship` and the release HEAD as the commit range. One exception: a stamp `not-applicable` stands while `.ai/ship-plan.md` is still missing, because the person chose it.
   - **`not-applicable`: stop after the PR is ready.** The work ships outside `/wf ship`. Write no run artifact. Run `record set "<root>" <slug> index next-command=retro "next-invocation=/wf retro <slug>"`, and tell the person: "The PR is ready. Shipping is external: merge and release it by the process of the repo, then type `/wf retro <slug>`."
   - **`missing`, `drift` or a cancel: stop** before the run sequence. Only `ok`, `acknowledged` and `amended-inline` go on. Stamp the verdict into the run artifact (Step 13). Parse blocks A–G of `.ai/ship-plan.md` into memory; on `amended-inline`, parse the plan after the amendment.
6.5. **The runtime-evidence deferral gate.** Parse `runtime-evidence-deferrals` from the index of every roster slug (absent is empty). An entry is open when it has `cleared-by: null`. One open entry on any roster slug blocks the whole run: stop with "Ship is blocked: <N> open runtime-evidence deferral(s). The following slices passed verify only because runtime evidence was deferred; ship requires evidence: <slice-slug>: <reason> (deferred-at: <iso>) … Clear each deferral by (a) running `/wf probe <slug> <target-matching-the-deferred-AC>` (probe sets `cleared-by` to its descriptor when the evidence matches), (b) re-running `/wf verify <slug> <slice-slug>` in an environment that supports the interactive checks, or (c) for genuinely deploy-time-circular cases only, an explicit risk acceptance of the person: their answer under the key `ship-override:<slug>`, whose id `ship merge` and `ship finish` take as `--override <id>`." `ship merge` and `ship finish` refuse an open entry with no such override, a `dont-ship` ledger and a handoff that is not ready.
   - `cleared-by` holds evidence only: a probe or evidence descriptor that proves that the AC was observed. A risk acceptance is the `ship-override:<slug>` answer, never a field of the entry, and the ship summary lists it as an explicit override.
   - A deferral with several ACs may log partial progress in `cleared-acs: [...]` while `cleared-by` stays null.
7. **The release-notes inputs.** Take the open findings from `<wf> findings list "<root>" <slug> --open`, and what review fixed from `metric-findings-fixed` in the frontmatter of each review master. Give every `augmentations:` entry a changelog entry in the user's words. List every `carried` intent-risk (RIM) entry of each roster slug distinctly in the ship summary.
8. **Resume detection.** Item 6 runs this item before the PR phase; ask its question once. Run `<wf> record list "<root>" <slug>`. When a `09-ship-run-<run-id>.md` has `status: awaiting-input`, list `resume` in `modes:`: its row loads [ship/_resume.md](ship/_resume.md), with the question to ask and the parts of the run that a resumed run skips.
9. **Ask the load-bearing questions now, in one round, before the run sequence starts**: once Step 1 begins, the run holds open until it finishes or pauses on purpose. Show the default of each, and ask only for a confirmation or an override:

   | Question | The default comes from | The step that uses it |
   |---|---|---|
   | Scope: which slugs and PR ship in this run | the roster of item 1 | the whole run |
   | Version: the computed bump, confirmed | `plan.version-bump-rule` and the commit log | Step 1.2 |
   | Rollout strategy | `plan.rollout-strategy` | Step 3.1 |
   | Release window: timing, blackout, on-call | free text | Step 3.2 |
   | Stakeholder and compliance overrides | the sign-off list of the plan | Step 3.3 |
   | Post-release base push: go or no-go for `git push origin <base-branch>`, asked only when `plan.post-release-version` is not `none` | `plan.post-release-version` | Step 10.3 |

   Record every answer with `decide add --stage ship` per [_decisions.md](_decisions.md), with the `run-id` in the answer text, and stamp the answers into the frontmatter of the run as `prefetched-answers:`. Steps 1.2, 3.1–3.3 and 10.3 use these answers and do not ask again. These questions stay at their steps, because each one is about something that has happened by then: the Go/No-Go after pre-flight and CI (Step 5), the merge question (Step 6.1), a fallback after a failed merge (Step 6.2), and each recovery-playbook step after a failure of Step 8.
9b. **Make the `run-id`**: UTC compact ISO 8601, `<yyyymmdd>T<hhmm>Z`, from the real time per [_timestamp.md](_timestamp.md). It is the file-name suffix and the `run-id` field; in batch mode one run-id covers the whole branch.
10. **Carry forward** `open-questions` from the index (in batch mode, the union across the roster).

# Batch ship (scope: branch)
With `scope: branch`, list `batch` in `modes:`: its row loads [ship/_batch.md](ship/_batch.md). The run sequence runs once per branch, owned by the lead slug, and each follower gets a `shipped-via` pointer row.

# Chat return contract

After you write the files, return per [_chat-return.md](_chat-return.md): lead with the narrative (section *The narrative* of that file), then give this receipt:
- `slug: <slug>`
- `run-id: <run-id>`
- `wrote: <path>`
- `status: <complete | awaiting-input | failed | rolled-back>`
- `options:` (every viable next option, per Adaptive routing)
- up to 3 short blocker bullets, when there are blockers

# The 13-step run sequence

Each step can run again on its own: detect the done state before you make the side effect. When the readiness gate and the deferral gate of Step 0 pass, list `release` in `modes:`: its row loads [ship/_release.md](ship/_release.md), which holds Steps 1 to 10: 1 pre-flight (the tree, the version, the secrets, the changelog, the push of the release commits), 2 the publish dry-run, 3 the rollout questions, 4 the freshness delta, 5 the Go/No-Go, 6 the merge (`ship merge`, then `ship finish`), 7 the tag and release, 8 the release workflow watch, 9 the post-publish polling and 10 the post-release bump. Then run Steps 11 to 14 below.

## Steps 11–14 — Index, routing, artifact, announce

11. **Update `09-ship-runs.md`** (the schema is in [ship/_run-artifact.md](ship/_run-artifact.md)): get the record, add the row, write its draft and put it. In batch mode the lead slug's run index gets the real run row, and each follower's run index gets a pointer row with `shipped-via: <lead>/09-ship-run-<run-id>.md`: the same run-id, and no second run artifact.
12. **Adaptive routing.** Write every viable option into the `recommended-routes` frontmatter of the run artifact, and update the index: `<wf> record set "<root>" <slug> index current-stage=<stage> next-command=<command> next-invocation=<invocation>`.
13. **Write the draft of `09-ship-run-<run-id>.md`** per [ship/_run-artifact.md](ship/_run-artifact.md), and run `<wf> record put "<root>" <slug>`. Record a paused run as it is: a ship that stopped after pre-flight or the dry-run, waiting for the person and able to resume, writes `status: awaiting-input` with `go-nogo: pending`, never `no-go`, a decision that the gate did not reach. In the same way, `release-workflow-conclusion: ""` means not reached. For a paused ship, run `record set "<root>" <slug> index progress.ship=in-progress "next-invocation=/wf ship <slug>"`.
14. **Announce**, only when `go-nogo` is `go` or `conditional-go`. Load [ship/announce.md](ship/announce.md) and run it for `<slug>` (the lead in batch mode). It drafts announcements for each audience and channel from the run artifact, writes `announce.md`, and stamps `announcements-sent` onto the run; in batch mode it covers the whole branch. The phase asks the person; when the person declines or defers the comms, note it and go on. To write the comms again later without shipping again, the person runs `/wf ship <slug> announce` (the shortcut of Step 0 item 1.5).

# Adaptive routing

Offer every option that applies, and write them into `recommended-routes`:
- **Option A (default): retro**, `/wf retro <slug>`, when `status: complete` and `go-nogo` is `go` or `conditional-go`.
- **Option B: fix and implement again**, `/wf implement <slug> <selected-slice>`, when ship found blockers that need code changes, the rebase had conflicts, or a recovery playbook needed fixes in the code.
- **Option C: verify again**, `/wf verify <slug> <selected-slice>`, when the freshness delta found new CVEs that verify did not see.
- **Option D: resume the paused run**, `/wf ship <slug>`, when `status: awaiting-input` (answers missing, the poll bound reached, or a recovery playbook not finished).
- **Option E: roll back**, `/wf ship <slug> rollback [<run-id>]`, when the post-publish checks failed or a shipped release must be reversed. The rollback phase ([ship/rollback.md](ship/rollback.md)) writes a reversal runbook (each step reversible or irreversible; an irreversible step shows its mitigation), gates on an explicit Go/No-Go, runs it, checks the prior state with `rollback-verify-cmd`, and writes `09-rollback-<run-id>.md`, stamping this run `rolled-back: true` and `rollback-artifact`. For an emergency during the post-publish polling, the recovery playbooks of Block F apply first.
