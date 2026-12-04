# The vision contract (single source)

The vision contract of a `/wf orchestrate` run is the list of outcomes that the person approved. It is the only definition of done. [../orchestrate.md](../orchestrate.md) cites this file for the format of the contract file, the kinds of outcome, and the standing outcomes.

## The contract file

The lead writes one JSON file, and `wf_run { "op": "orchestrate contract put" }` (CLI: `orchestrate.mjs contract put`) reads it:

```json
{
  "source": { "kind": "instruction" },
  "commands": { "tests": "npm test", "rules": "npm run lint", "ci": "" },
  "budgets": { "paid-api-calls": 200 },
  "outcomes": [
    {
      "id": "OUT-AUTH-001",
      "says": "A person with a correct password reaches the home screen.",
      "kind": "behaviour",
      "proof": { "surface": "the sign-in screen", "evidence": "a screen of the home screen after the sign-in" },
      "needs": [],
      "source": "D-12",
      "area": "Sign-in"
    }
  ]
}
```

| Field | Content |
|---|---|
| `source.kind` | `instruction`, `intake` or `list`. A list also has `slug` (the source workflow) and `list-revision`; `take-over` prints both. |
| `commands.tests` | The command that builds and tests the repo. Write `none` when the repo has no tests. |
| `commands.rules` | The command that checks the written rules of the project (a lint, a design system check). Leave it empty when there is none: on the full path the code validator then judges the rules. |
| `commands.ci` | Leave it empty for the checks of the PR. Write `none` when the repo has no CI. |
| `id` | `OUT-<AREA>-<n>` in capitals. It never changes. |
| `says` | One sentence, in the person's words where possible: what is true when the outcome is met. Write what a person can see or measure, not how it is built. |
| `kind`, `proof` | See the kinds below. |
| `needs` | The ids of the outcomes that must pass first. |
| `source` | Where the outcome comes from: the id of an answer of the interview, an acceptance criterion of a work packet, or a carried decision. |
| `packet` | The key of the work packet, for a contract from a list. |
| `area` | The area that the approval shows the outcome under. |
| `prerequisites` | What must be true before any unit can prove the outcome and that no outcome builds (an account, a device, a key). Readiness checks each. |
| `keep` | A reason to keep an outcome that the lint of `contract put` warns about (see One outcome, one result). |
| `budgets` | Of the contract: a limit for each costly thing that the units use, by name. A unit reports what it used; `dispatch` refuses a unit when its budget is spent. |
| `repos` | Of the contract, only when the work spans several repos: `[{ "name": "api", "root": "../api", "branch": "<the run branch there>", "base": "main" }]`. `root` is the path of a checkout of that repo, from `<root>`. Leave it out for one repo. |
| `merge-order` | Of the contract, with `repos`: each repo name once, in the order its PR merges, for example the API before the web client that calls it. |
| `repo` | Of an outcome, with `repos`: the repo that the outcome is built in. A unit whose outcomes are all of one repo gets the checkout and the branch of that repo in its task. The run reads each repo on its own: the commit that a verdict holds for, the frozen copy of a validator, the files that a builder left, a measure (run in the root of its repo), and the commits on a run branch that no unit recorded (named `<repo>@<sha>`). An outcome that needs two repos is two outcomes, the second with the first in `needs`. |

Do not write `state`. An outcome of a list contract keeps `"state": "passed"` only when `take-over` gave it: its work packet is done.

## The kinds

| Kind | For | The proof names | Judged by |
|---|---|---|---|
| `behaviour` | Something that a user does and sees | `surface`: the screen, the command or the endpoint to drive. `evidence`: what to capture. | The product validator, with the scenarios |
| `measure` | Something that a command can measure | `command`: one command. Its judge, one of: `"judge": "exit"` (exit 0 passes), `expect` (a text that the output must contain, with exit 0), or `field` with `bar` (a number that the output prints as `<field>: <n>`, against a bar such as `<= 250` or `>= 0.9`). | The measure judge, a script |
| `design` | How something looks or feels | `record`: the key of the design record. `screens`: the screens to compare. The match checklist is added by `contract design` when the person approves the design. | The product validator, against the checklist |
| `artifact` | Work with no product to observe | `deliverable`: the path of the file. `must-answer`: the questions that the file must answer, in the person's words. `sources`: what counts as a source for a claim. | The artifact validator |

