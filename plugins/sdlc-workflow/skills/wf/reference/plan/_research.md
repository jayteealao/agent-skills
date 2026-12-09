# Plan: the research

Load this file from [plan.md](../plan.md) → "The run, in order", for a new plan (single or parallel plan mode, `mode:research`).

Launch the research sub-agents in parallel before you write the plan, each at the **medium** tier per [_subagents.md](../_subagents.md). Each has its own skip rule; do not skip one because the work looks trivial. Every finding cites file:line. Pass each block marked CONTRACT to the agent exactly.

### research sub-agent 1 — Affected Code Deep Dive
Charter: read every file in the `## Likely Files / Areas to Touch` of the slice. Report the modification surface (changed and new files, generated files included), the call graph in and out, the data flow through the affected path, the conventions of the area, and the integration surfaces (events, middleware, configuration, migrations). CONTRACT:

**Build-avoidance ladder.** For each capability the slice needs, climb these rungs and record the highest one that holds. Shape's Round 5 settled whether the scope exists; do not reopen it.
1. Stdlib or language built-in.
2. Native platform feature (runtime, browser, framework, OS); the web research sub-agent checks the official docs.
3. An installed dependency or an in-repo utility (the reuse scan below).
4. Minimum new code, with the reason that rungs 1 to 3 did not hold.

Pick the highest rung that meets the acceptance criteria; never trade a built-in that handles the edge cases for a hand-rolled one. Record each outcome in `## Simplicity Ladder`.

**Rung 3 — reuse.** Read the `## Goal` and `## Scope (In)` of the slice. For each new function, class, utility or capability, search the whole codebase for keywords, type names, domain terms, similar logic, and extensible base classes, mixins or higher-order functions. For each candidate, report the path and symbol; what it does and how closely it matches; whether a change to it stays backward-compatible; and a recommendation: reuse as is, reuse with a change, extract into a shared utility, or write fresh (with the reason). When nothing exists, write "No reuse candidates found for [capability]." Always report this section.

**Architecture.** When `.ai/architecture.md` exists, name the boundary of each file in the modification surface and each dependency rule that the slice comes near. A step that would break a rule is a finding of the research, not a step of the plan.

**Learnings scan.** Run `wf_query { "op": "solutions match", "words": "<goal and scope keywords>", "files": "<the planned files>" }` (CLI: `wf.mjs solutions match "<root>" --words "<goal and scope keywords>" --files "<the planned files>"`): it matches `.ai/solutions/INDEX.md` and the `solutions.globalDir` corpus by words, paths and tags, with a second pass on the tags of the matches; the repo corpus wins on a conflict. Load the matched files. For each match, report its path, the learning in one line, and what this plan does differently because of it; a learning that changes nothing is not a match. With no match, report "No applicable learnings found." The results go into `## Applied Learnings`.

**Repeat-deferral tripwire.** Read `runtime-evidence-deferrals` from the index (`<wf> record get "<root>" <slug> index`). It fires when the defer-reason of an entry matches an environment dependency that the `## Verification Strategy` of this slice will also name: the same credential wall, device class or missing service. Then:
1. Classify the wall again; never inherit the verdict of the earlier entry. Ask the triage question of the ladder ([runtime-adapters/_ladder.md](../runtime-adapters/_ladder.md) → *Classify the wall before you climb it*): would a change to code in this repo dissolve it? Record `wall-ownership: code-owned | environment-negotiable | external`. A `code-owned` wall cannot take `harness-declined` on grounds of environment: scope it, or decline it as a deliberate refusal to fix reachable code.
2. Cost the wall. Under the row of the criterion, write `wall-cost: retire ≈ <effort> | carry = <N> deferred AC across <M> slice(s) riding "<clearing event>"`. `harness-declined:` is allowed only after this line.
3. Scope the harness that retires the wall (the prerequisite-slice option of the force-scope rule), or record the person's explicit decision not to, as `harness-declined: <reason>` under the row of the criterion. Silence does not comply.

### research sub-agent 2 — Second Domain
Launch it only when the slice touches a second distinct domain (frontend and backend, an API and a worker). Charter: map the conventions of that domain, the API surface between the domains, where the contract is defined, and what a contract change spreads to.

