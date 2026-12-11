# Shared sub-agent constraints (single source)

## Rules that hold under every host

Read your host's section too. Only this file names dispatch tools, agent types, models and isolation flags.

- "Launch sub-agents": one dispatch call per child, then collect. Read-only fan-outs run in parallel waves. A **research sub-agent** writes nothing and returns text.
- **Children read, the coordinator writes** leases, sibling `.yaml` and `00-index.md`, unless the stage gives a child its own artifact (parallel `plan.md`; the host's guard still applies). A child that edits source gets write isolation; children on one file run serially, by severity.
- A child prompt starts `skill-dir: <folder>`, uses absolute paths ([_host-invocation.md](_host-invocation.md)), carries the steers in scope ([_decisions.md](_decisions.md)), and, when it writes a stage artifact from its `## Requires` inputs in full, names them (not one only summarized) on `Prompt-fed inputs:` with the output path ([_requires.md](_requires.md)).
- Children never ask ([_gate-question.md](_gate-question.md)), never spawn, and never write for the person (no `wf_person`; a child host such as `claude -p` or `hc` proves nothing): return the words.
- Name a tier; a child never inherits the parent's model. **low**: extraction, per-package research, rubric review; **medium**: research, `correctness`/`architecture`/`security` review, fixes, diagnosis; **high**: judge and verify children; **summary**: the watch look-in reader, the design review team.
- Headless children inherit the approval posture: keep them read-only. Do trivial work yourself. No dispatch tool: see [below](#no-sub-agent-tool).

## No sub-agent tool

When a step dispatches a sub-agent and you have no tool that starts one (a stage agent of `/wf yolo` has none: the driver starts each one as the plain agent of the workflow runtime), do not stop and do not skip the step. Run the sub-agent's prompt yourself, one child after another, within its limits: read only the inputs it would get, and write only what it may write. A fresh-context check (a refuter, a contract check) reads its inputs again and judges against them, not against what you remember of the build. Record `inline` where the step says. A fix step with independent fixes may instead return them to the driver as a fan-out, when your prompt says how: the driver runs the fixers, and you merge and check what they return.

## Claude Code

- **Dispatch call:** the `Agent` tool, one call per child; independent children in one message run concurrently.
- **Agent types:** built-in `general-purpose`; `Explore` for read-only research.
- **Effort tier:** pass `model:` on every call: low and medium = `sonnet`, high = `opus`, summary = `haiku`; in prose, never `opus` or `haiku` for another tier. The `/wf yolo` driver pins full ids (`OPUS`, `HAIKU`, `SONNET` of `workflows/yolo.js`; `models.opus`, `models.sonnet`, `models.haiku` of `.ai/sdlc-config.json` override them): `claude-opus-5-5` at `medium` for orient, the stage agents (`models` may set a stage to `sonnet`), the review writer and update-deps exec; `claude-haiku-5-5` at `medium` for the bookkeeping agents (`branch`, `writeback`, `run-end`, `roster`, `pair`, `place`); `claude-sonnet-5-5` at `high` for the rest.
- **Write isolation:** pass `isolation: worktree`; the coordinator merges the child's branch.
- **Waves:** <!-- n:AGENT_SLOTS -->6. **Depth:** do not give a child the `Agent` tool.
- **Headless:** any prompt is an error.

## Codex

- **Dispatch call:** `spawn_agent` per child, then `wait_agent` on the wave.
- **Agent types:** built-in `explorer` (read-heavy), `worker` (bounded execution), `default`. Never a custom `.codex/agents/*.toml` agent by name.
- **Effort tier:** pass the reasoning effort on the spawn: low, medium, high; the summary tier is low.
- **Write isolation:** partition the work by disjoint files; there is no worktree flag.
- **Waves:** the advertised concurrency of the session (`max_threads`, default 6). **Depth:** `max_depth` 1.
- **Non-interactive posture:** `codex exec`; `--ask-for-approval never` must be intended.

## pi

- **Dispatch call:** the `Agent` tool, one call per child. Children run in the background by default; collect each wave with `get_subagent_result`.
- **Agent types:** built-in `general-purpose`; `Explore` for read-only research.
- **Effort tier:** pass `model:` on the call with the same tier aliases as Claude Code: low, medium and summary = `sonnet`, high = `opus`. Never omit the pin.
- **Write isolation:** pass `isolation: worktree` on the call; the coordinator merges the child's branch result.
- **Waves:** cost only; keep waves at <!-- n:AGENT_SLOTS -->6. The host runs at most 10 children at once and queues the rest. **Depth:** do not give a child the `Agent` tool; the host allows one nesting level.
- **Non-interactive posture:** `pi -p`; any prompt is an error.