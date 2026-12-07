---
description: Walk the list of one brainstorm or ideate folder, one work packet at a time, in four phases. Prepare opens and slices a packet, with an outcome check for each carried decision. Drive runs the yolo driver. Accept gives each fidelity row that is not honored two fix runs, then asks the person. Land merges the packet's own PR on the person's yes. A script gives each next action.
argument-hint: <source-slug> [change [what to look at]]
---

You are running `/wf campaign <source-slug>`, the **walk**. The source is a brainstorm or an ideate workflow. Its `work/index.md` (`type: list`) is the **list**: one file `work/<packet-slug>.md` (`type: packet`) for each work packet, in strict order ([study/brainstorm/_work.md](study/brainstorm/_work.md)). Each packet is a normal workflow in `<wf-dir>/../<packet-slug>/`.

> **Hosts.** `launch-driver` launches the yolo driver through the host's workflow runtime ([yolo.md](yolo.md) Step 1). Every action runs on every host.

## The rules of the walk

- **The scope is confirmed.** The person confirmed the goal, scope, acceptance criteria, `ux-impact`, `try-out` and stack of each packet at brainstorm `done`. Do not ask again, and do not re-word a carried decision.
- **The state is on disk**: the `state` of a packet file (`written`, `open`, `built`, `done`, `dropped`), its `skipped` and its `merged-at`. A new call starts again with `next`.
- **The script writes the exact things and chooses the next action.** Change a state, a skip or a branch only through it. Do not edit a packet file by hand.
- **The person decides, in chat.** Ask about a list of items per "A list of items" of [_gate-question.md](_gate-question.md).

A packet has a key and a slug (`packet-slug`); each command takes either. `<cmd>` is `node "<skill-dir>/scripts/campaign.mjs"` ([_host-invocation.md](_host-invocation.md)). `<root>` is the root of the repo that owns `.ai/workflows/` ([yolo.md](yolo.md) Step 0.3). Each command prints one JSON object. On `ok: false`, follow the failure rule of [_host-invocation.md](_host-invocation.md), and ask before you go on.

## The loop

