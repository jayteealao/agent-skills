# Shared sub-agent constraints (single source)

## Rules that hold under every host

Read the section of your host below too: the dispatch names it on its `contracts:` line.

Read-only fan-outs (research perspectives, review dimensions, verify concerns)
run **parallel by default** — the constraint is cost and the limits below, not
availability. Delegation only happens when the model actually makes the host's
dispatch call: prose that says "launch sub-agents" means one dispatch call per
child, then collect the results. Every reference that dispatches sub-agents
cites this file instead of restating the rules. No other skill file names a
dispatch tool, an agent type, a model name, or an isolation flag.

A **research sub-agent** is a read-only child that returns findings as text
and writes nothing (Claude Code `Explore`; Codex `explorer`; pi `Explore`). A **research
pass** is one wave of them.

## Rules that hold under every host

- **Children read, the coordinator writes.** Mutation leases, sibling `.yaml`
  files, and `00-index.md` updates stay PARENT-owned. Children return
  findings and evidence as text (or files outside `.ai/`); the parent merges
  and writes. One exception: a stage file may delegate a named artifact to a
  child (the parallel plan mode of `plan.md` gives each child its own
  `04-plan-<slice>.md`). The
  managed-artifact enforcement of the host still covers such a write. A child
  that must edit source files gets write isolation (the section of your host) so parallel
  children never collide; children whose fixes must touch the same file run
  serially, in severity order.
- **Paths in a child prompt are absolute.** A child has no citing file, so a
  citing-file-relative path (`../review/x.md`, `_timestamp.md`) means nothing
  to it. Write `<skill-dir>/reference/…` in prompt templates and resolve every
  `<skill-dir>` per [_host-invocation.md](_host-invocation.md) before dispatch.
- **The first line of every child prompt is the `skill-dir:` line** of the
  dispatch result: `skill-dir: <the absolute skill folder>`. The files that a
  child reads say `<skill-dir>` too, and the child has no other way to know
  the folder. A child with no folder searched the disk for `wf.mjs`, and those
  searches never ended.
- **Children never ask.** A child must never reach for any rung of the
  gate-question ladder ([_gate-question.md](_gate-question.md)) — it will fail
  or stall. Gates belong to the coordinator; give children everything they
  need up front.
- **A child never writes in the name of the person.** It never calls
  `wf_person`, and a child host (`claude -p`, `codex exec`, `hc`) proves
  nothing: an entry by the person, a steer or an approval from it is refused.
  It returns the words, and the main session records them.
- **Depth 1.** Children never spawn grandchildren. The coordinator is always
  the session-level agent.
- **Effort tiering, not model pinning.** Prose names a tier; this file maps
  the tier to the host (the section of your host). **low** for mechanical, bounded extraction
  (inventories, structured reads, per-package research) and for rubric-driven
  review dimensions; **medium** for standard research, the judgment-heavy
  review rubrics (`correctness`, `architecture`, `security`), and fix
  dispatch; **high** only for judge and verify children (causal diagnosis is **medium**);
  **summary** only for the look-in reader of the watch (C7 of
  [yolo/_commentary.md](yolo/_commentary.md)), a read-only child that reads
  the run and returns a few sentences, and for the reviewers of the design
  review team ([design/review-team.md](design/review-team.md)), each of which
  reads a few screens against fixed rules and posts comment threads. A child must not silently
  inherit an expensive parent configuration for mechanical work.
- **Waves bounded by the host's concurrency.** Batch a larger fan-out (for
  example the 11-rubric review `all` aggregate) into waves of at most the
  host's advertised concurrency (default 6): dispatch a wave, collect it, then
  dispatch the next.
- **Non-interactive runs.** Under a headless run, children
  inherit the approval posture; any child action that needs an approval
  becomes an error. Keep children read-only there.
- **No sub-agents for trivial work.** Token cost scales linearly with
  fan-out. A single read or a one-file check is the coordinator's own job; so
  is any task cheaper to do than to delegate.
- **Name the inputs a prompt carries.** When a child writes a stage artifact
  and its prompt carries the full text of an input from that stage's
  `## Requires` table, add one line to the prompt:
  `Prompt-fed inputs: <input>, <input>`, and name the output artifact path in
  the same prompt. That writer then counts those inputs as read
  ([_requires.md](_requires.md)). Do not name an input that the prompt only
  summarizes.
- **Steering rows travel with the child.** Inject the live `steer` entries
  in scope into every child prompt — see [_decisions.md](_decisions.md).

## No sub-agent tool

When a step dispatches a sub-agent and you have no tool that starts one (a stage agent of `/wf yolo` has none), do not stop and do not skip the step. Run the sub-agent's prompt yourself, one child after another, within its limits: read only the inputs it would get, and write only what it may write. A fresh-context check (a refuter, a contract check) reads its inputs again and judges against them, not against what you remember of the build. Record `inline` where the step says.

## Claude Code

- **Dispatch call:** the `Agent` tool, one call per child; independent children in one message run concurrently.
- **Agent types:** built-in `general-purpose`; `Explore` for read-only research.
- **Effort tier:** pass `model:` on the call: low and medium = `sonnet`, high = `opus`, summary = `haiku` (Haiku 5.5; the summary tier is its only use in prose: the look-in reader and the design review team). In a prose dispatch, use `opus` only for the high tier. Never omit the pin — a child must not inherit the parent's model. The `/wf yolo` Workflow driver takes a full model id: it pins orient, the stage agents (the `models` block of `.ai/sdlc-config.json` may set a stage to `sonnet`), the review writer and update-deps exec to `claude-opus-5-5` at `medium` effort, the bookkeeping agents that run fixed commands or copy data (`branch`, `writeback`, `run-end`, `roster`, `pair`, `place`) to `claude-haiku-5-5` at `medium` effort, and every other agent to `claude-sonnet-5-5` at `high` effort (`OPUS`, `HAIKU` and `SONNET` in `workflows/yolo.js`). These ids are defaults: `models.opus`, `models.sonnet` and `models.haiku` of `.ai/sdlc-config.json` override them.
- **Write isolation** for a child that edits files: pass `isolation: worktree` on the call; the coordinator merges the child's branch result.
- **Waves:** cost only; keep waves at 6. **Depth:** do not give a child the `Agent` tool.
- **Non-interactive posture:** a headless session; any prompt is an error.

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
- **Waves:** cost only; keep waves at 6. The host runs at most 10 children at once and queues the rest. **Depth:** do not give a child the `Agent` tool; the host allows one nesting level.
- **Non-interactive posture:** `pi -p`; any prompt is an error.