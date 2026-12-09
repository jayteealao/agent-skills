# The fidelity gate of shape (a procedure of shape.md)

Steps 7 to 7b of [shape.md](../shape.md).

## Step 7 — Adversarial pre-mortem (run before Step 7a)
The pre-mortem generates RIMs. It runs in a fresh sub-agent at the **medium** tier ([_subagents.md](../_subagents.md)) that sees only the intent, so it cannot rationalize decisions it never saw.
1. Give it only `01-intake.md` and the live entries of the decision store (`decide list`); not the draft `02-shape.md`, and no decision of this run. It derives its own expectation of the product and writes the post-mortems against that.
2. Prompt it: *"It is N weeks later and the shipped product betrayed its intake; write the two most likely post-mortems."* Scale N to the `appetite:` of `00-index.md`: a week for small, a quarter for large.
3. Each post-mortem names one specific drift from what the person asked: a narrowed capability, an inverted control authority (deterministic code owning what the intake gave to the model or an agent), or a deferred wall that never cleared.

Adjudicate the returns yourself, since you know the draft:

| The risk | Do |
|---|---|
| The draft already handles it | Dismiss it, with the citation of the artifact section that handles it. |
| The draft does not handle it | Add it to `intent-risks` of the index as a RIM: `status: open`, and a `severity` by blast radius. |
| It is already in the ledger | It confirms that entry. |

Step 7a adjudicates the RIMs of intake and of the pre-mortem alike.

## Step 7a — Adjudicate the intent-risk (RIM) ledger (gate)
Read `intent-risks` from the index. Intake wrote it from "Risks if Misunderstood", and Step 7 extended it. Give each entry with `status: open` exactly one of these:

| Status | Required with it |
|---|---|
| `adjudicated` | `decision:` (the named choice and its trade-off, not a restatement), and `adjudicated-by: 02-shape.md#<section>`. When the risk touches a directive of the person (the Known Constraints of intake, or a recorded answer), `po-ratified` is `true`: a question asked in this stage, cited by the id of its decision-store entry. `false` needs an explicit note that the person declined; `not-required` holds only when the decision changes no directive. |
| `carried` | The risk cannot be resolved at shape. It also appears in `## Unknowns / Open Questions`, with the stage that receives it. |

- A shape with any RIM still `open` does not write `status: complete`.
- A decision that only restates the risk ("we will keep this in mind") is not an adjudication.
- To write the entries, get the index with `record get`, change `intent-risks`, write the draft of `00-index.md`, and put it with `<wf> record put "<root>" <slug>`.

When the index has no ledger (neither `intent-risks` entries nor `intent-risks: none-declared`), read [shape/_backfill.md](_backfill.md) and list `backfill` in `modes:`.

## Step 7b — Write the `## Intake Fidelity` table (required)
Write one row per Known Constraint or directive of intake, and one per numbered item of the Restated Request: `directive | disposition (honored / narrowed / dropped) | how | authority`.

| Disposition | Authority it needs |
|---|---|
| honored | none |
| narrowed | A quoted answer of the person whose scope covers the requirement (the scope-of-authority rule of [_question-craft.md](../_question-craft.md)), or a ratification in this stage. |
| dropped | A gate-question ratification in this stage ([_gate-question.md](../_gate-question.md)), cited by the id of the new decision-store entry: a drop is always a fresh decision. |

"A consequence of another answer" is not authority: ask one more question. A workflow of a work packet adds the rows of [shape/_packet.md](_packet.md).
