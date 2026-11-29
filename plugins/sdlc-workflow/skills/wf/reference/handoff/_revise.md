# A handoff that runs again — the additive-write contract

Load this file from [handoff.md](../handoff.md) when the phase runs again on an existing `08-handoff.md` (`mode:revise`).

`08-handoff.md` can be revised. When this phase runs again, follow [_additive-write.md](../_additive-write.md):
- **The fingerprint guard.** Recompute `handoff-fingerprint`, and apply the guard of Step 0 item 6.
- **Snapshot** the `record get` output of the `08-handoff.md` from before this run to `<wf-dir>/history/08-handoff-<rev>.md`, then rewrite the body to the current truth.
- **Ledger entry** (`revisions:`): `trigger` is `review-feedback`, `ci-fix`, `new-slug-joined`, `scope-change` or `resume`; `because:` and `changed:` name the prompt and the effect. Update `handoff-fingerprint`.
- The body is the current document, so posting the PR description again with `gh pr edit` is a straight copy.
- The readiness keys are overwritten on every run and never revised in the ledger.

## The fingerprint guard

Step 0, item 6: compare the `handoff-fingerprint` of this run with the stored one. The guard skips only the packaging:

| Fingerprint | Stored `readiness-verdict` | Action |
|---|---|---|
| matches | `ready` or `not-applicable` | `skip-unchanged`: no snapshot, no ledger entry, no rewrite, per [_additive-write.md](../_additive-write.md). |
| matches | any other (the run stopped on a CI timeout, red CI or a pending review) | `re-check`: skip the packaging (T1–T5: no new summary, docs, push or PR body). Run T5.0–T5.3 (steps 7a–7d) again, and rewrite the readiness keys (step 10). |
| differs, or none is stored | | `package`: package this slug in this run. |

## An older index

An older index can still hold a `progress.handoff` key: at step 9, set `progress.handoff=complete` when the verdict is `ready`. Do not add the key to an index that has none.
