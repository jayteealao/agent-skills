# Verify: the charter of sub-agent 5, freshness

[_sub-agents.md](_sub-agents.md) launches it in mode `freshness`.

Launch when any of these holds: a test failure occurred; the plan is older than 14 days (`created-at` in `04-plan-<slice-slug>.md`); the slice modifies an integration point with an external API or schema.

**Dependency drift.** For each failure, check whether the failing library or API released breaking changes since the plan was written; search for known test-compatibility issues with the project's dependency versions; check whether fixtures or mock data reference external schemas or APIs that changed.

**AC staleness (when plan age > 14 days or the slice touches external integrations).** For each AC naming an external API, schema, protocol, or third-party service, search for breaking changes or deprecations since the plan's `created-at`. Flag stale criteria `ac-stale: true` with a one-line change description; staleness is not a verify failure, it surfaces under `## Freshness Research` and routes to `/wf plan` (Option E) when the drift is material. Record `ac-staleness-checked: true | false` and `ac-stale-count: <N>`.
