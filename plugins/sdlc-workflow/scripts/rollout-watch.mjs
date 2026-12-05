#!/usr/bin/env node
/**
 * scripts/rollout-watch.mjs — the watch of one stage of a staged or canary rollout
 * (reference/ship/_rollout.md, "The automatic path"). skills/wf/scripts/rollout-watch.mjs runs this script.
 *
 *   start <root> <slug> --run <run-id> --stage <stage>
 *       start the watch of the stage as a job (lib/jobs.mjs), one per ship run and stage, and
 *       print the job as JSON. The same call while the watch runs returns that job.
 *   check <root> --stage <stage>
 *       print the fields of the stage in .ai/ship-plan.md, what the watch would do with them,
 *       and what is missing. Writes nothing.
 *   show  <root> <slug> --run <run-id>
 *       print the receipts of the watches of the run.
 *   watch <root> <slug> --run <run-id> --stage <stage>
 *       the loop itself, which the job runs: it runs `analysis.cmd` on the cadence of the stage
 *       until the window ends, and writes each reading and each decision to the receipts.
 *
 * The receipts: the `rollout-watch` list of the ship run record (09-ship-run-<run-id>.md), one
 * entry per stage, and every reading in .ai/run/<slug>/rollout/<run-id>-<stage>.jsonl.
 *
 * It rolls back only when all of these hold: the environment of the stage is marked
 * `auto-rollback: allowed` in `ship-environments` of the plan; the reading is fresh, with at least
 * the minimum observations; and the threshold is crossed within the window. The trigger is
 * written to the run record before `rollback-cmd` runs, so a second trigger or a restart never
 * rolls back twice. No data, stale data or too few observations is not a signal: the stage
 * holds for the person. Without `auto-rollback: allowed`, a breach holds the stage.
 *
 * The exit code of the watch is its outcome: 0 the window passed, 3 the stage holds for the
 * person, 4 rolled back and verified, 5 the rollback or its verification failed (the person
 * takes over with the runbook), 2 a usage or plan error.
 */
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { appendRecord } from '../lib/atomic-write.mjs';
import { startJob } from '../lib/jobs.mjs';
import { readShipPlan } from '../lib/last-mile.mjs';
import { isMainModule, runShell } from '../lib/proc.mjs';
import { readDoc, updateFields } from '../lib/records.mjs';
import { runDir, workflowDir } from '../lib/records-root.mjs';

const SELF = fileURLToPath(import.meta.url);
const iso = (ms = Date.now()) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const safe = (s) => String(s ?? '').replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 60) || 'stage';

export const EXIT = Object.freeze({ pass: 0, usage: 2, hold: 3, 'rolled-back': 4, escalated: 5 });
/** The readings that the run record keeps for each stage; the jsonl file keeps all of them. */
export const KEPT_READINGS = 20;
/** The time a job of the watch may run after its window: the rollback and its verification. */
export const AFTER_WINDOW_MS = 45 * 60 * 1000;
const ANALYSIS_TIMEOUT_MS = 5 * 60 * 1000;
const ROLLBACK_TIMEOUT_MS = 30 * 60 * 1000;
const VERIFY_TIMEOUT_MS = 10 * 60 * 1000;

const num = (v) => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const str = (v) => String(v ?? '').trim();

// ---------------------------------------------------------------- the plan

/**
 * The fields of one stage, from `rollout-stage-checks.<stage>` of the plan (Block E), with the
 * plan-wide `rollback-cmd`, `rollback-verify-cmd` and `irreversible-steps` as defaults.
 * Returns `{ cfg, missing }`: `missing` names each field that the watch needs and the plan lacks.
 */
export function stageConfig(plan, stage) {
  const checks = plan?.['rollout-stage-checks'] ?? {};
  const raw = (Array.isArray(checks) ? checks.find((c) => str(c?.stage) === str(stage)) : checks[stage]) ?? null;
  const a = raw?.analysis ?? {};
  const t = a.threshold ?? {};
  const cfg = {
    stage: str(stage),
    artifact: str(raw?.artifact),
    environment: str(raw?.environment),
    analysis: {
      cmd: str(a.cmd),
      windowMinutes: num(a['window-minutes']),
      cadenceSeconds: num(a['cadence-seconds']) ?? 60,
      freshnessSeconds: num(a['freshness-seconds']),
      minObservations: num(a['min-observations']),
      threshold: { above: num(t.above), below: num(t.below) },
    },
    rollbackCmd: str(raw?.['rollback-cmd'] ?? plan?.['rollback-cmd']),
    rollbackVerifyCmd: str(raw?.['rollback-verify-cmd'] ?? plan?.['rollback-verify-cmd']),
    reversibleSteps: Array.isArray(raw?.['reversible-steps']) ? raw['reversible-steps'].map(str).filter(Boolean) : [],
  };
  const missing = [];
  if (!raw) missing.push(`rollout-stage-checks.${stage}`);
  else {
    if (!cfg.environment) missing.push('environment');
    if (!cfg.analysis.cmd) missing.push('analysis.cmd');
    if (!(cfg.analysis.windowMinutes > 0)) missing.push('analysis.window-minutes');
    if (!(cfg.analysis.freshnessSeconds > 0)) missing.push('analysis.freshness-seconds');
    if (!(cfg.analysis.minObservations >= 1)) missing.push('analysis.min-observations');
    if (cfg.analysis.threshold.above === null && cfg.analysis.threshold.below === null) missing.push('analysis.threshold.above or .below');
  }
  return { cfg, missing };
}

