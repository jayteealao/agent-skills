# A missing intent-risk ledger (mode `backfill`, a mode file of shape.md)

Step 7a of [shape.md](../shape.md) reads this file when the index has no ledger.

A missing ledger:

| The workflow | Do |
|---|---|
| A compressed intake mode with no RIMs | This step does nothing. |
| A standard-lifecycle slug whose index has neither `intent-risks` entries nor `intent-risks: none-declared` | Intake did not deliver its ledger. Backfill it: derive candidate RIMs from `01-intake.md` (Known Constraints, Restated Request, Risks if Misunderstood), write them into `intent-risks` with `status: open` the same way, then adjudicate each. |
