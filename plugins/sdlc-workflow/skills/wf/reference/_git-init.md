# Git precondition: a project that is not a git repository

Read this file when `git rev-parse --show-toplevel` fails in the project root (SKILL.md Step 0.7). Slug branches cannot exist there. Ask first, per [_gate-question.md](_gate-question.md):

> This directory is not a git repository. `/wf` needs git, because slug branches live in git. Run `git init` now?
> - **Yes — run `git init` (Recommended):** initialize the repo, then continue.
> - **No — continue without git:** artifacts still write to `.ai/workflows/`, but no slug branch exists until `git init` runs.

On consent, run `git init` only; do not stage or commit the user's files. On decline, continue and restate the caveat in the Step 2 `Next:` line. Do not run `git init` without asking.
