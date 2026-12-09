# Proofs of changed defaults

Each default of `.ai/sdlc-config.json` that a release changes has a row here. The row names the setting, the behaviour before and after, and the scenario or test that proves the new default. A default changes in a release only when its proof passes; until then the row says `pending` and the old behaviour stays the default.

`npm run lint:drift` checks that every setting in its list of changed defaults has a row in this table, and that each row names its proof.

The scenarios are under `tests/evals/scenarios/` and run with `npm run scenarios -- --host claude|codex`.

| Setting | Before | After | Proof | Status |
|---|---|---|---|---|
| `route.confirm` | every routed phrase that is not new work is confirmed | `"build-only"`: read-only views and a strong analysis match run with one line that names the command; modes that build, drivers and outward acts are still confirmed | the router eval (at least 95% exact, no build or outward route for a read or analysis phrase) and scenario `intake-to-ship` | pending |
| `drive.detachDefault` (Codex) | a Codex driver runs attached to the session | a Codex driver runs detached by default (`lib/drive-detach.mjs`) | scenario `yolo-two-slices` on Codex | pending |
| `contracts.offer` | a stage names the contract command for the person to type | a stage offers to start or edit the contract inside its own gate | scenario `intake-to-ship` (ship offers the ship-plan) and the unit tests of the offers | pending |
| `intake.smallPath` | only the person chooses the small path, through the path question; it makes one change and one commit | `"auto"`: a well-defined job of up to two slices takes the small path with no path question, says so in one line, and builds each slice as one commit; larger or open jobs, driver runs and work packets keep the full path; the commits go on `small/<slug>` when the checked-out branch is the base and the standing answer `intake-dedicated` prefers dedicated branches; `"ask"` keeps the question | the unit tests of `tests/unit/small-path.test.mjs` (the guard, the branch, two slices in order, the resume and the escalation) and the small-path phrases of the router corpus | unit tests pass; router eval pending |
