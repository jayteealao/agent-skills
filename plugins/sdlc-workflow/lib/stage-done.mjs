// The end of a stage in one call: `wf.mjs record stage-done <root> <slug> <stage> [<slice>]`.
// It writes `current-stage`, `progress.<stage>`, `next-command` and `next-invocation` into the
// index, sets `selected-slice`, and adds the stage files to `workflow-files`. After implement
// and verify it also sets the roster status of the slice in `03-slice.md`. The next route is
// the default route of the stage (below); `next` replaces it when the stage chose another one.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { CHANGE_MODES } from './lifecycle-done.mjs';
import { INDEX_NAME, frontmatterOfDoc, readDoc, setFields } from './records.mjs';
import { readPlan } from './steps.mjs';
import { bestFirstOf } from './derive.mjs';
import { syncRosterCopies } from './roster.mjs';
import { acceptLeavesOpen, verifyRosterStatus } from './verify-gate.mjs';
import { decisionsOf, personHere } from './decisions.mjs';
import { readLedger, unplacedFindings } from './findings.mjs';
import { DESIGN_UX_IMPACT, PROGRESS_VALUES, SLICE_CLOSED, SLICE_DONE } from './enums.mjs';

// The nine stages and the files each one writes, in order. Intake writes the brief and the
// shape; ship writes the PR package, then its runs.
export const STAGE_FILES = {
  intake: () => ['01-intake.md', '02-shape.md'],
  design: () => ['02c-craft.md'],
  slice: () => ['03-slice.md'],
  plan: (s) => (s ? [`04-plan-${s}.md`] : []),
  implement: (s) => (s ? [`05-implement-${s}.md`] : []),
  verify: (s) => (s ? [`06-verify-${s}.md`] : []),
  review: (s) => (s ? [`07-review-${s}.md`] : []),
  ship: () => ['08-handoff.md', '09-ship-runs.md'],
  retro: () => ['10-retro.md'],
};
// A small-path workflow keeps one note for intake, implement and verify.
export const SMALL_STAGE_FILES = {
  intake: () => ['01-small.md'],
  review: () => ['07-review.md'],
  ship: () => ['08-handoff.md', '09-ship-runs.md'],
};
export const SLICE_STAGES = [['plan', '04-plan'], ['implement', '05-implement'], ['verify', '06-verify'], ['review', '07-review']];
const PER_SLICE = new Set(SLICE_STAGES.map(([s]) => s));
// A `deferred` slice is built and verified except for the runtime evidence of an open deferral:
// the walk goes past it, and ship blocks on the deferral (SLICE_DONE, lib/enums.mjs).
export { PROGRESS_VALUES };
// The stages whose end code gates: a skip of one needs the word of the person.
const GATED_STAGES = new Set(['design', 'implement', 'verify', 'review', 'ship']);
// The roster statuses that stage-done never changes.
const ROSTER_FIXED = SLICE_CLOSED;

/**
 * Whether a workflow keeps un-suffixed per-slice stage files (`04-plan.md`, `05-implement.md`,
 * `06-verify.md`, `07-review.md`). A change mode (fix, hotfix, refactor) and single-scope work
 * do; multi-slice work, where a roster slice has its own slice or plan file, does not.
 */
export function unsuffixedLayout(dir, index = frontmatterOfDoc(dir, INDEX_NAME)) {
  if (CHANGE_MODES.includes(String(index?.['workflow-type'] ?? ''))) return true;
  return !sliceSlugs(dir).some((s) => frontmatterOfDoc(dir, `03-slice-${s.slug}.md`) || frontmatterOfDoc(dir, `04-plan-${s.slug}.md`));
}

/**
 * The file name of the record of a per-slice stage for a slice, in either layout: `<prefix>-<slice>.md`
 * when that record exists or the workflow is multi-slice, else the un-suffixed `<prefix>.md`.
 * `prefix` is the stage stem: `04-plan`, `05-implement`, `06-verify` or `07-review`.
 */
export function stageFileOf(dir, prefix, slice, index) {
  const own = `${prefix}-${slice}.md`;
  if (!slice || frontmatterOfDoc(dir, own)) return own;
  return unsuffixedLayout(dir, index) ? `${prefix}.md` : own;
}

