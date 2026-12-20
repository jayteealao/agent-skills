// The whole runs of the test suites of a project, and the code that they cover.
//
// Every whole run of a suite that wf runs (`profile run`, `receipt`) writes one suite receipt to
// <root>/.ai/run/suite-receipts.jsonl, on this machine only: the suite, its command, the commit,
// the result, the tests that failed and the changes outside .ai that HEAD lacked. A receipt
// covers code, not a stage: any stage of any agent reads it with `coveredAt`.
//
//   covered   a green receipt of the suite at this commit, or at an older one with no file that
//             the suite reads changed since (prose and the records do not count)
//   partly    a receipt at an older commit with changes since, or a red one: rerun its failed
//             tests and the tests of the changed files, not the whole suite
//   not       no receipt of the suite with its current command
//
// The whole runs in one stage are counted too, in <root>/.ai/run/<slug>/suite-runs.jsonl: the
// shell hook (hooks/suite-count.mjs) counts a command that is the whole command of a suite, and
// `profile run` counts its own runs. The third whole run of a stage warns; a fourth needs a
// reason. `record stage-done` writes the count into the record of the stage (`whole-runs`).
//
// This module stays light: the PreToolUse hook loads it for every shell call of a project with
// a test profile.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { appendRecord } from './atomic-write.mjs';
import { RUN_DIR, AI_DIR, runDir, workflowsRoot } from './records-root.mjs';

export const RECEIPTS_FILE = 'suite-receipts.jsonl';
export const COUNT_FILE = 'suite-runs.jsonl';
/** The suites whose unfiltered command is a whole run. `affected` selects, so it is never one. */
export const WHOLE_SUITES = ['fast', 'full', 'heavy', 'golden'];
/** The whole run of a stage that warns, and the one that needs a reason. */
export const WHOLE_RUN_WARN_AT = 3;
export const WHOLE_RUN_BLOCK_AT = 4;
/** The failed tests that a receipt keeps. */
export const FAILED_KEPT = 50;
// The receipts that a reader looks at, newest first.
const RECEIPTS_READ = 200;

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const git = (root, args) => spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
const slash = (p) => String(p ?? '').replace(/\\/g, '/');
const norm = (c) => String(c ?? '').replace(/\s+/g, ' ').trim();

/** A file whose change leaves a receipt valid: prose, and the records and run files of wf. */
export const isProseFile = (file) => /\.(md|mdx|txt|rst)$/i.test(file) || /^(\.ai|docs)\//.test(slash(file));

function readJsonl(file) {
  if (!existsSync(file)) return [];
  const out = [];
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch { /* a torn line is left out */ }
  }
  return out;
}

const receiptsFile = (root) => join(root, AI_DIR, RUN_DIR, RECEIPTS_FILE);

/** The suite receipts of a project, oldest first; with `suite`, only that suite's. */
export function readSuiteReceipts(root, suite = null) {
  const rows = readJsonl(receiptsFile(root));
  return suite ? rows.filter((r) => r.suite === suite) : rows;
}

/** Write one suite receipt. `row`: { suite, command, sha, result, exit, failed, dirty, seconds, log, slug, stage, slice }. */
export function writeSuiteReceipt(root, row, { now = nowIso() } = {}) {
  const file = receiptsFile(root);
  const full = { at: now, ...row, failed: (row.failed ?? []).slice(0, FAILED_KEPT) };
  try {
    if (!existsSync(join(root, AI_DIR, RUN_DIR))) {
      // The run folder of this machine: its own ignore file keeps it out of git.
      appendRecord(join(root, AI_DIR, RUN_DIR, '.gitignore'), '# The files of this machine: never committed.\n*\n');
    }
    appendRecord(file, `${JSON.stringify(full)}\n`);
  } catch { /* a receipt that cannot be written costs a rerun, never the result */ }
  return full;
}

