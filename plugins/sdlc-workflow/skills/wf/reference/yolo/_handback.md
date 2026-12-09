# The hand-back lines that depend on the outcome (a mode file of yolo.md)

Step 2 of [yolo.md](../yolo.md) writes each of these lines, only when its outcome field is present: `Charter:` after `Autonomous decisions:`, and the others in this order after `Runtime-evidence deferrals:` and before `Next:`.

```
Charter: <omit when no checkpoint ran | from outcome.charterCheckpoints: all commitments honored | N at-risk (name them) | hard stop on a broken commitment (name it)>
Substantive failures: <omit when absent | outcome.substantiveFailures: N — slice + result. Defects, not deferrals; no /wf probe clears them>
Reconciled: <omit when absent | outcome.reconciled: N deferral classification(s) the recorded decisions or the index ledger classify differently than the driver derived — name each and the canonical source>
Clearing events satisfied: <omit when absent | outcome.clearingEventsSatisfied: N open deferral(s) whose clearing-probe reports the event HAS happened — run /wf probe <slug> to capture the evidence; nothing was cleared automatically>
Subagent errors: <omit when absent | outcome.subagentErrors: N recovered, M fatal — recovered errors changed no verdict, but the run does not claim zero>
Deferral pressure: <omit when absent | outcome.deferralPressure: N open, oldest since <date>, M repeat-of wall(s)>
Questions: <omit when absent | outcome.questions: N — key and question of each; ask them now per Questions>
Delegate decisions: <omit when not delegate mode | the numbered list of the end digest, one line each: key, what the run chose, its effect; then the one question "Reverse any of these?">
Accepted verify items: <omit when absent | outcome.acceptedResiduals: one line each — the slice, the item, the decision that accepted it, and what the review did with its residual finding>
Settled by a standing answer: <omit when absent | the entries that decide list --by standing prints: one line each — the question and the standing answer that settled it>
Contested decisions: <omit when absent | outcome.decisionDigest.contested: one line each — the slice, the stage and the doubtful decision that the stage settled because it can be undone inside the packet>
Ship: <omit when absent | outcome.ship: shipped (merge-sha, release tag) or the hard stop and its reason; then each step of done, and each choice of choices — the key, the answer, and who settled it>
```

Rules of these lines:

- Do not re-label an input. A verify that recorded an acceptance criterion as a substantive `fail` is reported under `Substantive failures:`, and never moved into the deferral list. Where the derivation of the driver disagrees with a recorded decision or the index ledger, the recorded classification wins, and the `Reconciled:` line names the disagreement.
