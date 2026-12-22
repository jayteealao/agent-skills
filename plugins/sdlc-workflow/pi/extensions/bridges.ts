import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// pi-code runs the plugin's hooks/hooks.json, but it maps AskUserQuestion to its excluded
// question tool, and it has no runner for SubagentStart. These bridges serve the bundled tools:
// rpiv's ask_user_question gets the PostToolUse entries of hooks.json for AskUserQuestion, and
// pi-subagents' Agent gets the context of hooks/subagent-start.mjs, the SubagentStart hook of
// the plugin (the SubagentStart entry of hooks.json is for Claude Code: pi-code never runs it).
// ask_user_question also gets the PreToolUse entries for AskUserQuestion (the question check).
// There is no SubagentStop bridge: the
// plugin's Stop re-check reads a ledger that only its Codex PostToolUse hook writes, and pi runs
// the PostToolUse checks of hooks.json, which verify each write as it lands.

/** The plugin root: this package sits at <plugin root>/pi/. */
export const PLUGIN_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

const HOOK_TIMEOUT_MS = 30_000;

interface HookEntry {
  matcher?: string;
  hooks?: Array<{ type?: string; command?: string; timeout?: number }>;
}

/** The commands that hooks.json registers for one event, and for one tool when the event has a matcher. */
export function hookCommands(pluginRoot: string, event: string, toolName?: string): Array<{ command: string; timeoutMs: number }> {
  let config: { hooks?: Record<string, HookEntry[]> };
  try {
    config = JSON.parse(readFileSync(join(pluginRoot, "hooks", "hooks.json"), "utf8"));
  } catch {
    return [];
  }
  const out: Array<{ command: string; timeoutMs: number }> = [];
  for (const entry of config.hooks?.[event] ?? []) {
    if (entry.matcher && toolName !== undefined && !new RegExp(`^(?:${entry.matcher})$`).test(toolName)) continue;
    for (const hook of entry.hooks ?? []) {
      if (hook.type !== "command" || typeof hook.command !== "string") continue;
      out.push({
        command: hook.command.replaceAll("${CLAUDE_PLUGIN_ROOT}", pluginRoot),
        timeoutMs: typeof hook.timeout === "number" ? hook.timeout * 1000 : HOOK_TIMEOUT_MS,
      });
    }
  }
  return out;
}

/** Run one hook command with its JSON payload on stdin. A hook that fails never blocks the tool. */
export function runHook(pluginRoot: string, command: string, payload: unknown, cwd: string, timeoutMs: number): { code: number | null; stdout: string } {
  const r = spawnSync(command, {
    shell: true,
    cwd,
    input: JSON.stringify(payload),
    encoding: "utf8",
    timeout: timeoutMs,
    env: { ...process.env, CLAUDE_PLUGIN_ROOT: pluginRoot, SDLC_HOST: "pi" },
    windowsHide: true,
  });
  return { code: r.status, stdout: r.stdout ?? "" };
}

/** The additionalContext lines that hooks print, in the shape Claude Code reads. */
export function additionalContextOf(stdout: string): string[] {
  const out: string[] = [];
  for (const line of stdout.split(/\r?\n/)) {
    if (!line.trim().startsWith("{")) continue;
    try {
      const o = JSON.parse(line);
      const text = o?.hookSpecificOutput?.additionalContext;
      if (typeof text === "string" && text.trim()) out.push(text.trim());
    } catch {
      // Not a JSON line: the hook printed plain text.
    }
  }
  return out;
}

interface RpivAnswer {
  question?: string;
  kind?: string;
  answer?: string | null;
  selected?: string[];
  notes?: string;
}

/**
 * rpiv's answers as the `answers` map of Claude Code's AskUserQuestion response: each
 * question text maps to the chosen label, the typed text, or the selected labels.
 * A cancelled questionnaire has no answers.
 */
export function claudeAnswers(details: unknown): Record<string, string> {
  const d = details as { answers?: RpivAnswer[]; cancelled?: boolean } | undefined;
  if (!d || d.cancelled === true || !Array.isArray(d.answers)) return {};
  const out: Record<string, string> = {};
  for (const a of d.answers) {
    if (!a || typeof a.question !== "string") continue;
    const value = a.kind === "multi" ? (a.selected ?? []).join(", ") : (a.answer ?? "");
    if (value) out[a.question] = a.notes ? `${value} (notes: ${a.notes})` : value;
  }
  return out;
}

/** The session of pi, as its shells see it in PI_SESSION_ID; null when it cannot be read. */
export function sessionIdOf(ctx: unknown): string | null {
  try {
    const id = (ctx as { sessionManager?: { getSessionId?: () => string } })?.sessionManager?.getSessionId?.();
    return typeof id === "string" && id ? id : null;
  } catch {
    return null;
  }
}

