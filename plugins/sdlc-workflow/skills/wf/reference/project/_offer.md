# Offer a project contract inside the stage's own gate

A stage loads this file where it needs a project contract that is missing or out of date. The contracts are the ship-plan (`.ai/ship-plan.md`), observability (`.ai/observability.md`), architecture (`.ai/architecture.md`) and health (`.ai/health.md`).

## When it applies

- Only when `contracts.offer` of `.ai/sdlc-config.json` is `true`. It is `false` by default: then the stage names the command for the person to type, as it does today, and asks nothing more.
- Only inside a gate that the stage asks anyway. Add one option to that gate. Never ask a question of its own for an offer: an offer adds no question.
- Never in a headless run. A driver takes the gate's default, and the default is never the offer.

## The option

Add one option to the stage's gate, after its recommended option:

| Need | Option label | On a yes |
|---|---|---|
| No ship-plan, at ship | "Write the ship plan now" | Run `/wf project ship-plan init` in this run, then go back to the gate. |
| No observability contract, at instrument | "Set up observability now" | Run `/wf project observability init`, then go on with the instrument plan against it. |
| No architecture contract, at shape | "Record the architecture now" | Run `/wf project architecture init`, then go on with shape. |
| A contract that this stage made wrong (a ship that changed the deploy, an incident retro, an architecture decision) | "Update the <contract> now" | Run the contract's `edit` for the one block that changed. |

The option's description says what the contract is for, in one sentence, and that the stage goes on after it. On a no, go on as the stage does today. Do not offer the same contract again in the same run.

## Health

Health is offered, never drafted by a stage. `/wf status` shows one hint line when `contracts.offer` is `true`, the project has ten workflows or more and no `.ai/health.md`: "This project has <N> workflows: `/wf project health init` sets up the sweeps." `status` stays read-only. Bare `/wf project` offers it in its one question.

## Words

Plain words reach `edit`: "make staging deploy on every merge" routes to `/wf project ship-plan edit`; "we now page on checkout errors" routes to `/wf project observability edit`; "the web layer may not import the database" routes to `/wf project architecture edit`.
