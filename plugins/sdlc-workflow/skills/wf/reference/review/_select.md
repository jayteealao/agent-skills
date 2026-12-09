# Review stage — rubric selection rules (Step 2 of `_stage.md`)

Load this file from `_stage.md` Step 2, in mode `select`. A driver's rubric-selection agent also loads it. It maps change signals to review rubrics. `_stage.md` keeps the core set, the selection constraints, and the dispatch.

Each rubric maps to `review/<name>.md` — **except** the two design dimensions `design-audit` and `design-critique`, which map to `design/audit.md` and `design/critique.md` respectively (see the "design work" selection rule below). A rubric sections its checks by alias (`### <alias>`); a trigger below names the rubric and the alias it focuses. Dispatch **one reviewer per rubric**: a core rubric reads every section; a rubric that only a trigger selected receives `focus:` with every triggered alias, and reads those sections plus [_severity.md](_severity.md).

### Always include for any backend source change
(`.ts`, `.js`, `.mjs`, `.py`, `.go`, `.java`, `.cs`, `.rb`, `.php`, `.rs`, `.kt`, `.swift`, `.scala`, `.ex`, `.exs`)
- `correctness` (focus testing, reliability) — new code needs test-coverage assessment regardless of whether test files appear in the diff, and error handling, retries, and graceful degradation need review
- `architecture` (focus maintainability) — new or changed functions need readability and coupling review

### Always include for any frontend source change
(`.tsx`, `.jsx`, `.vue`, `.svelte`, `.html`, `.css`, `.scss`)
- `accessibility` — every section (keyboard, ARIA, and SPA-specific focus and live regions)
- `performance` (focus frontend-performance)
- `interface-craft` (focus interface-craft) — static visual-detail craft (concentric radius, optical alignment, shadows-vs-borders, image outlines, tabular-nums, text-wrap, hit areas)
- `docs` (focus ux-copy)

### Include when the change involves design work — `review` is the design consumer that *judges it*
(any `design-*` entry in `00-index.md` `augmentations:`, a `02c-craft.md` visual contract present, design needed per `design/_lane.md`, substantive UI changes when `stack.ui ≠ ∅`, or an `update-deps` run that upgrades a major version of a UI framework, component, or styling package). Both dimensions judge drift from `DESIGN.md` and from the goals in `.ai/design/direction.md`.
- `design-audit` — theming / responsive / anti-pattern judgment + 0–4 scoring. **Consumes the a11y / perf / web-vitals already measured in `06-verify-*.md` rather than re-running axe-core** (if no verify ran, it measures itself). Checks the `02c-craft.md` anti-goals were honored. When `02c-craft.md` names `screens:`, compares the screen and capture pairs in `06-verify-*.md` `## Design Comparison` (`design/_surface.md`). As a review scout it writes no file; run alone (`/wf design audit`), it writes `07-design-audit.md`. Maps to `skills/wf/reference/design/audit.md`. Its checklist is the Verify and Refuse lists of `skills/wf/reference/design/_craft-floor.md`, used when `stack.ui ≠ ∅` even if no `02b`/`02c` exists, so audit judges against the same canon design authored to.
- `design-critique` — prescriptive critique forked by the design mode of each surface (Persuade and Experience = distinctiveness, Operate and Read = earned familiarity); checks the result against `design/_craft-floor.md` → Refuse; preserves the stance rules + font reflex-reject. Judges the same board and capture pairs, and does not reopen a board the person confirmed. As a review scout it writes no file; run alone (`/wf design critique`), it writes `07-design-critique.md`. Maps to `skills/wf/reference/design/critique.md`.

These run as ordinary dimensions inside the parallel fan-out — reachable ad-hoc via `/wf design audit|critique`. a11y/perf are measured once (in `verify`) and *interpreted* here; never re-measured.

### Always include when a project rule has a check
(`wf_query { "op": "rule list" }` (CLI: `wf.mjs rule list <root> --json`) shows at least one live rule with a `check`)
- `project-rules` — every section, in every scope and workflow type, whatever the diff touches. It applies each check to the diff; each break is a HIGH finding with `rule: <key>`. With no rule that has a check, leave it out.

### Include based on what the feature does (reason from shape + slice, not just diff patterns)

**The feature adds or changes animation, transition, or gesture motion** (`transition`, `animation`, `@keyframes`, `cubic-bezier`, `transform`, Motion/Framer Motion, `useSpring`, `whileTap`, `AnimatePresence`, drag/swipe handlers):
- `interface-craft` (focus motion) — easing, timing, interruptibility, origin/physicality, GPU performance, and whether the motion should exist at all

**The feature adds or modifies async, concurrent, or parallel behaviour** (async/await, goroutines, threads, Promise chains, event loops, message queues, workers, `@Async`, `CompletableFuture`, `select`, `sync.`, `atomic`, streaming, SSE, WebSocket):
- `correctness` (focus backend-concurrency)

**The feature is a refactor, restructure, rename, or extraction** (large deletion-to-addition ratio, shape/slice describes "refactor"/"restructure"/"rename"/"extract"/"move"):
- `architecture` (focus refactor-safety)