const PREFIX_OF = Object.fromEntries([['plan', '04-plan'], ['implement', '05-implement'], ['verify', '06-verify'], ['review', '07-review']]);

/**
 * The roster status of a slice after implement or verify, or null for no change. Implement
 * gives `in-progress`. Verify reads `result` and `convergence` of its record and the open
 * runtime-evidence deferrals of the index (lib/verify-gate.mjs verifyRosterStatus): a pass gives
 * `complete`; a clean partial whose only residue is open runtime-evidence deferrals gives
 * `deferred`; each other outcome gives `in-progress`.
 */
function rosterStatusAfter(dir, stage, slice, index) {
  if (stage === 'implement') return 'in-progress';
  if (stage !== 'verify') return null;
  return verifyRosterStatus(frontmatterOfDoc(dir, stageFileOf(dir, '06-verify', slice, index)) ?? {}, index, slice);
}

/** Write the roster status of one slice into 03-slice.md. No roster, no entry or a fixed status: no change. */
function writeRosterStatus(dir, slice, status) {
  const roster = frontmatterOfDoc(dir, '03-slice.md')?.slices;
  if (!status || !Array.isArray(roster)) return null;
  const at = roster.findIndex((s) => (typeof s === 'string' ? s : s?.slug) === slice);
  if (at < 0) return null;
  const entry = typeof roster[at] === 'string' ? { slug: roster[at], status: 'defined' } : roster[at];
  if (ROSTER_FIXED.has(String(entry.status)) || entry.status === status) return null;
  const slices = roster.map((s, i) => (i === at ? { ...entry, status } : s));
  setFields(dir, '03-slice.md', { slices });
  return status;
}

// The plan of a slice knows its real size: its step count takes the place of the estimate in the roster.
function writePlannedSteps(dir, slice, index) {
  const roster = frontmatterOfDoc(dir, '03-slice.md')?.slices;
  if (!Array.isArray(roster)) return;
  const at = roster.findIndex((s) => s && typeof s === 'object' && s.slug === slice);
  if (at < 0) return;
  const doc = readDoc(dir, stageFileOf(dir, '04-plan', slice, index));
  const n = doc ? readPlan(doc.body ?? '').steps.length : 0;
  if (!n || roster[at]['estimated-steps'] === n) return;
  setFields(dir, '03-slice.md', { slices: roster.map((s, i) => (i === at ? { ...s, 'estimated-steps': n } : s)) });
}

// A revised plan answers the route back of the implement or the verify before it: the marks of that
// route back go, so a later relaunch does not read them as a new one (lib/wf-status.mjs routeBackOf).
export function clearRouteBack(dir, slice, index = {}) {
  for (const prefix of ['05-implement', '06-verify']) clearMarks(dir, stageFileOf(dir, prefix, slice, index), slice, prefix === '05-implement');
}

function clearMarks(dir, name, slice, implement) {
  const fm = frontmatterOfDoc(dir, name);
  if (!fm) return;
  const tags = Array.isArray(fm.tags) ? fm.tags : null;
  const next = implement && fm['next-command'] === 'wf-plan';
  if (!(fm['route-back'] === 'plan' || tags?.includes('route-back-plan') || next)) return;
  setFields(dir, name, {
    'route-back': null,
    ...(tags ? { tags: tags.filter((t) => t !== 'route-back-plan') } : {}),
    ...(next ? { 'next-command': 'wf-implement', 'next-invocation': `/wf implement ${fm.slug ?? '<slug>'} ${slice}` } : {}),
    ...(fm['updated-at'] ? { 'updated-at': fm['updated-at'] } : {}),
  });
}

const sliceSlugs = (dir) => {
  const roster = frontmatterOfDoc(dir, '03-slice.md')?.slices;
  return (Array.isArray(roster) ? roster : [])
    .map((s) => (typeof s === 'string' ? { slug: s, status: 'defined' } : s))
    .filter((s) => s?.slug);
};

/** The first slice of the roster after `slice` (or from the start) that is not done or dropped. */
function nextOpenSlice(dir, slice = null) {
  const roster = sliceSlugs(dir);
  const from = slice ? roster.findIndex((s) => s.slug === slice) + 1 : 0;
  return [...roster.slice(from), ...roster.slice(0, from)].find((s) => s.slug !== slice && !SLICE_DONE.has(String(s.status)))?.slug ?? null;
}

