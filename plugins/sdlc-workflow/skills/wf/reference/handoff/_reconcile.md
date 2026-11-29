# Reconcile a stale roster — handoff Step 0, item 4

Load this file from [handoff.md](../handoff.md) Step 0, item 4, when `03-slice.md` has a `defined` slice (`mode:reconcile`).

Reconcile a stale roster before you conclude that a slug has no implemented slice: a `defined` slice may have been built, and the fault is then a stage's bookkeeping, not the person's. Check each `defined` entry with `record get`:
- `05-implement-<slice>.md` exists and `06-verify-<slice>.md` has `result: pass`: set the entry to `complete`.
- `05-implement-<slice>.md` exists and verify does not pass yet: set the entry to `in-progress`.

To change an entry, get `03-slice.md`, change it, write the draft and put it. Include the slice in scope, and warn, naming the stage that should have set the status: "slice `<x>`'s roster status was `defined` despite a passing verify — reconciled here; `/wf verify` should have promoted it". Do not skip the slug silently, and do not fix it silently.
