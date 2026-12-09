# The research sub-agents of shape (a procedure of shape.md)

Step 1 of [shape.md](../shape.md) launches these children. Each reads its own section.

**Effort tier for every research sub-agent:** **medium** (per [_subagents.md](../_subagents.md)). Required on every dispatch.

## Sub-agent 1 — the codebase

Charter (a goal, not a script): map the codebase surface this work touches: the modules and entry points; the conventions of the area (naming, error handling, dependency wiring, configuration, logging); the integration surfaces in and out (callers, callees, events, middleware); the main data flow with its models and serialization boundaries; and the test structure, with the coverage gaps that matter here. Every finding cites file:line.

Start from the map of intake. When `01-intake.md` carries `## Affected Areas (preliminary)`, open the prompt of the sub-agent with that section unchanged and this instruction: *"Start from this preliminary map; verify and deepen it — do not re-derive what it already establishes."*

Interactive and visual verification tooling. The sub-agent reports adapters, drivers and candidates, each with why it fits. It picks no tool and asks nothing: you ask the tooling question in Step 3. Work from the `stack:` block of `00-index.md` and [runtime-adapters.md](../runtime-adapters.md):
1. Read `stack:` again from the index (`<wf> record get "<root>" <slug> index`). Apply the shape column of the table in [runtime-adapters.md](../runtime-adapters.md) → Stack gate.
2. Match `stack.platforms` to the runtime adapters; the adapter registry is the source of truth. Report each matched adapter and its drivers, installed ones first, ones to install last. For example, `[web]` gives in-repo Playwright or Cypress, then Chrome MCP when the session has it, then `dev-browser`. Check `stack.available-skills` for companion skills.
3. List each entry of `stack.available-skills` and `stack.available-mcp` that fits this task as a candidate, not a selection, with one line on why it fits.
4. Note what is already wired in: dev servers, emulator AVDs, simulator configs, screenshot and regression tools, and manual smoke scripts under `docs/`, `scripts/`, `testing/` and `QA/`.

## Sub-agent 2 — external dependencies

Charter: report the external picture: the current and latest version of each touched dependency, with deprecations and breaking changes; what the official docs recommend, against what the codebase does; security advisories and CVEs; known bugs, gotchas, anti-patterns and performance traps for this kind of feature; and any RFC, platform guideline or accessibility standard that prescribes behavior. Every claim names its source. Flag each finding that should shape an acceptance criterion or an edge case.

Start from the freshness pass of intake. When `01-intake.md` carries `## Freshness Research` entries, open the prompt of the sub-agent with their takeaways unchanged and this instruction: *"These are intake's freshness findings; verify they still hold and extend into what they did not cover — do not re-research what they already establish."*

Write only new or corrected findings under `## Affected Areas`, `## Dependencies / Sequencing Notes` and `## Freshness Research`. Refer to the `## Affected Areas (preliminary)` and `## Freshness Research` of intake for the rest; do not copy them. Best-practice and gotcha findings feed the acceptance criteria and edge cases.