/** The best first slice of the roster: the stored one while it is open, else the first open one. */
function bestSlice(dir) {
  const fm = frontmatterOfDoc(dir, '03-slice.md');
  return bestFirstOf(fm?.slices, fm?.['best-first-slice'] ?? null) ?? nextOpenSlice(dir);
}

/** The default route after a stage: `{ stage, slice }` of the next command, or null at the end. */
export function defaultRoute(dir, stage, slice = null) {
  const index = frontmatterOfDoc(dir, INDEX_NAME) ?? {};
  switch (stage) {
    case 'intake': {
      const design = DESIGN_UX_IMPACT.has(String(index['ux-impact'] ?? '')) && !['complete', 'skipped'].includes(String(index.progress?.design ?? ''));
      return { stage: design ? 'design' : 'slice' };
    }
    case 'design': return { stage: 'slice' };
    case 'slice': return { stage: 'plan', slice: bestSlice(dir) };
    case 'plan': return { stage: 'implement', slice: slice ?? bestSlice(dir) };
    case 'implement': return { stage: 'verify', slice };
    case 'verify': {
      // A verify that failed, or a partial that is not only deferrals, goes back to implement,
      // unless the decision store holds an accept of its failing items (record stage-done checks it).
      const fm = frontmatterOfDoc(dir, stageFileOf(dir, '06-verify', slice, index)) ?? {};
      const result = String(fm.result ?? '');
      // An accept that leaves a failing item out, or a verify that waits: the slice is verified again.
      if (slice && String(fm['accepted-by'] ?? '').trim() && result !== 'pass' && (fm.status === 'awaiting-input' || acceptLeavesOpen(fm, index, slice).length)) return { stage: 'verify', slice };
      const back = slice && !String(fm['accepted-by'] ?? '').trim() && (result === 'fail' || (result === 'partial' && verifyRosterStatus(fm, index, slice) !== 'deferred'));
      return { stage: back ? 'implement' : 'review', slice };
    }
    case 'review': {
      const next = slice ? nextOpenSlice(dir, slice) : null;
      return next ? { stage: 'plan', slice: next } : { stage: 'ship' };
    }
    case 'ship': return { stage: 'retro' };
    default: return null;
  }
}

const invocationOf = (slug, route) => (route ? `/wf ${route.stage} ${slug}${route.slice ? ` ${route.slice}` : ''}` : 'none');

/**
 * Record the end of a stage in the index. `next` is an invocation (`/wf ship <slug>`) that
 * replaces the default route. `status` is the progress value (default `complete`; a per-slice
 * stage reads `in-progress` until each open slice of the roster has it). Returns the fields
 * that were written into the index, and `roster-status` when the roster changed.
 */
