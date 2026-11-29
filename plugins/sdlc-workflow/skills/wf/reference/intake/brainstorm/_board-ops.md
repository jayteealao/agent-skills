# The parts of a change file and the board commands (a mode file of intake/brainstorm.md)

Step 2.4 of [brainstorm.md](../brainstorm.md) changes the board with `board apply`. These are the other parts and commands.

## An example of a change file

```json
{
  "add": { "item": [{ "key": "warning-on-each-run", "kind": "decision", "thread": "limit-per-project", "text": "Each run past the limit shows a warning.", "why": "The person sees the cost when it happens.", "source": "person" }],
           "log": [{ "batch": 4, "thread": "limit-per-project", "kind": "choice", "asked": "<question in ten words>", "answer": "<answer in ten words>" }] },
  "set": { "seeing-the-cost": { "state": "explored" }, "limit-blocks-runs": { "replaced-by": "warning-on-each-run" } },
  "summary": "<what we believe now, when it changed>"
}
```
The command fills `session` and `decided-at` on a new decision and on a log entry, moves `batches` to the newest log entry, and moves `updated-at`.

## The other parts

The parts of a change file are `add` (with the kinds `item`, `thread`, `area`, `work`, `log`, `sketch`, `budget`, and `brief`), `set` (fields by key; a null value removes the field), `close` (the scope of whole areas, 2.8), `board` (the fields of the board itself, for example `sessions` or `status`), `summary`, `story`, `briefs` (the brief text by area key), and `remove`. Each of these edits also has a command of its own, and one command only reads:
- Read the scope: `board digest "<root>" <slug> [--area <area>] [--full] [--file <close.json>]`. It writes nothing. By default it is compact: per area the counts, and the text only of the items that are not settled (with their default mark) and of the cuts that wait. `--area` gives every item text of that area, `--full` of every area. With `--file`, it shows the board as that close would leave it.
- Add entries of one kind: `board add "<root>" <slug> <kind> --file <entries.json>`.
- Move items into a thread: `board move "<root>" <slug> <item>... --to <thread>`, or `--new <thread> --name "<name>" --area <area>` for a new thread.
- Move threads into another area: `board regroup "<root>" <slug> <thread>... --to <area>`.
- Remove items that nothing names: `board remove "<root>" <slug> <item>...`.
- Set fields: `board set "<root>" <slug> <key> <field>=<value>...`; with no key, the fields of the board itself.
- Set prose from a file: `board prose "<root>" <slug> <summary|story|brief|carried> --file <text file>`, with `--area <area>` for a brief and `--session <n>` for the story of an earlier session.