/** True only when the environment is marked `auto-rollback: allowed` in `ship-environments` of the plan. */
export function autoAllowed(plan, environment) {
  const envs = Array.isArray(plan?.['ship-environments']) ? plan['ship-environments'] : [];
  const env = envs.find((e) => str(e?.name) === str(environment));
  return str(env?.['auto-rollback']) === 'allowed';
}

/**
 * What the watch may do on a breach: `rollback` needs `auto-rollback: allowed`, a rollback
 * command, a verify command, and the reversal among the steps the plan marks reversible
 * (a stage that names none is not reversible by the watch). Else `watch-only`, with the reason.
 */
export function authority(plan, cfg) {
  if (!autoAllowed(plan, cfg.environment)) return { mode: 'watch-only', reason: `the environment ${cfg.environment || '(none)'} is not marked auto-rollback: allowed` };
  if (!cfg.rollbackCmd) return { mode: 'watch-only', reason: 'the stage has no rollback-cmd' };
  if (!cfg.rollbackVerifyCmd) return { mode: 'watch-only', reason: 'the stage has no rollback-verify-cmd' };
  if (!cfg.reversibleSteps.length) return { mode: 'watch-only', reason: 'the stage names no reversible-steps' };
  return { mode: 'rollback', reason: null };
}

// ---------------------------------------------------------------- the decision

/**
 * One reading from the output of `analysis.cmd`: its last line that parses as a JSON object with
 * a numeric `value`. `observations` and `observed-at` (or `observedAt`) come with it. Null when
 * there is none.
 */
export function parseReading(stdout) {
  const lines = String(stdout ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).reverse();
  for (const l of lines) {
    if (!l.startsWith('{')) continue;
    let o;
    try { o = JSON.parse(l); } catch { continue; }
    const value = num(o?.value);
    if (value === null) continue;
    return { value, observations: num(o.observations), observedAt: str(o['observed-at'] ?? o.observedAt) || null };
  }
  return null;
}

/**
 * The verdict of one reading: `no-data` (no reading), `stale` (its data is older than the
 * freshness of the stage, or has no time), `too-few` (fewer observations than the minimum),
 * `breach` (the threshold is crossed) or `ok`. Only `breach` is a signal.
 */
export function judge(cfg, reading, now = Date.now()) {
  if (!reading) return { verdict: 'no-data', reason: 'the analysis gave no reading' };
  const at = Date.parse(reading.observedAt ?? '');
  if (!Number.isFinite(at)) return { verdict: 'stale', reason: 'the reading has no observed-at time' };
  const age = Math.round((now - at) / 1000);
  if (age > cfg.analysis.freshnessSeconds) return { verdict: 'stale', reason: `the data is ${age} s old; the stage accepts ${cfg.analysis.freshnessSeconds} s` };
  if (reading.observations === null || reading.observations < cfg.analysis.minObservations) {
    return { verdict: 'too-few', reason: `${reading.observations ?? 'no'} observations; the stage needs ${cfg.analysis.minObservations}` };
  }
  const { above, below } = cfg.analysis.threshold;
  if (above !== null && reading.value > above) return { verdict: 'breach', reason: `${reading.value} is above the threshold ${above}` };
  if (below !== null && reading.value < below) return { verdict: 'breach', reason: `${reading.value} is below the threshold ${below}` };
  return { verdict: 'ok', reason: null };
}

/** The id of the trigger of a stage: one automatic rollback per ship run and stage. */
export const triggerId = (runId, stage) => `rollout:${runId}:${stage}`;

/**
 * The next action of the watch, from the verdict of the newest reading and the receipt so far.
 *   `rollback`  a breach, the watch may roll back, and the stage has no trigger yet
 *   `hold`      a breach without the authority, or a breach after a trigger; or the window ended
 *               with no sufficient reading, or with the last reading insufficient
 *   `pass`      the window ended and the readings held
 *   `continue`  the window is still open
 */
