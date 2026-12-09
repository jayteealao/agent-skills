# The artifact of shape (a procedure of shape.md)

## The record

Write `02-shape.md` with this frontmatter:

```yaml
---
schema: sdlc/v1
type: shape
slug: <slug>
status: complete
stage-number: 2
created-at: "<iso-8601>"
updated-at: "<iso-8601>"
docs-needed: <true|false>
docs-types: [<reference|how-to|tutorial|explanation|readme>]
augmentations-needed: [<instrument|experiment|migrate|benchmark|profile|tune|codemod>]   # [] when none (Step 6b)
charter-scenario: <authored | "none — <reason>">   # Step 5b; compressed modes omit
files-in-scope: [<path>]            # from ## Affected Areas; design reads it
tags: []
refs:
  index: 00-index.md
  intake: 01-intake.md
  next: 03-slice.md
next-command: wf-slice              # wf-design when design is needed
next-invocation: "/wf slice <slug>" # "/wf design <slug>" when design is needed
recommended-routes: [{invocation: "/wf slice <slug>", reason: "<one phrase>", default: true}]   # one entry per Adaptive-routing option
---
```

Body sections, in order:
- `## Problem Statement`, `## Primary Actor / User`, `## Desired Behavior`.
- `## Ambiguity Inventory` (Step 2.1): `- **AMB-1** — <statement> — source: <artifact#section> — state: closed (<round/question>) | parked (<Unknowns entry>)`. Every item ends closed, extension-targeted or parked (Step 2.5).
- `## Charter Scenario` (Step 5b): `1. <step> → <observable checkpoint>`. Slice carries it as a standing acceptance criterion with progressive coverage: the visible-milestone slice through step N, the final slice through all steps. Verify runs it as interactive verification, subject to first-light. Compressed intake modes leave it out.
- `## Acceptance Criteria`: `Given … When … Then …`. Classify each one:

  | Class | Proved by |
  |---|---|
  | `automated` | a unit or integration test |
  | `interactive` | running the app and observing it through a browser, emulator or device. Name the tool (Playwright, Maestro, adb, browser automation), what to look for, and the evidence capture (screenshot, recording, console output). |
  | `manual` | human judgement, or a check of an external system |

  Two rules apply:
  - **Direction rule.** A criterion whose subject is a gate, guard, health check, validation or fallback ("an unhealthy revision is caught", "invalid input is rejected") is two criteria with opposite evidence directions: the happy path passes through, and the guarded failure is caught. Write both. The evidence of the fail-closed half is a failure that is induced or observed and caught (fault injection, a bad fixture, a forced timeout), never a green run. Verify and probe check the direction when they clear it.
  - **Named-mechanism rule.** Each architectural mechanism named in a criterion, its verification method or a test-plan line (a state machine, scheduler, queue, cache, pipeline, orchestrator, a controlling regex) is a named decision in the body: one sentence that states the mechanism, what it replaces, and why. Name it there, and adjudicate it per Step 7a when it touches a RIM or a directive of the person; or drop it from the criterion.
- `## Non-Functional Requirements`. An NFR that could conflict with a charter commitment (`charter:` of `00-index.md`) carries its precedence: `yields-to: C<n>` (the commitment wins), or `outranks: C<n> (PO-ratified)` (the NFR wins, by an answer of the person in this stage, cited by the id of its decision-store entry). An unranked conflict is an open question for the person, never your silent call. Plan quotes this ranking when it cites the NFR as the reason for a mechanism.
- `## Edge Cases / Failure Modes`, `## Affected Areas`, `## Dependencies / Sequencing Notes`.
- `## Out of Scope`: each trim of Round 5, with a one-line reason. A trim is a logged decision of the person, not a silent drop.
- `## Unknowns / Open Questions`: each parked item and each carried RIM, with the stage that receives it (Steps 2.4, 2.5 and 7a).
- `## Intake Fidelity` (Step 7b). The intent-fidelity review dimension reads it, and its dispositions feed the `fidelity:` line of the chat return.

  | Intake directive | Disposition | How | Authority |
  |---|---|---|---|
  | ... | honored / narrowed / dropped | ... | quoted PO answer (scope-covering) / this-stage ratification / — |

