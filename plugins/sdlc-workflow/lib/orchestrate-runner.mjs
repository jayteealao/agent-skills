// lib/orchestrate-runner.mjs — how /wf orchestrate launches an agent that is not a subagent of
// the lead's own host: a Claude Code, Codex or pi agent, through `hc` (herdr core) when it is
// installed, and through the non-interactive command of the program when it is not.
//
// Every `hc` call of the plugin is in this file. The rules come from the manual that
// `hc --skill` prints: an agent runs interactively and in the background, the first task goes in
// `hc run`, a wait is `hc wait`, Codex runs with --no-daemon, and the result of an agent is a
// file, never its screen.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { agentFix, personFix, refuse } from './fix.mjs';
import { ENV_RULES, SKILL_DIR } from './skill-dir.mjs';

const str = (v) => String(v ?? '').trim();

/** The agent programs that a run can launch, and the vendor names that each one can serve. */
export const PROGRAMS = Object.freeze(['claude', 'codex', 'pi']);
/** The label that marks each terminal of a run. */
export const RUN_LABEL = 'wf.run';
export const ROLE_LABEL = 'wf.role';
const WAIT_SECONDS = 180;

/** One process, with no shell. `run` is injectable for the tests. */
export function exec(program, args, { cwd = process.cwd(), timeoutMs = 60_000, input = undefined } = {}) {
  // No stdin unless input is given: a command never waits on a pipe that nobody writes.
  const r = spawnSync(program, args, { cwd, encoding: 'utf8', windowsHide: true, timeout: timeoutMs, input, maxBuffer: 64 * 1024 * 1024, shell: false, ...(input === undefined ? { stdio: ['ignore', 'pipe', 'pipe'] } : {}) });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '', error: r.error ?? null };
}

/** True when `program --version` (or the given args) runs on this machine. */
export function onPath(program, { run = exec, args = ['--version'] } = {}) {
  const r = run(process.platform === 'win32' ? 'cmd.exe' : program, process.platform === 'win32' ? ['/d', '/s', '/c', program, ...args] : args, { timeoutMs: 20_000 });
  return !r.error && r.status === 0;
}

/** The folders where an agent program is installed off PATH, for each program, on this machine. */
export function installDirs(program, { home = homedir(), env = process.env } = {}) {
  const npm = process.platform === 'win32' ? [join(env.APPDATA ?? join(home, 'AppData', 'Roaming'), 'npm')] : [join(home, '.npm-global', 'bin'), '/usr/local/bin', join(home, '.local', 'bin')];
  const own = {
    codex: () => { const base = join(home, '.codex', 'packages'); try { return readdirSync(base).map((d) => join(base, d, 'current', 'bin')); } catch { return []; } },
    claude: () => [join(home, '.claude', 'local'), join(home, '.local', 'bin')],
    pi: () => [join(home, '.pi', 'bin')],
  }[program]?.() ?? [];
  return [...own, ...npm];
}

/** The program file of an agent program in a folder, or null. */
function programIn(dir, program, exists) {
  const names = process.platform === 'win32' ? [`${program}.exe`, `${program}.cmd`, `${program}.bat`, program] : [program];
  for (const n of names) if (exists(join(dir, n))) return join(dir, n);
  return null;
}

/**
 * Where an agent program is: on PATH, else in a known install folder, else in the argv of an
 * `hc` template. Returns { found, bin, looked }: `bin` is the absolute file when it is off PATH.
 */
export function findProgram(program, { run = exec, exists = existsSync, home = homedir(), env = process.env, templates = null } = {}) {
  if (onPath(program, { run })) return { found: true, bin: null, looked: ['PATH'] };
  const dirs = installDirs(program, { home, env });
  for (const d of dirs) {
    const bin = programIn(d, program, exists);
    if (bin && onPath(bin, { run })) return { found: true, bin, looked: ['PATH', ...dirs] };
  }
  for (const argv0 of templates ?? []) {
    if (new RegExp(`(^|[\\\\/])${program}(\\.exe|\\.cmd)?$`, 'i').test(argv0) && exists(argv0)) return { found: true, bin: argv0, looked: ['PATH', ...dirs, 'hc templates'] };
  }
  return { found: false, bin: null, looked: ['PATH', ...dirs, ...(templates ? ['hc templates'] : [])] };
}

