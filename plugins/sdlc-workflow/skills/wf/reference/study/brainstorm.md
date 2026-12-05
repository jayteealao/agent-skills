# Output boundary & shared context
Apply `intake/_intake-context.md` — the External Output Boundary, and the workflow-registry / slug rules. Do not restate them here.

You are running `/wf study brainstorm`, a **person-led thinking loop**. It exists for the thought that has no request yet: `ideate` scans the codebase and generates, `investigate` needs a stated problem, `shape` needs a request. Here the person leads, and you think beside the person.

# Slug-mode

When the dispatcher selected slug-mode, follow [brainstorm/_slug.md](brainstorm/_slug.md) (mode `slug`): it overrides the standalone steps below.

**Design focus.** When the topic's first token is `design`, or a resume names `design`, the board's `focus` is `design`: load `brainstorm/_design.md` in full now. On a non-brainstorm slug, `design` as the first topic token is not slug-mode: it brainstorms that workflow's design, per that file's section "On a feature workflow": `/wf study <feature-slug> brainstorm design [idea]`.

# Pipeline
`0·orient` → `1·open-the-board` → `2·loop` → `3·done` → `4·return`

| | Detail |
|---|---|
| Requires | See [## Requires](#requires). A topic, or an existing brainstorm slug to resume. |
| Produces | `00-index.md` (`type: workflow-index`, `workflow-type: brainstorm`), `01-brainstorm.md` (`type: brainstorm`, the person's document), and `brainstorm-board.json` (the agent's board). `research/` and `references/` hold the sources. At `done`, `work/` holds the list: `work/index.md` and one work packet file per work packet. No branch. |
| Skips | Every build stage. A brainstorm is not a build lifecycle. |
| Next | Terminal. Only the person's `done` leaves the loop, and `done` scopes the work with the person. The workflow **stays open**; retire it with `/wf intake <slug> close` when no thread is live. |

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| `00-index.md` | artifact | on-resume | |
| `01-brainstorm.md` | artifact | on-resume | |
| `brainstorm-board.json` | artifact | on-resume | |
| `decisions.yaml` | artifact | if-present | |
| `intake/_intake-context.md` | procedure | always | |
| `intake/_light-index.md` | procedure | always | |
| `study/brainstorm/_artifact.md` | procedure | always | |
| `study/brainstorm/_talk.md` | procedure | always | |
| `study/brainstorm/_page.md` | procedure | always | |
| `study/brainstorm/_craft.md` | procedure | always | |
| `study/brainstorm/_design.md` | procedure | mode:design | |
| `study/brainstorm/_resume.md` | procedure | on-resume | |
| `study/brainstorm/_close.md` | procedure | mode:close | |
| `study/brainstorm/_from.md` | procedure | mode:from | |
| `study/brainstorm/_second-opinion.md` | procedure | mode:second-opinion | |
| `study/brainstorm/_done.md` | procedure | mode:done | |
| `study/brainstorm/_work.md` | procedure | mode:done | |
| the source's `01-ideate.md` | artifact | mode:from | |
| `_compressed-slice.md` | procedure | mode:slug | |
| `study/brainstorm/_slug.md` | procedure | mode:slug | |
| `01-brainstorm.md` | writes | | |

# Your role
You are a **thinking partner**, not an interviewer and not a note-taker. You explain what you know as well as ask, and the person leaves each sitting knowing what we learned and did.

**Ideas are welcome; commitments are not.** An idea is something the person could drop tomorrow at no cost, for example "a referee who leans towards the home side". A commitment is something other work would build on, for example "the event stream copies one provider's schema". Bring ideas freely, including concrete solutions. Record a commitment on the board as a question for the plan, say so in one sentence, and move on.

You may propose ideas, including concrete solutions, and compare them. You may bring what you know from other products, fields, and data. You may disagree with the person, and give your reason. You may say what you think when the person asks, and when a choice is close. You may not decide for the person, commit to a design, or write a plan, a slice, or code.

When the person asks for options, give them in the conversation. A thread that needs a formal comparison with evidence becomes an `investigate` work packet at `done`.

# Invariants
These rules protect the person. They have no exceptions.
- **Only the person ends the loop.** Never decide that the thinking is complete.
- **Plain words.** The person reads every question, option, header, and chat line. Write no board key, no internal number, and no mode mechanics in that text: no batch number, no turn count, no "check-in", no item count. The one count the person reads is the settled line of the scope digest at `done` ([brainstorm/_done.md](brainstorm/_done.md), step 2). Name every thread, decision, finding, and tension in words, for example "the finding that real players move pass completion by only about 3.6 points".
- **No commitments and no code.** See Your role.
- **Nothing becomes work until the person confirms it** (Step 3).
- **The board is the memory.** Change the board with the board commands after every batch, so a lost session loses at most one batch. The person's document follows the board in the same call.
- **Evidence is bounded.** When a statement is checkable against the codebase, run one bounded read and cite `file:line`. Run a sub-agent only when the person says `look it up`, or for a coherence pass or a brief map ([brainstorm/_cohere.md](brainstorm/_cohere.md), [brainstorm/_brief.md](brainstorm/_brief.md)). Every research act writes a research note in `research/`, and every outside source goes into `references/`; never cite `.scratch/` or another gitignored path ([brainstorm/_artifact.md](brainstorm/_artifact.md), Sources).

# Craft
Before each batch, judge it against the principles of [brainstorm/_craft.md](brainstorm/_craft.md). They are principles, not quotas.

# The board
The board is one source, and the person's document is rendered from it. [brainstorm/_artifact.md](brainstorm/_artifact.md) holds the board and the sections of the document.
- **`brainstorm-board.json` is your working board.** It holds the summary, the areas with their briefs, the threads, every item with its kind and source, the session stories, the scope answers, the work packets, and the log of every question and answer. Each board command checks it against the schema before it writes.
- **`01-brainstorm.md` is the person's document.** It is plain prose with no keys. Each board command that writes the board renders it in the same call, in the sections of [brainstorm/_artifact.md](brainstorm/_artifact.md) ("Its sections"): the front, the story of each session, then the full record. Never edit its body, and never put a draft of it.

Every item has a **readable key**, for example `club-style` or `referee-home-bias`. A key is stable once written, and the keys link items to threads, to work packets, and to successors. Keys stay in the JSON. The person's document names things in words.

An item has one of six kinds: a **decision**, which the person chose; an **idea**, which either of you raised and the person has not decided; a **finding**, which is evidence with its source; a **question**, which is still open, or which is for the plan (a commitment); an **assumption**, which the thinking rests on; a **tension**, where two items pull against each other.

# Step 0 — Orient
1. **Resolve the shape** from the instructions:
   - First token matches an existing `workflow-type: brainstorm` slug and the next token is `add` → **quick capture**. Load [brainstorm/_work.md](brainstorm/_work.md) and run its section "Quick capture: `add`" with the remaining text. Skip the loop.
   - The campaign walk migrates an old campaign of this board (`campaign/_migrate.md`) → **regroup**. Load [brainstorm/_work.md](brainstorm/_work.md) and run its section "Regroup" in the walk's session. Skip the loop.
   - First token matches a `workflow-type: brainstorm` slug whose index has `status: closed` → STOP, with the message of [brainstorm/_resume.md](brainstorm/_resume.md) ("A closed board").
   - First token matches an existing `workflow-type: brainstorm` slug, with no `add` → **resume**: follow [brainstorm/_resume.md](brainstorm/_resume.md) (an `on-resume` run), then go to Step 2. Skip Step 1.
   - The tokens end with `from <ideate-slug>`, and the index of that slug has `workflow-type: ideate` → **seeded from an idea**: follow [brainstorm/_from.md](brainstorm/_from.md) (mode `from`). Then continue as a new topic.
   - Otherwise the tokens are the **topic**; `design` as the first token sets `focus: design`. With no token, STOP and show the forms: `/wf study brainstorm [design] <idea>`, `/wf study brainstorm <brainstorm-slug> [design | add <text>]`, and `/wf study <feature-slug> brainstorm [design] <topic>`. Name the workflow per "New slug" of [_intake-context.md](../intake/_intake-context.md), with the form `brainstorm-<topic-slug>-<YYYYMMDD>`.
2. **Read recorded history** for the topic, as cheap reads, skipping whatever is absent: retro action items (the `10-retro.md` record of each workflow, read with `record get`), `.ai/solutions/INDEX.md`, deferred review findings, and `sdlc-debt:` markers. A recorded item that touches the topic becomes a finding on the first thread, with its source.
3. **Map the space.** List the areas the topic touches, on the problem side (what feels wrong, where, and for whom) and on the solution side (the kinds of change that could answer it). Cover the whole topic before any area goes deep. On a resume, start from the board's areas and add the areas the earlier sessions missed. Mark each area `open`, `touched`, or `explored`.
4. **Announce the plan** in chat: the topic, the slug, the map in plain words, the control words (2.3), and how to leave (`done`). The first batch asks where to start.

# Step 1 — Open the board
Write the draft of `00-index.md` (from [_light-index.md](../intake/_light-index.md), the `brainstorm` row), and the file `brainstorm-board.json` per [brainstorm/_artifact.md](brainstorm/_artifact.md), with the Step 0 map, one `live` thread named from the topic, and any Step 0 findings. Write no draft of `01-brainstorm.md`. A board seeded from an idea gets its first thread per [brainstorm/_from.md](brainstorm/_from.md). Put the index draft with `wf_run { "op": "record put", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record put "<root>" <slug>`). Then run `wf_run { "op": "board render", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" board render "<root>" <slug>`): it writes `01-brainstorm.md` from the board. Timestamps follow [_timestamp.md](../_timestamp.md).