### research sub-agent 3 — Test & Verification Infrastructure
Charter: report the test frameworks and their configuration; the coverage of the touched modules and its gaps (run the affected tests when you can, and report the pass, fail and skip counts); the helpers, factories, fixtures and mocks that new tests reuse; and the assertion, mocking and async patterns in use. CONTRACT:

**Interactive and visual verification tooling.** Read the `stack:` block from the index (`<wf> record get "<root>" <slug> index`). Intake (`intake/default.md` Step 1) wrote it, and the person confirmed it in Batch B. Do not derive recommendations again from a repo scan, and propose no new tool without going back through shape. Describe how the tooling of `stack:` is wired into the verification of this slice:
1. Quote `stack.platforms`, `stack.testing`, `stack.observability`, and the relevant entries of `stack.available-skills` and `stack.available-mcp` unchanged. When `stack-source: unconfirmed-auto-detect`, note that the tooling assumptions are advice only.
2. For each platform in `stack.platforms`, find the matched adapter in [runtime-adapters.md](../runtime-adapters.md), read its `runtime-adapters/<key>.md`, and confirm that the verification of the slice uses its drivers. For example, `platforms: [web]` with `stack.testing: [playwright]` gives the in-repo Playwright suite; `[android]` with `[maestro]` gives the existing `.maestro.yaml` flows and the listed companion skills.
3. When a criterion needs a capability that `stack:` does not cover, do not recommend an install and do not leave it to verify. Record its resolution in `## Verification Strategy`: (a) add it to the stack, which routes back through shape; or (b) authorize an install at verify time, as an install step that the person approved and verify runs.
4. Record the exact dev or preview command (`npm run dev`, `./gradlew installDebug`, `xcodebuild`, …) from the build manifest.
5. Report which criteria need interactive verification, and how the confirmed stack covers each. A criterion that needs tooling outside `stack:` is a blocker, not a gap to fill.

Do not ask the driver question of shape again: follow the person's answer, and route back to shape when it is missing.

### Web research sub-agent — Dependencies & External Knowledge
Launch it for every slice. Skip it only when one of these holds: a pure refactor with no dependency change and no new API surface; configuration or environment changes only; or text, copy or i18n changes only. Charter: report the versions, deprecations and breaking changes of the touched dependencies; the patterns of the official docs against the codebase; CVEs and known bugs; and the gotchas the steps must handle. Every claim names its source. CONTRACT: before you endorse a new dependency or a hand-rolled implementation, search the standard library and the platform and framework docs for a built-in (ladder rungs 1 and 2), and report one when it exists.

Merge all findings into `## Current State`, `## Likely Files / Areas to Touch` and `## Freshness Research`.

## Discovery

Run it for new plans only; the review-and-fix modes skip it.
- Ask the implementation decisions that shape and slice left open, as gate questions per [_gate-question.md](../_gate-question.md) and [_question-craft.md](../_question-craft.md): up to 4 per round, in as few rounds as you can.
- Each question cites the files, patterns and trade-offs that the sub-agents found, and offers approaches that differ. Do not ask again a decision of shape or slice.
- Cover the approach, the sequencing, the test strategy, and the risks (deprecations, advisories, shape assumptions that the code contradicts).
- Record every answer with `decide add --stage plan`.
- A planning decision that goes against an intent-risk is intent-bearing, per rule 1 of [_decision-classes.md](../_decision-classes.md).

## The research sections

The body sections of `04-plan-<slice-slug>.md` that the research fills:

- `## Simplicity Ladder`: from the ladder of sub-agent 1, one row per capability: `<capability> → rung 1 stdlib | rung 2 native-platform | rung 3 reuse | rung 4 new-code — <API / path / recommendation>`. A rung 3 row carries `path` → `symbol()`, the match quality and the recommendation; a rung 4 row says why rungs 1 to 3 did not hold. With no new capability code: "No new capabilities — ladder N/A."
- `## Applied Learnings`: one entry per matched learning (the path, the learning in one line, what this plan does differently), or "No applicable learnings found." The outcomes of the repeat-deferral tripwire go here too: the repeated wall, and either the harness scoped into the steps or the recorded `harness-declined: <reason>`.

## Planning guidance

In single plan mode (e), the text after the slice-slug is planning guidance. Record it with `decide add --key plan-guidance --stage plan --slice <slice-slug>`, give it to every research sub-agent as a directive of the person, ask no discovery question it answers, and cite it in `## Applied Learnings` or in the decision it settles.
