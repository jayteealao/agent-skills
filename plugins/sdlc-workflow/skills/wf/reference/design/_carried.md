# Carried design thoughts (`design/_carried.md`)

A design brainstorm (`study/brainstorm/_design.md`) leaves design thoughts on a board: decisions, open ideas, open questions, and sketches. This file says where they are, how the brief uses them, and how the design stage presents them again as its starting direction.

The design stage loads this file only when one of the sources below exists ([stage.md](stage.md) Step 1b). The run then has the mode `carried` ([design.md → ## Requires](../design.md#requires)).

## Find the carried thoughts

Look in these places, in this order. Read every source that exists.

1. **The origin work packet.** When `00-index.md` records `origin-packet` (a path that ends in `<source-slug>/work/<packet-slug>.md`), read the `sketches:` of the work packet file `<wf-dir>/../<source-slug>/work/<packet-slug>.md`: each key with its file, its link, and its caption.
2. **The origin board.** When `00-index.md` records `origin-packet`, read the board of the source folder, with `<source-slug>` from that path. When it records `origin-brainstorm: <board-slug>`, read the board of `<board-slug>`. Read a board with `wf_query { "op": "board digest", "slug": "<source-slug>" }` (CLI: `wf.mjs board digest <root> <source-slug>`) for its work packets and areas, then `--area <key>` for the items of one area; an ideate source adds `--board ideate-work.json`. Never read the board file (`brainstorm-board.json`, `ideate-work.json`) whole: it can hold megabytes. Take the board work packet in `work[]` whose `slug` is this slug. The work packet file records the same value as `packet-slug`.
3. **This workflow's own board.** When `<wf-dir>/brainstorm-board-design.json` exists, take its work packet with `shape: design`, read the same way with `--board brainstorm-board-design.json`.
4. **Explore picks.** When `decisions.yaml` holds a pick of an explore run (`stage: design`, recorded before the stage drew a screen), the pick and its sketch are carried.

From each work packet, the carried set is:
- its kept items (`scope: keep`) with `design: true`: the decisions and the open ideas, with each item's `why`;
- the open questions and the open tensions on its threads with `design: true`;
- its sketches (`sketches`), with each sketch's file, link, and caption. The work packet file gives the file; the board gives a sketch that the work packet file does not list.

An item with `scope: cut` or `scope: later` is not carried. When no source exists, or the carried set is empty, there is nothing to present: continue without this file.

## The file is the source

The sketch file is the design. Every stage reads the file. The person sees it on the canvas, in the Sketches lane ([_surface.md](_surface.md)).

1. **Give the canvas link.** Each time you name a sketch to the person, give the canvas links of the stop message ([stage.md](stage.md)): the sketch is in the Sketches lane. Give the file path to a sub-agent, never a link.
2. **A sketch from before the design surface.** When a carried sketch is a file in `<wf-dir>/design/sketches/`, make it an explore sketch: run `wf_run { "op": "design explore add", "title": "<caption>", "link": "<slug>", "key": "<key>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" design explore add "<root>" <key> --title "<caption>" --link <slug>`), and copy an HTML file to `.ai/design/explore/<key>.html`. Add a PNG sketch as a reference with `wf_run { "op": "design refs add" }` (CLI: `wf.mjs design refs add`). A sketch path can be `<file>#<artboard>`: copy the file once, and keep the `#<artboard>` anchor in the record of each key.
3. **A link with no file.** When a carried sketch has a link and no local file, run the import at the door of [import.md](import.md) → Import at the door before you present it.

## In the brief (`shape` Step 5a)

Treat each carried decision as an answer the person already gave. Record it in the brief with its source (`<board path>#<item key>`), and do not ask its question again. Put each carried open question in the discovery round.

## At the design stage (Step 1b)

The person meets the carried thoughts again, with time and the brief behind them.

1. **Present.** Send one summary in plain words, in the stop message form of [stage.md](stage.md). List every carried item with its intake answer and its source key, and each carried sketch with its caption. The summary asks nothing.
2. **Find contradictions.** Compare each carried item with:
   - every other carried item;
   - `.ai/design/direction.md`, `DESIGN.md`, and `PRODUCT.md`;
   - each carried sketch;
   - each answer in `02b-design.md`.
   Each contradiction is one question that names both sides.
3. **Walk.** Ask only about the items in the ask set:
   - an item that touches a surface in `02b-design.md` `surfaces:`;
   - an item that shape narrowed;
   - every contradiction from step 2.
   For each item in the ask set, ask: keep, change (free text says how), or drop. Ask about up to four items per batch, per [_gate-question.md](../_gate-question.md). When you have a view, give it and its reason in the question text. The person decides. When the ask set is empty, ask nothing: the summary says that the carried direction is kept, and that the person can change any item in a round.
4. **Ask the open questions.** Put each carried open question and open tension to the person in the same batches.
5. **Hand over.** The kept and changed items, and the carried sketches they point to, are the starting direction for Step 4. An item that you did not ask about is kept. Draw from them first. A drawing that departs from a kept item says why in its caption.
6. **Record.** Record each answer with `wf_decide { "op": "decide add", "stage": "design", "by": "person" }` and the question as asked (CLI: `wf.mjs decide add --stage design --by person`), per [_decisions.md](../_decisions.md) → Picked or typed. At Step 6, the draft of `02c-craft.md` gets `carried-from:` (each source as `<board path>#<work packet key>`), `carried` in `modes:`, and the `## Carried design thoughts` section of [contract.md](contract.md): each item with what the person decided (kept, changed, or dropped) and why. Mark each item that was not asked as "kept from the summary".

On `amend`, present only the carried items that touch the surfaces the amend changes.