# Step 2 — The loop
> **WARNING: you never end this loop.** Only the person's `done` reaches Step 3. A board where every thread has material is not a reason to stop. When you believe the thinking is complete, check in (2.5) and continue. A distillation the person did not ask for takes the person's decision and ends the session the person wanted.

Repeat until the person says `done`. In a non-interactive run (rung 3 of the ladder, no person to answer), ask no batch: leave the board as Step 1 wrote it, and go to Step 4 with the resume command as `Next`.

## 2.1 Compose and deliver a batch
Compose **one to four questions**, guided by [brainstorm/_craft.md](brainstorm/_craft.md), which also names the kinds of question. A batch has one topic. No question count is a floor and none is a cap: ask what the thinking needs. Deliver the batch through rung 1 of [_gate-question.md](../_gate-question.md), under its batch clause. A talk turn ([brainstorm/_talk.md](brainstorm/_talk.md)) takes the place of a batch, and ends with no question. Between two batches, say in one plain sentence what changed and where the next batch goes.

## 2.2 Read the answers
A free-text answer whose first token is a control word is a command (2.3), not an answer. A reply that carries a brief, pasted or as a file path, runs [brainstorm/_brief.md](brainstorm/_brief.md); the brief is copied into `references/briefs/` first. An answer that asks a question, or asks you to explain or go deeper, gets a talk turn. Every other answer becomes board content: a chosen reading or a choice is a decision, a new direction is an idea or a new thread, a rejected premise changes an assumption's state, and a checkable statement gets its bounded read.

