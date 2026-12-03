# Retro: the incident review (the `incident` token)

Load this file from [retro.md](../retro.md) when Step 0 set `incident-retro: true`. It runs for a workflow that fixed an incident, most often a `hotfix`. It adds four sections to `10-retro.md` and opens the follow-ups. It is blameless: it names what the system allowed, never who did it.

## The sections

Write these four sections before `## What Went Well`:

- `## Incident Timeline`: one row per event, oldest first: `| Time (UTC) | Event | Source |`. Take the times from the records and the commits: the `created-at` of `01-hotfix.md` (or the lead record), the first commit of the fix branch (`git log --reverse --format="%aI %h %s" <base>..<branch>`), the merge of the PR, each ship run, and the `## Impact` of the lead record for the start and the detection of the incident. When the person names a time that no record holds (the first alert, the first user report), add it with the source "the person". Mark a time you could not find as unknown; do not guess one.
- `## Impact`: who and what was hurt, for how long, and how much: users, requests, data, money. Take it from the lead record and the ship runs. Name the numbers you do not have.
- `## Contributing Factors`: the conditions that let the incident happen and let it last: a missing test, a missing alert, a risky default, a step of a release, a gap in a review. Each factor names its evidence (a record, a commit, a file). Give at least one factor for the time to detect and one for the time to fix, or say why there is none.
- `## Follow-ups`: one row per action: `| Follow-up | Factor | Kind | Route |`. Kind is `fix` (a code change), `alert` (a signal or a dashboard), `test`, or `process`.

## The follow-ups

Ask the person which follow-ups to open, as one multi-select gate question per [_gate-question.md](../_gate-question.md). Open each code follow-up that the person picks as a compressed fix slice on this slug: `/wf intake <slug> fix "<the follow-up>"`. Print the commands; the person runs them. An `alert` follow-up routes to `/wf project observability`. A `process` follow-up is a learning of Step 2, not a slice.

Set `next-command` to the first follow-up that the person picked, and keep `/wf status recap <slug>` in `recommended-routes`.
