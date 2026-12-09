# Revise the intake brief (the additive-write contract of `intake/default.md`)

`01-intake.md` is a revisable artifact. A new run comes when the person returns with answers to open questions, when the scope changes, or when a related intake informs this one. Follow the shared additive-write contract in [_additive-write.md](../../_additive-write.md):
1. Snapshot it: write the output of `record get "<root>" <slug> 01-intake.md` to `<wf-dir>/history/01-intake-<rev>.md`.
2. Rewrite the body to the current truth.
3. Add one ledger entry: `trigger: answers-returned`, `scope-change` or `manual`, with `because:` and `changed:` naming the prompt and the effect.

The additions of this stage:

1. **Open-question resolution.** When an open question is now answered, fold the answer into the problem statement, so the body reads as the current truth. Add the answer below the original question with a `→` marker, so the question is not left dangling. Name the resolution in the `changed:` phrase of the ledger entry; the old wording lives in the snapshot.
2. **`status: awaiting-input` transitions.** When this run resolves all open questions, set `status` to `complete`, and clear `open-questions` in the frontmatter. Note the transition in the ledger entry.

The history holds one snapshot for each revision, `<wf-dir>/history/01-intake-<rev>.md`, and its path never changes. Earlier intakes stay linkable from later artifacts (shape, plan) that cite the intake of their time.