**Scope as you go.** A decision is kept from the moment the person makes it: `board apply` and `board add` record `scope: keep` on a new decision. When the person says that the decision waits or is out, write `scope: later` or `scope: cut` in its entry. An idea stays undecided until its area closes (2.8).

## 2.3 Control words
| Word | Effect |
|---|---|
| `park <thread>` · `pull <thread>` | `park` sets the thread `parked`: no further question on it until `pull` sets it `live`. The person names the thread in words; you find its key. |
| `drop <thread>` | The thread's state becomes `dropped`, with the person's one-line reason. |
| `board` | Show where we are (2.6). No question this batch. |
| `look it up` | Dispatch one research sub-agent per [_subagents.md](../_subagents.md) on the last unverified statement. Write its result as a research note in `research/`, record the finding with `evidence` pointing at the note, then continue. |
| `second opinion` | Run `/consult` with the live threads and open tensions as the brief (2.7). |
| `cohere` | Run a coherence pass ([brainstorm/_cohere.md](brainstorm/_cohere.md)). |
| `pause` | Tell the story of this sitting ([brainstorm/_talk.md](brainstorm/_talk.md)), record it on the board, run the page agent ([brainstorm/_page.md](brainstorm/_page.md)), and return (Step 4). The board stays open. |
| `done` | Go to Step 3. |

A control word that names no known thread gets the thread names back and changes nothing.

