// Where a workflow stands, as data: the list of workflows, the status of one workflow, and the
// brief block of `status --brief`. The CLI (scripts/wf.mjs) prints these; the library
// (lib/wf-api.mjs) returns them from `wf.status.summary()`.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { hookErrorLogPath } from './error-log.mjs';
import { machineName } from './home.mjs';
import { lastInteraction, readAway } from './presence.mjs';
import { linkedProject, workflowDir } from './records-root.mjs';
import { recordsLogTail } from './records-sync.mjs';
import { standingRule } from './standing.mjs';
import { readSuiteReceipts } from './suite-runs.mjs';
import { readWatchEventsAfter, watchEventsPath } from './watch-events.mjs';
import { carriedFromBase, carriedInto, carriedOutOf, knownRedsOf, readCarried, readUnplaced } from './carried-reds.mjs';
import { readChecks } from './slice-checks.mjs';
import { aggregateCost, readCostRows, rebookedEntries, stageContexts } from './cost-ledger.mjs';
import { openDeferrals } from './deferrals.mjs';
import { driveClass } from './drive-class.mjs';
import { progressOf, readDriverOutcome } from './progress.mjs';
import { INDEX_NAME, frontmatterOfDoc, listDocs } from './records.mjs';
import { limitsOf } from './limits.mjs';
import { packetSteps, rosterEntries } from './roster.mjs';
import { SLICE_STAGES, SMALL_STAGE_FILES, STAGE_FILES, stageFileOf } from './stage-done.mjs';
import { smallSlices } from './small-path.mjs';
import { gitSteps, lastSlice, planDocOf, readSteps, whereLine, whereOf } from './steps.mjs';
import { TERMINAL_WORKFLOW_STATUSES, scanWorkflowIndexes } from './workflow-index.mjs';
import { SLICE_DONE } from './enums.mjs';
import { acceptCloses, sliceDeferrals } from './verify-gate.mjs';
import { unheldAsks } from './issue-asks.mjs';

// A record by its old file name, in either layout.
const frontmatterOf = (dir, name) => frontmatterOfDoc(dir, name);

/** The git answers of the step record for a workflow: the branch of each row, its base for the patch search. */
export const stepGit = (projectRoot, dir) => gitSteps(projectRoot, { base: frontmatterOfDoc(dir, INDEX_NAME)?.['base-branch'] ?? null });

/** A workflow, or the packet of a list, is stale after this many days with no change of its index. */
export const STALE_DAYS = 7;
/** The whole days since `updatedAt` when they are past STALE_DAYS, else null. */
export function staleDays(updatedAt, now = Date.now()) {
  const t = Date.parse(updatedAt ?? '');
  return Number.isFinite(t) && now - t > STALE_DAYS * 86_400_000 ? Math.floor((now - t) / 86_400_000) : null;
}
const DONE = TERMINAL_WORKFLOW_STATUSES;

// An index of an older workflow names a stage that is now a phase of another stage.
const OLD_STAGE_FILE = { shape: '02-shape.md', handoff: '08-handoff.md' };

export const count = (v) => (Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 0);

function groupOf(fm) {
  const status = String(fm.status ?? '');
  if (DONE.has(status)) return 'completed';
  if (status === 'awaiting-input' || count(fm['open-questions']) > 0) return 'blocked';
  return 'active';
}

function summaryOf(w, now) {
  const fm = w.frontmatter ?? {};
  const updated = Date.parse(fm['updated-at'] ?? '');
  return {
    slug: w.slug,
    title: fm.title ?? null,
    status: fm.status ?? null,
    group: w.classification === 'invalid' ? 'invalid' : groupOf(fm),
    invalid: w.invalidReason ?? null,
    stage: fm['current-stage'] ?? null,
    selectedSlice: fm['selected-slice'] ?? null,
    workflowType: fm['workflow-type'] ?? 'standard',
    branch: w.branch,
    updatedAt: fm['updated-at'] ?? null,
    stale: Number.isFinite(updated) && now - updated > STALE_DAYS * 86_400_000,
    openQuestions: count(fm['open-questions']),
    // One precedence everywhere: the next step of the stages first, then the readiness route.
    next: fm['next-invocation'] ?? fm['recommended-next-invocation'] ?? null,
    progress: w.workflowDir ? progressOf(w.workflowDir, w.directorySlug ?? w.slug, { now }) : null,
  };
}

