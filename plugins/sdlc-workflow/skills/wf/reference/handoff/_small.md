# Small-path handoff — the body of the `small` mode of handoff

The `small` mode applies when the index of the slug has `workflow-type: small`. This is handoff Step 0, item 3b ([../handoff.md](../handoff.md)).

1. The scope is the one slice `<slug>`. `01-small.md` stands in for its `05-implement` and `06-verify` records.
With no remote (`ship ready` answers `local: true`), skip items 2 to 4: no PR opens, and `ship merge` finishes on the local base (handoff Step 7e writes `local-ready`).

2. When the commits of its `commit-sha` (one per slice, at most two) are on the base branch, the PR needs its own branch. `<sha>` is the last of them. Ask one gate question per [_gate-question.md](../_gate-question.md) first: "The commits up to `<sha>` are on `<base>`. Move them to a new branch `<name>` for the PR?"
3. On yes, first run `git log origin/<base>..<base> --format=%H`. When it lists a commit that is not in `commit-sha` and is not an ancestor of `<sha>`, stop and name it: moving the base back would leave that commit on no branch. Otherwise run `git branch <name> <sha>` and `git switch <name>`. Then move the local base back to `origin/<base>` with `git branch -f <base> origin/<base>`, and set `branch=<name> branch-strategy=dedicated` in the index. The commits stay on the new branch, so nothing is lost.
4. On no, stop: no PR opens from the base branch.
