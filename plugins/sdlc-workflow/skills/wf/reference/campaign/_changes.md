# Change the list (sub-procedure of campaign.md)

[../campaign.md](../campaign.md) cites this file for `/wf campaign <source-slug> change [what to look at]`: a change of the packets and slices of a list while it runs. `<cmd>` and `<root>` are as in campaign.md. An agent proposes one change set, and the person applies it with one answer. The script makes every write.

## 1. The audit

Run one read-only audit sub-agent ([_subagents.md](../_subagents.md)). Give it the words after `change` as its focus. It reads:

- the list: `<cmd> status "<root>" <source-slug>`, and `wf_query { "op": "campaign change show", "source": "<source-slug>" }` for the earlier sets and the shared measures;
- each open packet and its roster: slices, status, `depends-on`, `affects`;
- each built or done packet and its decision fidelity;
- the open findings of each packet, its open issues, and the issues carried into a packet (`work/<packet-slug>.issues.json`);
- the measures and the pairing warnings: `<cmd> check "<wf-dir>"`;
- the code that the open slices touch: their `## Likely Files / Areas to Touch` and plans;
- the words after `change`.

It proposes only the changes that this evidence asks for, each with its `why` and its `evidence`. It writes no record and no code. It returns the set as JSON, or "no change" with the reason. On "no change", tell the person why and stop.

## 2. Propose

Write the set to `<wf-dir>/.draft/change.json`, where `<wf-dir>` is the folder of the source. Then run `wf_run { "op": "campaign change propose", "source": "<source-slug>", "file": "<wf-dir>/.draft/change.json", "why": "<why>" }` (CLI: `<cmd> change propose "<root>" <source-slug> <file> --why "<why>"`). The whole set runs with every check on a temporary copy of the folders it touches; the live folders do not change. A refusal names each change that fails: correct the file and propose again. When a set waits already, ask about that set first.

```json
{ "why": "the producer and the consumer of one format must move together",
  "evidence": ["docs/format-investigation.md"],
  "changes": [
    { "id": "c1", "kind": "slice-move", "slice": "read-format", "to": "p2", "after": "write-format", "why": "…", "evidence": ["…"] },
    { "id": "c2", "kind": "packet-dissolve", "packet": "p4", "into": { "slices": "p3", "items": "p3" }, "why": "…" } ] }
```

- A packet is named by its key (or its slug). `id` defaults to `c1`, `c2`, and so on.
- `evidence` is a list of files, from the project root. The files must exist. The set's evidence and each change's evidence go into `evidence` of the record of each slice that the change moves or changes.

| Kind | Fields | Does |
|---|---|---|
| `slice-move` | `slice`, `to`; `from`, `after` or `before` | moves the slice with its records, decisions, checks, carried reds, findings and talk notes |
| `slice-split` | `slice`, `parts` (`a:1,2;b:3`); `packet`, `keep` | cuts a slice in its workflow |
| `slice-merge` | `into`, `from`; `packet` | joins slices |
| `slice-affects` | `slice`, `affects` (`[{ "measure", "role" }]`); `packet` | the effect map of a slice |
| `measure-add` | `measure` (`{ id, says, proof: { command }, band, roles }`); `packet` | a shared measure: the list's store, or the store of the named packet |
| `measure-edit`, `measure-end` | `measure` (its id); `set` for an edit | changes or ends a measure |
| `packet-edit` | `packet`, `set` (title, goal, acceptance-criteria, items, ux-impact, try-out, why-here, estimated-slices) | edits a packet whose build has not begun |
| `packet-move` | `packet`, `after` or `before`; `why-here` | changes the order of the packet; the orders are numbered again |
| `packet-split` | `packet`, `into` (`{ key, items, title?, goal? }`); `set` | makes two packets from a packet whose build has not begun |
| `packet-merge` | `packet`, `into` (a key) | sends the open slices and the items to `into`, then drops the packet |
| `packet-dissolve` | `packet`, `into` (`{ slices, items, rest? }`: a key, or a map per slice or item) | the same, to the packets that the map names |

A packet that leaves (merge or dissolve) re-points what names it to the packet that takes its work: the findings deferred to it, the issues carried into it, and the `hooks` of the slice records. For a dissolve, that packet is `into.rest`, or else the earliest packet that takes its work.

## 3. Ask

Show the person, per packet, as one numbered list:

- the changes, each with its why;
- the `diff`: per workflow the slices before and after, the edges, decisions, reds, findings and measures; in `list`, the order, state and items of the packets; `retargets`, what the set re-points; `evidence`, the slices that get the evidence;
- `codeRefs`: the code comments that name a packet that moves or leaves, by its key or by its old number, with file and line. The set never edits code: list each one as a fix for the next slice of the packet that takes the work;
- `warnings`, each pairing warning with its ready fix;
- `held` and `stop`, when a running driver works on a slice of the set.

Ask ONE question per [_gate-question.md](../_gate-question.md): "Apply all (recommended)", "Apply, leaving some out" (the person names the changes), or "Refuse". When the set is `held`, the apply option first stops that run after its current agent (`stop`), and applies once the run has ended.

## 4. Settle

The main session records the answer with the person's words. A sub-agent never calls `wf_person`.

- Apply: `wf_person { "op": "campaign change approve", "source": "<source-slug>", "words": "<the person's words>" }`. Add `"leave": "c2,c3"` for the changes that the person leaves out. Each change is made again, and any failure puts everything back. `told` names the workflows whose running agents were told; their driver takes the added slices in this run.
- Refuse: `wf_person { "op": "campaign change refuse", "source": "<source-slug>", "words": "<the person's words>" }`. Nothing changes.
- When the approval is refused because a driver holds a slice of the set, the set still waits. Stop that run, wait for its end, then approve again.
- Undo: `wf_person { "op": "campaign change undo", "source": "<source-slug>", "n": <n>, "words": "<the person's words>" }` puts set n back, while no file that it wrote has changed since. Otherwise it names the changed files: propose a new set instead.
- `wf_query { "op": "campaign change show", "source": "<source-slug>", "n": <n> }` shows one set; without `n`, every set.