/**
 * The cost of a workflow: the sum of its cost rows, or null when it has none. Rows of the old
 * hook book the same sub-agent usage again in every row; their sum is false, so a workflow with
 * such rows has no total, only a note that names the repair (the same detector as the cost
 * basis of the campaign plan).
 */
export function costSummary(dir) {
  const rows = readCostRows(dir);
  if (!rows.length) return null;
  // The stage contexts (start, peak and carry-in prompt of each stage run) read the main
  // usage only, so they stand when the sub-agent entries cannot be summed.
  const contexts = stageContexts(rows);
  const withContexts = (o) => (contexts ? { ...o, contexts } : o);
  const rebooked = rebookedEntries(rows);
  if (rebooked) {
    return withContexts({
      total: null, byKey: null, rebooked,
      note: `No cost total: ${rebooked} sub-agent entries of the cost rows book again a usage that an earlier row booked. The rows must be repaired: scripts/cost-rebuild.mjs rebuilds them from the transcripts.`,
    });
  }
  return withContexts(aggregateCost(rows));
}

/**
 * The slices of the roster, each with its roster status, its depends-on, the status of each
 * stage record, the verify result and convergence, and what a driver needs to take a slice that
 * was added during its run: `uxImpact` and `complexity` of the slice record, `fresh` (no stage
 * record yet), and `carriedAt` / `planAt` (an issue carried into the slice after its plan).
 * A relaunched driver reads the build of each slice from it too: `implementAt` (the newest step or
 * implement write), and `firstStepSha` / `lastStepSha` of the newest run of its steps.
 */
export function sliceRows(dir) {
  const sliceFm = frontmatterOf(dir, '03-slice.md');
  const index = frontmatterOf(dir, INDEX_NAME) ?? {};
  let stepRows = [];
  try { stepRows = readSteps(dir); } catch { stepRows = []; }
  return (Array.isArray(sliceFm?.slices) ? sliceFm.slices : []).map((s) => {
    const name = typeof s === 'string' ? s : s?.slug;
    const row = { slice: name, roster: typeof s === 'string' ? null : s?.status ?? null };
    // The walk runs a slice after these. A driver reads them again between slices.
    row.dependsOn = (Array.isArray(s?.['depends-on']) ? s['depends-on'] : []).map(String);
    const fms = {};
    for (const [stage, prefix] of SLICE_STAGES) { fms[stage] = frontmatterOf(dir, stageFileOf(dir, prefix, name)); row[stage] = fms[stage]?.status ?? null; }
    // The verify result and its convergence, so a reader needs no loop over the verify records.
    const v = frontmatterOf(dir, stageFileOf(dir, '06-verify', name));
    row.result = v?.result ?? null;
    row.convergence = v?.convergence ?? null;
    const rec = frontmatterOf(dir, `03-slice-${name}.md`);
    row.uxImpact = rec?.['ux-impact'] ?? null;
    row.complexity = (typeof s === 'string' ? null : s?.complexity) ?? rec?.complexity ?? null;
    row.fresh = SLICE_STAGES.every(([stage]) => !fms[stage]) && !v;
    // A change of the criteria or the scope (a split, a merge: scope-at) is a carry for the plan:
    // a plan older than either is written again before the implement.
    const changedAt = [rec?.['carried-at'], rec?.['scope-at']].filter(Boolean).map(String).sort().at(-1);
    row.carriedAt = changedAt ?? null;
    const estimate = (typeof s === 'string' ? null : s?.['estimated-steps']) ?? rec?.['estimated-steps'] ?? null;
    if (estimate != null) row.estimatedSteps = estimate;
    row.planAt = fms.plan?.['updated-at'] ?? null;
    Object.assign(row, buildOf(stepRows.filter((r) => r.slice === name), fms.implement));
    // An implement or a verify that routed back to plan, newer than the plan: a driver writes the plan
    // again first. A slice that is closed routes nowhere.
    const back = SLICE_DONE.has(String(row.roster)) ? null : routeBackOf(fms.implement, row.planAt) ?? routeBackOf(v, row.planAt, 'verify');
    if (back) Object.assign(row, back);
    // Whether the accept of a verify closed it: a driver copies the answer and does not judge the record.
    // A slice that the roster already calls complete stays closed.
    if (String(v?.['accepted-by'] ?? '').trim() && v.result !== 'pass') {
      row.verifyAccepted = v.result !== 'blocked-runtime-evidence-missing' && (row.roster === 'complete' || (acceptCloses(v, index, name) && !sliceDeferrals(index, name).length));
    }
    if (rec?.['made-for']) row.madeFor = rec['made-for'];
    // A change set or the person added or removed the slice during a run: a running driver takes it so.
    if (typeof s === 'object' && s?.['changed-by']) row.changedBy = String(s['changed-by']);
    return row;
  });
}