/** The plugin versions in the Claude Code plugin cache, which pi-code loads the skills from. */
export function cachedPluginVersions(home = homedir()): string[] {
  const dir = join(home, ".claude", "plugins", "cache", "agent-skills-marketplace", "sdlc-workflow");
  if (!existsSync(dir)) return [];
  try {
    return readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  } catch {
    return [];
  }
}

/** The version of this package. */
export function packageVersion(): string {
  try {
    return JSON.parse(readFileSync(join(PLUGIN_ROOT, "pi", "package.json"), "utf8")).version ?? "";
  } catch {
    return "";
  }
}

/** The run modes in which no person can answer a question. */
export const NO_REPLY_MODES = ["print", "json"];
export const NO_REPLY_NOTE =
  "This is a non-interactive run: no person can reply to a question. At a gate, use rung 3 of the gate-question " +
  "ladder: take the documented default, record the decision and its assumption, and continue. An intent-bearing gate " +
  "has no default: record it as awaiting input and stop.";

export default function bridges(pi: ExtensionAPI) {
  installBridges(pi, PLUGIN_ROOT);
}

/** The SubagentStart hook of the plugin, as a command. */
export function subagentStartCommand(pluginRoot: string): string {
  return `node "${join(pluginRoot, "hooks", "subagent-start.mjs")}"`;
}

/** The SessionStart hook of the plugin that says where each workflow run stands, as a command. */
export function runNoticeCommand(pluginRoot: string): string {
  return `node "${join(pluginRoot, "hooks", "run-notice.mjs")}"`;
}

/** The text of a SessionStart hook's output, for the model: its additionalContext, else its systemMessage. */
export function sessionStartTextOf(stdout: string): string | null {
  const context = additionalContextOf(stdout);
  if (context.length) return context.join("\n\n");
  for (const line of stdout.split(/\r?\n/)) {
    if (!line.trim().startsWith("{")) continue;
    try {
      const o = JSON.parse(line);
      if (typeof o?.systemMessage === "string" && o.systemMessage.trim()) return o.systemMessage.trim();
    } catch {
      // Not a JSON line.
    }
  }
  return null;
}

/** The command that waits for the comments of the person on the artifacts of a project. */
export function commentsWaitArgs(pluginRoot: string, cwd: string): string[] {
  return [join(pluginRoot, "scripts", "artifact.mjs"), "wait", cwd, "--seconds", "3600"];
}

/** The message for the session when a wait ended with comments, else null. */
export function commentsMessageOf(stdout: string): string | null {
  try {
    const o = JSON.parse(stdout);
    if (o?.state !== "comments" || typeof o.note !== "string") return null;
    return `[sdlc-workflow artifacts] This message was written by a script of wf, because the person pressed Send in the artifact viewer. ${o.note}`;
  } catch {
    return null;
  }
}

