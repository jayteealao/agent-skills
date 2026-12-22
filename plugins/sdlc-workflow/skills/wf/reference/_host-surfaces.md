# Host surfaces that some stages use (host contract, by section)

This file is a host-contract file, like [_host-invocation.md](_host-invocation.md). It maps the host surfaces that only one or two stages use. A stage loads only its own section, through the Sections cell of its Requires row or a named link. Every section is one row of the same table: the concern, then the Claude Code, Codex, and pi columns.

## pi through pi-code

pi has no plugin manifest and no external-command hooks of its own. The `pi-code` extension loads this plugin from the Claude Code plugin cache (`~/.claude/plugins/cache`), runs `hooks/hooks.json` with the Claude Code payload and environment, and presents Claude Code's tool vocabulary to the hooks and to the model. The reference pi setup is the `pi-unified` meta-package: pi-code without its own web and sub-agent extensions, `@tintinweb/pi-subagents` owning the `Agent` tool, and `pi-web-access` owning web search. A pi cell therefore reads "same as Claude Code" unless it says otherwise. Four differences hold: the `PermissionRequest` hook never fires, because pi has no permission layer; pi-code bridges `SubagentStart` and `SubagentStop` only through its own sub-agent extension, which the reference setup excludes, so this plugin's pi package bridges `SubagentStart` itself (`pi/extensions/bridges.ts`): the `Agent` tool of pi-subagents puts the context of `hooks/subagent-start.mjs` in front of the child's prompt. `SubagentStop` has no bridge, and never fires; a `PreToolUse` hook that times out fails closed at 60 seconds; and the hub records a pi session's provenance as `claude`, because the host signal is the hooks' own. These rows are verified against pi-code 1.0.64 and pi-subagents 0.19.0 source, not yet against a live pi session.

## Codex invocation policy

`consult` and `diataxis` are explicit-only in Codex (`policy.allow_implicit_invocation: false` in their `agents/openai.yaml`). Start one only when the user selects it with `$<skill>`, or when a requested workflow requires the step. `wf`, `artifact` and `study-sources` are implicit (`true`), as on the other hosts. The model may start `wf` only under the consent rule of `SKILL.md` Step 0. It may start `study-sources` whenever its description matches: the skill is read-only. It may start `artifact` when the person asks to see something: the skill writes only the artifacts of the project. The hooks still run on their registered events.

## Browser and runtime drive

| Concern | Claude Code | Codex | pi |
|---|---|---|---|
| Browser and runtime drive (probe, verify) | The session's browser pane and Chrome connector tools | The Browser or Chrome plugin when installed; otherwise a Playwright script | A Playwright script |

## Session transcripts

| Concern | Claude Code | Codex | pi |
|---|---|---|---|
| Session transcripts (deep retro) | `~/.claude/projects/<repo-path-slug>/*.jsonl` — the repo's absolute path with separators replaced | None. Deep retro falls back to the artifact-only reading | None verified. Deep retro falls back to the artifact-only reading |

## Design canvas

| Concern | Claude Code | Codex | pi |
|---|---|---|---|
| Design canvas (design stage) | The design server serves the canvas of the repo, with comments (`design/_surface.md`). Give the person the canvas URL on the tailnet address. When the person cannot reach the server, run `wf_act { "op": "design publish" }` (CLI: `wf.mjs design publish`) and publish the page with the Artifact tool | The same canvas from the design server. When the person cannot reach it, give the path of the page of `wf_act { "op": "design publish" }` (CLI: `wf.mjs design publish`) | Same as Codex |
| Canvas link (`/wf design import`) | The read tool of a design-canvas MCP server that the session lists (for example the design-context tool of a Figma server, or `batch_get` and `get_screenshot` of a Pencil server). With none, the host cannot read the link | The read tool of a design-canvas MCP server that the session lists; with none, the host cannot read the link | Same as Codex |

## Design system sync

| Concern | Claude Code | Codex | pi |
|---|---|---|---|
| Design system sync (`/wf design sync`) | When the session offers the `/design-sync` skill: hand off to it, one component at a time, after the person approves the plan | None; report that no sync surface exists | None; report that no sync surface exists |

## Published page

| Concern | Claude Code | Codex | pi |
|---|---|---|---|
| Published page (prototype) | When the session lists the Artifact tool: load the `artifact-design` skill before the first publish, publish the page file with the Artifact tool and follow the tool's own instructions, and pass the recorded link to update the same page in a later session | None; the person reads the document | None; the person reads the document |

## PR monitor

| Concern | Claude Code | Codex | pi |
|---|---|---|---|
| PR monitor (the PR phase of ship, `handoff/_pr-ci-handoff.md`) | The desktop app has Auto-fix and the `ccd_pr` tools. Its default tells a session to offer Auto-fix after it opens a PR, and not to poll CI. In the PR phase of a ship run: when `get_status` does not report the PR, bind it with `bind_pr`. Do not offer Auto-fix, and do not call `set_monitor`. When `get_status` reports Auto-fix on, leave it on and say so once in the handoff report. The terminal has no PR monitor | None | None |
