# Plan: the verification strategy

Load this file from [plan.md](../plan.md) → Verification Strategy when the slice has a user-observable acceptance criterion (`mode:user-observable`).

Write one row per user-observable acceptance criterion, so that verify runs a plan instead of improvising past a wall. Take the acceptance criteria and their `verify:` stubs from `03-slice-<slice-slug>.md`. With no user-observable criterion, write "No user-observable AC — automated only."

| AC | Tool / method + ladder rung | Environment need — satisfiable in target env? | What must be built to make it verifiable | Fallback chain |
|----|------------------------------|-----------------------------------------------|------------------------------------------|----------------|
| `<id / text>` | `<tool>` (`<rung>`) | `<device/browser/creds/OS>` — `<yes / needs install / needs creds>` | `<fixture / data-testid / emulator config / test hook>` | `<next rung>` → … → pre-registered deferral |

- The rung is a rung of the constraint-resolution ladder ([runtime-adapters/_ladder.md](../runtime-adapters/_ladder.md)), with the concrete tool. Static reasoning, a mock or a unit test alone never satisfies a user-observable criterion.
- The target environment is `stack:` of `00-index.md` and the Observation Model of shape.
- Each seam that makes the criterion observable (a seeded fixture, a deterministic clock, a `data-testid`, an emulator config, an exported test hook) is also a task of `## Step-by-Step Plan`.
- The fallback chain ends in an explicit deferral registered in advance.

**Force-scope rule.** A named wall is an engineered wall. Before the plan completes, each environment dependency on the critical path of a user-observable criterion (credentials, a device, an external service, an inbound callback, a deploy target, missing infrastructure) resolves to exactly one `constraint-resolution:` line, in a list per criterion under the table:

| Line | Means |
|---|---|
| `constraint-resolution: prerequisite-slice: <slug>` | A prerequisite slice or harness is scoped into the slug (TURN provisioning, an emulator debug build variant, a seeded-fixture harness). The harness is implementation work: add its tasks to `## Step-by-Step Plan`, or route back to slice. |
| `constraint-resolution: proxy+deferral: <named clearing event>` | A lower-rung proxy criterion that verify can evidence now, plus a deferral written in advance whose clearing event becomes its `cleared-by` target. The clearing event is an act someone can perform, not a state someone must wait for: write the actor and the act ("after slice `X` lands the configurable-port change, type `/wf probe <slug>` against any free port"). |
| `constraint-resolution: po-accepted: <reason>` | The person explicitly accepts the risk. Record it here, and with `decide add --stage plan`. |

- Each line carries `wall-ownership: code-owned | environment-negotiable | external`.
- A `code-owned` wall cannot take `proxy+deferral`. When the source of the repo pins the constraint, dissolve the wall with `prerequisite-slice`, or refuse it on the record with `po-accepted`; never park it behind a clearing event.
- "Known limitation — document at handoff" is not allowed wording while a criterion depends on the limitation.
- This is a hard gate: while a named dependency has none of the three lines, the plan is not complete. Before you write the artifact, ask a gate question per [_gate-question.md](../_gate-question.md): scope the harness, write the proxy and deferral, or accept the risk. Verify's Step 0 refuses an unresolved wall (`blocked-runtime-evidence-missing`, with no deferral hatch).

Four more rules:
- **An outcome metric needs a pre-deploy proxy:** a fixture-corpus assertion that verify can hold now, with the live metric as the clearing event of the deferral.
- **A mandated mitigation is never proved by code alone.** A fallback, escape hatch or kill switch that the shape mandates traces to a criterion that exercises the wired path (fault injection, a forced fallback, a flag flip). Add the seam (an injection hook, a forced-error fixture, a flag toggle) as a plan task.
- **Tooling resolution.** When a `verify:` stub of the slice names a tool that is not in `stack:`, the person decides here: add it to the stack (`/wf intake <slug> shape`, which records it in `stack:`), or authorize an install at verify time, recorded as an approved install plus a verification-seam task. When the person declines both, re-scope the criterion or register a deferral in advance; never a `pass` by static reasoning.
- When no verification path exists for a user-observable criterion, route back to slice or shape before any code is written.

## The interactive drive

The `### Interactive verification (human-in-the-loop)` part of `## Test / Verification Plan`:

- For each user-observable criterion, the exact drive: what to verify; the platform and tool, from `stack.platforms` and the person's selection at shape (name it exactly, for example "Android — Maestro flow `flows/auth.maestro.yaml` + `lazylogcat`"); the companion skills from `stack.available-skills`; the steps (the exact commands to run the app, navigate and observe; bootstrap commands match the runtime adapter); the evidence capture, per the layout of the matched adapter in its `runtime-adapters/<key>.md` file; and the pass criteria.
- Bring in no driver, screenshot tool or skill outside `stack:`: a missing capability is resolved in `## Verification Strategy`, never on the fly. A criterion that needs tooling outside `stack:` gets a `## Blockers` entry and routes back to shape. With no interactive verification, write "Automated only — [reason]".