/**
 * The route back of an implement or a verify record that is newer than the plan:
 * `{ routeBack: 'plan', routeBackAt, routeBackWhy }`, or null. A record marks it with
 * `route-back: plan` or the tag `route-back-plan`; an implement also with `next-command: wf-plan`
 * (in a verify that names the plan of the next slice). A complete implement and a verify that
 * passed route nowhere.
 */
export function routeBackOf(fm, planAt, stage = 'implement') {
  if (!fm || (stage === 'verify' ? fm.result === 'pass' : fm.status === 'complete')) return null;
  const tags = Array.isArray(fm.tags) ? fm.tags.map(String) : [];
  const marked = fm['route-back'] === 'plan' || tags.includes('route-back-plan') || (stage === 'implement' && fm['next-command'] === 'wf-plan');
  if (!marked) return null;
  const at = fm['updated-at'] ? String(fm['updated-at']) : null;
  const plan = Date.parse(planAt ?? '');
  if (at && !Number.isNaN(plan) && !(Date.parse(at) > plan)) return null;
  const route = Array.isArray(fm['recommended-routes']) ? fm['recommended-routes'].find((r) => r?.reason) : null;
  const why = route?.reason ? String(route.reason) : stage === 'verify' ? 'the verify found that the plan falls short' : null;
  return { routeBack: 'plan', routeBackAt: at, routeBackWhy: why };
}

/**
 * The build of one slice from its step rows: the newest run of steps (the open run, else the run
 * that the last `complete` closed), its first and last commit, and the time of the newest write.
 */
function buildOf(rows, implementFm) {
  const ends = rows.map((r, i) => (r.event === 'complete' ? i : -1)).filter((i) => i >= 0);
  const last = ends.at(-1) ?? -1;
  const open = rows.slice(last + 1).some((r) => r.event === 'done' || r.event === 'start');
  const from = open ? last + 1 : (ends.at(-2) ?? -1) + 1;
  const to = open ? rows.length : last + 1;
  const shas = rows.slice(from, to).filter((r) => r.event === 'done' && !r.noChange && (r.sha || r.head)).map((r) => r.sha ?? r.head);
  const done = rows.filter((r) => (r.event === 'done' || r.event === 'complete') && r.at).map((r) => r.at);
  const times = [...done, implementFm?.['updated-at']].filter((t) => t && !Number.isNaN(Date.parse(t))).sort((a, b) => Date.parse(a) - Date.parse(b));
  return {
    implementAt: times.at(-1) ?? null,
    firstStepSha: shas[0] ?? null,
    lastStepSha: (!open && last >= 0 ? rows[last].sha : null) ?? shas.at(-1) ?? null,
  };
}

/** The steps of the workflow against the limits of the project: { maxSteps, maxSlices, budgetSteps, steps, open, unknown }. */
function sizeOf(root, dir) {
  const limits = limitsOf(root);
  const entries = rosterEntries(dir);
  if (!entries) return { ...limits, steps: null, open: null, unknown: [] };
  const s = packetSteps(dir, entries, limits);
  return { maxSteps: limits.maxSteps, maxSlices: limits.maxSlices, budgetSteps: limits.budgetSteps, steps: s.steps, open: entries.filter((e) => !SLICE_DONE.has(String(e.status))).length, unknown: s.unknown };
}

