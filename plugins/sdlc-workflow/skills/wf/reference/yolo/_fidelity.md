# The fidelity look

The watch tells you that a stage is alive. It does not tell you that the stage does its plan. A fidelity look does: a reviewer reads what the slice did so far against its plan, its steers, the rules of the project and the goals of the work, while the stage can still act on what it finds.

## When

The driver runs the look itself when an `implement` ends: a reader at the review tier, beside the verify of the slice. It tells the slice of any drift in the talk (`--as driver`, key `fidelity-<slice>`) and appends its verdict to the commentary with `--event fidelity`. Do not run a second look on that `stage-end`: read the verdict in the commentary, and act on a drift that is the person's call (below).

Run a look yourself for each of these, while the implement still runs:

1. A `fidelity` event: a running slice recorded another 5 steps as done.
2. A `look-in` whose due stage is `implement`: the stage runs past its time. Run the look with the look-in (C7 of [_commentary.md](_commentary.md)), in a second sub-agent.

One look at a time for a slice. When a look for the slice is still running, skip the new one.

## Who

The look is the work of one fresh sub-agent at the review tier ([../_subagents.md](../_subagents.md)). Do not read the evidence yourself: it fills the session's context, and a fresh reader is not anchored on the stage's own account of its work. Give it:

1. the event, as JSON;
2. the evidence of the slice, read whole: `wf_query { "op": "progress evidence", "slug": "<slug>", "slice": "<slice>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" progress evidence "<projectRoot>" <slug> <slice>`). It holds the goal, each plan step with what the record says of it and its commit, the commits since the slice started, the files the plan names that did not change, the tests that changed, the steers, notes and rules with their checks, and the slice checks. It judges nothing;
3. the verdicts of the earlier looks of the slice from `commentary.md` (`--event fidelity`), so it does not raise a settled item again;
4. these questions, which it answers from the evidence and from the diff and the commits it names (`git diff`, `git show`), never from the stage's own report:
   - **Steps.** Is each step that the record calls done done in the code? A step recorded with no change whose plan text asks for a test, a measurement, a read, a doc or code is the first thing to check: a step that an earlier commit covered is fine when the commit shows it. Were steps done out of the plan's order in a way that matters? Is there work in a commit that no step names?
   - **Scope.** Does each scope item and acceptance criterion have code or a test behind it, or a step still to come? A file that the plan names and nobody changed is a lead, not a verdict.
   - **Steers and rules.** Does the work so far honor each steer and note of the slice, and each project rule? Apply each rule's `check:` to the diff, as the review would.
   - **Tests.** Was a test changed to make it pass rather than to fix the code? A test weakened, deleted or ignored, a debug test left in, a red turned green with no class recorded where the steers ask for one.
   - **Evidence.** Did each run that a check, a steer or a rule asks for run, and finish? An aborted run with no later run is a gap.
   - **Goals.** Does the work serve the long-term goals that the steers and rules name (for example a cost that must not grow, values that must leave a list), not only the letter of the step?
5. the answer it returns: `on track` in one line, or `drift` with each item on one line: the step, criterion, steer or rule; the evidence (a sha, a file, a line of the plan); and what the stage should do. At most 8 items, the most serious first. An item it is not sure of says so. The sub-agent changes no file.

## What to do with the verdict

- **On track.** Say nothing in chat. Append the line with `--event fidelity` (C4 of [_commentary.md](_commentary.md)).
- **Drift the stage can fix.** Post the items to the slice's stage, as `session`, so it fixes them before its next step or replies with its reason: `wf_run { "op": "talk post", "slug": "<slug>", "as": "session", "to": "<slice>", "text": "…", "wants-reply": true }`. A stage that ended gets the post at its verify. Tell the person in one line what drifted and that the stage was told. Append the verdict with `--event fidelity`.
- **Drift that is the person's call.** A scope item to drop or move, a steer or rule that the plan cannot meet as written, a goal that the work trades away: ask the person with the host question tool, with the evidence in the question, then post their answer to the stage. In a delegate run, decide as the person would from their steers and earlier answers, post it, and write one chat line with the words that reverse it ([_commentary.md](_commentary.md), "A delegate run").
- **The next look.** Read the stage's reply when it comes (`talk` event). When the next look still finds an item that the stage was told of and did not answer, ask the person.

Do not stop or relaunch the driver for drift: the stage reads the post at its next reading point.