export function decide({ verdict, mode, trigger = null, now, endsAt, sufficient = 0, lastVerdict = null }) {
  if (verdict === 'breach' && now > endsAt) return { action: 'hold', reason: 'the threshold was crossed after the window ended: the person decides' };
  if (verdict === 'breach') {
    if (trigger) return { action: 'hold', reason: `the stage was already rolled back once (${trigger.id}): a second breach goes to the person` };
    if (mode !== 'rollback') return { action: 'hold', reason: 'the threshold was crossed; the watch only watches here, so the stage holds for the person' };
    return { action: 'rollback', reason: 'the threshold was crossed on fresh data with enough observations' };
  }
  if (now < endsAt) return { action: 'continue', reason: null };
  const last = lastVerdict ?? verdict;
  if (!sufficient) return { action: 'hold', reason: 'the window ended with no fresh reading of enough observations: that is not a pass' };
  if (last !== 'ok') return { action: 'hold', reason: `the window ended on a reading that was ${last}` };
  return { action: 'pass', reason: null };
}

// ---------------------------------------------------------------- the receipts

const RUN_RECORD = (runId) => `09-ship-run-${runId}.md`;
export const readingsFile = (root, slug, runId, stage) => join(runDir(root, slug), 'rollout', `${safe(runId)}-${safe(stage)}.jsonl`);

/** The entry of one stage in the `rollout-watch` list of the run record, or null. */
export function receiptOf(fm, stage) {
  const list = Array.isArray(fm?.['rollout-watch']) ? fm['rollout-watch'] : [];
  return list.find((e) => str(e?.stage) === str(stage)) ?? null;
}

/** Change the entry of one stage in the run record; `change(entry)` edits it in place. False when the record is missing. */
export function writeReceipt(root, slug, runId, stage, change) {
  const dir = workflowDir(root, slug);
  if (!readDoc(dir, RUN_RECORD(runId))?.frontmatter) return false;
  updateFields(dir, RUN_RECORD(runId), (fm) => {
    const list = Array.isArray(fm['rollout-watch']) ? fm['rollout-watch'] : [];
    let e = list.find((x) => str(x?.stage) === str(stage));
    if (!e) { e = { stage: str(stage) }; list.push(e); }
    change(e);
    fm['rollout-watch'] = list;
  });
  return true;
}

function appendLine(file, obj) {
  appendRecord(file, `${JSON.stringify(obj)}\n`);
}

// ---------------------------------------------------------------- the loop

const defaultExec = (command, { cwd, timeoutMs }) => {
  const r = runShell(command, { cwd, timeoutMs });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '', timedOut: Boolean(r.timedOut) };
};
const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * The watch of one stage. Every effect is injectable: `exec(command, { cwd, timeoutMs })`,
 * `sleep(ms)`, `clock()`, `plan` and `record` (`{ read(), write(change) }`) for tests.
 * Returns `{ outcome, reason }`, the outcome one of pass, hold, rolled-back, escalated.
 */
