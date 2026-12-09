# External Output Boundary
Apply the boundary rule in [_output-boundary.md](../_output-boundary.md) to every external-facing output this operation produces. A commit message describes the product change only: no slug, stage or `/wf` term.

You are running the **small path** of `/wf intake`. Intake takes it for a well-defined job of up to two slices, or the person chose it in the path question ([intake/default/_questions.md](default/_questions.md)). It never runs under a driver (yolo, campaign, orchestrate) or for a work packet: those keep the full path. The small path skips shape, design, slice and plan. It builds each slice in this run, in order, as one commit, verifies the whole change once, and keeps one note.

## Card

- At most two slices. Change only what their acceptance checks need. Do not refactor.
- Commit each slice as one normal commit, on the `commit-on=` branch of the dispatch's `small-path:` line (the checked-out branch, or `small/<slug>` when that branch is the base and the project prefers dedicated branches). Create no other branch. Do not push.
- Run the `fast` and `affected` suites of the test profile before each commit. Re-observe each acceptance check at the end.
- Keep one note, `01-small.md`. Write no other stage record.
- Ask whether the person wants a PR. Review and ship run only on a yes.

## Requires

Read every row before you write the note. [_requires.md](../_requires.md) defines the check.

| Input | Kind | When | Sections |
|---|---|---|---|
| `00-index.md` | artifact | on-resume | |
| `01-small.md` | artifact | on-resume | |
| `decisions.yaml` | artifact | if-present | |
| `intake/_intake-context.md` | procedure | always | |
| `01-small.md` | writes | | |

# Step 1 — The index and the note

Do this step once, right after the path is chosen. On a resume, start at the first step whose part of the note is empty.

1. The branch of the commits is `commit-on=` of the dispatch's `small-path:` line; with no such line, run `git rev-parse --abbrev-ref HEAD`. When it is `small/<slug>`, run `git switch -c small/<slug>` now, and note the branch that was checked out: it is the base.
2. Write the draft `<wf-dir>/.draft/00-index.md` from the index template of [intake/default/_artifact.md](default/_artifact.md), with these values:
   - `workflow-type: small`, `appetite: small`, `branch-strategy: shared`, `branch: <the branch of the commits>`; on `small/<slug>`, `branch-strategy: dedicated` and `base-branch: <the base>`;
   - `current-stage: implement`, `stage-number: 5`, `selected-slice: <slug>`;
   - `progress`: `intake: complete`, `design: skipped`, `slice: skipped`, `plan: skipped`, `implement: in-progress`, `verify: not-started`, `review: skipped`, `ship: skipped`, `retro: skipped`;
   - `design-skip-reason: "small path"`;
   - `source-refs`: each ticket or issue that the person named (URL or id), when there is one;
   - `next-invocation: "/wf intake <slug>"`.
3. Write the draft `<wf-dir>/.draft/01-small.md`. Take the frontmatter of the intake template of [intake/default/_artifact.md](default/_artifact.md), with these values: `small-path: true`, `status: awaiting-input`, `refs: { index: 00-index.md }`, `commit-sha: []`, `pr-wanted: null`, and `slices:` with one entry per slice in build order, at most two: `{ slug: <slice>, title: <one line>, status: defined }`. A job of one change has one slice. The intake record takes only `complete` or `awaiting-input` as its status. The note stays `awaiting-input` until Step 4 sets `complete`. It has these sections:
   - `## Request`: the restated request, in one paragraph.
   - `## Acceptance Checks`: one line per check, led by its slice (`<slice>: …`). Each line names how the result is observed.
   - `## Change`, `## Checks Run`, `## Result`: empty for now.
4. Run `wf_run { "op": "record put", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record put "<root>" <slug>`). Each draft must print `put`.

# Step 2 — Implement, one slice at a time

Run these items for each slice of `slices:` whose status is not `complete`, in order. A slice ends with its commit before the next one starts.

