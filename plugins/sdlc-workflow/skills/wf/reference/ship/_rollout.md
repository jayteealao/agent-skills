# Ship: the staged rollout, Step 9b

Load this file from [_release.md](_release.md) Step 9 (item 9.4), when the confirmed `rollout-strategy` of the run is `staged` or `canary` and `plan.rollout-stages` is not empty (`mode:rollout`). It walks the stages of the plan, one at a time, with the person at each step. It never moves a stage on its own. A bad signal is a question for the person, and the reversal is `/wf ship <slug> rollback` ([rollback.md](rollback.md)), with one bounded exception: the rollout watch of a stage may roll that stage back on its own, only as "The automatic path" below allows.

## The walk

For each entry of `plan.rollout-stages`, in order, from the first one that `rollout-stages-done` of the run does not hold:

1. **Move to the stage.** Print the command that moves the release to this stage, from the plan: the `publish-cmd` with its stage or track, the store command of the `mobile-app-store` contract (its `tracks` and `rollout-percentages`), or the deploy tool of the environment. Run it only when the plan names a command for the stage; else the person moves it, and you wait for their word.
2. **Read the signals.** When the plan describes this stage in `rollout-stage-checks`, start its watch (below) and read its receipt here. When `.ai/observability.md` exists, read its `dashboards:` block, and name each analysis that bears on this release (the error rate, the latency, the impact of a flag). Run a query only when the contract names one that you can run; else give the person the dashboard names and the numbers to compare against the stage before. Run the `post-publish-checks` of the plan again for this stage.
3. **Hold for the person.** Ask one gate question per [_gate-question.md](../_gate-question.md): header "Rollout", question "Stage `<stage>` is live. Go to `<next stage>`?", options `Go to <next stage>` (Recommended when the signals hold), `Hold here` (the run stops with `status: awaiting-input` and resumes at this stage), and `Roll back` (the run stops and prints `/wf ship <slug> rollback <run-id>`). Record the answer with `decide add --stage ship`, with the `run-id` and the stage in the answer text.
4. **Record the stage.** Add `{ stage, at, signals, answer }` to `rollout-stages-done` of the run, with `record set`.

The walk ends after the last stage. Then go on to Step 10.

## The automatic path

A rollout window of 30 to 120 minutes outlives a session, so a job watches it, not the conversation. It applies to a stage that `rollout-stage-checks` of the plan describes (Block E: artifact, environment, analysis, reversal).
1. **Write the run record as it stands** (Step 13 of [../ship.md](../ship.md), `status: awaiting-input`): the watch writes its receipts into it.
2. **Start the watch:** `node "<skill-dir>/scripts/rollout-watch.mjs" start "<root>" <slug> --run <run-id> --stage <stage>`. It is a job keyed by the run and the stage: a second start, or a start after a restart, returns the same watch. Wait for its end with `wf_wait { "for": "job", "job": "<id>" }`, called again with its `next` until the job ends; a session that ends meanwhile finds the job again by the same start.
3. **What it does:** it runs `analysis.cmd` on the stage's cadence until the window ends, and writes each reading and each decision to `rollout-watch` of the run record. It rolls back only when all hold: the environment is marked `auto-rollback: allowed` in `ship-environments`; the reading is fresh, with at least `min-observations`; and the threshold was crossed within the window. Then it records the trigger, runs `rollback-cmd` (the stage's reversible steps only), then `rollback-verify-cmd`. No data, stale data or too few observations is not a signal: the stage holds. Without `auto-rollback: allowed`, a breach holds the stage. It rolls back once per trigger: a second breach or a restart goes to the person.
4. **Its end** (`rollout-watch.mjs show "<root>" <slug> --run <run-id>`):
   - `pass` (exit 0): ask the gate question of step 3 of the walk, with its readings as the signals.
   - `hold` (exit 3): the stage holds for the person: the gate question, with the reason.
   - `rolled-back` (exit 4): stamp the run as [rollback.md](rollback.md) Step 4 does, then open one incident for the trigger: `/wf intake incident` with the trigger receipt as its alert (the trigger id is the source id, so a restart attaches nothing twice), and record its slug in `trigger.incident`. A trigger that already names an incident opens none.
   - `escalated` (exit 5): the rollback or its verification failed, and the automation stopped. Surface it to the person as the top blocker with `/wf ship <slug> rollback <run-id>`, and open the incident as for `rolled-back`.

## The flags to remove

After the last stage, list each feature flag that this release added: the `flag-name` of `04c-experiment.md`, and the new flag keys in the diff of the release (`git diff <prior-version>..<merge-sha>`). Write them in `## Flags to Remove` of the run, each with its file and the stage at which it can go. Each flag is a follow-up for the person: `/wf intake <slug> fix "remove the <flag> flag"`. Print the commands; do not run them.