**The feature introduces new modules, services, packages, or architectural layers** (new directories, new top-level modules, new service files, changed import graphs, new `index.*` files, new `*Service`/`*Repository`/`*Controller` classes):
- `architecture` (focus architecture; add overengineering if the shape describes generic/reusable abstractions or the diff introduces new base classes, generic utilities, or factory patterns)

**The feature touches data reads or writes, queries, or caching**:
- `performance` (focus performance) — any DB query, ORM call, loop over a collection, sort/filter/aggregate, cache interaction, or algorithm over variable-size data
- `correctness` (focus data-integrity) — any DB write, ORM mutation, transaction, schema change, or data validation

**The feature involves DB migrations** (`migrations/`, `db/migrate/`, `alembic/versions/`, `flyway/`, `*_migration.*`):
- `api-contracts` (focus migrations)
- `correctness` (focus data-integrity, if not already focused)

**The feature changes a data pipeline or a warehouse model** (`models/*.sql`, `dbt_project.yml`, `dags/`, `assets/`, `great_expectations/`, `soda/`, or Dagster and Airflow code):
- `correctness` (focus data-pipelines)
- `correctness` (focus data-integrity, if not already focused)

**The feature handles user data, authentication, or anything privacy-sensitive** (user profiles, auth flows, personal data fields, payment processing, GDPR/CCPA scope, session management, logging in auth/payment paths):
- `security` (focus privacy)

**The feature adds or changes API surface** (route definitions, OpenAPI/Swagger, REST handlers, GraphQL schemas, gRPC proto, SDK entry points, versioned paths `/v1/`, webhook handlers):
- `api-contracts` (focus api-contracts)

**The feature could affect throughput, queuing, or multi-tenancy at scale** (queue consumers, background jobs, batch operations, fan-out patterns, multi-tenant data isolation, horizontal scaling assumptions):
- `performance` (focus scalability)

**The feature adds or changes dependencies** (`package.json`, `requirements.txt`, `go.mod`, `Cargo.toml`, lockfiles, new external imports):
- `security` (focus supply-chain)

**The feature touches infrastructure** (Dockerfile, `docker-compose.*`, Terraform `*.tf`, Pulumi, Helm, CloudFormation, K8s YAML, Ansible):
- `infra` (focus infra)
- `security` (focus infra-security)

**The feature modifies CI/CD pipelines** (`.github/workflows/*.yml`, `.gitlab-ci.yml`, Jenkinsfile, Makefile deploy targets):
- `infra` (focus ci)

**The feature involves a release, version bump, or changelog** (CHANGELOG.md, version fields, git tags, release configs):
- `infra` (focus release)

**The feature adds or changes logging behaviour** (log statements, logger config, structured logging setup):
- `observability` (focus logging)

**The feature adds or changes observability** (metrics, OpenTelemetry, Prometheus, alerting rules, health checks):
- `observability` (focus observability)

**The feature makes cloud/API calls that cost money** (cloud SDK calls, paid API integrations, storage operations, AI/ML inference):
- `performance` (focus cost)

**The feature touches documentation** (`*.md`, `*.mdx`, `*.rst`, `docs/`, docstrings):
- `docs` (focus docs)

**Style inconsistencies are visible in the diff** (mixed naming conventions, inconsistent patterns within the same file or module):
- `architecture` (focus style-consistency)

**The feature changes developer-facing tooling** (scripts, Makefile, README, CONTRIBUTING, dev environment config):
- `infra` (focus dx)

### Raise the effort (named rules)

A rule below that the change meets raises the effort of the review over the tiers of `_stage.md` Step 3: `correctness`, `architecture` and `security` run at **high**, every other selected rubric at **medium**, and each selected rubric reads every section (no `focus:`). Name each rule met in the selection output and in `## Review Scope` of the review record as `effort: raised by <rule>`. The person overrides it in words ("review this light"): the main session records the override with their words (`wf_person { "op": "decide add", "key": "review-effort", "by": "person", "answer": "<their words>" }`, per [_decisions.md](../_decisions.md)); then use the tiers of `_stage.md`. Under `/wf yolo` the driver fixes the model and effort of every scout and refuter, so these rules do not change them there.

| Rule | The change |
|---|---|
| `auth` | touches authentication, sessions, tokens, permissions or access checks |
| `money` | computes, stores or moves money, prices, quotas or billing |
| `data-loss` | deletes or rewrites stored data, a migration, or a backfill |
| `public-contract` | changes a public API, a wire format, a CLI flag or a schema that others consume |
| `irreversible` | an intent-bearing decision of [_decision-classes.md](../_decision-classes.md) made in this slice, or an action that cannot be taken back once shipped |
| `concurrency` | adds or changes locking, shared state across threads or processes, or retries with side effects |

### Output the Selection (before dispatching)

Print to chat:
```
## Review Scope
- Slug: {slug}
- Slice: {slice}
- Files changed: {N} files, +{added} -{removed} lines
- File types: {list}
- Change signals detected: {list}

## Commands Selected ({N})
1. `{rubric}` (focus: {aliases, or "all sections"}) — {reason}
2. `{rubric}` (focus: {aliases, or "all sections"}) — {reason}
...
```