1. Make the change that the acceptance checks of the slice need. Add or change a test for each check that code can test.
2. Run the `fast` suite and the `affected` suite: `wf_query { "op": "profile show" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" profile show "<root>"`) names their commands. Run each one with `wf_job { "op": "profile run", "suite": "<suite>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" profile run "<root>" <suite>`): it runs the command and records its time. Each suite must pass before the commit.
3. Stage each changed file by its path, then commit, per the commit rule of [../_workflow-rules.md](../_workflow-rules.md).
4. The commit message describes the product change. Read the SHA with `git rev-parse HEAD`.
5. Get the note, add the slice to `## Change` (the slice, its files and one line each), append the SHA to `commit-sha`, and set the slice to `status: complete` with `commit-sha: <sha>`. Write the draft and put it.
6. After the last slice, run `record set "<root>" <slug> index progress.implement=complete progress.verify=in-progress current-stage=verify stage-number=6`.

When a suite fails and the cause is not in the change, stop. Record the failure in `## Checks Run`, and set `status: awaiting-input` on the note. Do not commit a change that fails its own checks.

When the work turns out to need a third slice, a design, or a plan, stop, keep the commits made so far, and tell the person in one line: *"This is larger than the small path. Close this workflow with `/wf intake <slug> close superseded`, then type `/wf intake "<description>" from <slug>` and take the full path; or say how to cut it down."*

# Step 3 — Verify

1. Re-observe each acceptance check: run the command, read the output or the file back. A check that only the agent's claim supports does not pass.
2. Fill `## Checks Run` (each command and its result) and `## Result` (`pass`, or `partial` with the checks that did not pass). Set `result` in the frontmatter to the same value.
3. Write the draft of the note and put it. Run `record set "<root>" <slug> index progress.verify=complete`.

# Step 4 — The PR question

Ask one gate question per [_gate-question.md](../_gate-question.md). The question follows "Standing answers" of that file:

> The change is <N> commit(s), `<short sha>`…, on `<branch>`. Do you want a PR for it?
> - **No — keep the commit (Recommended):** the workflow closes now.
> - **Yes — open a PR:** review runs next, then ship.

**No remote** (`git remote` prints nothing): a PR cannot open. On the checked-out branch, ask nothing: the answer is No. On `small/<slug>`, ask "The change is <N> commit(s) on `small/<slug>`, and the repo has no remote. Merge them into `<base>`?" with **Merge into `<base>` (Recommended):** run `wf_act { "op": "ship merge", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" ship merge "<root>" <slug>`), which merges, deletes the branch and marks the workflow shipped, then `record set "<root>" <slug> index "next-invocation=Done"`; and **No — keep them on `small/<slug>`**, which is the No below. Either answer records `pr-wanted=false`. A refused merge stops with its reason.

Record the answer with `decide add --stage intake --key pr-wanted` per [_decisions.md](../_decisions.md). Then set `pr-wanted` in the note with `record set "<root>" <slug> 01-small.md pr-wanted=<true|false> status=complete`.

- **No:** run `record set "<root>" <slug> index status=closed close-reason=completed closed-at=<now> "next-invocation=Done"`. The workflow is closed. On `small/<slug>`, run `git switch <base>` and tell the person where the commits are: "The commits are on `small/<slug>`, not on `<base>`. To merge them: `git switch <base>` and `git merge small/<slug>`."
- **Yes:** run `record set "<root>" <slug> index progress.review=not-started progress.ship=not-started current-stage=review stage-number=7 "next-invocation=/wf review <slug>"`. Review and ship treat the workflow as one slice named `<slug>`, and `01-small.md` is its plan, implement and verify record. When the commits are on the base branch, the PR phase of ship moves them to a new branch first ([handoff.md](../handoff.md) Step 0, item 3b).

# Step 5 — Return

Return per [_chat-return.md](../_chat-return.md): lead with the narrative, then:

```
wf intake complete: <slug> (small path)
small path: <N> slices
Change: <short shas> on <branch>, <M> files
Checks: <passed>/<total> acceptance checks, fast and affected suites <pass|fail>
Artifacts: <wf-dir>/01-small.md
Next: Done | /wf review <slug>
```

# Resume

`/wf intake <slug>` or `/wf <slug>` on a workflow with `workflow-type: small` loads this file. The dispatch's `branch:` line names where to go on (`lib/small-path.mjs`): `resume=implement <slice>` → Step 2 at that slice (the slices before it are committed), `resume=verify` → Step 3, `resume=pr` → Step 4, `resume=note` → Step 1. Read the note with `record get "<root>" <slug> 01-small.md`. A note with no `slices:` (an earlier release) is one change: no `commit-sha` → Step 2.
