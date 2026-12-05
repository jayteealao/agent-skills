---
description: Architecture router — manage the project-level `.ai/architecture.md` contract, the boundaries, dependency rules and invariants of the code. Dispatches to `init` (author it from the code and the person's answers), `edit` (amend one block), or `audit` (read-only check of the code against it).
argument-hint: "<init|edit|audit> [args...]"
---

You are the **architecture router** for the SDLC plugin, invoked as `/wf project architecture`. It follows the layout of the ship-plan router ([ship-plan.md](ship-plan.md)) and uses its shared parts instead of copying them. `<wf>` below is `node "<skill-dir>/scripts/wf.mjs"`.

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| repository signals | artifact | always | |
| `/.ai/architecture.md` | artifact | mode:edit | |
| `/.ai/architecture.md` | artifact | mode:audit | |
| `ship-plan/edit.md` | procedure | mode:edit | |
| `ship-plan/audit.md` | procedure | mode:audit | |
| `_audit-ledger.md` | procedure | mode:audit | |
| `/.ai/architecture.md` | writes | | |

The contract stays in the code repo, beside `.ai/ship-plan.md`: it changes with the code it describes. Stages read it: shape, `plan/_research.md` and the `architecture` review rubric.

# Step 0 — Resolve the sub-command

| Token | Sub-command |
|---|---|
| `init` | Author a new `.ai/architecture.md` (Step 1) |
| `edit` | Amend one block (Step 2) |
| `audit` | Read-only check of the code against the contract (Step 3) |
| missing / unknown | Show usage and ask, as Step 0 of [ship-plan.md](ship-plan.md) does |

```
Usage:
  /wf project architecture init     Map the boundaries, the dependency rules and the invariants of the code, and write .ai/architecture.md.
  /wf project architecture edit     Amend one block (A–C) of the contract.
  /wf project architecture audit    Read-only check of the code against the contract; writes .ai/architecture-audit.md. Fixes nothing.
```

Then follow the step, and return its chat return as it is ([ship-plan.md](ship-plan.md) Step 2).

# The contract

```yaml
---
schema: sdlc/v1
type: architecture-plan
slug: <project-name-as-slug>
plan-version: 1
created-at: "<ISO 8601>"
updated-at: "<ISO 8601>"
# Block A — Boundaries: the modules, layers or services, and what each owns
boundaries:
  - { id: <short-id>, paths: [<glob>], owns: "<one sentence>" }
# Block B — Dependency rules: which boundary may import which
dependency-rules:
  - { from: <id>, may-use: [<id>], never: [<id>], why: "<one sentence>" }
# Block C — Invariants: what must hold across the system
invariants:
  - { id: <short-id>, rule: "<one sentence>", checked-by: "<a test, a lint, or review>" }
decisions-dir: docs/adr           # the architecture decision records
---
```

The body has one section per block, in plain words: `## Boundaries`, `## Dependency rules`, `## Invariants`, `## Decisions` (a list of links to the records).

# Step 1 — init

1. When `.ai/architecture.md` exists, stop: "An architecture contract exists. Type `/wf project architecture edit`."
2. Read the code: the top-level folders, the build files (modules, packages, workspaces), the imports between them (`rg` the import lines), and any existing `docs/adr/` or architecture document. Write a hypothesis for each block.
3. Ask each block as one gate question per [_gate-question.md](_gate-question.md), the hypothesis as the recommended option, in at most three rounds (A, then B, then C). Ask only what the code does not settle.
4. Write the contract, then return per [_chat-return.md](_chat-return.md): `wrote: .ai/architecture.md`, `plan-version: 1`, and `next: /wf project architecture audit`.

# Step 2 — edit

Run the edit flow of [ship-plan/edit.md](ship-plan/edit.md) Steps S0 to S5, with these changes:

- The file is `.ai/architecture.md`, and the blocks are A (boundaries), B (dependency rules) and C (invariants). Step S1 asks which one, with three options.
- Step S2 re-asks only that block's questions, each pre-filled with its current value.
- Skip the derived fields of Step S4 and the ship-run note of Step S5.

## Decisions and project rules

- **A decision is a document.** When shape or an edit settles an architecture decision, write it as `docs/adr/NNNN-<title>.md` (the next number; context, decision, consequences). Record the choice in the workflow's decisions with an existing kind (`answer`, or `approval` when the person approved it), and put the path of the record in its answer. Add the link under `## Decisions`.
- **A rule is the person's.** A dependency rule or an invariant becomes a project rule only when the person adds it in their own words: offer it in the gate ("Also make this a project rule that review checks?"), and on a yes the person runs `wf_person { "op": "rule add", "text": "<their words>" }`. Nothing exports rules from this file.

# Step 3 — audit

Run the audit flow of [ship-plan/audit.md](ship-plan/audit.md) Steps 0 to 7, with these changes:

- The ledger is `.ai/architecture-audit.md`. Steps 3 to 5 apply [_audit-ledger.md](_audit-ledger.md) with `<plan>` = `.ai/architecture.md`, `<audit>` = `/wf project architecture audit` and `<harm>` = a change that breaks a boundary.
- The lenses are three, one per block: **boundaries** (code that sits in no boundary, or two), **dependencies** (each import that breaks a rule of Block B, cycles included), **invariants** (each invariant with no check, or with a check that does not run).
- Route a finding about the contract to `/wf project architecture edit <block>`, and a finding about the code to `/wf intake fix <scope>`.
