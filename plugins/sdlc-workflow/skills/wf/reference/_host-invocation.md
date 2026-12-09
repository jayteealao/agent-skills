# Shared host contract — invocation, paths, availability (single source)

This plugin runs under three hosts from one tree: Claude Code, Codex, and pi. Skill prose is host-neutral. This file maps it to each host. Other skill files cite this file, [_gate-question.md](_gate-question.md), [_subagents.md](_subagents.md), [_timestamp.md](_timestamp.md), or `_host-surfaces.md` instead of naming a host mechanism. `_host-surfaces.md` holds the surfaces that only some stages use, one section each, pi's differences ("pi through pi-code") and the Codex invocation policy.

Read "Every host" and the section of your host. The dispatch names them on its `contracts:` line.

## Every host

**Invocation spelling.** Prose writes every skill invocation with a leading slash: `/wf <key> …`, `/consult …`, `/diataxis …`, `/study-sources …`. Substitute only the sigil for your host (your section), never the name, the key, or the arguments.

- When you tell the user what to run, use your host's spelling.
- In an artifact (`next-invocation`, `recommended-next-invocation`, `Next:` lines), write the neutral `/wf …` form.
- `wf` is never a shell command. On Windows a bare `wf` opens the Firewall console. Do not run it.

**Path spelling.** A prose reference (`reference/<file>.md`, `../../reference/<file>.md`) is relative to the citing file. A command is written `node "<skill-dir>/scripts/<name>.mjs" …`. Resolve `<skill-dir>` before you run it; the literal string must never reach a shell. No skill file names a plugin-root variable: those live only in the hook wiring (`hooks/hooks.json`, `hooks/codex.hooks.json`). A reference that an agent reads keeps `<skill-dir>` as it is, and a sub-agent never sees the folder the host showed.

**When you do not know `<skill-dir>`** (a sub-agent, an agent of a driven run, a session after a compaction): take the `skill-dir:` line of your prompt, of the brief or of the dispatch result. With no such line, run `wf_query { "op": "skill-dir" }` (CLI: `node "$HOME/.sdlc/bin/wf.mjs" skill-dir`). The session start of every host writes that entry point, and it works in Git Bash and in PowerShell. Never search the disk for `wf.mjs`, a script or the plugin folder. When neither route gives the folder, stop and ask the person.

**Script failures.** A script command prints one JSON object. The failure rule: when `ok` is `false`, read `fix`. A script that prints text, such as `wf.mjs`, gives the same fix on stderr, in its `fix.who:`, `fix.do:`, `fix:` (the command) and `fix.then:` lines.

- When `fix.who` is `agent`, do what `fix.do` says: run `fix.command` once when it is given, then `fix.then` when it is given, else the original command again. When the same error comes back, stop and show the person the `error` and `fix.do`.
- When `fix.who` is `person`, tell the person the `error` and `fix.do` in plain words, and stop. Do not run the repair yourself.

Then do what the citing page says next, for example ask before you go on, or end the run.

**Key availability.** A part of a key that runs in another form, or does not run, on your host comes as the `host-note:` line of the dispatch. Apply it. The table is under "Key availability" below. The enforcement timing of the hosts differs by design; the verification outcome does not: the same bundled runtime validates the artifact under every host.

## Claude Code

- **Invocation.** The user types `/<skill> …`: `/wf status`, `/consult plan`. Claude Code substitutes `$ARGUMENTS` (the text after the skill mention) and `$1` (its first whitespace token) before the model reads the skill body.
- **`<skill-dir>`** is `${CLAUDE_PLUGIN_ROOT}/skills/<skill>`. Claude Code fills `${CLAUDE_PLUGIN_ROOT}` in SKILL.md only.
- **Managed artifacts.** A pre-write hook blocks an invalid full-content write; a post-write hook verifies every write (schema) and returns feedback.
- **Leak guards** (internal vocabulary in public docs and commit messages): pre-write and shell hooks scan when `semantic.enabled` is on.
- **Sub-agent context:** while a workflow is active, the SubagentStart hook injects the skill-dir line and the rules of the environment; the coordinator's prompt carries the rest ([_subagents.md](_subagents.md)).
- **Progress surface:** none required. **Repo guidance:** `CLAUDE.md` and `AGENTS.md`.
- **Compaction.** No hook re-reads the control files. Re-read the index and the stage records with `record get` before you continue.

## Codex

- **Invocation.** The user types `$<skill> …`: `$wf status`, `$consult plan`. Codex does not substitute `$ARGUMENTS` or `$1`: read them as the user's text after `$<skill>`.
- **`<skill-dir>`** is the directory of the loaded SKILL.md inside the installed plugin snapshot.
- **Managed artifacts.** A pre-write hook denies an invalid full-content write; a post-write hook verifies every write; the Stop hook blocks the turn until the artifact is repaired, bounded by a repair ceiling.
- **Leak guards:** not wired.
- **Sub-agent context.** The SubagentStart adapter injects the active slugs and stages, the child write discipline, the External Output Boundary reminder, and the rules of the environment.
- **Progress surface:** the built-in plan tool, for nontrivial work, when available. **Repo guidance:** `AGENTS.md`.
- **Compaction.** No hook re-reads the control files: on a compaction the SessionStart adapter only emits the run notice again. Re-read them yourself.

## pi

- **Invocation.** The user types `/skill:<skill> …`: `/skill:wf status`, `/skill:consult plan`. pi does not substitute `$ARGUMENTS` or `$1`: read them as the user's text after `/skill:<skill>`.
- **`<skill-dir>`** is `${CLAUDE_PLUGIN_ROOT}/skills/<skill>`: pi-code substitutes the same variable.
- **Managed artifacts and leak guards:** the same as Claude Code.
- **Sub-agent context:** the `Agent` bridge of the pi package runs `hooks/subagent-start.mjs` in its Codex form.
- **Progress surface:** none required. **Repo guidance:** `CLAUDE.md` and `AGENTS.md`.
- **Compaction:** the same as Claude Code.

## Key availability

<!-- generated from skills/wf/keys.json by npm run generate; edit keys.json -->
| Key | Claude Code | Codex | pi |
|---|---|---|---|
| `loop goal` | differs: the mod puts the /goal line into the prompt box | differs: the agent calls create_goal | differs: the agent runs the loop in this session; pi has no host goal |
| `loop optimize` | full | differs: no driver; the goal contract carries the loop, one action for each turn | differs: no driver; the goal contract carries the loop, one action for each turn |
<!-- end generated -->

A `gap` is a part that does not run on that host; `differs` is a part that runs in another form. Every other key runs under every host in the same form.
