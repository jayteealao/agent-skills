# The shape phase again (mode `reshape`, a mode file of shape.md)

Read this file when `02-shape.md` already has `status: complete` (Step 0 of [shape.md](../shape.md)), and list `reshape` in `modes:`.

## Additive-write contract
`02-shape.md` is a revisable artifact. When the shape phase runs again on a slug that has one, follow [_additive-write.md](../_additive-write.md): take a snapshot, rewrite the body to the current truth (no stacked `## Revision N` sections), and add one ledger entry.
- The snapshot: write the `record get` output of `02-shape.md` to `<wf-dir>/history/02-shape-<rev>.md`. Snapshot a sibling `02-shape.yaml` only when an older run left one.
- The ledger entry: `trigger: scope-change`, or `answers-returned` when the reshape resolves open questions. `because:` names what prompted the reshape; `changed:` names what moved in the spec.
- `regenerable: true` applies only when the shape phase wraps a shape derived by a script (the regeneration after an amendment). Then write no ledger entry. The history holds one snapshot for each revision, `<wf-dir>/history/02-shape-<rev>.md`, and its path never changes.