export async function watchStage({ root, slug, runId, stage, plan = readShipPlan(root), exec = defaultExec, sleep = defaultSleep, clock = Date.now, record = null, log = null } = {}) {
  const { cfg, missing } = stageConfig(plan, stage);
  const rec = record ?? {
    read: () => receiptOf(readDoc(workflowDir(root, slug), RUN_RECORD(runId))?.frontmatter, stage),
    write: (change) => writeReceipt(root, slug, runId, stage, change),
  };
  const lines = log ?? ((obj) => appendLine(readingsFile(root, slug, runId, stage), obj));
  if (missing.length) {
    const reason = `the plan lacks ${missing.join(', ')} for the stage ${stage}`;
    rec.write((e) => Object.assign(e, { outcome: 'hold', reason, 'ended-at': iso(clock()) }));
    return { outcome: 'hold', reason };
  }
  const auth = authority(plan, cfg);
  const prior = rec.read();
  const startedMs = Date.parse(prior?.['started-at'] ?? '') || clock();
  const endsAt = startedMs + cfg.analysis.windowMinutes * 60_000;

  // A watch that starts again after a rollback that was cut off does not run the rollback again:
  // it verifies, and the person takes over when the verification fails.
  if (prior?.trigger && prior.trigger.state === 'started') return finishRollback({ cfg, root, rec, lines, exec, clock, resumed: true });
  if (prior?.outcome && prior.outcome !== 'watching') return { outcome: prior.outcome, reason: prior.reason ?? 'the watch of this stage already ended' };

  rec.write((e) => Object.assign(e, {
    environment: cfg.environment, ...(cfg.artifact ? { artifact: cfg.artifact } : {}), mode: auth.mode, ...(auth.reason ? { 'mode-reason': auth.reason } : {}),
    'started-at': iso(startedMs), 'ends-at': iso(endsAt), outcome: 'watching',
  }));
  let sufficient = Number(prior?.sufficient ?? 0);
  let lastVerdict = null;
  for (;;) {
    const now = clock();
    const r = exec(cfg.analysis.cmd, { cwd: root, timeoutMs: ANALYSIS_TIMEOUT_MS });
    const reading = r.status === 0 ? parseReading(r.stdout) : null;
    const j = r.status === 0 ? judge(cfg, reading, now) : { verdict: 'no-data', reason: r.timedOut ? 'the analysis timed out' : `the analysis exited ${r.status}` };
    if (j.verdict === 'ok' || j.verdict === 'breach') sufficient += 1;
    lastVerdict = j.verdict;
    const entry = { at: iso(now), verdict: j.verdict, ...(reading ?? {}), ...(j.reason ? { reason: j.reason } : {}) };
    lines({ kind: 'reading', stage, ...entry });
    const d = decide({ verdict: j.verdict, mode: auth.mode, trigger: rec.read()?.trigger ?? null, now, endsAt, sufficient, lastVerdict });
    rec.write((e) => {
      const kept = Array.isArray(e.readings) ? e.readings : [];
      e.readings = [...kept, entry].slice(-KEPT_READINGS);
      e['reading-count'] = Number(e['reading-count'] ?? 0) + 1;
      e.sufficient = sufficient;
    });
    if (d.action === 'continue') { await sleep(cfg.analysis.cadenceSeconds * 1000); continue; }
    lines({ kind: 'decision', stage, at: iso(clock()), action: d.action, reason: d.reason });
    if (d.action === 'pass' || d.action === 'hold') {
      rec.write((e) => Object.assign(e, { outcome: d.action, ...(d.reason ? { reason: d.reason } : {}), 'ended-at': iso(clock()) }));
      return { outcome: d.action, reason: d.reason };
    }
    // The rollback: the trigger is written before the command runs. A write that fails rolls nothing back.
    const id = triggerId(runId, stage);
    let wrote = false;
    try {
      wrote = rec.write((e) => {
        if (e.trigger) throw new Error('a trigger is already recorded');
        e.trigger = { id, at: iso(clock()), reading: entry, state: 'started' };
      }) !== false;
    } catch { wrote = false; }
    if (!wrote) {
      const reason = 'the trigger could not be recorded before the rollback, so nothing was rolled back';
      rec.write((e) => Object.assign(e, { outcome: 'hold', reason, 'ended-at': iso(clock()) }));
      return { outcome: 'hold', reason };
    }
    lines({ kind: 'trigger', stage, id, at: iso(clock()) });
    const rb = exec(cfg.rollbackCmd, { cwd: root, timeoutMs: ROLLBACK_TIMEOUT_MS });
    rec.write((e) => { e.trigger['rollback-exit'] = rb.status ?? null; });
    lines({ kind: 'rollback', stage, id, exit: rb.status ?? null, at: iso(clock()) });
    if (rb.status !== 0) {
      const reason = `rollback-cmd exited ${rb.status ?? 'without a code'}: the person takes over with the runbook (/wf ship ${slug} rollback ${runId})`;
      rec.write((e) => { e.trigger.state = 'rollback-failed'; Object.assign(e, { outcome: 'escalated', reason, 'ended-at': iso(clock()) }); });
      return { outcome: 'escalated', reason };
    }
    return finishRollback({ cfg, root, rec, lines, exec, clock, slug, runId });
  }
}

function finishRollback({ cfg, root, rec, lines, exec, clock, resumed = false, slug = '<slug>', runId = '<run-id>' }) {
  const v = exec(cfg.rollbackVerifyCmd, { cwd: root, timeoutMs: VERIFY_TIMEOUT_MS });
  lines({ kind: 'verify', stage: cfg.stage, exit: v.status ?? null, resumed, at: iso(clock()) });
  if (v.status === 0) {
    const reason = resumed ? 'a rollback that was cut off is verified: the prior state is live' : 'rolled back, and the prior state is verified';
    rec.write((e) => { e.trigger.state = 'done'; e.trigger['verify-exit'] = 0; Object.assign(e, { outcome: 'rolled-back', reason, 'ended-at': iso(clock()) }); });
    return { outcome: 'rolled-back', reason };
  }
  const reason = `rollback-verify-cmd exited ${v.status ?? 'without a code'}: the automation stops, and the person takes over with the runbook (/wf ship ${slug} rollback ${runId})`;
  rec.write((e) => { e.trigger.state = 'verify-failed'; e.trigger['verify-exit'] = v.status ?? null; Object.assign(e, { outcome: 'escalated', reason, 'ended-at': iso(clock()) }); });
  return { outcome: 'escalated', reason };
}