Choose the kind by what can prove the outcome. Prefer `measure` when one command can decide: a script does not talk itself into a pass. Use `behaviour` for what a person does and sees. Use `design` only for taste, and `artifact` only when no product can be observed.

A contract can mix kinds. "Find why the save is slow, then make it under 2 seconds" is one `artifact` outcome and one `measure` outcome, and the second names the first in `needs`.

## One outcome, one result

An outcome proves one result that a person can see or measure. An outcome that joins several surfaces or modes into one fails for one of them, and then each builder and validator works on all of them again. `contract put` warns about:

- a catch-all word (`all`, `every`, `each of`, `any`) in `says`;
- a list of three or more names (`Windows, macOS and Linux`);
- more than 8 items to prove;
- `same as` or `the same` with no list of what is the same.

Split such an outcome, one for each surface or mode, or give `keep` with the reason that it is one result. Three outcomes of earlier runs that should have been split:

- "The library exports the same ABI on every target" — one outcome for each target, each with its own check of the exported symbols.
- "The app starts on Windows, macOS and Linux with the saved layout" — one outcome for each platform.
- "Each command of the tool works the same with a config file and with flags" — one outcome for the config file and one for the flags, each with the list of commands.

## The states

| State | Meaning | Who gives it |
|---|---|---|
| `open` | Not proved yet | The start, a confirmed failure, a rewrite, an answer to a held question. A verdict of `unjudged` (the harness, the environment or the plan stopped the validator) leaves it open and is no round. |
| `passed` | A validator result says pass at the current commit | The script, from a validator result |
| `held` | A contract question waits for the person | `hold`, or the script after 3 confirmed failed rounds, or at a limit of the run (`limit` raises it) |
| `unproven` | The work is built, and this machine cannot produce the evidence | `unproven`, with the command and the output of the probe |
| `dropped` | The person took the outcome out | The person, through a contract change or an answer |

## The `artifact` outcome

Some instructions give no product to observe: an investigation, a comparison, an audit, a document. The result is a file.

- The author writes the deliverable, and beside it a claims file `<deliverable>.claims.json`: `{ "claims": [{ "claim", "source" }] }`. A source is a file and a line of the repo, a command with its output, or a URL. Each claim of fact of the deliverable is in the claims file.
- The artifact validator does not read the hand-off of the author. It opens each file, runs each command again, and reads each page. A claim with no source, or a source that does not say what the claim says, is a failure. Then it judges each `must-answer` question: answered with support, answered with no support, or not answered.
- The outcome passes only when each question is answered with support and no claim fails.
- A checked claim shows that the deliverable is honest about its sources. It does not show that the conclusion is right. The evidence page marks the outcome "judged, not observed".
- A deliverable can recommend. No unit acts on the recommendation unless another outcome of the contract says so. The person picks.

## The standing outcomes

The interview covers what the person said. The standing outcomes cover what the person did not say. The script adds them at the approval. The lead does not write them.

| Id | Says | Judged by |
|---|---|---|
| `OUT-STAND-TESTS` | The build and the test suite of the repo pass. | The measure judge, with `commands.tests`, by its exit code. A failure that the base commit has already (`baseline`) does not fail it. |
| `OUT-STAND-CHARTER` | Each charter commitment and each live steer holds in the running product. | The product validator, each milestone |
| `OUT-STAND-RULES` | The rules of the instruction files of the repo hold, and the design system check passes where the repo has one. | The measure judge, with `commands.rules`; with no command, the end review only: a `code-validator` unit with `"end": true` fails it with each open rule break at MED or higher, and passes it with none. A review before the end judges no outcome. |
| `OUT-STAND-REST` | The main paths of the product that the contract does not name work as before the run. | The product validator: the first milestone records the paths, and the end proof walks them again |
| `OUT-STAND-CI` | CI passes on the PR of the run. | The measure judge, after each push |

A light-path contract gets `OUT-STAND-TESTS` and `OUT-STAND-CI`, and `OUT-STAND-RULES` when `commands.rules` names a command.

## The size

After the approval, the script sizes the contract. It is `light` when it has at most 2 outcomes that are not standing, none of kind `design`, and the lead says with a reason that one builder can do the work in one unit. Any other contract is `full`. The word of the person, "full" or "light", outranks the check. A contract can move up to the full path, and never down.
