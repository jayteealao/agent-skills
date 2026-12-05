# A separate checkout beside work in progress

Load this file from [../hotfix.md](../hotfix.md) Step 0 and [../incident.md](../incident.md) Step 2, before a step that branches or changes the active checkout. An incident does not wait for the work in progress, and the work in progress does not take the incident's changes.

1. **Look at the checkout and the runs.**
   - The tree: `git status --porcelain`. Any line is uncommitted work.
   - The runs: `wf_context { "op": "status" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" status "<root>"`). Its run lines come from the progress records: a line `running …` or `waiting …` is a live driver run, with its slug.
2. **Neither is busy:** branch in the active checkout, as the step says. Ask nothing.
3. **Either is busy:** ask one gate question per [../../_gate-question.md](../../_gate-question.md), header "Checkout", question "The checkout holds <uncommitted work | the live run of <run-slug>>. Where does the <hotfix | mitigation> work?", with these options:
   - `Work in a separate checkout` (Recommended): run `wf_act { "op": "worktree add", "slug": "<slug>", "name": "hotfix", "commit": "<production-branch>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" worktree add "<root>" <slug> hotfix <production-branch>`). It prints the path of the copy. Run `git -C <path> checkout -b hotfix/<slug>` there, pass `"checkout": "<path>"` to every wf tool call of this workflow from now on, and record `worktree: <path>` in the index. The active checkout and its run are untouched.
   - Only when a driver run is live: `Stop the run of <run-slug>, then branch here`: run `wf_act { "op": "control stop", "slug": "<run-slug>", "after": "step" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" control stop "<root>" <run-slug> --after step`), wait until its run line no longer says `running`, and keep its resume line (`/wf yolo <run-slug>` unless `progress show` names another). Print that resume line at the end of this workflow's hand-off.
   - Only when the tree alone is busy: `Branch here anyway`: the uncommitted changes come along; say so.

Record the answer with `decide add` per [../../_decisions.md](../../_decisions.md). Never stash the work in progress, and never link `node_modules` into the copy: `git worktree remove --force` deletes through a link.

The copy is removed when the hotfix ships ([../../ship/_release.md](../../ship/_release.md), item 6.4), as other workflow copies are.
