You are running the **codemod augmentation** (`augment/codemod.md`): one mechanical transform applied across many sites by a tool, kept apart from the hand edits around it. Plan records the transform, implement runs it as its own commit, review checks the transform once and samples its sites, and verify runs it again and expects no change.

> **Loaded as a sub-procedure (not a standalone key).** Shape flags `codemod` in `augmentations-needed` when the work repeats one change across many files (a rename of an API, a call that moves to a new signature, an import path, a framework migration step) and a tool can make it. `plan` loads this file to write the record, `implement` runs the transform, `review` and `verify` check it. Run only the mode the calling stage names.

| | Detail |
|---|---|
| Requires | See [## Requires](#requires). |
| Produces | `04e-codemod.md` |
| Updates | `00-index.md`: an entry in `augmentations:` with `type: codemod` |
| Does NOT | Mix a hand edit into the transform commit. Run a transform that the record does not name. |

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| `00-index.md` | artifact | always | |
| `02-shape.md` | artifact | always | Acceptance Criteria; Augmentation Plan |
| `04-plan-<slice>.md` | artifact | if-present | |
| `04e-codemod.md` | artifact | if-present | |
| `04e-codemod.md` | writes | | |

# The codemod record

`04e-codemod.md` is one record for the whole workflow. Its frontmatter:

```yaml
---
schema: sdlc/v1
type: augmentation
augmentation-type: codemod
slug: <slug>
parent-workflow: <slug>
mode: plan | built | verified
tool: "<ast-grep | jscodeshift | comby | OpenRewrite | libcst | rector | gofmt -r | a script in the repo>"
recipe: "<the path of the committed transform: a rule file or a script>"
command: "<the one command that applies it, from the repo root>"
scope: [<glob>]
sites: <N, the files that the transform changed; 0 before implement>
transform-commits: []      # implement fills it: the commits that hold only the transform's output
status: ready | complete
created-at: "<iso-8601>"
---
```

The body has these sections:
- `## Transform`: what changes, as one before-and-after example taken from the code, and what must not change (the behaviour, the public names that stay).
- `## Exceptions`: the sites that the transform must skip or cannot handle, and how each is found (a pattern, a list). These become hand edits.
- `## Dry run`: the command that lists the sites without writing (`--dry-run`, a match-only rule), and its count at plan time.
- `## Check`: the tests or the type check that prove the transform kept the behaviour.

Write the record as the draft `<wf-dir>/.draft/04e-codemod.md`, then run `wf_run { "op": "record put", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record put "<root>" <slug>`) ([_records.md](../_records.md)). To change one field, run `wf_run { "op": "record set", "slug": "<slug>", "name": "04e-codemod.md", "path": "mode=built" }`.

# Plan: record the transform

1. Choose the tool that the stack already has; before you write a rule against a tool's API, read its installed source per [../_source-study.md](../_source-study.md). Write the recipe as a file in the repo: a transform that lives only in a prompt cannot be run again.
2. Run the dry run, and write `## Transform`, `## Exceptions`, `## Dry run` and `## Check`.
3. Fold it into the plan steps: the transform is one step of its own, its commit holds only the tool's output, and each exception or follow-up hand fix is a later step. The recipe file lands in the step before the transform, or with it.
4. Add the entry to the index: `record set index "augmentations+={type: codemod, artifact: 04e-codemod.md, status: ready, created-at: <timestamp>}"`. When a `codemod` entry exists, leave it.

# Implement: run it apart from the hand fixes

Run `command` on a clean tree, commit its output alone, and add the commit to `transform-commits`. When the tool fails on a file, do not fix it in the same commit: the file is an exception for a later step. Set `sites` from the commit (`git show --name-only --format= <sha> | wc -l`) and `mode: built`.

# Review: the transform once, the sites by sample

Review reads `recipe` and `## Transform` once, as the change that it is: one defect in the recipe is one finding on the recipe file, not one per site. The sites of `transform-commits` are sampled, not read one by one ([review/_dispatch.md](../review/_dispatch.md), "Codemod sites"). Every hand-fix commit is reviewed whole.

# Verify: run it again, expect nothing

In a scratch worktree at HEAD ([../_scratch-worktree.md](../_scratch-worktree.md)), run `command` again. `git status --porcelain` must be empty there: a change is a site that the transform missed, or a hand edit that undid it, and it is a finding of verify. Then run `## Check`. Set `mode: verified` and `status: complete` when both pass, and set the entry of the index: `record set index 'augmentations[<n>].status=complete'`.
