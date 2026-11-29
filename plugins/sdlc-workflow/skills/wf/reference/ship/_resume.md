# Ship: a resumed run

Load this file from [ship.md](../ship.md) Step 0, item 8, when a `09-ship-run-<run-id>.md` of the workflow has `status: awaiting-input` (`mode:resume`).

## Resume detection

Read each `09-ship-run-<run-id>.md` with `record get`. For each run with `status: awaiting-input`, ask a gate question per [_gate-question.md](../_gate-question.md), header "Prior run", with the options `Resume <run-id> (Recommended)` (continue from the step that failed), `Start fresh` (a new run-id; the prior run stays paused) and `Mark prior as failed and start fresh`.
   - On resume, load that run's frontmatter, and go to its first step with an empty evidence field.
   - On a fresh start, leave the prior run as it is, or set it failed with `<wf> record set "<root>" <slug> 09-ship-run-<run-id>.md status=failed` per [_records.md](../_records.md). Then make a new `run-id`.

## What a resumed run skips

A resumed run that already has `merge-sha` is merged, and `ship finish` may have deleted the branch: skip the PR phase, the readiness gate, item 6.5 and the questions of item 9 (the run holds their answers), keep its `run-id`, and continue at its first step with an empty evidence field (Step 7 or later). A resumed run that has `merge-strategy` and no `merge-sha` stopped at the merge of 6.2: skip the same parts, and continue at Step 6. Its first check finds a PR that the person or a merge queue merged since; the PR phase would stop on that PR as a merged one.