/** The first word of each `hc` template: the programs that hc already knows how to start. */
function templateArgv0(run) {
  const out = hcJson(run('hc', ['template', 'ls', '--json'], { timeoutMs: 15_000 }));
  const rows = Array.isArray(out) ? out : out?.templates ?? [];
  return rows.map((t) => (Array.isArray(t?.argv) ? String(t.argv[0] ?? '') : '')).filter(Boolean);
}

/**
 * Whether Codex trusts a folder already: a folder that it does not trust shows a start dialog,
 * which `keys` answers. Read from the config file of Codex; null when it cannot be read.
 */
export function codexTrusts(cwd, { home = homedir(), read = (p) => readFileSync(p, 'utf8') } = {}) {
  let text;
  try { text = read(join(home, '.codex', 'config.toml')); } catch { return null; }
  const norm = (p) => String(p).replace(/\\\\/g, '\\').replace(/\\/g, '/').toLowerCase().replace(/\/+$/, '');
  const want = norm(cwd);
  const re = /^\[projects\.(?:"([^"]+)"|'([^']+)')\]\s*\r?\n([\s\S]*?)(?=^\[|(?![\s\S]))/gm;
  for (const m of text.matchAll(re)) if (norm(m[1] ?? m[2]) === want && /trust_level\s*=\s*["']trusted["']/.test(m[3])) return true;
  return false;
}

/**
 * The roster of this machine: `hc`, each agent program that runs, and each model of the tier
 * data that one of those programs can run.
 */
export function rosterOf(tiers, { run = exec, host = null, check = false, exists = existsSync, home = homedir(), env = process.env, only = null } = {}) {
  // `only` names the programs to look for: a dispatch looks only for the program of its agent.
  const want = only ? PROGRAMS.filter((p) => only.includes(p)) : PROGRAMS;
  const hc = want.length ? onPath('hc', { run }) : false;
  const templates = hc && check ? templateArgv0(run) : null;
  const where = Object.fromEntries(PROGRAMS.map((p) => [p, want.includes(p) ? findProgram(p, { run, exists, home, env, templates }) : { found: false, bin: null, looked: [], skipped: true }]));
  const programs = Object.fromEntries(PROGRAMS.map((p) => [p, where[p].found]));
  const agents = [];
  // With `check`, each provider of pi is asked once whether its sign-in is ready. A ready
  // sign-in can still have no balance: only a dispatch shows that.
  const providerState = new Map();
  const signIn = (provider) => {
    if (!check || !provider) return null;
    if (!providerState.has(provider)) {
      const args = ['auth', 'check', '--provider', provider, '--json'];
      const r = run(process.platform === 'win32' ? 'cmd.exe' : 'pi', process.platform === 'win32' ? ['/d', '/s', '/c', 'pi', ...args] : args, { timeoutMs: 30_000 });
      const out = hcJson(r);
      providerState.set(provider, out?.status === 'ready' ? null : out?.reason ?? out?.status ?? 'unknown');
    }
    return providerState.get(provider);
  };
  for (const [id, m] of Object.entries(tiers?.models ?? {})) {
    if (m.tier === 'refused') continue;
    for (const [program, how] of Object.entries(m.runs ?? {})) {
      if (!programs[program]) continue;
      agents.push({ id: `${program}:${id}`, program, model: id, tier: m.tier, vendor: m.vendor ?? null, 'judge-only': Boolean(m['judge-only']), launch: hc ? 'hc' : 'direct', ...(where[program].bin ? { bin: where[program].bin } : {}), ...(how?.provider ? { provider: how.provider } : {}), ...(how?.model ? { 'run-as': how.model } : {}), ...(program === 'pi' && signIn(how?.provider) ? { 'not-ready': signIn(how.provider) } : {}) });
    }
    if (host && m.host?.[host]) agents.push({ id: `host:${id}`, program: 'host', model: id, tier: m.tier, vendor: m.vendor ?? null, 'judge-only': Boolean(m['judge-only']), launch: 'host-subagent', alias: m.host[host] });
  }
  // Each program that was not found, with where the roster looked: a person can see why an agent is missing.
  const missing = PROGRAMS.filter((p) => !where[p].found && !where[p].skipped).map((p) => ({ program: p, 'not-ready': `not found: looked in ${where[p].looked.join(', ')}` }));
  return { hc, programs, host, agents, ...(missing.length ? { missing } : {}) };
}

/** The name of the terminal of one unit: unique among the live terminals, 1 to 32 characters. */
export function terminalName(slug, role, n) {
  const base = `${str(slug).replace(/[^a-z0-9_-]/gi, '-').toLowerCase().slice(0, 14)}-${str(role).replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 8)}-${n}`;
  return base.replace(/^-+/, '').slice(0, 32);
}

/**
 * The first message of an agent: it names the task file, so no task text passes through a shell.
 * It also names the folder of the skill, because a task or a reference it points to may say
 * `<skill-dir>`, and this agent did not load the skill. One line: `hc` may type it into a terminal.
 */
export const firstMessage = (taskFile, skillDir = SKILL_DIR) =>
  `Read the file ${taskFile} now and do exactly what it says. It is your whole task. Start no other work. ` +
  `skill-dir: ${skillDir} — each \`<skill-dir>\` in a file you read is this folder, and each \`wf.mjs\` command runs as \`node "${skillDir}/scripts/wf.mjs" …\`. ` +
  `Never search the disk for wf.mjs, a script or the plugin folder. ${ENV_RULES}`;

/**
 * The command line of an agent program, as a list of arguments.
 * `interactive` is the form for `hc`; the other form runs once and exits.
 * Each agent writes inside the checkout with no prompt, and nothing outside it.
 */
export function agentArgv({ program, model, provider = null, effort = 'high', message, interactive, dirs = [] }) {
  // `dirs` are folders outside the checkout that this one agent may also use: the holdout,
  // for the roles that read or write it. pi has no sandbox, so it takes no such flag.
  const extra = dirs.flatMap((d) => ['--add-dir', d]);
  if (program === 'codex') {
    const base = ['--model', model, '--sandbox', 'workspace-write', '--ask-for-approval', 'never', ...extra, '-c', `model_reasoning_effort="${effort}"`];
    return interactive ? ['codex', '--no-daemon', ...base, message] : ['codex', 'exec', ...base, message];
  }
  if (program === 'pi') {
    const base = [...(provider ? ['--provider', provider] : []), '--model', model, '--thinking', effort];
    return interactive ? ['pi', ...base, message] : ['pi', ...base, '--print', message];
  }
  if (program === 'claude') {
    // `auto` and not `acceptEdits`: with `acceptEdits` the agent stops at each shell command and
    // asks a person, so it never ends a unit. `auto` is the choice of the person (2026-11-13).
    // It is the program's own judgement of each action, and not a sandbox.
    const base = ['--model', model, '--permission-mode', 'auto', ...extra, '--effort', effort];
    return interactive ? ['claude', ...base, message] : ['claude', ...base, '--print', message];
  }
  throw refuse(`${program} is not an agent program of a run: the programs are ${PROGRAMS.join(', ')}`, agentFix('Pick an agent of the roster.'));
}

const hcJson = (r) => { try { return JSON.parse(r.stdout); } catch { return null; } };
const hcError = (r) => { try { return JSON.parse(r.stderr)?.error?.message ?? r.stderr.trim(); } catch { return (r.stderr || r.stdout).trim(); } };

/**
 * Launch one agent. With `hc`, the agent runs interactively in a background terminal that
 * outlives the lead, and the call returns at once: `{ launch: 'hc', terminal, sent }`.
 * Without `hc`, the program runs once and the call returns when it ends: `{ launch: 'direct', status }`.
 */
export function launch({ hc, slug, role, n, cwd, program, bin: programFile = null, model, provider, effort, taskFile, dirs = [] }, { run = exec, directTimeoutMs = 4 * 60 * 60_000, trusts = codexTrusts } = {}) {
  const message = firstMessage(taskFile);
  // A program found off PATH starts by its absolute file.
  const withBin = (argv) => (programFile ? [programFile, ...argv.slice(1)] : argv);
  const dialog = program === 'codex' && trusts(cwd) === false ? { 'start-dialog': 'Codex does not trust this folder yet: it shows its trust dialog first. Answer it with keys (read which option is selected first). When it also shows the review of its hooks, answer that with keys too.' } : {};
  if (!hc) {
    const [bin, ...args] = withBin(agentArgv({ program, model, provider, effort, message, interactive: false, dirs }));
    const r = run(process.platform === 'win32' ? 'cmd.exe' : bin, process.platform === 'win32' ? ['/d', '/s', '/c', bin, ...args] : args, { cwd, timeoutMs: directTimeoutMs });
    return { launch: 'direct', status: r.error ? 'error' : r.status === 0 ? 'done' : 'error', code: r.status, tail: (r.stderr || r.stdout).slice(-600) };
  }
  const name = terminalName(slug, role, n);
  const argv = withBin(agentArgv({ program, model, provider, effort, message, interactive: true, dirs }));
  const r = run('hc', ['run', '--bg', '--json', '--name', name, '--cwd', cwd, '--label', `${RUN_LABEL}=${slug}`, '--label', `${ROLE_LABEL}=${role}`, '--outlive-parent', '--', ...argv], { cwd, timeoutMs: 120_000 });
  const out = hcJson(r);
  if (r.error || r.status !== 0 || !out) {
    throw refuse(`hc run did not start the agent: ${hcError(r) || 'no output'}`, agentFix('Read the error. When a terminal of this name is live already, the unit has an agent: run wait for the unit, and do not start a second one.'));
  }
  // The task is an argument of the agent program, so the program has it from its start.
  // `first_message` is there only when hc itself sent a task (a template launch).
  const sent = out.first_message?.sent ?? null;
  return { launch: 'hc', terminal: name, address: out.address ?? null, ...dialog, ...(sent === false ? { 'not-sent': out.first_message?.reason ?? 'unknown' } : {}) };
}

/** The observed state of one terminal of `hc`: `{ state, status }`, or null when it is gone. */
export function terminalOf(name, { run = exec } = {}) {
  const r = run('hc', ['get', name, '--json'], { timeoutMs: 30_000 });
  const out = hcJson(r);
  if (!out) return null;
  const t = out.terminal ?? out;
  // `status` is { app, msg, state } for an agent program, and null for a plain program.
  return { state: t.state ?? null, status: t.status?.state ?? null, note: t.status?.msg ?? null, address: t.address ?? null, labels: t.labels ?? {}, name: t.name ?? null, turn: t.turn ?? 0 };
}

/**
 * Wait for one terminal with `hc wait`. A timeout is a check-in, not a failure: the result
 * says `working`, and the caller waits again.
 */
export function waitFor(name, { run = exec, seconds = WAIT_SECONDS } = {}) {
  // `ended` says that the wait ended, not the program: `reason` and `status` say why.
  const w = hcJson(run('hc', ['wait', name, '--json', '--timeout', String(seconds)], { timeoutMs: (seconds + 30) * 1000 }));
  const t = terminalOf(name, { run });
  if (!t) return { terminal: name, status: 'gone' };
  if (t.state === 'finished' || w?.exit_code != null) return { terminal: name, status: 'exited', code: w?.exit_code ?? null };
  // An agent program with no status yet has not started: a start dialog can hold it.
  if (t.status == null) return { terminal: name, status: 'starting' };
  // After a timeout the terminal itself says whether the agent still works.
  const status = (!w || w.reason === 'timeout' ? t.status : w.status ?? t.status) ?? 'working';
  // An agent that is idle before its first turn ended has not started the task yet.
  if (status === 'idle' && !((w?.turn ?? t.turn) > 0)) return { terminal: name, status: 'working', idle: true, note: 'the agent is idle and no turn is counted: it has not started, or it ended its first turn' };
  return { terminal: name, status, ...(t.note ? { note: t.note } : {}) };
}

/** The last lines of the screen of a terminal, for the journal after a failure or a block. */
export function screenOf(name, { run = exec, lines = 60 } = {}) {
  const r = run('hc', ['read', '--lines', String(lines), name], { timeoutMs: 30_000 });
  return (r.stdout || '').slice(-4000);
}

/**
 * Send text to a live agent, and check that its turn started. The text can land in the input
 * of the agent with no submit: when the agent is still idle on the same turn after a short
 * wait, the script presses Enter once. Never with --force: a blocked agent asks a person.
 */
export function sendText(name, text, { run = exec, settleSeconds = 4 } = {}) {
  const before = terminalOf(name, { run });
  const r = run('hc', ['send', name, text, '--json'], { timeoutMs: 120_000 });
  if (r.error || r.status !== 0) {
    throw refuse(`hc send did not reach ${name}: ${hcError(r) || 'no output'}`, agentFix('Run wait for the unit and read its status. A blocked agent asks a person: read its screen, and do not send with --force.'));
  }
  const started = () => {
    run('hc', ['wait', name, '--json', '--timeout', String(settleSeconds)], { timeoutMs: (settleSeconds + 30) * 1000 });
    const t = terminalOf(name, { run });
    return !t || t.status !== 'idle' || t.turn !== (before?.turn ?? 0);
  };
  if (started()) return { terminal: name, sent: true };
  run('hc', ['keys', name, 'enter', '--json'], { timeoutMs: 30_000 });
  return { terminal: name, sent: true, 'pressed-enter': true, ...(started() ? {} : { 'not-started': 'The agent is still idle. Read its screen before you send again: the text may be in its input.' }) };
}

/** Send one more turn to a live agent: a fix unit for the builder that did the first unit. */
export const sendTurn = (name, taskFile, opts = {}) => sendText(name, firstMessage(taskFile), opts);

/** End one terminal of this run and remove it. Only a terminal that carries the label of the run. */
export function endTerminal(slug, name, { run = exec } = {}) {
  const mine = terminalsOf(slug, { run }).some((t) => t.name === name);
  if (!mine) throw refuse(`${name} is not a terminal of the run ${slug}`, personFix('End this terminal yourself when it should end: the run cleans up only the terminals that it started.'));
  run('hc', ['kill', name, '--json'], { timeoutMs: 30_000 });
  run('hc', ['rm', name, '--json'], { timeoutMs: 30_000 });
  return { terminal: name, ended: true };
}

/** The terminals that carry the label of a run, live and finished. */
export function terminalsOf(slug, { run = exec } = {}) {
  const r = run('hc', ['ls', '--all', '--json'], { timeoutMs: 30_000 });
  const out = hcJson(r);
  // `hc ls` prints no labels, so each named terminal is read with `hc get`.
  const found = [];
  for (const t of out?.terminals ?? []) {
    if (!t.name) continue;
    const full = terminalOf(t.name, { run });
    if (full?.labels?.[RUN_LABEL] !== slug) continue;
    found.push({ name: t.name, address: t.address, role: full.labels[ROLE_LABEL] ?? null, state: full.state, status: full.status, agent: t.agent ?? null });
  }
  return found;
}
