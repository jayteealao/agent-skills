---
description: Health router — manage the project-level `.ai/health.md` contract, the sweeps that keep a project healthy between workflows. Dispatches to `init` (choose the sweeps and their schedule), `edit` (amend one sweep), `run [sweep]` (run the sweeps now; the entry a scheduler calls), or `audit` (the existing contract audits, by sweep).
argument-hint: "<init|edit|run|audit> [sweep]"
---

You are the **health router** for the SDLC plugin, invoked as `/wf project health`. It follows the layout of the ship-plan router ([ship-plan.md](ship-plan.md)) and uses its shared parts instead of copying them. `<wf>` below is `node "<skill-dir>/scripts/wf.mjs"`.

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| repository signals | artifact | always | |
| `/.ai/health.md` | artifact | mode:edit | |
| `/.ai/health.md` | artifact | mode:run | |
| `ship-plan/edit.md` | procedure | mode:edit | |
| `ship-plan/audit.md` | procedure | mode:run | |
| `_audit-ledger.md` | procedure | mode:run | |
| `/.ai/health.md` | writes | | |

The contract that people read stays in the code repo. What wf writes for it (the trend ledger, the flaky-test list, the obligations) lives in the `_project/` folder of the workflows records, so it reaches every computer of a linked project.

# Step 0 — Resolve the sub-command

| Token | Sub-command |
|---|---|
| `init` | Choose the sweeps and the schedule (Step 1) |
| `edit` | Amend one sweep (Step 2) |
| `run [sweep]` | Run every due sweep, or the one named (Step 3) |
| `audit` | The same as `run`, with every sweep due |
| missing / unknown | Show usage and ask, as Step 0 of [ship-plan.md](ship-plan.md) does |

```
Usage:
  /wf project health init           Choose the sweeps of the project and how often each runs; writes .ai/health.md.
  /wf project health edit           Amend one sweep: on or off, its interval, its owner.
  /wf project health run [sweep]    Run the due sweeps now, or the one named. Sweeps only propose.
```

Then follow the step, and return its chat return as it is ([ship-plan.md](ship-plan.md) Step 2).

# The contract

```yaml
---
schema: sdlc/v1
type: health-plan
slug: <project-name-as-slug>
plan-version: 1
created-at: "<ISO 8601>"
updated-at: "<ISO 8601>"
sweeps:                       # each: on or off, how often, who owns its proposals
  dependencies:  { on: true, every: 7d, owner: "<name>" }   # outdated and vulnerable dependencies
  debt:          { on: true, every: 14d }                   # sdlc-debt markers past their ceiling
  docs-drift:    { on: true, every: 14d }                   # docs that the code made wrong
  flaky-tests:   { on: true, every: 7d }                    # from the suite receipts
  infra-drift:   { on: false, every: 30d }                  # infra that differs from its code
  expired-flags: { on: false, every: 30d }                  # flags past their removal date
  re-probe:      { on: false, every: 30d }                  # re-probes of shipped acceptance criteria
  contracts:     { on: true, every: 30d }                   # the audits of the ship-plan, observability and architecture contracts
schedule: none                # none, or the host scheduler entry that runs `/wf project health run`
quarantine-days: 14           # the longest quarantine of a flaky test
---
```

# Step 1 — init

1. When `.ai/health.md` exists, stop: "A health contract exists. Type `/wf project health edit`."
2. Read what the project has: a lockfile, `sdlc-debt` markers, `docs/`, infra code, a flag system, shipped workflows with probes. Turn on the sweeps whose subject exists.
3. Ask one gate question per [_gate-question.md](_gate-question.md) with the sweeps as a multi-select, the ones that apply pre-selected. Ask one more for the schedule: "Run the sweeps on a schedule?", with "Weekly, through the host's scheduler", "Only when I type `/wf project health run`" (recommended). wf has no scheduler of its own: on the first, give the person the scheduler entry for their host, which runs `/wf project health run`.
4. Write the contract, then return per [_chat-return.md](_chat-return.md): `wrote: .ai/health.md`, the sweeps that are on, and `next: /wf project health run`.

# Step 2 — edit

Run the edit flow of [ship-plan/edit.md](ship-plan/edit.md) Steps S0 to S5, with these changes: the file is `.ai/health.md`; Step S1 asks which sweep, or the schedule; skip the derived fields of Step S4 and the ship-run note of Step S5.

# Step 3 — run [sweep]

A sweep only proposes. It changes no code, opens no workflow, and asks at most one question at the end.

1. **Which sweeps.** The named sweep, or each sweep that is on and whose `every` has passed since its last run in the trend ledger (`_project/health-ledger.jsonl`). `audit` takes every sweep that is on.
2. **Run each sweep.**
   - `contracts`: run the existing `audit` of each contract that exists: [ship-plan/audit.md](ship-plan/audit.md), [observability/audit.md](observability/audit.md), and the audit of [architecture.md](architecture.md). Their ledgers and routes stay theirs.
   - `flaky-tests`: the list comes from the suite receipts that wf already keeps, never from the raw logs: a test that failed and passed at the same commit is flaky. List each with its fails and passes, and the quarantines that expired.
   - every other sweep: read its subject, and write each finding with a target and a failure scenario, as the lenses of [ship-plan/audit.md](ship-plan/audit.md) do (refute before you report).
3. **Mute what is not wanted.** A sweep whose proposals the person accepted less than half the time over its last ten runs is shown every other run. A high-severity finding is always shown.
4. **Record the run.** The findings of every sweep but `contracts` merge into `.ai/health-audit.md` per Steps 3 to 5 of [_audit-ledger.md](_audit-ledger.md), with `<plan>` = `.ai/health.md`, `<audit>` = `/wf project health run` and `<harm>` = a project that decays between workflows. Then one trend-ledger line per sweep: the proposals, the ones accepted, the high ones.
5. **Propose.** One gate question per [_gate-question.md](_gate-question.md), with the most useful proposals as options (at most three) and "None now". On a pick, start the work it names (`/wf intake fix <scope>`, or the contract's `edit`).

## Quarantine of a flaky test

A quarantine is a skip of one flaky test, with an expiry. It is approved only inside the CI-red question that ship and implement already ask, as one more option: "Quarantine `<test>` for <quarantine-days> days". The answer's decision key is recorded with it. At the expiry the test goes back into verification: it is never silently out. An expired quarantine is listed by the `flaky-tests` sweep and in `/wf project`.

## Obligations after ship

An obligation that no finding, deferral or experiment follow-up holds (a check of a rollout in a week, a cleanup after a readout) lives in `_project/obligations.yaml`, keyed by its source and kind, so a second ship or retro adds nothing. It is `pending`, `linked` (a workflow works on it), `satisfied` (the ship of that workflow, with the commit as evidence) or `cancelled` (only by the person, with the reason). It has a due date, or an event it waits for. A due one shows in `/wf status` and in `/wf project`.