/** The bridges, over the hooks of `pluginRoot`. */
export function installBridges(pi: ExtensionAPI, pluginRoot: string) {
  // pi runs as `node`, which no executable name tells apart from other node processes: the
  // commands it runs learn its process from SDLC_HOST_PID, so a run records its host (lib/proc.mjs).
  process.env.SDLC_HOST_PID ??= String(process.pid);
  // SubagentStart: the hook's additionalContext goes in front of the child's prompt.
  pi.on("tool_call", (event, ctx) => {
    if (event.toolName !== "Agent") return;
    const input = event.input as Record<string, unknown>;
    if (typeof input.prompt !== "string") return;
    const payload = { hook_event_name: "SubagentStart", agent_type: input.subagent_type ?? "general-purpose", cwd: ctx.cwd };
    const context = additionalContextOf(runHook(pluginRoot, subagentStartCommand(pluginRoot), payload, ctx.cwd, 10_000).stdout);
    if (context.length) input.prompt = `${context.join("\n\n")}\n\n${input.prompt}`;
  });

  // PreToolUse on AskUserQuestion: the hooks check the question before it is shown. pi gives a
  // tool_call handler no way to add context, so their notes wait for the result of the call. The
  // question is never blocked.
  const questionNotes = new Map<string, string[]>();
  pi.on("tool_call", (event, ctx) => {
    if (event.toolName !== "ask_user_question") return;
    const payload = { hook_event_name: "PreToolUse", tool_name: "AskUserQuestion", tool_input: event.input, cwd: ctx.cwd, session_id: sessionIdOf(ctx) };
    const notes = hookCommands(pluginRoot, "PreToolUse", "AskUserQuestion").flatMap((h) => additionalContextOf(runHook(pluginRoot, h.command, payload, ctx.cwd, h.timeoutMs).stdout));
    if (notes.length) questionNotes.set(event.toolCallId ?? "", notes);
  });

  // PostToolUse on AskUserQuestion: the hooks see the answers in Claude Code's shape, with the
  // session of pi, so the answer log proves the answers of this session. Their notes (the witness
  // id of the logged answer) and the notes of the question check go into the tool result.
  pi.on("tool_result", (event, ctx) => {
    if (event.toolName !== "ask_user_question") return;
    const before = questionNotes.get(event.toolCallId ?? "") ?? [];
    questionNotes.delete(event.toolCallId ?? "");
    if (event.isError) return;
    const payload = {
      hook_event_name: "PostToolUse",
      tool_name: "AskUserQuestion",
      tool_input: event.input,
      tool_response: { answers: claudeAnswers((event as { details?: unknown }).details) },
      cwd: ctx.cwd,
      session_id: sessionIdOf(ctx),
    };
    const after = hookCommands(pluginRoot, "PostToolUse", "AskUserQuestion").flatMap((h) => additionalContextOf(runHook(pluginRoot, h.command, payload, ctx.cwd, h.timeoutMs).stdout));
    const notes = [...before, ...after];
    if (!notes.length) return;
    return { content: [...(event.content ?? []), { type: "text" as const, text: notes.join("\n\n") }] };
  });

  // Print and JSON modes take no reply: the model must know, so that a gate takes its default.
  // The run notice of the session start reaches the model once, at its first turn.
  let runNoticeText: string | null = null;
  pi.on("before_agent_start", (event, ctx) => {
    const notes = [
      ...(NO_REPLY_MODES.includes(ctx.mode) ? [NO_REPLY_NOTE] : []),
      ...(runNoticeText ? [runNoticeText] : []),
    ];
    runNoticeText = null;
    if (!notes.length) return;
    return { systemPrompt: `${event.systemPrompt}\n\n${notes.join("\n\n")}` };
  });

  // Comments on an artifact reach an idle session: a wait runs beside it, and ends when the person
  // presses Send. The same comments are told once. A project with no artifact has no wait.
  let waiter: ChildProcess | null = null;
  let told = "";
  let ended = false;
  const listen = (cwd: string, session: string | null) => {
    if (ended || waiter || !session) return;
    let out = "";
    const child = spawn("node", commentsWaitArgs(pluginRoot, cwd), { cwd, windowsHide: true, stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, SDLC_HOST: "pi", PI_SESSION_ID: session } });
    waiter = child;
    child.stdout?.on("data", (d) => { out += d; });
    child.on("error", () => { waiter = null; });
    child.on("close", () => {
      waiter = null;
      if (ended) return;
      const text = commentsMessageOf(out);
      if (text && text !== told) {
        told = text;
        // While the agent works, the message waits for its next step.
        try { pi.sendUserMessage(text, { deliverAs: "steer" }); } catch { /* the note comes with the next session */ }
      }
      // With no artifact in the project the wait ends at once: the next turn looks again.
      if (!/"state": "(?:comments|waiting)"/.test(out)) return;
      setTimeout(() => listen(cwd, session), text ? 15_000 : 1_000).unref?.();
    });
    child.unref?.();
  };
  pi.on("session_shutdown", () => { ended = true; waiter?.kill(); });
  pi.on("agent_end", (_event, ctx) => { if (!NO_REPLY_MODES.includes(ctx.mode)) listen(ctx.cwd, sessionIdOf(ctx)); });

  pi.on("session_start", async (event, ctx) => {
    // Where each workflow run stands: the person sees it now, the model at its first turn.
    const payload = { hook_event_name: "SessionStart", source: (event as { reason?: string })?.reason ?? "startup", cwd: ctx.cwd, session_id: sessionIdOf(ctx) };
    const notice = sessionStartTextOf(runHook(pluginRoot, runNoticeCommand(pluginRoot), payload, ctx.cwd, HOOK_TIMEOUT_MS).stdout);
    if (notice) {
      runNoticeText = notice;
      ctx.ui.notify(notice, "info");
    }
    // The stable entry point ~/.sdlc/bin/wf.mjs follows the plugin of this session. The seed-memory
    // hook writes it; the memory seed itself is off on pi.
    spawnSync("node", [join(pluginRoot, "hooks", "seed-memory.mjs")], {
      input: "{}",
      timeout: HOOK_TIMEOUT_MS,
      windowsHide: true,
      env: { ...process.env, CLAUDE_PLUGIN_ROOT: pluginRoot, SDLC_HOST: "pi", SDLC_DISABLE_MEMORY_SEED: "1" },
    });
    // pi-code reads the skills from the Claude Code plugin cache: its version must be this package's.
    const version = packageVersion();
    const cached = cachedPluginVersions();
    if (version && !cached.includes(version)) {
      ctx.ui.notify(
        `sdlc-workflow: this pi package is ${version}, but the Claude Code plugin cache holds ${cached.join(", ") || "no version"}. ` +
          "Install the same version of the plugin.",
        "warning",
      );
    }
  });

}