- `## Definition of Done`.
- `## Verification Strategy`. Write these parts, in order:
  1. The target verification environment, from the tooling findings of sub-agent 1 and the tooling answer of the person (Step 3): the host OS, an Android device or emulator or an iOS simulator, the browser or driver present or installable (Playwright, Cypress, dev-browser, Chrome MCP), and live or staging credentials.
  2. The Observation Model: for each headline outcome, how a person or a tool observes success, and in what environment ("single-column at 375px → observed by driving a 375px-viewport browser and reading the layout"). When you cannot name an observation, re-scope the outcome or flag it now, so that slice and plan inherit the constraint.
  3. The class of each acceptance criterion and edge case: Automated checks, Interactive verification (platform, tool, what to verify, evidence capture), or Human-in-the-loop checks. Purely backend or library work writes "Automated only — no interactive verification needed. [reason]."

  Two rules apply:
  - **Force-scope rule.** Engineer a constraint; do not document it. When the Observation Model or the environment names a dependency on the critical path of a headline outcome (credentials, a device, an external service, an inbound callback, infrastructure that does not exist yet, such as a TURN relay or a staging deploy), route it into scope with exactly one of these:
    - flag a candidate prerequisite slice or harness for slice to scope;
    - state the proxy observation that the plan holds before deploy, and the named event that clears the residual ("cleared by the first `-rc.N` prerelease CI run");
    - record that the person explicitly accepts the risk, with `decide add --stage shape`.

    "Known limitation — document at handoff" is not allowed while an acceptance criterion depends on that limitation. Plan enforces this for each criterion through its `constraint-resolution:` gate.
  - **An outcome metric needs a pre-deploy proxy.** A live outcome metric ("rich-preview rate ≥ 75% over the live corpus") pairs with a proxy observation before deploy (a fixture-corpus assertion over the top-N recorded failure pages), so that verification holds something before ship. The live metric becomes the event that clears the residual.
- `## Documentation Plan` (Diátaxis): for each doc, its Type (tutorial / how-to / reference / explanation / readme-update), Audience (beginner / competent user / maintainer), Must cover, Must NOT cover, and Target location; or "None required — [reason]".
- `## Augmentation Plan` (required, also when none): per Step 6b.
- `## Adoption Matrix` (only when Step 6e applies): `| Dependency or tool | Decision | Why | Where it is used |`, one row per library, framework, service or tool that the work chooses or rules out. Decision is `USE` (the work wires it into shipped code), `AVOID` (ruled out, with the reason), `KEEP` (already in the stack, unchanged) or `LATER` (deferred to a named follow-up). Each `USE` and `AVOID` row is a decision of the person, recorded with `decide add --stage shape` and cited by its id in Why. "Where it is used" names the module that will import it; slug-wide review checks each `USE` row against a production import ([review/_stage.md](../review/_stage.md), adoption-matrix reconciliation).
- `## Freshness Research`: Source / Why it matters / Takeaway for each entry.
- `## Threat Model` (only when Step 6c applies): the boundaries it crosses in one line, then a STRIDE table, `| Threat | Where | Mitigation | AC |`, with one row for each of Spoofing, Tampering, Repudiation, Information disclosure, Denial of service and Elevation of privilege. A threat that does not apply says why in its Mitigation cell. AC names the acceptance criterion that checks the mitigation, or "none".

## The augmentations

Step 6b of [shape.md](../shape.md) chooses among them:

| Augmentation | When | Artifact | `## Augmentation Plan` holds |
|---|---|---|---|
| `instrument` (observability) | A new flow could fail silently, or its adoption or latency matters: dark-path detection and signal design. | `04b-instrument.md` | the signals and dark paths; plan folds the signal design in, implement wires it |
| `experiment` (rollout scaffolding) | The change is risky enough to want an A/B test, a feature flag, or a canary with metrics and a rollback. | `04c-experiment.md` | the hypothesis, the mechanism (A/B, flag, canary), the metrics and the rollback |
| `migrate` (a safe schema or data change) | The brief or the diff touches a schema, a migration folder or a backfill: expand, migrate, contract, with a dry run, a down path and invariants. | `04d-migrate.md` per `augment/migrate.md` | the tables, the phases, the large tables, and whether the change must be reversible |
| `benchmark` (perf baseline and compare) | A hot path, a data-structure change or a rendering loop, or a service route under concurrent traffic (a `load` target): a baseline before implement, a compare after. The regression tripwires are >10% CPU and >25% memory. | `05c-benchmark.md` | what to measure, and the perf budget; verify compares against the tripwires |
| `profile` (a known hotspot) | A specific known hotspot: flag the area so that plan profiles it once and plans a step on what it finds. | `.ai/profiles/<run-id>/01-profile.md` | the hotspot |
| `tune` (a number to reach) | An acceptance criterion is a measured number that the build must move into a range (a latency, a size, an accuracy): a bounded loop of rounds. | `05d-tune.md` per `augment/tune.md` | the metric, the target range, the harness command and the levers |
| `codemod` (one transform, many sites) | The work repeats one mechanical change across many files (an API rename, a new call signature, an import path, a framework migration step), and a tool can make it. | `04e-codemod.md` per `augment/codemod.md` | the transform, the tool, the scope and the known exceptions |

## The doc types

Step 6a of [shape.md](../shape.md) classifies the documentation of the feature:

| The feature adds | Doc type |
|---|---|
| a new API surface or configuration | reference |
| user-facing behavior | how-to guide |
| a major new capability for new users | tutorial |
| an architectural decision or trade-off | explanation |
| a significant change to what the project can do | README update |
