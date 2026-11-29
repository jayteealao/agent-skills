# Scratch worktrees: the code of another commit

The steps of the rule of [_workflow-rules.md](_workflow-rules.md).

- **Run the code of another commit only in a scratch worktree.** This applies when a step needs the code of a commit that is not checked out: the base of a slice (to see whether a test failed before the slice), a release tag, or a commit to bisect.
  1. Run `wf_act { "op": "worktree add", "slug": "<slug>", "name": "<name>", "commit": "<commit>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" worktree add "<root>" <slug> <name> <commit>`). Name the copy by its use, for example `base-<slice>`. The command prints the path, `.scratch/worktrees/<slug>/<name>/`.
  2. Run the check in that path. When the check needs packages, run the install inside the copy.
  3. Record the results. Then run `wf_act { "op": "worktree remove", "slug": "<slug>", "name": "<name>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" worktree remove "<root>" <slug> <name>`), before the stage writes its record. The stage is not done while the copy exists.
  4. When the remove exits 1, tell the person which copy stays and why.
  - Do not make a worktree, a clone or a copy of the repo in any other folder.
  - Do not stash the working tree to reach the other commit.
  - Do not link `node_modules` or any other folder into the copy. `git worktree remove --force` deletes through a link.
  - The prototype worktree and the campaign worktrees keep their own rules.
