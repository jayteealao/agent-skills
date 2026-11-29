# Ship: batch ship (scope: branch)

Load this file from [ship.md](../ship.md) when the first positional resolves to `scope: branch` (`mode:batch`).

The run sequence acts on the shared branch and PR, so it runs once per branch, owned by the lead slug, never once per slug. Write the one `09-ship-run-<run-id>.md` under the lead slug, with `ship-scope: branch` and `branch-slugs: [...]`.
- The changelog and the release notes (item 7 and `augmentations:`) cover every roster slug.
- The announce phase (Step 14) covers the branch.
- A rollback resolves through the lead.
- Each follower gets a pointer row in its own `09-ship-runs.md`: `shipped-via: <lead>/09-ship-run-<run-id>.md`. Its `00-index.md` moves to shipped: `ship finish` (Step 6.4) marks every slug of the lead's `branch-slugs` that is on the branch.
