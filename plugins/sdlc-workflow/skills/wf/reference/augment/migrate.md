You are running the **migrate augmentation** (`augment/migrate.md`): a safe path for a change to a schema or to stored data. Plan writes the path, implement builds it in order, and verify runs it up and down.

> **Loaded as a sub-procedure (not a standalone key).** Shape flags `migrate` in `augmentations-needed` when the brief or the diff touches a schema, a migration folder or a backfill. `plan` loads this file to write the record, `implement` builds its steps in order, and `verify` runs the check. Run only the mode the calling stage names.

| | Detail |
|---|---|
| Requires | See [## Requires](#requires). |
| Produces | `04d-migrate.md` |
| Updates | `00-index.md`: an entry in `augmentations:` with `type: migrate` |
| Does NOT | Run a migration against a shared or production database. Drop data that the record does not name. |

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| `00-index.md` | artifact | always | |
| `02-shape.md` | artifact | always | Acceptance Criteria; Edge Cases / Failure Modes |
| `04-plan-<slice>.md` | artifact | if-present | |
| `04d-migrate.md` | artifact | if-present | |
| `04d-migrate.md` | writes | | |

# The migrate record

`04d-migrate.md` is one record for the whole workflow. A later slice adds its own changes to it. Its frontmatter:

```yaml
---
schema: sdlc/v1
type: augmentation
augmentation-type: migrate
slug: <slug>
parent-workflow: <slug>
mode: plan | built | verified
engine: "<postgres | mysql | sqlite | mongodb | other: name>"
tool: "<the migration tool: prisma, alembic, flyway, liquibase, rails, knex, django, or none>"
phases: [expand, migrate, contract]   # the phases that this change uses, in order
reversible: true | false
scratch-db: "<how verify gets a scratch database, or none>"
status: ready | complete
created-at: "<iso-8601>"
---
```

The body has these sections:
- `## Changes`: one row for each table or collection: `| Table | Change | Rows (estimate) | Lock | Time (estimate) |`. A table over about a million rows names the lock that the change takes and how long it holds it.
- `## Phases`: the steps of each phase, in order. **Expand** adds what is new, so the old code and the new code both work. **Migrate** moves the data and switches the code. **Contract** removes the old shape, in a later release when the code no longer reads it. A change that adds only a nullable column or a new table may skip the migrate and contract phases; say why.
- `## Backfill`: batched (the batch size and the pause), idempotent (a row done twice ends the same), and resumable (where a stopped run starts again). Write "None" when no data moves.
- `## Dry Run`: the command that runs the migration on a copy or a snapshot, and what to compare.
- `## Down Path`: the down migration of each phase, or why there is none. A lossy step names the backup that brings its data back.
- `## Invariants`: what must hold after each phase, each as a query or a check: the row counts, the not-null columns, the foreign keys, a sum that must not change.

Write the record as the draft `<wf-dir>/.draft/04d-migrate.md`, then run `wf_run { "op": "record put", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record put "<root>" <slug>`) ([_records.md](../_records.md)). To change only `mode:` or `status:`, run `wf_run { "op": "record set", "slug": "<slug>", "name": "04d-migrate.md", "path": "mode=built" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record set "<root>" <slug> 04d-migrate.md mode=built`).

# Plan: write the path

1. Find the engine and the tool: the migration folder (`migrations/`, `prisma/migrations/`, `alembic/versions/`, `db/migrate/`, `src/main/resources/db/`), the tool in the manifest, and the database of the local and CI setup.
2. Write `## Changes`, `## Phases`, `## Backfill`, `## Dry Run`, `## Down Path` and `## Invariants` from the shape and the plan research. Estimate the rows of a large table from the schema and the seed data; mark an estimate you could not check.
3. Fold the phases into the plan steps: each phase is its own step, the expand step comes before any code that needs the new shape, and the contract step names the release it waits for. A contract that waits for a later release is a follow-up in `## Risks / Watchouts`, not a step of this slice.
4. Add the entry to the index: `wf_run { "op": "record set", "slug": "<slug>", "name": "index", "path": "augmentations+={type: migrate, artifact: 04d-migrate.md, status: ready, created-at: <timestamp>}" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record set "<root>" <slug> index "augmentations+={type: migrate, artifact: 04d-migrate.md, status: ready, created-at: <timestamp>}"`). When a `migrate` entry exists, leave it.

# Implement: build the phases in order

Build each phase as its plan step, in the order of `## Phases`. Write the down migration with the up migration. A backfill runs in batches and records where it stopped. Do not add a step that `## Phases` does not name: a new step is a change of the record first. Set `mode: built` when the steps are done.

# Verify: run it up and down

When `scratch-db` names a scratch database (a container, a local engine, an in-memory engine, or a CI service):
1. Load the schema of the base branch and seed it.
2. Run the migration up. Check each row of `## Invariants`.
3. Run the backfill twice, and check that the second run changes nothing.
4. Run the migration down, when `reversible: true`, and check that the schema and the row counts match the base. Then run it up again.

When there is no scratch database, run the dry-run command of `## Dry Run` when it runs offline, and record "not run: no scratch database" for each step that did not run. A failed invariant or a down path that fails is a failure of verify, not a deferral. Set `mode: verified` and `status: complete` when every step passed, and set the entry of the index: `record set index 'augmentations[<n>].status=complete'`.

Review checks the same diff after the fact: the `migrations` focus of [review/api-contracts.md](../review/api-contracts.md) and the migration safety of [review/infra.md](../review/infra.md).
