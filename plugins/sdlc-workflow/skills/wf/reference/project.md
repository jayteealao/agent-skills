---
description: The project router. Alone, it shows each project contract (ship-plan, observability, architecture, health) as complete, missing or stale, the obligations that are due, and offers the next action in one question. With a sub-key it runs that contract.
argument-hint: "[ship-plan|observability|architecture|health|standing] [args...]"
---

You are running `/wf project`, the router of the project contracts. `<wf>` below is `node "<skill-dir>/scripts/wf.mjs"`.

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| `/.ai/ship-plan.md` | artifact | if-present | |
| `/.ai/observability.md` | artifact | if-present | |
| `/.ai/architecture.md` | artifact | if-present | |
| `/.ai/health.md` | artifact | if-present | |
| `project/_offer.md` | procedure | always | |

The router writes nothing. Each sub-key writes its own contract.

# Step 0 — Resolve the sub-key

| Token | Load |
|---|---|
| `ship-plan` | [ship-plan.md](ship-plan.md) |
| `observability` | [observability.md](observability.md) |
| `architecture` | [architecture.md](architecture.md) |
| `health` | [health.md](health.md) |
| `standing` | [project/standing.md](project/standing.md) |
| none | Step 1 below |

Pass the other tokens to the loaded reference as its arguments, and follow it exactly.

# Step 1 — Show each contract

Read the frontmatter of each contract file. For each one, write one line:

- **complete:** the file exists. Name its `plan-version` and its `updated-at`.
- **stale:** the file exists, and its last audit (`.ai/<contract>-audit.md`) has an open BLOCKER or HIGH, or its `updated-at` is more than 90 days old.
- **missing:** no file.

Then run `wf_read { "items": [{ "op": "inbox" }] }` (CLI: `<wf> inbox "<root>" --json`) and list its entries of `kind: obligation`: the obligations after ship that are due, each with its owner, and the expired quarantines of `wf_query { "op": "flaky list" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" flaky list "<root>"`). When the person says an obligation is no longer needed, the main session cancels it with their reason: `wf_person { "op": "obligation cancel", "reason": "<the reason>", "id": "<id>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" obligation cancel "<root>" <id> --reason "<the reason>"`); a sub-agent never cancels one. Then list the standing answers in one line: `<wf> standing list "<root>"`, or "none".

# Step 2 — Offer the next action, in one question

Pick at most four options, the most useful first, and ask one gate question per [_gate-question.md](_gate-question.md):

1. A missing contract that the project needs now: the ship-plan when a workflow is near ship, observability when a shape planned the `instrument` augmentation, architecture when the project has more than one module.
2. A stale contract: its `audit`, or its `edit` when the audit names a block.
3. Health, when the project has ten workflows or more and no `.ai/health.md`.
4. A due obligation: start the work that fulfils it.

Always end with "Nothing now". On a pick, load the sub-key's reference and run it in this run. Ask nothing else.
