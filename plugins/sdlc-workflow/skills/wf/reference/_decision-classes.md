# Decision classes — the taxonomy for autonomous resolution (single source)

Every workflow decision is one of two classes. The class decides *who*
may resolve it: an **implementation-detail** decision may be settled by an autonomous policy
(and recorded); an **intent-bearing** decision may not — it is asked of the product owner in a
human-gated run, or is held as a question in an autonomous run, which waits for the answer. This file is the single source;
`plan.md`, `implement.md`, and `yolo.md` cite it instead of restating the boundary.

## Intent-bearing (never resolved by an autonomous policy)

A decision is intent-bearing if it does any of the following:

1. **Goes against a ledgered RIM** — goes against the recorded `decision:` of an
   `intent-risks` entry (00-index) that is still `open` or `carried`, or removes the protection
   that the risk names. For an `open` entry with no recorded decision, a decision that resolves
   or narrows it counts. A decision that follows or applies the risk's recorded decision is
   implementation-detail.
2. **Alters or narrows a PO directive** — changes, drops, or reinterprets anything in intake's
   Known Constraints, the Restated Request, or a recorded PO answer (a *narrowing* counts, per
   `_question-craft.md`'s scope-of-authority rule — a vendor answer is not authority to drop the
   requirement it served).
3. **Assigns control authority** — decides *which component* (deterministic code, or the
   model/agent) owns a user-facing behaviour at runtime. The waypoint control-authority
   inversion ("the state machine is the source of truth, not the prompt") is the canonical case.
4. **Changes the core-loop mechanism** — alters the mechanism of the product's core loop as
   stated in the intake's Restated Request (for non-AI products this resolves against the
   charter, when one exists).
5. **Drops or stubs a committed capability** — removes, stubs, or defers a capability the shape
   committed to (an adoption-matrix `USE` row included).
6. **Changes a campaign contract line** — under `/wf campaign`, breaks an `expects` line of a
   later slug, or changes a `provides` line of this slug, as the slug's context file lists them.

Everything else is **implementation-detail**: naming, file layout, internal data shapes, test
scaffolding, error-message wording, and library idioms *within* an already-committed choice.

## The 6-example table

| Decision | Class | Why |
|---|---|---|
| "The interview state machine (app code), not the model, decides the next question" | **intent-bearing** | assigns control authority (#3) — the product's heart |
| "Chips are client-side constants instead of a model call, to save latency" | **intent-bearing** | changes core-loop mechanics (#4) — borderline, but it removes a model decision the user experiences |
| "Drop the `sync` engine from v1; ship local-first only" | **intent-bearing** | narrows a PO directive (#2) unless the PO ratified exactly that |
| "Use `react-query` (a committed `USE` row) but abandon it, hand-rolling fetches" | **intent-bearing** | drops a committed capability (#5) |
| "Which directory holds the FSM state file" | implementation-detail | file layout within a committed choice |
| "Name the helper `parseGoal` vs `extractGoal`" | implementation-detail | naming |

## The rule

- **Human-gated run** (plan/implement/verify with a PO present): an intent-bearing decision is
  ASKED — a question asked per [_gate-question.md](_gate-question.md), constructed per `_question-craft.md` (consequence-framed).
- **Autonomous run** (`/wf yolo`): an intent-bearing decision is a
  **question that waits** — the stage holds it (`decide hold`), does the work that does not depend on it, and
  waits for the answer in `decide wait`. It never settles it. The run ends with the question only when the wait
  command itself fails. In delegate mode the stage settles it by its recommended option, except a question that a
  steer, a project rule or a note keeps for the person: that one is held and waited on too.
- An intent-bearing decision made in a slice raises the effort of its review (rule `irreversible` of
  "Raise the effort" in [review/_select.md](review/_select.md)).
- A recorded autonomous decision carries a mandatory `class: implementation-detail` stamp. An
  autonomous record may never carry `class: intent-bearing` — writing one is the tell that the
  policy overstepped.
- A standing `steer` entry ([_decisions.md](_decisions.md)) may pre-answer a *named* intent-bearing question (that is
  ratification in advance); it may not blanket-authorize the class.
- **A standing answer settles a named kind.** When the person chose an option "…and the same at
  each later case" ([_question-craft.md](_question-craft.md) rule 8), the answer is a steer with
  the key `standing:<kind>`. It settles each later question of that kind, in every mode, and no
  other kind. A question of a kind has a key `<kind>:<case>`, so `decide answered` finds the
  standing answer. Record each settled case with `--by standing:<the steer's id>`.
- **The doubtful case.** When a decision is hard to classify and it can be undone inside this
  packet (no push, no deleted data, no change to a contract line that a later packet reads),
  settle it by the recommended option, record it as implementation-detail with `contested: true`,
  and continue. The hand-back lists each contested decision in chat. Only a doubtful decision that
  cannot be undone inside the packet is intent-bearing.
- **A reservation needs the person's words.** A plan or a slice may reserve a decision "for the
  person" only when an answer of the person says so for that case, and the record quotes that
  answer's id. A reservation that an agent wrote on its own is an implementation-detail decision.