export function stageDone(dir, slug, stage, slice = null, { next = null, status = null, reason = null, decision = null } = {}) {
  if (!Object.hasOwn(STAGE_FILES, stage)) throw new Error(`record stage-done: ${stage} is not a stage; the stages are: ${Object.keys(STAGE_FILES).join(', ')}`);
  if (status !== null && !PROGRESS_VALUES.includes(String(status))) throw new Error(`record stage-done: --status ${status} is not a progress value; the values are: ${PROGRESS_VALUES.join(', ')}`);
  // A skip of a stage says why; a stage that code gates is skipped only on the word of the person.
  if (status === 'skipped') {
    if (!String(reason ?? '').trim()) throw new Error('record stage-done: --status skipped needs --reason "<why the stage is skipped>"');
    if (GATED_STAGES.has(stage)) {
      const e = decision ? decisionsOf(dir).find((x) => x.id === decision) : null;
      if (!e || e['superseded-by'] || !personHere(e)) throw new Error(`record stage-done: a skip of ${stage} needs --decision <id>, a live decision of the person${decision ? `; ${decision} is not one` : ''}`);
    }
  }
  if ((stage === 'implement' || stage === 'verify') && !slice) throw new Error(`record stage-done: ${stage} needs <slice>`);
  const index = frontmatterOfDoc(dir, INDEX_NAME);
  if (!index) throw new Error(`record stage-done: no index in ${dir}`);
  if (slice && !sliceSlugs(dir).some((s) => s.slug === slice) && frontmatterOfDoc(dir, '03-slice.md')) {
    throw new Error(`record stage-done: ${slice} is not in the roster; its slices are: ${sliceSlugs(dir).map((s) => s.slug).join(', ') || 'none'}`);
  }
  const small = index['workflow-type'] === 'small';
  const roster = sliceSlugs(dir).map((s) => s.slug);
  // A slug-wide review writes one review record for the whole packet; a plan of every slice
  // writes one plan record per slice; slice writes one record per slice besides the roster.
  const names = stage === 'review' && !slice ? ['07-review.md']
    : stage === 'plan' && !slice ? roster.map((x) => stageFileOf(dir, '04-plan', x, index))
      : !small && PREFIX_OF[stage] && slice ? [stageFileOf(dir, PREFIX_OF[stage], slice, index)]
        : ((small ? SMALL_STAGE_FILES[stage] : null) ?? STAGE_FILES[stage])(slice);
  if (stage === 'slice') names.push(...roster.map((x) => `03-slice-${x}.md`));
  const rosterStatus = slice ? writeRosterStatus(dir, slice, rosterStatusAfter(dir, stage, slice, index)) : null;
  if (stage === 'plan' && slice) writePlannedSteps(dir, slice, index);
  if (stage === 'plan' && slice) clearRouteBack(dir, slice, index);
  const files = names.filter((f) => frontmatterOfDoc(dir, f));
  if (stage === 'review' && existsSync(join(dir, 'findings.yaml'))) files.push('findings.yaml');
  // The slice stage of a packet places each packet finding: on a slice, on a later packet, or
  // dropped. It does not end while one waits.
  if (stage === 'slice' && !slice && status !== 'skipped') {
    let waiting = [];
    try { waiting = unplacedFindings(readLedger(dir)); } catch { waiting = []; }
    if (waiting.length) throw new Error(`record stage-done: the slice stage leaves ${waiting.length} packet finding(s) with no place: ${waiting.slice(0, 10).map((f) => f.id).join(', ')}${waiting.length > 10 ? ', …' : ''}. Place each one with findings place --slice <slice> (or --packet <later packet> --reason, or --drop --reason), then run stage-done again`);
  }
  let progress = status ?? 'complete';
  if (!status && PER_SLICE.has(stage) && slice) {
    const prefix = SLICE_STAGES.find(([s]) => s === stage)[1];
    const open = sliceSlugs(dir).filter((s) => !SLICE_DONE.has(String(s.status)) && s.slug !== slice);
    if (open.some((s) => !frontmatterOfDoc(dir, stageFileOf(dir, prefix, s.slug, index)))) progress = 'in-progress';
  }
  const route = next ? null : defaultRoute(dir, stage, slice);
  // A verify that routes back to implement, or to a verify again, has not ended the verify of the slice.
  if (!status && stage === 'verify' && ['implement', 'verify'].includes(route?.stage)) progress = 'in-progress';
  const invocation = next ?? invocationOf(slug, route);
  const nextStage = next ? /^\/wf\s+(\S+)/.exec(next)?.[1] ?? null : route?.stage ?? null;
  const listed = Array.isArray(index['workflow-files']) ? index['workflow-files'] : [];
  const changes = {
    'current-stage': stage,
    [`progress.${stage}`]: progress,
    'next-command': nextStage ? `wf-${nextStage}` : 'none',
    'next-invocation': invocation,
    'workflow-files': [...listed, ...files.filter((f) => !listed.includes(f))],
    ...(slice ? { 'selected-slice': slice } : {}),
    // The next step of the stages replaces a readiness route that an earlier stage left.
    ...(Object.hasOwn(index, 'recommended-next-invocation') ? { 'recommended-next-invocation': null } : {}),
    ...(Object.hasOwn(index, 'recommended-next-command') ? { 'recommended-next-command': null } : {}),
  };
  setFields(dir, INDEX_NAME, changes);
  // The roster is the one stored copy: its read-only copies follow it (lib/roster.mjs).
  syncRosterCopies(dir);
  const open = stage === 'verify' && slice ? acceptLeavesOpen(frontmatterOfDoc(dir, stageFileOf(dir, '06-verify', slice, index)) ?? {}, index, slice) : [];
  return { ...changes, ...(rosterStatus ? { 'roster-status': rosterStatus } : {}), ...(open.length ? { 'accept-leaves-open': open } : {}) };
}
