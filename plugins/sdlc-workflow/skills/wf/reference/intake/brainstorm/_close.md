# Close an area (mode `close`) (a mode file of intake/brainstorm.md)

Step 2.8 of [brainstorm.md](../brainstorm.md) runs this for each area that is ready to close.

An area is ready to close when its threads stop producing new ground. Close each area then: at a check-in, or between two batches. Do not wait for a check-in, and do not leave the scoping to `done`. The person can answer "not yet". An area that closes in the loop asks no question at `done`.
1. Read the area: `wf_query { "op": "board digest", "slug": "<slug>", "area": "<area>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" board digest "<root>" <slug> --area <area> --json`) gives its kept, later and cut items, its ideas not decided, its open items with their handling, and the default mark of each item that is not settled.
2. Write the area's brief: five plain lines or fewer — what we decided, what is core, what is still open, and the scope. Set it with `briefs` in the change file, or with `board prose "<root>" <slug> brief --area <area> --file <file>`; the document's map follows.
3. Compose one digest for the question text. Give the brief, then the area's price: its rough size, what it adds to each budget on the board ([brainstorm/_cohere.md](_cohere.md)), and its accepted risks. Then give one plain line per item, with your proposal marked on it:
   - each decision: in the first version, or left for later; mark the core ones. Nothing is cut unless the person says so.
   - each idea not decided: keep, leave for later, or cut, with your reason in a few words.
   - each open item, with the handling you propose (Open items, below).
   - each work packet that the area changes, named in words.
   - the risk you rank highest, and why.

   When the area holds more than about twelve items, give the likely core items, each idea and each open item, and point to the document for the rest.
4. Ask one question: close the area as proposed, or keep thinking here. Free text names what to change. Mark no option `(Recommended)`.
5. Record the close in one change file, with the `close` part: `{"close": {"areas": ["<area>"], "marks": {"<key>": "<mark>"}}}`. Name in `marks` only the items whose mark is not the default. The marks are `keep`, `later` and `cut` for a decision or an idea; `answered`, `resolved`, `confirmed`, `rejected`, `ask`, `decide` and `drop` for an open item. A mark can also be an object of fields, for example `{"scope": "keep", "core": true, "first-version": true}`, `{"scope": "cut", "reason": "<the person's reason>"}`, or `{"scope": "keep", "top-risk": true}`. A mark on the area key applies `keep`, `later` or `cut` to each of its decisions and ideas. The `close` part gives the default mark to each item of the area that is not settled, and sets the area's `scope` from its decisions and ideas. A cut of a decision that a started work packet holds becomes `pending-cut` ([brainstorm/_work.md](_work.md), Reopening). Put the brief and each answer of an open item (a new decision) in the same change file. Only a top risk appears in the document's front. Then run a coherence pass.
6. When the area changes an existing work packet, set `stale: true` and `stale-because` on that work packet; `done` proposes the work packet that brings it up to date ([brainstorm/_done.md](_done.md), step 4). When a newer decision replaces an older one, set `replaced-by` on the older item; the document lists only the newer decision, and says what it replaced.

**Open items.** An open item is an open question (also a question for the plan), an open tension, or an assumption that is only named. No shape stage runs for a build work packet, so the close settles each open item with the person, while it is fresh. The handlings are:
- **Answer it now.** For a question, record the answer as a new decision, and mark the question `answered`. For a tension, record the decision that settles it, and mark the tension `resolved`. For an assumption, ask whether it is true: mark it `confirmed` or `rejected`. When a rejected assumption changes a decision, ask about that decision again.
- **Ask me before the slice** (`ask`). The campaign walk asks the person this question before it slices the work packet.
- **Let the build decide** (`decide`). The build chooses the option that best fits the acceptance criteria, and records the choice as an assumption.
- **Drop it** (`drop`). The item gets `scope: cut`, with the person's reason.

Propose `ask` for an open question and a tension, and `decide` for a question for the plan and an assumption, unless the board gives you a reason for another handling. The `close` part uses the same defaults.

**A proposal is not a recommendation.** A `(Recommended)` mark picks one answer to a question that has no right answer, and so it steers the thinking. A proposal in a digest records what the person already said, item by item, and fills in the bookkeeping that the person did not state. It adds no new choice, and the person corrects it in free text. Mark each proposal as yours, for example "I propose: later", so the person sees which lines are records and which are proposals. A new choice never goes into a digest: it is a question of the loop.