/** The slug-wide review (its verdict and the commit it reviewed) and the issues already investigated. */
function reviewAndIssues(dir) {
  const r = frontmatterOf(dir, '07-review.md');
  let names = [];
  try { names = listDocs(dir); } catch { names = []; }
  const issueRecords = names.map((n) => /^05i-issue-(.+)\.md$/.exec(n)?.[1]).filter(Boolean).sort();
  // An issue that a placement left with the person and no held question carries: the end of a slice holds it.
  const asks = issueRecords.length ? unheldAsks(dir).map((a) => a.issue) : [];
  return { review: r ? { verdict: r.verdict ?? null, reviewedHead: r['reviewed-head'] ?? null, at: r['updated-at'] ?? null, fixSteps: Number.isInteger(r['fix-steps']) ? r['fix-steps'] : null } : null, issueRecords, ...(asks.length ? { unheldAsks: asks } : {}) };
}

export async function statusOf(root, slug = null, now = Date.now()) {
  const workflows = await scanWorkflowIndexes({ projectRoot: root });
  if (!slug) {
    const list = workflows.map((w) => summaryOf(w, now));
    // What changed since the person's last interaction on this computer, first (null when none).
    let away = null;
    try { away = sinceAway(root, list.filter((x) => x.group !== 'invalid'), { now }); } catch { away = null; }
    return { ...(away ? { sinceAway: away } : {}), workflows: list };
  }
  const w = workflows.find((x) => x.slug === slug || x.directorySlug === slug);
  if (!w) return { error: `Workflow ${slug} not found.` };
  const dir = w.workflowDir;
  const summary = summaryOf(w, now);
  const small = summary.workflowType === 'small';
  const perSlice = Object.fromEntries(SLICE_STAGES);
  const stages = Object.entries(small ? SMALL_STAGE_FILES : STAGE_FILES).map(([stage, names]) => {
    const files = !small && perSlice[stage] && summary.selectedSlice ? [stageFileOf(dir, perSlice[stage], summary.selectedSlice)] : names(summary.selectedSlice);
    const fms = files.map((f) => frontmatterOf(dir, f));
    const at = fms.findLastIndex(Boolean);
    const fm = at < 0 ? null : fms[at];
    // A stage with a file still to write is in progress, whatever its first file says.
    const status = !fm ? null : at === files.length - 1 ? fm.status ?? null : 'in-progress';
    return { stage, file: at < 0 ? files[0] ?? null : files[at], files, present: !!fm, status, updatedAt: fm?.['updated-at'] ?? null };
  });
  // A small workflow keeps its slices in its one note: each is defined, or complete with its commit.
  const slices = small ? smallSlices(frontmatterOf(dir, '01-small.md')).map((x) => ({ slice: x.slug, roster: x.status, commit: x.commit, result: null, convergence: null })) : sliceRows(dir);
  const current = small ? '01-small.md' : OLD_STAGE_FILE[summary.stage] ?? stages.find((x) => x.stage === summary.stage)?.file;
  const currentFm = current ? frontmatterOf(dir, current) : null;
  const out = {
    workflow: summary,
    stages,
    slices,
    // Every slice, closed ones too: a reader that copies the rows sees whether it has them all.
    sliceTotal: slices.length,
    ...reviewAndIssues(dir),
    // The limits of the project, and the steps that this workflow holds against them.
    size: sizeOf(root, dir),
    cost: costSummary(dir),
    // The reds that slices carry: owed by a slice of this workflow, carried out to a later slice, red at the base.
    carried: carriedSummary(dir),
    // What a driver may do with the workflow: its class, the block and the route (lib/drive-class.mjs).
    drive: driveClass(dir, w.frontmatter ?? frontmatterOf(dir, INDEX_NAME)),
    // The last driver run on this machine: where it stopped, why, and how to resume.
    lastRun: lastRunOf(dir, root, summary.progress),
    // Why the last run stopped, in two or three lines, when it stopped (null while it runs).
    stopped: summary.progress?.state === 'running' ? null : lastFailureOf(root, w.directorySlug ?? w.slug, { now }),
    next: {
      file: current ?? null,
      invocation: currentFm?.['next-invocation'] ?? summary.next,
      routes: currentFm?.['recommended-routes'] ?? [],
    },
  };
  // The folder of the workflow, for the brief: the index slug can differ from the folder name.
  // It is not part of the printed status.
  Object.defineProperty(out, 'dir', { value: dir, enumerable: false });
  return out;
}

/**
 * The carried reds of a workflow (lib/carried-reds.mjs): owed here, carried out, red at the base of
 * a slice, the known reds of a slice, and the reds of the project that no slice owns yet and wait for the person.
 */