// ---------------------------------------------------------------- the commands

/** Start the watch of a stage as a job: one per ship run and stage. */
export function startWatch(root, slug, runId, stage, { plan = readShipPlan(root), start = startJob } = {}) {
  if (!plan) return { ok: false, error: 'there is no .ai/ship-plan.md', fix: 'The person writes the plan with /wf project ship-plan init.' };
  const { cfg, missing } = stageConfig(plan, stage);
  if (missing.length) return { ok: false, error: `the plan lacks ${missing.join(', ')} for the stage ${stage}`, fix: 'Walk this stage by hand (ship/_rollout.md, The walk), or the person adds the fields with /wf project ship-plan edit.' };
  if (!readDoc(workflowDir(root, slug), RUN_RECORD(runId))?.frontmatter) {
    return { ok: false, error: `no run record ${RUN_RECORD(runId)}`, fix: 'Write the run record as it stands (status: awaiting-input) before the watch starts, then start it again.' };
  }
  const job = start(root, slug, {
    argv: [process.execPath, SELF, 'watch', root, slug, '--run', runId, '--stage', stage],
    key: `rollout-watch ${slug} ${runId} ${stage}`,
    by: 'ship',
    name: `rollout-${safe(stage)}`,
    cwd: root,
    maxMs: cfg.analysis.windowMinutes * 60_000 + AFTER_WINDOW_MS,
  });
  return { ok: true, job: { id: job.id ?? null, state: job.state, existing: Boolean(job.existing), log: job.log ?? null }, mode: authority(plan, cfg), endsInMinutes: cfg.analysis.windowMinutes };
}

function flags(rest) {
  const f = {};
  const pos = [];
  for (let i = 0; i < rest.length; i += 1) {
    if (rest[i].startsWith('--')) { f[rest[i].slice(2)] = rest[i + 1]; i += 1; } else pos.push(rest[i]);
  }
  return { f, pos };
}

const USAGE = 'usage: rollout-watch.mjs start|watch <root> <slug> --run <run-id> --stage <stage> | check <root> --stage <stage> | show <root> <slug> --run <run-id>';

export async function main(argv = process.argv.slice(2)) {
  const [cmd, rootArg, ...rest] = argv;
  if (!cmd || !rootArg) { process.stderr.write(`${USAGE}\n`); return EXIT.usage; }
  const root = resolve(rootArg);
  const { f, pos } = flags(rest);
  const out = (o) => process.stdout.write(`${JSON.stringify(o, null, 2)}\n`);
  if (cmd === 'check') {
    if (!f.stage) { process.stderr.write(`${USAGE}\n`); return EXIT.usage; }
    const plan = readShipPlan(root);
    if (!plan) { out({ ok: false, error: 'there is no .ai/ship-plan.md' }); return 1; }
    const { cfg, missing } = stageConfig(plan, f.stage);
    out({ ok: missing.length === 0, stage: cfg, missing, authority: authority(plan, cfg) });
    return missing.length ? 1 : 0;
  }
  const slug = pos[0];
  if (!slug || !f.run) { process.stderr.write(`${USAGE}\n`); return EXIT.usage; }
  if (cmd === 'show') {
    const fm = readDoc(workflowDir(root, slug), RUN_RECORD(f.run))?.frontmatter;
    out({ ok: Boolean(fm), run: f.run, 'rollout-watch': fm?.['rollout-watch'] ?? [] });
    return fm ? 0 : 1;
  }
  if (!f.stage) { process.stderr.write(`${USAGE}\n`); return EXIT.usage; }
  if (cmd === 'start') {
    const r = startWatch(root, slug, f.run, f.stage);
    out(r);
    return r.ok ? 0 : 1;
  }
  if (cmd === 'watch') {
    const r = await watchStage({ root, slug, runId: f.run, stage: f.stage });
    process.stdout.write(`rollout watch ${f.stage}: ${r.outcome}${r.reason ? ` (${r.reason})` : ''}\n`);
    return EXIT[r.outcome] ?? 1;
  }
  process.stderr.write(`${USAGE}\n`);
  return EXIT.usage;
}

if (isMainModule(import.meta.url)) {
  process.exitCode = await main();
}
