# Shared fix-loop invariants (single source)

Two surfaces dispatch fix sub-agents: the verify fix loop (`verify.md` Step 8, one round, gated by the
person) and the PR phase of ship (`handoff/_pr-ci-handoff.md`: CI-red fixes and review-thread fixes).
`/wf implement <slug> reviews` (`implement/_reviews-mode.md`), the manual escape of review, follows the
same rules. The review stage dispatches no fix sub-agent: it fixes each finding in its own session.
Each surface owns its trigger, its triage and its rounds. [_fix-prompt.md](_fix-prompt.md) owns the
prompt. The rules below hold for every fix dispatch. They are stated only here; the surfaces cite
this file.

## Round budgets

The one table of fix rounds. A stage reference cites it and keeps no number of its own.

| Stage | Loop | Rounds | Ends when | Why |
|---|---|---|---|---|
| implement | the slice checks and the receipt ([implement/_steps.md](implement/_steps.md), "The fix loop") | <!-- n:MAX_FIX_ROUNDS -->3 for the slice, over the reds of required checks that stay red; the first red is the finding; an environment fault is no round; a revised plan resets it | every check is green; or the rounds run out: `step start` and `step done` refuse a fourth round, and the reds go forward to verify as `not-met` with their class | verify classes every red and has its own fix loop; more rounds here trade the goal of the slice for a green test |
| verify | the verify-owned fix loop ([verify/_fix-round.md](verify/_fix-round.md)) | 1 for each `/wf verify` | the re-check; a further round is a new `/wf verify` | the person gates each fix that is not mechanical |
| verify in `/wf yolo` | the verify agents of the slice, at the tip or behind | <!-- n:VERIFY_ROUND_CAP -->3 verify rounds for the slice: <!-- n:VERIFY_CALL_ROUNDS -->2, then one more verify that fixes its reds; every verify behind that ran is one | the verify passes, or the rounds run out and the run stops | both paths get the same cap |
| verify, run by the implement agent of an `xs` or `s` slice in `/wf yolo` | the verify of that session | <!-- n:VERIFY_CALL_ROUNDS -->2 verify invocations | the verify converges, or the run stops | the slice has no verify agent of its own |
| review | the fix steps ([review/_stage.md](review/_stage.md), Step 4c) | one more try for each fix step that failed; one review round, and the fix commits are scanned once, by one correctness scout, with no further pass | the finding is `fixed`, or the step is reverted and the finding is `could-not-fix` | a fix can bring a new defect, and a scan of its own fixes that repeats never ends |
| ship, pre-push | [handoff/_ci-red-routing.md](handoff/_ci-red-routing.md) before the push | none: each round follows a gate question; `pre-push-fix-rounds`, not CI rounds | checks pass, or `on-fail: stop` | the person decides each round |
| ship, CI | CI fix rounds ([handoff/_ci-red-routing.md](handoff/_ci-red-routing.md)) | `ci-watch.max-fix-rounds` (2), `product-bug` and `test-defect` reds only | green, or `readiness-verdict: blocked` | a round cannot fix every red |
| ship, PR threads | [handoff/_pr-triage.md](handoff/_pr-triage.md) | 5 iterations | no blocking thread, or deferred; at the bound `awaiting-input` | bots comment after every fix |

1. **Orchestrator discipline.** The stage orchestrator never patches code
   inline. Every fix is delegated to a dispatched sub-agent; only the
   sub-agent's compact result returns to the orchestrator context. If you catch
   yourself editing code outside the stage's fix-dispatch step, stop and return
   to the next unfinished workflow step. One exception: a verify that has no
   tool to start a sub-agent (a stage agent of a driver) makes each fix itself,
   one after another, under the same prompt and rules 4 to 7, or returns the
   fixes whose files do not overlap to the driver as a fan-out, then merges and
   checks them. See "No sub-agent tool" in `verify/_fix-round.md`.
2. **User gate, with a mechanical carve-out.** A human decision (triage answer,
   approval of a proposed CI fix) precedes dispatch for any finding that is
   scope-changing, behavior-changing, or unclassified. A finding whose class is
   **reversible, in-worktree, and mechanical** — `lint`, `format`,
   `marker-syntax` — dispatches without a human decision; the stage reports
   what was auto-fixed, with diffs, in its round summary. Nothing auto-fixed is
   ever silent.
3. **Pinned dispatch.** One sub-agent per issue at **medium** effort, per
   [_subagents.md](_subagents.md). Set the tier on every fix dispatch.
   Rationale: read-finding-then-patch is a bounded profile; fix sub-agents
   must not silently inherit the parent session's configuration. Stage-specific
   dispatch rules (for example verify's parallel dispatch with write isolation)
   are additive requirements defined in the stage file.
4. **Minimal patch, self-checked by command.** The sub-agent prompt always
   requires: apply the minimal fix for this one issue; do not refactor,
   reformat, or broaden scope; then **run a real check command the
   orchestrator passes in** and report its exit status before returning a
   brief summary — never diffs or full file dumps. "Self-check for no new
   lint/type errors" as prose is unenforceable, so the stage passes the
   narrowest gate the fix's file type implies (or its configured pre-push
   check) so the claim has an exit code behind it.
5. **Orchestrator sanity check — issue and method.** The orchestrator inspects
   each returned patch against **both** the issue (does it address it; does it
   obviously break sibling code) and the **method the proposed fix
   prescribed**. A diagnosis names *how*, not only *what*, and a patch that
   reaches the right file by the forbidden route is not a fix — it is the next
   round's bug. Every fix sub-agent therefore **leads** its return with
   `Method: as-prescribed | deviated` (a deviation disclosed in a trailing
   note is a deviation that gets missed). `Method: deviated` is **never
   auto-accepted**: surface it to the user with the diagnosis's own words
   alongside, before any push. When the diagnosis carried an explicit
   prohibition ("do not hand-add…", "regenerate, don't patch"), a deviation
   touching that prohibition is a **hard stop**, not a judgment call. A wrong
   patch is discarded — never "improved" inline.
6. **`COULD NOT FIX` stays visible.** A fix the sub-agent could not land is
   recorded with its reason and remains open in the stage's artifact/ledger; it
   never silently disappears, and it feeds the stage's escalation state
   (`convergence: escalated`, `could-not-fix`, `readiness-verdict: blocked`).
7. **Commit discipline.** When fixes landed and `branch-strategy` is
   `dedicated`/`shared`: stage only the files the fix sub-agents touched, by
   path, per the commit rule of [_workflow-rules.md](_workflow-rules.md). Commit
   as `<type>: <what the fix does>` ([implement/_steps.md](implement/_steps.md)). Never push from
   the fix loop (handoff's orchestrator batch-push is the sanctioned exception,
   defined in `handoff/_pr-ci-handoff.md`). When `branch-strategy: none`, skip the
   commit — the fixes remain in the working tree.