export function carriedSummary(dir) {
  let rows = [];
  try { rows = readChecks(dir); } catch { rows = []; }
  const slices = [...new Set([...rows.map((r) => r.slice), ...readCarried(dir).map((e) => e.to)].filter(Boolean))];
  const into = slices.flatMap((s) => carriedInto(dir, s, rows).map((e) => ({ slice: s, name: e.name, from: `${e.from?.slug}:${e.from?.slice}`, reason: e.reason, state: e.state, ...(e.kind === 'pass' ? { kind: 'pass' } : {}) })));
  return {
    owed: into.filter((e) => e.state === 'owed'),
    cleared: into.filter((e) => e.state === 'cleared').length,
    out: slices.flatMap((s) => carriedOutOf(rows, s).map((r) => ({ slice: s, name: r.name, to: r.to, reason: r.reason }))),
    base: slices.flatMap((s) => carriedFromBase(rows, s).map((r) => ({ slice: s, name: r.name }))),
    known: slices.flatMap((s) => knownRedsOf(dir, s).map((e) => ({ slice: s, name: e.name, reason: e.reason }))),
    waiting: (() => { try { return readUnplaced(dirname(dir)).map((u) => ({ name: u.name, why: u.why ?? '', guesses: u.guesses ?? [] })); } catch { return []; } })(),
  };
}

/** The last driver run: its outcome on this machine, else the progress record of the run. */
function lastRunOf(dir, root, progress) {
  const outcome = readDriverOutcome(dir, { root });
  if (outcome) return outcome;
  return progress ? { run: progress.run ?? null, driver: progress.driver ?? null, status: progress.state ?? progress.status ?? null, reason: progress.reason ?? null, resume: progress.resume ?? null } : null;
}

const BRIEF_MAX = 2000;
export const clip = (s, n = 200) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s));
export const few = (list, n = 5) => `${list.slice(0, n).join(', ')}${list.length > n ? ` and ${list.length - n} more` : ''}`;

/**
 * Where a workflow stands, in one block: the stage and the slice, step n of N, the open
 * questions, the open deferrals, the last driver run on this machine, and the next command.
 * `status --brief` prints it, and `wf.status.summary()` of the library returns it.
 */
export async function statusBrief(root, slug) {
  const s = await statusOf(root, slug);
  if (s.error) return { error: s.error };
  const dir = s.dir;
  const index = frontmatterOf(dir, INDEX_NAME) ?? {};
  const slice = s.workflow.selectedSlice ?? lastSlice(dir);
  let step = null;
  if (slice && planDocOf(dir, slice)) {
    const w = whereOf(dir, slice, stepGit(root, dir));
    step = { slice, done: w.done.length, total: w.total, next: w.next?.n ?? null, current: w.current?.n ?? null, complete: w.complete, line: whereLine(w) };
  }
  const questions = (Array.isArray(index['open-questions']) ? index['open-questions'] : []).map((q) => (typeof q === 'string' ? q : q?.key && q?.question ? `${q.key}: ${q.question}` : q?.key ?? q?.question ?? JSON.stringify(q)));
  const deferrals = openDeferrals(dir).map((d) => d.id ?? d.ac ?? d.slice ?? 'deferral');
  return {
    slug: s.workflow.slug,
    status: s.workflow.status,
    stage: s.workflow.stage,
    slice,
    step,
    slices: s.slices.map((x) => ({ slice: x.slice, roster: x.roster, result: x.result, convergence: x.convergence })),
    openQuestions: questions,
    openDeferrals: deferrals,
    carried: s.carried,
    lastRun: s.lastRun,
    next: s.next.invocation ?? null,
  };
}