// The names of the failed tests in the output of a run, as each runner prints them.
const FAILED_PATTERNS = [
  [/^not ok \d+ - (.+?)(?:\s+#.*)?$/gm, (m) => m[1]], // TAP: node --test, tape
  [/^\s*✖ (.+?)(?: \([\d.]+m?s\))?$/gm, (m) => m[1]], // node --test spec reporter
  [/^test (\S+) \.\.\. FAILED$/gm, (m) => m[1]], // cargo test
  // cargo nextest; a test that it ends at its time limit is a failed test of the run too.
  [/^\s*(?:FAIL|TIMEOUT) \[\s*[\d.]+s\]\s+(?:\(\s*\d+\/\d+\)\s+)?(\S+)\s+(\S+)\s*$/gm, (m) => `${m[1]} ${m[2]}`],
  [/^(\S+) > (.+) FAILED$/gm, (m) => `${m[1]} > ${m[2]}`], // gradle
  [/^FAILED (\S+)/gm, (m) => m[1]], // pytest
  [/^\s*[✕×] (.+?)(?: \(\d+ ?ms\))?$/gm, (m) => m[1]], // jest, vitest
  [/^--- FAIL: (\S+)/gm, (m) => m[1]], // go test
  [/^\s*\(fail\) (.+?)(?: \[[\d.]+m?s\])?$/gm, (m) => m[1]], // bun test
];
// The summary block of a launcher that prints its red tests as a list: `failing (6):`, then one
// indented `<binary_id> <test>` a line. The block ends at the first line of another form.
const FAILING_BLOCK = /^\s*failing \(\d+\):[ \t]*\n((?:[ \t]+\S+[ \t]+\S+[ \t]*(?:\n|$))+)/gim;
// The colour codes of a terminal, which a runner also writes into a log.
// eslint-disable-next-line no-control-regex
const COLOURS = /\u001b\[[\d;]*m/g;

/** The failed tests that the output of a run names, deduplicated and capped. */
export function failedTests(text) {
  const seen = new Set();
  const s = String(text ?? '').replace(/\r\n/g, '\n').replace(COLOURS, '');
  for (const [re, pick] of FAILED_PATTERNS) {
    for (const m of s.matchAll(re)) {
      const name = pick(m).trim();
      // A spec reporter prints the failed suite line and a summary line: one name each.
      if (name && !/^failing tests:?$/i.test(name)) seen.add(name);
      if (seen.size >= FAILED_KEPT) return [...seen];
    }
  }
  for (const block of s.matchAll(FAILING_BLOCK)) {
    for (const line of block[1].split('\n').filter((l) => l.trim())) {
      seen.add(line.trim().replace(/\s+/g, ' '));
      if (seen.size >= FAILED_KEPT) return [...seen];
    }
  }
  return [...seen];
}

/** The failed tests of a log file: its last 2 MB is read. */
export function failedTestsOfLog(log) {
  try {
    const size = statSync(log).size;
    const text = readFileSync(log, 'utf8');
    return failedTests(size > 2 * 1024 * 1024 ? text.slice(-2 * 1024 * 1024) : text);
  } catch { return []; }
}

// The files outside .ai that the tree differs in from `sha`, with the hash of each in the work
// tree: [{ path, hash }]. The same shape as the dirty list of a receipt.
function treeDiff(root, sha) {
  const diff = git(root, ['diff', '--name-only', '--relative', '-z', sha, '--', '.', ':!.ai']);
  if (diff.status !== 0) return null;
  const paths = diff.stdout.split('\0').filter(Boolean).sort();
  const present = paths.filter((p) => { try { return statSync(join(root, p)).isFile(); } catch { return false; } });
  const hashes = new Map();
  if (present.length) {
    const r = git(root, ['hash-object', '--', ...present]);
    if (r.status === 0) r.stdout.trim().split(/\r?\n/).forEach((h, i) => hashes.set(present[i], h.trim()));
  }
  return paths.map((p) => ({ path: p, hash: hashes.get(p) ?? null }));
}

/** The changes outside .ai that HEAD lacks, as a receipt records them. */
export const dirtyOf = (root) => treeDiff(root, 'HEAD') ?? [];

/**
 * What the receipts of a suite cover.
 *
 * @param {string} root the project
 * @param {string} suite the suite
 * @param {string|null} [sha] a commit; null is the tree as it is now (HEAD and its changes)
 * @param {object} [o]
 * @param {string|null} [o.command] the command of the suite now: a receipt of another command covers nothing
 * @returns {{ state: 'covered'|'partly'|'not', suite, receipt, changed: string[], failed: string[], reason: string }}
 */
export function coveredAt(root, suite, sha = null, { command = null } = {}) {
  const none = (reason) => ({ state: 'not', suite, receipt: null, changed: [], failed: [], reason });
  const rows = readSuiteReceipts(root, suite).filter((r) => r.sha && (!command || norm(r.command) === norm(command)));
  if (!rows.length) return none(`no receipt of the ${suite} suite${command ? ' with its current command' : ''}`);
  const head = git(root, ['rev-parse', sha ?? 'HEAD']);
  if (head.status !== 0) return none(`${sha ?? 'HEAD'} is not a commit of ${root}`);
  const target = head.stdout.trim();
  for (const r of rows.slice(-RECEIPTS_READ).reverse()) {
    if (r.sha !== target && git(root, ['merge-base', '--is-ancestor', r.sha, target]).status !== 0) continue;
    let changed;
    if (sha == null) {
      const now = treeDiff(root, r.sha);
      if (!now) continue;
      const then = new Map((Array.isArray(r.dirty) ? r.dirty : []).map((d) => [d.path, d.hash ?? null]));
      const nowMap = new Map(now.map((d) => [d.path, d.hash]));
      changed = [...new Set([...then.keys(), ...nowMap.keys()])].filter((p) => !(then.has(p) && nowMap.has(p) && then.get(p) === nowMap.get(p))).sort();
    } else {
      const d = git(root, ['diff', '--name-only', '--relative', r.sha, target, '--', '.', ':!.ai']);
      if (d.status !== 0) continue;
      changed = d.stdout.split(/\r?\n/).filter(Boolean);
    }
    changed = changed.filter((f) => !isProseFile(f));
    const failed = r.result === 'pass' ? [] : (r.failed ?? []);
    const at = String(r.sha).slice(0, 8);
    if (r.result === 'pass' && !changed.length) return { state: 'covered', suite, receipt: r, changed, failed, reason: `the ${suite} suite passed at ${at}${r.sha === target ? '' : ', and no file that it reads changed since'}` };
    const why = r.result === 'pass' ? `the ${suite} suite passed at ${at}, and ${changed.length} file(s) changed since` : `the ${suite} suite failed at ${at}${failed.length ? ` (${failed.length} failed test(s))` : ', and the log names no failed test'}${changed.length ? `, and ${changed.length} file(s) changed since` : ''}`;
    return { state: 'partly', suite, receipt: r, changed, failed, reason: why };
  }
  return none(`no receipt of the ${suite} suite at a commit of this branch`);
}

/** One line of a coverage, for a brief or a result. */
export function coverageLine(c) {
  if (c.state === 'covered') return `${c.suite}: covered (${c.reason}): do not run it again`;
  if (c.state === 'not') return `${c.suite}: not covered (${c.reason})`;
  const more = (list) => `${list.slice(0, 5).join(', ')}${list.length > 5 ? `, and ${list.length - 5} more` : ''}`;
  return `${c.suite}: partly covered (${c.reason}): rerun only ${[c.failed.length ? `the failed tests ${more(c.failed)}` : null, c.changed.length ? `the tests of ${more(c.changed)}` : null].filter(Boolean).join(' and ') || 'what failed'} (profile affected), not the whole suite`;
}

// ---------------------------------------------------------------- whole runs of a stage

/**
 * The stage that runs now in the project: the running progress record that was written last.
 * Returns { slug, stage, slice, step, run } or null.
 */
export function runningStage(root) {
  let base;
  try { base = workflowsRoot(root); } catch { return null; }
  if (!existsSync(base)) return null;
  let best = null;
  let entries = [];
  try { entries = readdirSync(base, { withFileTypes: true }); } catch { return null; }
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const file = join(base, e.name, 'progress.json');
    if (!existsSync(file)) continue;
    let p;
    try { p = JSON.parse(readFileSync(file, 'utf8')); } catch { continue; }
    if (!p || p.status !== 'running' || !p.stage) continue;
    const t = Date.parse(p.updatedAt ?? '') || 0;
    if (!best || t > best.t) best = { t, slug: e.name, stage: p.stage, slice: p.slice ?? null, step: p.step?.n ?? null, run: p.run ?? null };
  }
  if (!best) return null;
  const { t, ...rest } = best;
  return rest;
}

const countFile = (root, slug) => join(runDir(root, slug), COUNT_FILE);

/** The lines of the count file of a workflow. */
export const readWholeRuns = (root, slug) => readJsonl(countFile(root, slug));

/** The whole runs of one stage of a slice since its last stage-done. */
export function wholeRunsOf(root, slug, stage, slice = null) {
  const rows = readWholeRuns(root, slug).filter((r) => r.stage === stage && (r.slice ?? null) === (slice ?? null));
  const last = rows.map((r, i) => (r.event === 'stage-done' ? i : -1)).filter((i) => i >= 0).at(-1) ?? -1;
  return rows.slice(last + 1).filter((r) => r.event === 'run');
}

/** Count one whole run of a suite in the stage that runs now. Returns the line, or null outside a stage. */
export function noteWholeRun(root, { suite, command, via, reason = null, stage = runningStage(root) } = {}, { now = nowIso() } = {}) {
  if (!stage?.slug || !stage.stage) return null;
  const line = { at: now, event: 'run', stage: stage.stage, slice: stage.slice ?? null, ...(stage.step != null ? { step: stage.step } : {}), suite, command: norm(command), via, ...(reason ? { reason } : {}) };
  try {
    if (!existsSync(join(root, AI_DIR, RUN_DIR))) appendRecord(join(root, AI_DIR, RUN_DIR, '.gitignore'), '# The files of this machine: never committed.\n*\n');
    appendRecord(countFile(root, stage.slug), `${JSON.stringify(line)}\n`);
  } catch { return null; }
  return line;
}

/** The end of a stage: its count starts again. Returns the whole runs that the stage made. */
export function closeWholeRuns(root, slug, stage, slice = null, { now = nowIso() } = {}) {
  const n = wholeRunsOf(root, slug, stage, slice).length;
  try {
    if (existsSync(runDir(root, slug)) || n) appendRecord(countFile(root, slug), `${JSON.stringify({ at: now, event: 'stage-done', stage, slice: slice ?? null, runs: n })}\n`);
  } catch { /* the next count reads one stage longer */ }
  return n;
}

/** The reason that a shell command gives for a whole run: `# wf: reason <text>`, or null. */
export const reasonOf = (command) => /#\s*wf:\s*reason\s+(\S[^\r\n]*)/i.exec(String(command ?? ''))?.[1]?.trim() ?? null;

/**
 * The suite whose whole, unfiltered command a shell command runs, or null. The command of the
 * suite must stand as a whole command: at the start or after `&&`, `||`, `;`, `|` or `(`, and
 * followed by the end, one of those, or a redirect. `npm test -- a.test.js` is filtered.
 */
export function wholeSuiteOf(profile, command) {
  const text = norm(String(command ?? '').replace(/#\s*wf:[^\r\n]*/gi, ''));
  if (!text) return null;
  for (const suite of WHOLE_SUITES) {
    const c = norm(profile?.[suite]?.command);
    if (!c) continue;
    let from = 0;
    for (;;) {
      const at = text.indexOf(c, from);
      if (at < 0) break;
      from = at + 1;
      const before = text.slice(0, at).trimEnd();
      const after = text.slice(at + c.length).trimStart();
      const startOk = !before || /(?:&&|\|\||[;|(])$/.test(before);
      const endOk = !after || /^(?:&&|\|\||[;|)]|\d?>|&>)/.test(after);
      if (startOk && endOk) return suite;
    }
  }
  return null;
}

/**
 * The verdict on one more whole run in the stage that runs now: { allow, warn, count, message }.
 * The count is of the runs before this one.
 */
export function wholeRunVerdict(count, { reason = null, suite } = {}) {
  const n = count + 1;
  const covered = 'Ask `profile covered <suite>` first: a covered suite does not run again; a partly covered one reruns only what failed and what changed (`profile affected`).';
  if (n >= WHOLE_RUN_BLOCK_AT && !reason) {
    return { allow: false, warn: false, count, message: `wf: this is whole run ${n} of a suite in this stage (the ${suite} suite). A whole run never repeats on code that a green run covered. ${covered} When this run is needed, give the reason on the command: \`<command>  # wf: reason <why>\`.` };
  }
  if (n >= WHOLE_RUN_WARN_AT) return { allow: true, warn: true, count, message: `wf: this is whole run ${n} of a suite in this stage (the ${suite} suite). ${covered} A fourth whole run needs \`# wf: reason <why>\` on the command.` };
  return { allow: true, warn: false, count, message: null };
}
