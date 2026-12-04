# The test profile of a repo set up before the setup step (Step 2 of `intake/default.md`)

Estimate the four suites from the manifests and the test tooling of the stack fingerprint:

| Suite | What it runs |
|---|---|
| `fast` | the unit tests and the type check, in seconds to a few minutes |
| `affected` | the tests of the changed files. The command finds them itself from the base of the slice, for example `vitest related --run $(git diff --name-only "$SDLC_BASE")`; every suite run gets `SDLC_BASE` and `SDLC_CHANGED_FILES`. For cargo, gradle and `node --test`, `profile affected` selects the tests itself |
| `full` | every automated suite of the repo |
| `heavy` | the device, browser or end-to-end suites, when the repo has them |

1. For each suite, run `wf_run { "op": "profile set", "command": "<command>", "estimate": "<seconds>", "suite": "<suite>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" profile set "<projectRoot>" <suite> --command "<command>" --estimate <seconds>`). Do not run a suite to time it: each later real run records its time with `profile run`. Leave out a suite that the repo does not have. When the tool of a suite is not on the PATH of a login shell (a `bun` or `fnm` install in your own shell only), add `"env": "PATH=<its folder>:$PATH"` (CLI: `--env "PATH=<its folder>:$PATH"`): `profile run`, `receipt` and the jobs export it before the command.
2. Show the estimates in the stack confirmation question of Batch B, so that the person can correct a command.
3. After the answer, run `wf_act { "op": "setup" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" setup "<projectRoot>"`) once. It stamps `project.setupAt`, so no later run asks again, also when the repo has no suite.

Also list the known long runs of the repo with an estimate, per "The known long runs" of [../_check-budget.md](../../_check-budget.md). Add the budget question to Batch B, when "When to ask" of that file says to ask it.
