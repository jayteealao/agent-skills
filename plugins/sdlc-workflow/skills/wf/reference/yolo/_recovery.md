# Driver liveness and control files (yolo.md)

## Driver liveness

Each dispatched agent appends one JSONL line to the journal before it starts and one before it returns, through the `line` command of the driver. A stop adds `reason`, `hardStopReason` or `routeBack`:

```json
{"at":"2026-07-26T14:31:07Z","run":"20260726T142950Z-<slug>","seq":4,"event":"agent-start","agent":"verify:auth","phase":"Drive","stage":"verify","slice":"auth"}
{"at":"2026-07-26T14:58:22Z","run":"20260726T142950Z-<slug>","seq":4,"event":"agent-end","agent":"verify:auth","status":"complete","errors":0}
```

- The journal is a diagnostic, not a gate. A failed append never changes what a stage does. The last agent, `run-end`, writes the `run-end` line.
- Judge liveness by the staleness rule of [_liveness.md](../_liveness.md) at every read, `/wf status <slug>` included. Do not infer liveness from a file, a task id, or a "running independently" chip.
- The last writes of a driver presumed dead are suspect. Re-read each control file just before you change it: read a record with `wf_read { "slug": "<slug>", "items": [{ "op": "record get", "name": "<name>" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record get "<root>" <slug> <name>`). Where an artifact contradicts `00-index.md`, trust the artifact, and correct the index with `wf_run { "op": "record set", "slug": "<slug>", "name": "index", "path": ["key=value","..."] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record set "<root>" <slug> index key=value ...`). Report what the journal shows the run completed and what it abandoned.

## Control files while a driver is live

While a driver runs for a slug, or is presumed dead and not yet reconciled, the driver owns the `00-index.md` of that slug. The scripts write `.ai/workflows/INDEX.md`, and no writer edits it. Each writer, in the foreground or delegated:

1. Changes an index field with `record set`, per [_control-file-ownership.md](../_control-file-ownership.md). The command merges the change in one step.
2. Treats a refused write as "the other writer moved": re-read, derive the change again, and retry once. Do not force a stale value through.
3. Does not start a second driver (another `yolo`) for the same slug while one is live.

The driver keeps these records at drive time:

- **Slice complete.** When a slice clears every gate, the driver writes `status: complete` on the roster entry and the `progress` block of the index.
- **Progress record.** Each stage agent runs `wf_run { "op": "progress set" }` (CLI: `wf.mjs progress set`) when it starts. The `run-end` agent writes `done`, `stopped` or `waiting`, with the reason and the resume command. `/wf status <slug>` reads that record.
- **Plan check.** Before an implement, a read-only agent refreshes a plan that code built earlier in the run contradicts.