With no argument, list the folders whose `work/index.md` has `type: list`, and ask which. With `change` after the slug, go to [Change the list](#change-the-list) instead of the loop.

Run `<cmd> next "<root>" <source-slug>`. It prints one action, `{ action, phase, line, why, command?, args?, ask?, tell?, then }`, and changes nothing. Do what the section of `action` says, then run `then.next`. Stop at `end` or `hand-off` once the person has answered.

- Run `command` as it is. `args` are the inputs of a subagent or of the driver. `ask` holds the questions to ask now ([The questions](#the-questions)). Write `tell` in chat at a stop.
- `then.next` carries `--how-far`, `--since` and `--run-decisions`; keep them on each call. Run `recordHowFar` once when it is there. Name the packets of `skipped` in the report.
- **The walk line.** Write `line` in chat each time `phase` changes. When the walk stops for the person, also send it as a notification when the host has a notification tool.
- **Stop.** To end the call, run `then.next` with `--end`. A `wait` gives `stop`, which stops the driver after its current agent.

When an orchestrate run owns the list, `next` fails and names it. That run gives the list back with `/wf orchestrate <slug> hand back` ([orchestrate/_changes.md](orchestrate/_changes.md)), which prints one `<cmd> accept` command. Run `accept` only then.

## The four phases

| Phase | What happens | Actions |
|---|---|---|
| prepare | workflow, branch, slices, outcome checks; questions in one batch | `migrate`, `ask-how-far`, `open`, `land`, `start`, `ask-carried`, `slice`, `checks`, stops, `close` |
| drive | the driver builds; issues are placed; defects get fix runs | `launch-driver`, `wait`, `driver-stop`, `place-issue`, `fix-run`, `fidelity-fix`, `built` |
| accept | the person sees what fix runs did not settle, and tries the packet | `ask`, `done` |
| land | the packet's PR merges on the person's yes | `merge`, `ci-fail`, `ci-wait`, `land-stop`, `hand-off` |

**Prepare ahead.** While a driver runs, `next` prepares the next packet (`open`, `slice` or `checks` with `ahead: true`), and its questions join the `ask` of the ones that wait. Do them at once: they touch no code of the running packet.

## Prepare

### `migrate`

The source has an old campaign ledger. At `phase: report`, read [campaign/_migrate.md](campaign/_migrate.md) in full and run it; at `phase: finish`, run its steps 8 and 9.

### `ask-how-far`

A new call. With `recorded`, the person answered before: say in one line how far the walk goes and how runs settle decisions, and run `then.next`. Ask again only when the person asks to change them (`next --ask-again`). Otherwise:
1. Run `shipReady` ([_ship-plan-readiness.md](_ship-plan-readiness.md) Step R0). Tell each gap as a person task; it does not stop the walk.
2. Run `command` (`<cmd> plan`). Show `totals`, each stop of `totals.stops` with its count, the `next` packets with their forms, stops and slices, and `totals.costLine` with its basis (`cost.runs`, `cost.perSlice`, else `cost.note`; `cost.excludedWhy`).
3. Give each packet of `needDesign` its `option` in the how-far question; on that pick, run its `command` instead of the walk. Design between packets in this checkout; work in another worktree does not reach the walk. Each packet of `stale` gets land, close and park options in the same call; run the pick (`park` with the person's words). Show each packet of `retire` with its condition and the consumers `left`; it runs only when `met` (or the person accepts the ones left by name).
4. Ask in one call of the host question tool ([_gate-question.md](_gate-question.md)): how far (the next packet, a number, the whole list); the run-decisions question of [yolo.md](yolo.md) Step 0.5, `runDecisions.answer` first; the budget question when [_check-budget.md](_check-budget.md) says so; and with `mergeOnGreen`, "Merge each packet's PR when its CI passes, without asking each time?", "No, ask me each time" first. Record a yes with `mergeOnGreen.record`. With `repin`, add its `question` to the same call, and record the answer with the `record` of each of its `packets`.

### `open`, `land`, `start`

- `open`: run `command`. It writes the workflow of the packet; a packet with carried decisions owes outcome checks.
- `land`: run `command`. It switches to the packet's branch, or creates it, and never stashes or forces. When git refuses, show the files in the way. On `base.state: diverged`, ask the person to reconcile the trunk with its remote.
- `start`: run `command`. It sets `base-branch`; a migrated packet first brings in its old unit branch. On `conflict` or `refused` (a commit-msg hook), show the error and ask the person to merge by hand. When the design sheets changed, it records a `design-sheets-taken` steer, and the slice stage plans the change.

### `ask-carried`

Questions the person left to this build. Write them as a numbered list with their keys, ask, and record each answer with `decide add --kind answer --key <key> --stage slice` ([_decisions.md](_decisions.md)).

### `slice`

Dispatch one subagent ([_subagents.md](_subagents.md)) to run [slice.md](slice.md) on `args.slug`, with these answers:
- The scope, criteria, `ux-impact` and stack are confirmed. A steer that leaves a choice to the build: choose what best fits the criteria, and record it as an assumption.
- One slice per capability, within `slices.maxSteps`; aim for 10, and merge above `slices.maxPerPacket` (slice.md step 4). Write `## Outcome Checks`, one check per carried decision.
- A steer that every packet needs is a rule: write it once with `rule add`.
- The review scope is `slug-wide` (`by: standing default`). With `02c-craft.md`, map slices to screens ([design/_lane.md](design/_lane.md)).
- A choice that narrows a criterion is a question. Issues placed here by an earlier run are on the talk ([_issue-placement.md](_issue-placement.md)).

Ask the person each question the subagent returns, and dispatch it again with the answer. Tell the person a slice-count warning.

### `checks`

Carried decisions with no outcome check (`missing`). Dispatch the slice subagent on `args.slug` to add a row to `## Outcome Checks` for each, and put the record again.

### The stops, and `close`

- `design-stop`: a design is not settled. Show `why`, write `tell`, stop ([design/_carried.md](design/_carried.md)).
- `retire-stop`: the packet removes an old path and its `retire-when` does not hold. Write `tell` and stop. Consumers the person accepts by name go into `accepted` of its `retire-when` on the board, then `write`.
- `route-stop`: an `investigate`, `discover`, `rca` or `task` packet. Write `tell`, stop. To drop it: `<cmd> close "<root>" <source-slug> <packet-key> dropped`.
- `close`: a routed packet's workflow is complete. Run `command`.
- `closed-stop`: a build packet's workflow was closed outside the walk. Show `why`, ask; to drop it, run `command`. The walk never reopens one.

## Drive

### `launch-driver`

Run `command` first when it is there (it records the run-decisions answer). Launch the driver on `args.slug` (with `args.fidelityMissing` as `fidelityMissing` when it is there: the review writes those rows) as `/wf yolo <packet-slug>` does ([yolo.md](yolo.md) Steps 0.3 to 0.5, then Step 1). The staging pins the plugin version of the packet: on `pin.newer`, tell the person the newer version applies at the next packet; on `pin.pinLost`, that the packet moved to the installed one. Run `then.next` while it works. In a delegate run, write the digest as a numbered list and do not ask it: `next` asks it later (kind `digest`).

### `wait`, `driver-stop`

- `wait`: a driver runs here. Wait for its end, and hand back per yolo.md Step 2. When the launch started the watch (`drive --detach`), end your turn ([yolo/_commentary.md](yolo/_commentary.md)).
- `driver-stop`: the last run stopped (`stoppedAt`, `reason`). Write `tell`, and follow the answer: resume per yolo.md "Resuming", split ([Split a packet](#split-a-packet)) for a refused roster, or skip.

### `place-issue`

The run ended with open issues ([_issue-placement.md](_issue-placement.md)). Run each line of `commands`. With `ask`, ask each held question with its options, record the answer with `decide add --kind answer --key <key>`, and run `next`. With `relaunch`, launch the driver on `relaunch.args.slug` to investigate them. An issue that no packet holds becomes a proposal ([Proposed packets](#proposed-packets)).

### `fix-run`, `fidelity-fix`, `built`

- `fix-run`: launch the driver on `args.slug` with `reviewFindings: true` in the runtime args, or `--review-findings` on `wf_job { "op": "drive" }` (CLI: `wf.mjs drive`). It skips the built slices, fixes the open findings of the walk, and judges the fidelity rows again.
- `fidelity-fix`: rows are not honored (`rows`). Run `command`: each becomes a `decision:<key>` finding, then `fix-run`. A row gets two fix runs before the person sees it.
- `built`: run `command` at once. It pushes, so CI runs, and opens the PR as a draft (`publish`). Report it in one line; a failed push is a note, not a stop.

## Accept

### The questions

Ask every entry of `ask` in one call of the host question tool. Each names its packet (`key`, `slug`). By `kind`:
- `carried`: as `ask-carried`.
- `checks`: the outcome checks, before the run. Write the `rows` (key, decision word for word, check, slice) as a numbered list and ask `question`. On approve, run `record`; to change a check, dispatch the slice subagent with the person's words, and ask again.
- `fidelity`: rows that two fix runs did not settle (`fixRuns`). Write each with its key, the decision word for word, the verdict and the evidence, and ask about each on its own: approve it as built, or say what is still wrong. A row whose verdict is `no row after a run for it` stayed missing after a run for it. Never offer to approve them all.
- `try-out`: tell how to run the packet and each criterion of `acceptance`, word for word. Ask: it works, or what the problem is.
- `digest`: the delegate digest, as "Delegate mode" of [yolo/_questions.md](yolo/_questions.md) writes it, with "Reverse any of these?".
- `ahead`: packets wait for a skipped one. Show each skipped packet with its reason, each candidate with its `why-here`, and ask which may run ahead of `waitsFor`; record with `then.record`. When none, run `then.next` with `--end`.
- `merge`: a packet's CI passed. Ask `question` with its PR link; on yes, run `record`, then `then.merge`.
- `proposal`: a proposed packet. Show its title, goal and origin, and ask: add it (ask its ux impact and its place in the list, run `confirm` with `--ux`, and `--after <packet-key>` when the person names a place) or drop it (run `drop`).

Record each answer in the main session:
- **Approval or try-out.** `wf_person { "op": "decide add", "kind": "approval", "by": "person", "key": "<key>", "answer": "approved" }`, or `"kind": "try-out", "key": "try-out", "answer": "works"` ([_decisions.md](_decisions.md)), with the question and the person's words.
- **Digest.** Record each reversal with `wf_person { "op": "decide add", "by": "person" }`, same key and `--slice`, then `<cmd> digest "<root>" <source-slug> <packet-key> --answer "<the person's words>"`.
- **A problem.** A defect never becomes a slice. Write all of the answer's problems to `<wf-dir>/../<packet-slug>/.draft/found.json` as `{ "findings": [ { "key", "dimension": "intent-fidelity" or "try-out", "severity": "HIGH", "file", "issue", "fix" } ] }` (key: the decision key, or `try-out-<n>`), and run `wf_run { "op": "findings add", "slug": "<packet-slug>", "source": "review", "dimensions": "<the dimensions>", "found": "<the JSON>" }` once: a call resolves the open findings of its dimensions that it does not list. `next` gives `fix-run`. New scope from a brainstorm can go to `/wf study brainstorm <source-slug> add <text>`.

### `done`

Run `command`. It refuses unless the packet is `built`, no fidelity row is unapproved, and a `try-out: yes` packet has its try-out. Landed: it pushes, writes the PR body (title, criteria, fidelity table) and readies the PR; the workflow closes at the merge. Single: it merges the trunk, moves the end branch `packets/<source-slug>--<packet-key>` and pushes; on `busy: true`, run `then.next` after the driver ends; on `conflict: trunk`, ask the person to merge by hand.

## Land

In the landed shape each packet has its own PR into the trunk.
- `merge`: run `command`. It pushes and readies a PR that is behind or a draft, records a merged one, or merges one whose CI passed and that has the person's yes (a merge commit unless the ship plan names a method).
- `ci-fail`: a check failed (`failed`). Run `command`: each becomes a finding, then `fix-run`, whose push runs CI again.
- `ci-wait`: the next packet waits until at most `max-unmerged` (default 1) packets wait for a merge. Run `command`, which watches the checks, then `then.next`.
- `land-stop`: no remote, a closed PR, or a conflict with the trunk. Write `tell`, and follow the answer.

A packet built on an unmerged one starts from its branch, so its PR shows only its own work; when the earlier PR merges, `merge` moves it onto the trunk.

### `end`, `hand-off`

- `end`: ask what `ask` lists; when an answer needs a fix, run `then.next` first. Report `doneThisCall`, `nextPacket` with its step and the skipped packets; offer `needDesign` and `stale` as in `ask-how-far`. End with `tell` ([_chat-return.md](_chat-return.md)).
- `hand-off`: every packet is done or dropped, and every landed PR merged. Ask what `ask` lists, ship per [Shapes](#shapes), and write `tell`.

## Proposed packets

An issue that no packet holds becomes a proposal (`work/proposed.json`), from the issue placer or `<cmd> propose "<root>" <source-slug> --title t --goal g --ac "a|b"`. The walk never builds one, and the walk line counts them. Only the person adds one: `<cmd> confirm "<root>" <source-slug> <n> --ux <impact>` puts it on the board as the last packet, or at the place the person names with `--after <packet-key>` or `--before <packet-key>`; `--drop` drops it.

## Move a packet

The person can change the order of the list: `wf_person { "op": "campaign move", "source": "<source-slug>", "packet-key": "<packet-key>", "after": "<packet-key>", "why": "<the person's words>" }` (or `before`). CLI: `<cmd> move "<root>" <source-slug> <packet-key> --after <packet-key> [--why "<the person's words>"]`. The orders are numbered 1 to n again, `--why` becomes the packet's `why-here`, and the list is written again. Do not edit the order in a packet file or the board: the list is generated from the board, and a hand edit is lost.
- A packet whose build began keeps its place: it is `built` or `done`, or it is `open` and its driver ran or a slice of its roster went past plan. An `open` packet whose build has not begun (opened early for its steers) moves like a `written` one.
- No packet goes before a packet whose build began: the walk would start it in the middle of that build. `move` names the last such packet; offer a place after it.
- A packet that moves off order 1 needs `--why`: `move` asks for it. The packet that was first and now comes second says why on its own: "The person put <key> in front of it."
- A stacked list keeps its order, and `move` waits while the driver runs.

## Split a packet

**Where a decision of the person goes.** `wf_query { "op": "campaign place", "source": "<brainstorm>", "text": "<the decision>" }` names its home and the call that records it:

- A packet whose build has not begun: a decision on the board; `campaign write` rewrites the packet and its records.
- A packet whose build began: a steer of its own store. On the brainstorm, `decide add --packet <key>` writes there once the packet is open, and `campaign write` gives it the decisions that the board adds to it.
- Three or more packets: one list steer for what to build (`wf_person { "op": "decide add", "list": "<brainstorm>", "kind": "steer", "by": "person", "answer": "<the steer>" }`), or one rule of the list for how the work runs (`wf_person { "op": "rule add", "list": "<brainstorm>", "text": "<the rule>" }`). Every packet that is not done reads it from its next stage, and a running build is told. `--packet` with 3 or more packets is refused, and so is a steer whose words are live in 2 other packets of the list.

A steer that repeats a live one (in the packet or its list) is refused with the one it repeats: pass `replaces` with its id, or `not-similar`. `campaign status` shows the `scope` of each packet (steers, list steers, unfolded, stale, findings to place, size) and `attention`: `fold due` (more than 60 steers not folded), `fold stale`, `split proposed` (carried decisions and steers over 150), `findings to place`. `campaign fold` is `packet fold` by the key of the packet.

**Move an older list to this scope**, once. `wf_query { "op": "campaign scope-report", "source": "<brainstorm>" }` reports what the move would do; show it to the person. On their yes, `wf_person { "op": "campaign scope-migrate", "source": "<brainstorm>" }` makes it: the copies of a steer in half or more of the live packets become one list steer or one rule of the list, the copies among a few packets (as after a split) stay in them, a steer of one night's run (away mode) ends, the steers of the brainstorm aimed at one packet move into its store, the steers that hold an audit finding become packet findings with the person's approval, and the packets whose build has not begun leave their plugin pin. Each store it changes is backed up to its `history/`. The report gives each group of copies an id (`G1`…) and what it becomes; when the person wants another, pass `"as-rule"`, `"as-steer"` or `"keep"` (stays in its packets), each a comma list of ids or keys; a group named in two of them is refused. A steer that holds an audit finding is in no group: it becomes a packet finding.

A started packet changes scope only through its slices. When its roster is over its step budget or slice limit (`campaign status`: `steps`, `openSlices`), the person decides the cut:

`<cmd> split "<root>" <source-slug> <packet-key> --slices <a,b> --into <new-key> [--title t] [--reason r]`

- The new packet goes right after `<packet-key>`. Each slice moves with what it carries (`slice move`); packet-wide decisions are copied (`copied-from`). `crossed` names each moved slice whose wait the packet order now holds.
- It refuses while a run has not ended, and for a started slice. A packet that has not started changes on the board, then `campaign write`.
- Only the person splits (`wf_person`). An agent proposes the cut as a change set ([Change the list](#change-the-list)).

## Change the list

`/wf campaign <source-slug> change [what to look at]` changes the packets and slices of a list while it runs: an agent proposes one change set, and the person applies it with one answer. Follow [campaign/_changes.md](campaign/_changes.md) in full: the audit sub-agent, the kinds and the JSON shape, the question, approve, refuse and undo. The walk itself never changes the list: a waiting set is a question of `next`, and a slice that a running driver works on makes it wait.

## Skip a packet

Only the person skips, in chat: `<cmd> skip "<root>" <source-slug> <packet-key> --reason "<the person's words>"`.
- A skipped packet keeps its state; `next` never picks it or asks its questions. A later packet runs only when the person lets it run ahead (`ahead`): packet N may use what 1 to N−1 built.
- `skip` refuses while the branch holds unbuilt work of the packet, and on the stacked shape. `<cmd> unskip "<root>" <source-slug> <packet-key>` takes it back.

## Shapes

The shape is `pr-shape` of `.ai/ship-plan.md` when set, else `pr-shape` of `work/index.md`, else `single`.
- **landed** (every new list): one PR per packet, merged in order ([Land](#land)). The last merge ends the list.
- **single**: one PR from the list branch `packets/<source-slug>`, opened as a draft at the first `built`. When all are done, run `wf_run { "op": "record set", "slug": "<packet-slug>", "name": "index", "path": ["handoff-lead=<the slug of the last done packet>"] }` for each done packet, and tell the person to type `/wf ship packets/<source-slug>`: its batch mode ships every slug of the list branch in one PR. After a squash or rebase merge of an early handoff, ask before you delete the list branch and the shipped end branches.
- **stacked** (ship plan only): each packet is a gh-stack layer on its end branch; `done` runs `gh stack sync`, `built` and `done` run `gh stack submit --auto`. Ship bottom first, or `gh stack merge`. CAUTION: a sync rewrites the layers; commit to none from another checkout.

**Move a list to landed.** `<cmd> reshape "<root>" <source-slug> landed --dry-run` shows the plan: each done packet's PR from its end branch, on the done packet before it, and a branch for the packet in flight. Show it; only on the person's yes does the person run it without `--dry-run`. The list PR stays open until the packets land.

Ship needs each packet `done` or `dropped`, no unapproved fidelity row, and each packet's open-RIM gate. WARNING: delete no remote branch, tag or release without the person's yes. After the last ship, `/wf retro packets/<source-slug>` runs the batch retro.