export function briefText(b) {
  if (b.error) return b.error;
  const lines = [`${b.slug}: ${b.status ?? '?'} at ${b.stage ?? '-'}${b.slice ? `, slice ${b.slice}` : ''}`];
  if (b.step) lines.push(`step: ${b.step.done} of ${b.step.total} done; ${clip(b.step.line)}`);
  if (b.slices.length) lines.push(`slices: ${few(b.slices.map((x) => `${x.slice}=${x.result ?? x.roster ?? '-'}`), 8)}`);
  if (b.openQuestions.length) lines.push(clip(`questions: ${b.openQuestions.length} open: ${few(b.openQuestions)}`));
  if (b.openDeferrals.length) lines.push(clip(`deferrals: ${b.openDeferrals.length} open: ${few(b.openDeferrals)}`));
  const c = b.carried;
  if (c?.waiting?.length) lines.push(clip(`carried reds waiting for the person: ${c.waiting.length} in the project, owned by no slice (${few(c.waiting.map((e) => e.name), 2)}); the person places or drops each: wf.mjs carried list, carried place, carried drop`));
  if (c && (c.owed.length || c.out.length || c.base.length)) lines.push(clip(`carried reds: ${c.owed.length} owed here${c.owed.length ? ` (${few(c.owed.map((e) => `${e.slice}: ${e.name}`), 3)})` : ''}, ${c.out.length} carried out${c.out.length ? ` (${few(c.out.map((e) => `${e.name} to ${e.to}`), 3)})` : ''}, ${c.base.length} red at a slice base`));
  if (b.lastRun) lines.push(clip(`last run: ${b.lastRun.driver ?? 'run'} ${b.lastRun.run ?? ''} ${b.lastRun.status ?? ''}${b.lastRun.stoppedAt ? ` at ${b.lastRun.stoppedAt}` : ''}${b.lastRun.reason ? `: ${b.lastRun.reason}` : ''}${b.lastRun.resume ? `; resume: ${b.lastRun.resume}` : ''}`.replace(/\s+/g, ' ')));
  lines.push(clip(`next: ${b.next ?? '-'}`));
  const text = lines.join('\n');
  return text.length > BRIEF_MAX ? `${text.slice(0, BRIEF_MAX - 1)}…` : text;
}


// ---------------------------------------------------------------- why it stopped, since you were away

