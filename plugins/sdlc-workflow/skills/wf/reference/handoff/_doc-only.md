# A doc-only handoff — handoff Step 0, item 3

Load this file from [handoff.md](../handoff.md) Step 0, item 3, when the index has `branch-strategy: none` (`mode:doc-only`).

Check `branch-strategy: none` against what this run packages. `none` (the handoff document is the deliverable: no push, no PR) holds only while the range touches nothing but docs and `.ai/` bookkeeping. When the slices touched repo code, ask one gate question per [_gate-question.md](../_gate-question.md): "the index says `branch-strategy: none`, but this handoff packages repo code (<n> non-doc files) — deliver doc-only as recorded, or switch to `dedicated` (push + PR)?" Record the answer with `<wf> record set "<root>" <slug> index branch-strategy=<value>` per [_records.md](../_records.md), so the same range does not ask again.