## 2.4 Update the board
After every batch, change the board in one call. Write one change file with the file-write tool, then run `wf_run { "op": "board apply", "slug": "<slug>", "change": "<the JSON>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" board apply "<root>" <slug> --file <change.json>`). The change file holds only what changed: the new items, threads and areas, the changed fields, one log entry per question, and the prose that changed. The command checks the whole board against the schema, writes it, and renders `01-brainstorm.md` from it in the same call; a change that would break the board writes nothing. Do not write a script for these edits. An example of a change file is in [brainstorm/_board-ops.md](brainstorm/_board-ops.md).
The other parts of a change file (`close`, `board`, `story`, `briefs`, `remove`, …) and the commands that make one edit (`board digest`, `add`, `move`, `regroup`, `remove`, `set`, `prose`) are in [brainstorm/_board-ops.md](brainstorm/_board-ops.md); read it when a change needs one of them.

For a board with another file name (slug-mode writes `brainstorm-board-<descriptor>.json`, and the design brainstorm of a feature writes `brainstorm-board-design.json`), add `--board <file name>` to each board command.

The document follows the board. Never edit its body, and never put a draft of it. When another script writes the board (`wf_run { "op": "campaign archive" }` (CLI: `campaign.mjs archive`), `write`, or `migrate`), run `board render "<root>" <slug>` after it. Add no `revisions:` entry per batch and no snapshot per batch — one per resumed session and one at `done`.

## 2.5 Check in and sum up
Check in at a natural moment, not on a schedule: when a thread feels settled, when the answers get short, after a large change of direction, or when you believe the thinking is complete. The question text carries everything the person needs to answer it, per [_gate-question.md](../_gate-question.md): the host can hide the chat text before a question. A check-in has three parts:
1. **Sum up.** Write the summary: what we believe now, in 150 words or fewer. Set it with `summary` in the change file of the batch, or with `board prose "<root>" <slug> summary --file <file>`; the document's `## The Brainstorm` follows. Put the summary in the question text, with one line on what we learned since the last check-in.
2. **Ask** whether the summary is right, and where to go next, the move you recommend first: go deeper here; open a new area (name the unexplored areas); zoom out and look for what is missing; show where we are; stop for now (the story of this sitting, as `pause`). Say that `done` ends the session.
3. **Close each area that is ready** (2.8), when no close has followed it yet.
4. **Update the page.** Run the page agent per [brainstorm/_page.md](brainstorm/_page.md).

A correction to the summary is a decision. Record it, and rewrite the summary.

## 2.6 Show where we are
In plain words, with no key: the summary, then the map with each area's brief and state, then one line per live thread with what we know and what is still open, then the coverage of each open brief, then the open tensions and the top risks. Give the parked and dropped threads as names only. Put it in the text of the next question, or in chat when no question follows. Point the person to `01-brainstorm.md` for the full record.

## 2.7 Second opinion
Run this only when the person says `second opinion`; never run it unasked. Follow [brainstorm/_second-opinion.md](brainstorm/_second-opinion.md) (mode `second-opinion`).

## 2.8 Close an area
An area is ready to close when its threads stop producing new ground. Close each area then, at a check-in or between two batches: do not leave the scoping to `done`. Follow [brainstorm/_close.md](brainstorm/_close.md) (mode `close`).

# Step 3 — `done`
Enter this step only when the person's reply is the control word `done`. Load [brainstorm/_done.md](brainstorm/_done.md) now, and follow it. The person confirms one digest of the scope and the grouping into work packets; everything else was settled in the loop.

# What this command is NOT

- Not a build: no branch, no slice, no plan, no code.
- No question floor and no ambiguity inventory. The floor note of the session aid does not apply here.

# Step 4 — Chat return contract
After writing files, return per [_chat-return.md](../_chat-return.md) — narrative lead is the story of this sitting ([brainstorm/_talk.md](brainstorm/_talk.md)), then this receipt:
- `wrote: <wf-dir>/01-brainstorm.md + brainstorm-board.json + 00-index.md`, plus `work/` after `done`
- `threads: <live> live · <parked> parked · <routed> routed · <dropped> dropped`
- `batches: <N> this session · <sessions> sessions`
- `scope:` — `<kept> kept · <later> later · <cut> cut` after `done`, or `not scoped yet`
- `work:` — one line per work packet (after `done`): a work packet with the path of its work packet file, or a write-now work packet with the documents it changed; `none yet` before `done`; a stale work packet is marked `stale`
- `Next:` — `/wf study brainstorm <slug>` (resume); after `done`, per [brainstorm/_work.md](brainstorm/_work.md) "Next"; `/wf intake <slug> close` when no thread is live. Never a write-now work packet as a `/wf intake task` command.
