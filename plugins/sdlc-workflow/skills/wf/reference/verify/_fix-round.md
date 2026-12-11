# Verify: the fix round

`verify.md` Step 8 loads this file in mode `fix`: when `metric-issues-found-initial` is above zero (list `fix` in `modes:`). The round follows [../_fix-loop.md](../_fix-loop.md), with its round budget and the parameters below.

**Triage.**

1. An issue of class `lint`, `format` or `marker-syntax` is mechanical. Triage it `Fix` yourself, without a question, and report what was fixed this way, with diffs, in the round summary.
2. Ask a gate question for each other issue, per [_gate-question.md](../_gate-question.md): an unclassified, scope-changing or behaviour-changing issue always asks. Batch up to 4 issues per gate round.
   - Header: an id of the issue (`LINT-1`, `AC-3`, `RUNTIME-MISSING-2`, `BENCH-REG`).
   - Question: `"{issue type}: {one-line summary} at {file:line or check name}"`.
   - Options: `Fix` ("Fix this now: spawn a sub-agent to apply the minimal patch in this run"), `Skip` ("Leave as-is for now; it surfaces in the verify artifact under Issues Found"), `Escalate` ("Verify cannot fix this: the person decides, or a later slice with its own work in that code takes it with `step check --carry-to`"). For a failing test that `flaky list` names, add `Quarantine` ("Skip this flaky test for <quarantine-days> days; then it is back in verification"); on that pick, run `flaky quarantine` with the key of the answer, as [../handoff/_ci-red-routing.md](../handoff/_ci-red-routing.md) says. Never in driver mode: the quarantine is the person's.
3. Outside the mechanical class, verify never fixes without a question.

**Driver mode.** With no question tool (a stage agent of a driver), ask no gate question. Triage `Fix` every issue that a patch in this round can fix, and `Escalate` the rest; never triage `Skip`. Hold each escalation that needs the person with `decide hold`, as your prompt says.

**Dispatch.** Dispatch one fix sub-agent for every issue triaged `Fix`, in parallel, at most <!-- n:FIX_SLOTS -->3 at a time. For each issue:

1. Dispatch one sub-agent at medium effort with write isolation, per [_subagents.md](../_subagents.md). Both settings are required ([_fix-loop.md](../_fix-loop.md) rule 3). Send the prompt of [_fix-prompt.md](../_fix-prompt.md) with its `[verify]` lines, and with its `[code bug]` lines for a code bug.
2. When the sub-agent returns, read the files it changed, and check the patch against both the issue and the method of the suggested fix ([_fix-loop.md](../_fix-loop.md) rule 5). Under a worktree host, read them from the child's branch (`git checkout <branch> -- <files>`), and do not merge the branch until the check passes. Under a partition host (no worktree flag), the edit is already in the working tree, so the check reviews the diff before you accept it.
3. Do not merge a `Method: deviated` return on the sub-agent's own word. Read the patch again against what was suggested, and decide on purpose. Discard a deviation that touches an explicit prohibition.
4. Accept a correct patch: merge the branch under a worktree host, or leave the edit in the working tree under a partition host. When two patches change the same lines, merge one, then dispatch the other again against the merged state; only that pair runs one after the other.
5. Discard a wrong patch (under a partition host, by the revert rule of [_workflow-rules.md](../_workflow-rules.md)), and record `COULD NOT FIX: <reason>`. That issue counts toward `convergence: escalated`.

**No sub-agent tool** ([_subagents.md](../_subagents.md) "No sub-agent tool"): do not escalate because of the missing tool. A stage agent of `/wf yolo` returns the `Fix` issues whose files do not overlap as `fanout`, as its prompt says: the driver runs the fixers, at most <!-- n:FIX_SLOTS -->3 at once, each on its own branch, and the next agent of the stage merges and checks them (Dispatch, item 2). Issues that share a file stay one chain. Take every other issue yourself, one after another. For each one:
1. Fill the prompt of [_fix-prompt.md](../_fix-prompt.md) for the issue, as you would for a sub-agent, and follow it yourself: the minimal patch for this one issue, the method of the suggested fix, and its check command run to an exit status.
2. Check your own patch against the issue and the method, per [_fix-loop.md](../_fix-loop.md) rule 5. A patch that fails its check command, or that deviates from an explicit prohibition, is reverted by the revert rule of [_workflow-rules.md](../_workflow-rules.md) and recorded `COULD NOT FIX: <reason>`. Do not improve it with a second patch.
3. Write `Method: as-prescribed | deviated` on the issue's row of `## Verify-Owned Fixes`.
Then run the re-check, the convergence and the commit below as usual. Put the files of each landed fix in the commit by path.

**Re-check.** While you fix, screen only what each `Fix` touched: the failing lint; the test file, or the smallest suite that covers it; the AC, evaluated again against the patched code (for a user-observable AC, with its interactive adapter); the adapter capture for an AC that missed evidence. Do not run the check of a `Skip` or `Escalate` issue. When every fix is in and no question that you hold waits (settled, [../_long-runs.md](../_long-runs.md)), run every slice check of the plan once at HEAD, the whole runs among them: `record stage-done verify` needs each one met on the verified head. Compute `metric-issues-found-final` over the state after the fixes.

**Convergence.** The first row that matches:

| When | `convergence` | `result` |
|---|---|---|
| `metric-issues-found-initial == 0` | `not-needed` | The verdict of the gate, unchanged. |
| every issue triaged `Skip` | `not-needed` | The verdict of the gate, unchanged; the failures stay in `## Issues Found`. |
| `metric-issues-found-final == 0`, and no `Escalate` decision | `converged` | `pass`, unless a deferral keeps it at `partial`. |
| `metric-issues-found-final > 0`, or any `Escalate` decision | `escalated` | The verdict of the gate over the state after the fixes: `fail`, `partial` or `blocked-runtime-evidence-missing`. |

When the loop escalates, the routes offer Option B and Option D, and the loop never runs again by itself. `## Issues Found` lists each issue that is still broken, with its triage decision: `Skip`, `Escalate`, or a `Fix` that the sub-agent could not resolve.

**Commit.**

1. When at least one `Fix` sub-agent changed files and every re-check of the `Fix` issues passed, commit by the shared commit rule ([_fix-loop.md](../_fix-loop.md) rule 7), with the message `<type>: <what the fix does>` ([implement/_steps.md](../implement/_steps.md)). Record the SHA in `## Verify-Owned Fixes` of the artifact.
2. While any re-check of a `Fix` issue still fails, do not commit. Record `convergence: escalated`, leave the working tree as it is, and route to a new `/wf verify`. A partial fix never enters the git history.
3. Record `regression-tests-added: <N>` in the frontmatter. A code-bug fix with neither a test path nor a reason for its exemption is a MED finding (`fix landed without its regression test`). A lint, format, config, tooling or docs fix is exempt (`n-a`).