const RECENT_MS = 24 * 60 * 60_000;
const tailLines = (file, bytes = 64 * 1024) => {
  try {
    const text = readFileSync(file, 'utf8');
    return text.slice(-bytes).split(/\r?\n/).filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
};
const timeOf = (v) => { const t = Date.parse(String(v ?? '')); return Number.isFinite(t) ? t : null; };
const STOP_STATUS = new Set(['hard-stop', 'stopped', 'error', 'failed', 'blocked']);

/**
 * Why the last run of a workflow stopped, newest first, from what is on this computer: the last
 * stop or error of the driver journal, the failed tests of the last suite receipt, the recent
 * hook errors of the project, and its records-sync errors. `{ lines, items }`: two or three lines
 * (what stopped, why, the next action), and each fact with its source and time. Null when nothing
 * stopped.
 */
export function lastFailureOf(root, slug, { now = Date.now() } = {}) {
  const items = [];
  const dir = workflowDir(root, slug);
  const journal = tailLines(join(dir, '.driver-journal.jsonl'));
  const stop = journal.findLast((l) => (l.event === 'run-end' && (l.stoppedAt || l.reason)) || l.event === 'stop-honoured' || (l.event === 'agent-end' && STOP_STATUS.has(String(l.status))));
  if (stop) {
    const where = [stop.stage, stop.slice].filter(Boolean).join(' ') || stop.agent || stop.stoppedAt || null;
    const outcome = readDriverOutcome(dir, { root });
    items.push({
      source: 'driver', at: stop.at ?? null,
      what: stop.event === 'run-end' ? `the run stopped${stop.stoppedAt ? ` at ${stop.stoppedAt}` : ''}${stop.inferred ? ' (its driver was gone)' : ''}` : stop.event === 'stop-honoured' ? 'the run stopped on a stop request' : `${where} ended ${stop.status}`,
      why: stop.reason ?? outcome?.reason ?? null,
      next: outcome?.resume ?? `/wf yolo ${slug}`,
    });
  }
  let receipts = [];
  try { receipts = readSuiteReceipts(root).filter((r) => !r.slug || r.slug === slug); } catch { receipts = []; }
  const last = receipts.at(-1);
  if (last && last.result === 'fail') {
    const failed = Array.isArray(last.failed) ? last.failed : [];
    items.push({
      source: 'tests', at: last.at ?? null,
      what: `the ${last.suite ?? 'test'} suite failed${last.stage ? ` in ${[last.stage, last.slice].filter(Boolean).join(' ')}` : ''}`,
      why: failed.length ? `${failed.length} failed test(s): ${few(failed, 3)}` : `exit ${last.exit ?? '?'}${last.notFound ? ` (${last.notFound} not found)` : ''}`,
      next: last.log ? `read the log ${last.log}` : `run ${last.command ?? 'the suite'} again`,
    });
  }
  const hook = tailLines(hookErrorLogPath(root)).filter((e) => timeOf(e.at) !== null && now - timeOf(e.at) <= RECENT_MS).at(-1);
  if (hook) items.push({ source: 'hook', at: hook.at, what: `the hook ${hook.label ?? '?'} failed`, why: clip(String(hook.message ?? ''), 160), next: `read ${hookErrorLogPath(root)}` });
  const project = linkedProject(root);
  if (project) {
    const rec = recordsLogTail().filter((e) => e.error && e.project === project && timeOf(e.at) !== null && now - timeOf(e.at) <= RECENT_MS).at(-1);
    if (rec) items.push({ source: 'records', at: rec.at, what: `the records ${rec.step ?? 'sync'}${rec.slug ? ` of ${rec.slug}` : ''} failed`, why: clip(String(rec.error), 160), next: `wf.mjs records status "${root}" --problems` });
  }
  if (!items.length) return null;
  items.sort((a, b) => (timeOf(b.at) ?? 0) - (timeOf(a.at) ?? 0));
  const top = items[0];
  const lines = [clip(`stopped: ${top.what}${top.at ? ` (${top.at})` : ''}`), ...(top.why ? [clip(`why: ${top.why}`)] : []), clip(`next: ${top.next}`)];
  if (items.length > 1) lines.push(clip(`also: ${items.slice(1, 3).map((i) => i.what).join('; ')}`));
  return { lines: lines.slice(0, 3), items };
}

/** The milestone events of the watch that a digest shows. */
export const DIGEST_EVENTS = ['stage-end', 'packet-end', 'question', 'run-end', 'stop'];
const DIGEST_WORDS = { 'stage-end': /\bstages?\b/i, 'packet-end': /\bpackets?\b/i, question: /\bquestions?\b/i, 'run-end': /\bruns?\b|\bend\b/i, stop: /\bstops?\b/i };

/**
 * The kinds of milestone that the digest keeps: the standing answer of `digest-keep` names them
 * in words (stages, packets, questions, runs, stops); with none, or one that names none, all.
 */
export function digestKinds(root) {
  let answer = null;
  try { answer = standingRule(root, 'digest-keep')?.answer ?? null; } catch { answer = null; }
  if (!answer || /\ball\b/i.test(String(answer))) return DIGEST_EVENTS;
  const kept = DIGEST_EVENTS.filter((k) => DIGEST_WORDS[k].test(String(answer)));
  return kept.length ? kept : DIGEST_EVENTS;
}

const minutes = (a, b) => { const x = timeOf(a); const y = timeOf(b); return x !== null && y !== null && y >= x ? Math.round((y - x) / 60_000) : null; };
const at = (ev) => [ev.stage, ev.slice].filter(Boolean).join(' ');

/** One short line of a milestone event of the watch. */
export function digestLine(ev) {
  switch (ev.event) {
    case 'stage-end': { const m = minutes(ev.startedAt, ev.at); return `${at(ev) || ev.agent || 'a stage'} ${ev.status ?? 'ended'}${m !== null ? ` in ${m} min` : ''}`; }
    case 'packet-end': return `packet ${ev.packet ?? ev.slug} ended${ev.status ? ` ${ev.status}` : ''}`;
    case 'question': return `question for you${at(ev) ? ` at ${at(ev)}` : ''}: ${(ev.questions ?? []).map((q) => q.key ?? q).join(', ') || '?'}`;
    case 'run-end': return `the run ended${ev.stoppedAt ? ` at ${ev.stoppedAt}` : ''}${ev.inferred ? ' (its driver was gone)' : ''}`;
    case 'stop': return `stopped (${ev.kind ?? 'stop'})${at(ev) ? ` at ${at(ev)}` : ''}${ev.reason ? `: ${ev.reason}` : ''}`;
    default: return null;
  }
}

/**
 * The digest of a workflow's run since `from` (ms or ISO), from the milestone events of its watch
 * (watch-events.jsonl): `[{ at, event, line }]`, oldest first, the kinds of `digest-keep` only.
 */
export function runDigest(root, slug, { from = null, kinds = null } = {}) {
  const since = typeof from === 'number' ? from : timeOf(from);
  const keep = new Set(kinds ?? digestKinds(root));
  let events = [];
  try { events = readWatchEventsAfter(watchEventsPath(root, slug), 0).events; } catch { events = []; }
  return events
    .filter((ev) => keep.has(ev.event) && (since === null || (timeOf(ev.at) ?? 0) > since))
    .map((ev) => ({ at: ev.at ?? null, event: ev.event, line: digestLine(ev) }))
    .filter((d) => d.line);
}

/** The commits on the checked-out branch since `from` (ms): `{ count, subjects }`. */
function landedSince(root, from) {
  const r = spawnSync('git', ['-C', root, 'log', `--since=${new Date(from).toISOString()}`, '--format=%h %s', '-n', '50'], { encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) return { count: 0, subjects: [] };
  const rows = r.stdout.split(/\r?\n/).filter(Boolean);
  return { count: rows.length, subjects: rows.slice(0, 3) };
}

/** The interaction gap from which the since-away view shows. */
export const AWAY_VIEW_MS = 15 * 60_000;

/**
 * What changed since the person's last interaction in the project, on this computer: the digest
 * of each run, what landed, what waits, the cost, and why a run stopped. Null when the person was
 * here a moment ago and no away window ended. `workflows` are the summaries of statusOf.
 */
export function sinceAway(root, workflows, { now = Date.now() } = {}) {
  const last = lastInteraction(root, { now });
  if (!last) return null;
  const from = Date.parse(last.at);
  const away = readAway(root, { now });
  const awayEnded = away && (away.active || (away.endedAt && Date.parse(away.endedAt) >= from));
  if (now - from < AWAY_VIEW_MS && !awayEnded) return null;
  const digest = [];
  const stopped = [];
  let output = 0;
  let input = 0;
  for (const w of workflows ?? []) {
    const d = runDigest(root, w.directorySlug ?? w.slug, { from });
    if (d.length) digest.push({ slug: w.slug, events: d });
    if (d.some((e) => e.event === 'run-end' || e.event === 'stop')) {
      const f = lastFailureOf(root, w.slug, { now });
      if (f) stopped.push({ slug: w.slug, lines: f.lines });
    }
    let rows = [];
    try { rows = readCostRows(workflowDir(root, w.slug)).filter((r) => (timeOf(r.ts) ?? 0) > from); } catch { rows = []; }
    if (rows.length) { const t = aggregateCost(rows).total; output += t.output; input += t.input + t.cacheRead + t.cacheWrite; }
  }
  const waits = (workflows ?? []).filter((w) => w.openQuestions > 0 || w.progress?.state === 'waiting').map((w) => `${w.slug}: ${w.openQuestions > 0 ? `${w.openQuestions} question(s)` : 'a run waits on you'}`);
  return {
    from: last.at, source: last.source, computer: machineName(), away,
    digest, landed: landedSince(root, from), waits, cost: output || input ? { input, output } : null, stopped,
  };
}

/** The since-away view in a few lines, or ''. */
export function sinceAwayText(v) {
  if (!v) return '';
  const lines = [`since you were away (${v.from}, your last interaction on this computer, ${v.computer}; another computer's are not seen here):`];
  if (v.away?.active) lines.push(`  away mode is on since ${v.away.since}${v.away.until ? ` until ${v.away.until}` : ''}: only a question that needs you is pushed`);
  for (const d of v.digest) lines.push(clip(`  ${d.slug}: ${d.events.slice(-6).map((e) => e.line).join('; ')}`, 400));
  if (v.landed.count) lines.push(clip(`  landed: ${v.landed.count} commit(s): ${v.landed.subjects.join('; ')}`, 300));
  if (v.waits.length) lines.push(clip(`  waits on you: ${few(v.waits, 4)}`, 300));
  if (v.cost) lines.push(`  cost: ${v.cost.input} input and ${v.cost.output} output tokens`);
  for (const s of v.stopped) lines.push(...s.lines.map((l, i) => `  ${i ? '  ' : `${s.slug} `}${l}`));
  return lines.length > 1 || v.away?.active ? lines.join('\n') : '';
}
