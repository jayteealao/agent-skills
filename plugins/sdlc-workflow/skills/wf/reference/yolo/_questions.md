# Questions, held questions and delegate mode (yolo.md)

## Questions — the stop that waits for the person

A stage agent never asks the person. It holds each intent-bearing decision as a question, and waits for the answer for as long as it takes ([A held question during a run](_questions.md#a-held-question-during-a-run)). Only a stage that cannot wait returns each open decision as a question: `{ key, question, options, recommended, why }`. The run stops, and `outcome.questions` holds each question with its `stage` and `slice`. The main session asks them and relaunches:

1. End the watch per [yolo/_commentary.md](_commentary.md).
2. Drop the questions that the store already answers:
   1. Write `outcome.questions` to `<wf-dir>/.draft/questions.json`.
   2. Run `wf_decide { "op": "decide drop", "slug": "<slug>", "questions-json": "<wf-dir>/.draft/questions.json" }` (CLI: `wf.mjs decide drop "<projectRoot>" <slug> <wf-dir>/.draft/questions.json --json`). It prints `{ ask, answered }`.
   3. Put each question of `answered` into the relaunch `answered` list of step 6, with the decision id and the answer that the command prints. Do not ask it again.
3. Ask the questions of `ask` with the host question tool ([_gate-question.md](../_gate-question.md)), at most four per call, with the `recommended` option first. When `ask` is empty, go to step 5.
4. Record each answer: `wf_decide { "op": "decide add", "slug": "<slug>", "stage": "<stage>", "kind": "answer", "by": "person", "key": "<key>", "question": "<question>", "answer": "<answer>" }` (CLI: `wf.mjs decide add "<projectRoot>" <slug> --kind answer --by person --key <key> --question "<question>" --answer "<answer>" --stage <stage>`), with `--slice <slice>` when the question has a slice. For several answers, write them to a JSON file as a list of `{ key, question, answer, by, stage, slice }`, and run `wf_decide { "op": "decide add", "slug": "<slug>", "entries": "<the JSON>" }` (CLI: `wf.mjs decide add "<projectRoot>" <slug> --file <file>`) once. Keep the ids that the command prints. The command takes each answered key out of the open questions of the index. Do not also write the answers to `po-answers.md`: the decision store is their one record.
5. Repeat Step 0.4.
6. Relaunch with the Step 1 call and the same args, plus `answered`: one entry `{ key, stage, slice, question, answer, by: 'person', id }` per answer.

An answer reaches only the stage and the slice that asked it. A stage that stopped on several questions gets every answer. A slug-wide stage has no slice: give its answers no slice. Orientation skips each stage that is already terminal-clean, so the relaunch starts at the stage that asked. An answered stage settles in one of three ways:

- It settles the decision and continues.
- A verify accepts the slice with its failing or residual items on the answer. The slice passes, and the verify frontmatter records `accepted-by`.
- The answer needs a new plan or new code. The stage routes back to `plan` or `implement`, and the driver runs that stage and every later stage of the slice again with the answer. A slice routes back at most twice on one answer. The slug-wide review asks no question and never routes back.

## A held question during a run

A stage that reaches an intent-bearing decision holds it and goes on with the work that does not depend on it. The stage publishes the held question in `open-questions` of the index with `decide hold`, under its exact key, and names with `--blocks` the causes (a red, a finding, a check) whose work waits for the answer. The work it blocks waits: the stage starts no long or whole run whose result the answer could change. When no other work is left, the stage waits for the answer in `decide wait`. The stage agent stays in that command and keeps its context, so an answer in time needs no new run of the stage.

- One call of `decide wait` blocks for a bounded time (wait times: [../_decisions.md](../_decisions.md)), and the stage calls it again until each question has an answer. The wait has no limit.
- The hold makes the watch send a `question` event at once, in a delegate run too, with each held question: its key, its question, its options, its recommended option and what it blocks ([yolo/_commentary.md](_commentary.md) C8). The wait sends it only when the hold sent none.
- `decide list` shows each held question with state `held` until it is answered.
- The stage returns the question only when the command itself fails. The run then stops as the list above says.

A look-in also names each held question with its key ([yolo/_commentary.md](_commentary.md) C7).

1. When a `question` event or a look-in names a held question, ask it at once with the host question tool ([_gate-question.md](../_gate-question.md)). The work it blocks waits until the answer is in the store; the stage goes on with the rest.
2. Record the answer with `decide add` and the held key, exactly as the event or `open-questions` shows it. Add `--stage` and `--slice` as the held entry shows them. When the person is away and the host answers for them, settle the question by the rules of that mode of the host, and record the answer with `--by delegate`; a question that a steer, a rule or a note keeps for the person is never settled so: it waits for the person. Say in one chat line what you chose and the words that reverse it.
3. Tell the person that the stage goes on with the answer.
4. Do not stop or relaunch the driver. When the stage still returns the question, step 2 of the list above moves it to `answered`.

## Delegate mode

Launch with `delegate: true` when the `run-decisions` answer of Step 0.5 takes the recommended option, or when the person says that the run decides for them. Each stage then settles an intent-bearing decision by the option that it recommends, and records it with `--by delegate`. Two things are not delegated. A question that a steer, a project rule or a note keeps for the person ("ask me before…") is held, and the stage waits for the answer; the session gets a `question` event and asks it. A red test, a failing gate or a refused check is fixed, not waived: the one way on is the delegate accept of the last verify round, which records the item as a HIGH finding that the review must fix. Before a stage settles a decision, it looks in the store for an answer to the same question in substance, also under another key, and reuses it.

**While a delegate run is live**, ask a kept question (a `question` event) with the question tool, and report every other decision, per "A delegate run" of [yolo/_commentary.md](_commentary.md).

The end digest is one list and one question, per "A list of items" of [_gate-question.md](../_gate-question.md). At the end of the run, run `outcome.delegate.digest` (`decide list --by delegate`).

1. Write the delegate decisions in chat as a numbered list, one line each: the key, what the run chose, and its effect.
2. Ask one question with the host question tool: "Reverse any of these?". The options are "None, keep them all (Recommended)" and, for up to 3 of the decisions with the largest effect, "Reverse <n>". The free-text answer can name other numbers.
3. For each reversal, the main session runs `wf_person { "op": "decide add", "kind": "answer", "by": "person" }` with the same key and the same `--slice` as the entry it reverses (`decide list` shows both): it supersedes the delegate entry. Then relaunch with the reversals in `answered`.
