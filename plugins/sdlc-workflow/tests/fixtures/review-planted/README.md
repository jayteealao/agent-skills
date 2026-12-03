# A fixture with planted review defects

`base/` is a small app on its base branch. `change/` holds the files that its feature branch writes over it. The diff plants 8 defects and 4 decoys. `key.json` names each one, with its file, its lines and how it fails. A decoy looks wrong and is correct.

The defects:

- a race on shared state (`src/ids.mjs`);
- a swallowed error on a write path (`src/orders.mjs`);
- an off-by-one in a caller of a changed function: `src/report.mjs`, which the diff does not touch;
- a migration with no transaction;
- an unchecked input that reaches a shell;
- a null on an error path;
- a changed contract whose caller was not updated: `src/invoice.mjs`, which the diff does not touch;
- a test that asserts nothing.

`tests/evals/wf-review.mjs` builds the repo, runs the review fan-out of the yolo driver on it, and scores the findings with `tests/evals/review-score.mjs`. It is a paid eval: run it by hand.

```bash
node tests/evals/wf-review.mjs --mock                 # wiring check, no cost
node tests/evals/wf-review.mjs --runs 3 --yes         # three real runs
node tests/evals/wf-review.mjs --runs 3 --baseline --yes
```

Keep `key.json` and this README out of the repo that a run builds: no agent of the run may read the list of the defects. Do not repair `change/`: a run reviews its copy. When a file of `change/` moves a line, fix its place in `key.json`. `tests/unit/review-score.test.mjs` checks that each anchor of the key is on its line.
