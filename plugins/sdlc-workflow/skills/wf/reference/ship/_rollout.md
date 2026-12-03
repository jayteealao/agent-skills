# Ship: the staged rollout, Step 9b

Load this file from [_release.md](_release.md) Step 9 (item 9.4), when the confirmed `rollout-strategy` of the run is `staged` or `canary` and `plan.rollout-stages` is not empty (`mode:rollout`). It walks the stages of the plan, one at a time, with the person at each step. It never moves a stage on its own, and it never rolls back on its own: a bad signal is a question for the person, and the reversal is `/wf ship <slug> rollback` ([rollback.md](rollback.md)).

## The walk

For each entry of `plan.rollout-stages`, in order, from the first one that `rollout-stages-done` of the run does not hold:

1. **Move to the stage.** Print the command that moves the release to this stage, from the plan: the `publish-cmd` with its stage or track, the store command of the `mobile-app-store` contract (its `tracks` and `rollout-percentages`), or the deploy tool of the environment. Run it only when the plan names a command for the stage; else the person moves it, and you wait for their word.
2. **Read the signals.** When `.ai/observability.md` exists, read its `dashboards:` block, and name each analysis that bears on this release (the error rate, the latency, the impact of a flag). Run a query only when the contract names one that you can run; else give the person the dashboard names and the numbers to compare against the stage before. Run the `post-publish-checks` of the plan again for this stage.
3. **Hold for the person.** Ask one gate question per [_gate-question.md](../_gate-question.md): header "Rollout", question "Stage `<stage>` is live. Go to `<next stage>`?", options `Go to <next stage>` (Recommended when the signals hold), `Hold here` (the run stops with `status: awaiting-input` and resumes at this stage), and `Roll back` (the run stops and prints `/wf ship <slug> rollback <run-id>`). Record the answer with `decide add --stage ship`, with the `run-id` and the stage in the answer text.
4. **Record the stage.** Add `{ stage, at, signals, answer }` to `rollout-stages-done` of the run, with `record set`.

The walk ends after the last stage. Then go on to Step 10.

## The flags to remove

After the last stage, list each feature flag that this release added: the `flag-name` of `04c-experiment.md`, and the new flag keys in the diff of the release (`git diff <prior-version>..<merge-sha>`). Write them in `## Flags to Remove` of the run, each with its file and the stage at which it can go. Each flag is a follow-up for the person: `/wf intake <slug> fix "remove the <flag> flag"`. Print the commands; do not run them.
