// The put of one draft with the checks that span records: a plan draft must give the step
// record steps that it can read. `wf.mjs record put` and the wf library both put through here.
import { basename } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';

import { safeParseFrontmatter } from './frontmatter.mjs';
import { putDraft, readDoc } from './records.mjs';
import { limitsOf } from './limits.mjs';
import { rosterLimitProblems, rosterMoveProblems, syncRosterCopies } from './roster.mjs';
import { decisionsOf, liveDecisions } from './decisions.mjs';
import { planProblems, planRuleProblems, readPlan } from './steps.mjs';
import { bareSuiteChecks, isProse, proseCheckWarnings } from './slice-checks.mjs';
import { complexityOf } from './derive.mjs';
import { COMPLEXITY } from './enums.mjs';
import { sectionFiles } from './slice-files.mjs';
import { readProfile } from './test-profile.mjs';
import { verifyResultProblems } from './verify-gate.mjs';
import { designGateRefusal, planSliceOf } from './design-lane.mjs';
import { missingDesignFiles } from './design-surface.mjs';
import { protectedChanges } from './protected-fields.mjs';
import { sizeProblems } from './skeletons.mjs';
import { packetPairWarnings, workflowAffectsErrors } from './measures.mjs';

const PLAN_DRAFT = /^04-plan(-[^.]+)?\.md$/;
const VERIFY_DRAFT = /^06-verify(-[^.]+)?\.md$/;
const ROSTER_COPIES = /^(03-slice(-[^.]+)?|04-plan|00-index)\.md$/;

/** The step count of a plan draft, for its `metric-step-count`; null for any other draft or a plan with no step section. */
function planStepCountOf(path) {
  if (!PLAN_DRAFT.test(basename(path)) || !existsSync(path)) return null;
  const p = readPlan(safeParseFrontmatter(readFileSync(path, 'utf8'), { filePath: path }).content ?? '');
  return p.found ? p.steps.length : null;
}

/** The size of the body of a draft against its limits (lib/skeletons.mjs), next to the stored body. */
function bodySize(dir, path) {
  if (!existsSync(path)) return { refusals: [], warnings: [] };
  const parsed = safeParseFrontmatter(readFileSync(path, 'utf8'), { filePath: path });
  if (parsed.parseError) return { refusals: [], warnings: [] };
  let stored = null;
  try { stored = dir ? readDoc(dir, basename(path))?.body ?? null : null; } catch { stored = null; }
  return sizeProblems(basename(path), parsed.content ?? '', { stored });
}

/** The changes of a draft to the fields of the person, or of the op that owns them (lib/protected-fields.mjs). */
function protectedProblems(dir, path) {
  if (!dir || !existsSync(path)) return [];
  const name = basename(path);
  let before = null;
  try { before = readDoc(dir, name)?.frontmatter ?? null; } catch { before = null; }
  const after = safeParseFrontmatter(readFileSync(path, 'utf8'), { filePath: path }).data ?? {};
  // A field that the draft leaves out is kept by the put: only a field that it names changes.
  const named = Object.fromEntries(Object.keys(before ?? {}).filter((k) => !Object.hasOwn(after, k)).map((k) => [k, before[k]]));
  return protectedChanges(before, { ...named, ...after }, { dir }).map((f) => `${f.why}. ${f.fix}`);
}

/** The refusals of a draft that `putDraft` does not check, each naming its line; [] when none. */
export function draftProblems(path, dir = null, { root = null } = {}) {
  const name = basename(path);
  if (name === '03-slice.md' && existsSync(path)) return rosterDraftProblems(path, dir, root);
  if (VERIFY_DRAFT.test(name) && existsSync(path)) {
    const fm = safeParseFrontmatter(readFileSync(path, 'utf8'), { filePath: path }).data;
    return verifyResultProblems(fm).map((p) => `the verify: ${p}`);
  }
  if (!PLAN_DRAFT.test(name) || !existsSync(path)) return [];
  const text = readFileSync(path, 'utf8');
  if (safeParseFrontmatter(text, { filePath: path }).parseError) return [];
  // A plan waits for a design that a person settled, when the change needs one.
  const design = dir && root ? planDesignRefusal(dir, name, root) : null;
  if (design) return [`the plan: ${design}`];
  // The whole file, so that each problem names the line of the draft.
  // A slice rule that the stored plan already breaks does not stop a new write of that plan:
  // a plan in flight keeps its shape, and only a new problem is refused.
  let stored = '';
  try { stored = dir ? (readDoc(dir, name)?.body ?? '') : ''; } catch { stored = ''; }
  const { maxSteps } = limitsOf(root);
  // The step limit holds for every write: a plan over it goes back to slice, even when the stored one was over too.
  const had = new Set(planRuleProblems(stored, { maxSteps }).map((p) => p.kind).filter((k) => k !== 'limit'));
  const rules = planRuleProblems(text, { maxSteps }).filter((p) => !had.has(p.kind)).map((p) => p.text);
  // A slice check that runs a whole suite: refused when the stored plan did not have it already.
  let bare = [];
  if (root) {
    try {
      const profile = readProfile(root);
      const old = new Set(bareSuiteChecks(stored, profile));
      bare = bareSuiteChecks(safeParseFrontmatter(text, { filePath: path }).content ?? '', profile).filter((p) => !old.has(p));
    } catch { bare = []; }
  }
  return [...planProblems(text), ...rules, ...bare].map((p) => `the plan: ${p}`);
}

/** The refusal of the design lane for a plan of the workflow in `dir`, or null (lib/design-lane.mjs). */
function planDesignRefusal(dir, name, root) {
  try {
    const index = readDoc(dir, '00-index.md')?.frontmatter ?? null;
    if (!index) return null;
    const contract = readDoc(dir, '02c-craft.md')?.frontmatter ?? null;
    let hasBrief = false;
    try { hasBrief = Boolean(readDoc(dir, '02b-design.md')); } catch { hasBrief = false; }
    const sliceSlug = planSliceOf(name);
    const slice = sliceSlug === null ? null : readDoc(dir, `03-slice-${sliceSlug}.md`)?.frontmatter ?? null;
    const missingBoards = contract ? missingDesignFiles(root, dir, contract) : null;
    return designGateRefusal({ index, hasBrief, contract, slug: basename(dir), slice, sliceSlug, missingBoards });
  } catch {
    return null;
  }
}

/** The size of a fix or a hotfix: past it, the plan is still written, and the person sees the breach. */
export const TRIPWIRE = Object.freeze({ steps: 5, files: 3 });
/**
 * The work types whose reference names the size tripwire (intake/fix.md, intake/hotfix.md). A
 * task writes no plan record: its brief carries the steps, and its tripwires are of scope.
 */
export const TRIPWIRE_TYPES = Object.freeze(['fix', 'hotfix']);

/**
 * The tripwires that a plan of a fix or a hotfix breaks: more than 5 steps, or more than
 * 3 files to touch. A warning, never a refusal (intake/_change-mode-tail.md): the plan records
 * the breach as an intent risk, and ship judges it.
 */
export function tripwireWarnings(path, dir) {
  if (!PLAN_DRAFT.test(basename(path)) || !dir || !existsSync(path)) return [];
  let type = null;
  try { type = readDoc(dir, '00-index.md')?.frontmatter?.['workflow-type'] ?? null; } catch { type = null; }
  if (!TRIPWIRE_TYPES.includes(String(type))) return [];
  const parsed = safeParseFrontmatter(readFileSync(path, 'utf8'), { filePath: path });
  const steps = readPlan(parsed.content ?? '').steps.length;
  const files = Number(parsed.data?.['metric-files-to-touch']);
  const out = [];
  if (steps > TRIPWIRE.steps) out.push(`a ${type} plan has ${steps} steps, more than ${TRIPWIRE.steps}: record the breach under ## Tripwire breaches and as an intent risk`);
  if (Number.isFinite(files) && files > TRIPWIRE.files) out.push(`a ${type} plan touches ${files} files, more than ${TRIPWIRE.files}: record the breach under ## Tripwire breaches and as an intent risk`);
  return out;
}

// A plan reaches wide when its code files spread over this many folders, and this many files: a
// change in that many places moves what many other tests and claims read.
export const WIDE_REACH = Object.freeze({ areas: 6, files: 15 });

/**
 * The size warnings of a plan of a slice: more steps than the size label of the slice says (an xs
 * or s slice verifies in its implement agent, so the label changes how it runs), and code files
 * that spread over many folders. Warnings, never refusals.
 */
export function planSizeWarnings(path, dir) {
  const name = basename(path);
  if (!PLAN_DRAFT.test(name) || !dir || !existsSync(path)) return [];
  const parsed = safeParseFrontmatter(readFileSync(path, 'utf8'), { filePath: path });
  if (parsed.parseError) return [];
  const slice = planSliceOf(name);
  const out = [];
  const steps = readPlan(parsed.content ?? '').steps.length;
  let entry = null;
  try { entry = (readDoc(dir, '03-slice.md')?.frontmatter?.slices ?? []).find((e) => e && typeof e === 'object' && e.slug === slice) ?? null; } catch { entry = null; }
  const label = entry?.complexity ?? complexityOf(entry?.['estimated-steps']);
  const size = complexityOf(steps);
  if (slice && label && size && COMPLEXITY.indexOf(size) > COMPLEXITY.indexOf(String(label))) {
    out.push(`the plan has ${steps} steps (size ${size}), more than the size ${label} that the slice was cut at: record stage-done plan sets its estimate to ${steps}; a slice that outgrew its cut by this much is one to split by mechanism before it is built`);
  }
  const listed = Array.isArray(parsed.data?.files) ? parsed.data.files.map(String) : sectionFiles(parsed.content ?? '');
  const code = listed.filter((p) => !isProse(p) && !/(^|\/)(tests?|__tests__)\//.test(p) && !/\.(test|spec)\.[a-z]+$/.test(p));
  const areas = new Set(code.map((p) => p.split('/').slice(0, -1).join('/') || '.'));
  if (areas.size >= WIDE_REACH.areas && code.length >= WIDE_REACH.files) {
    out.push(`the steps change ${code.length} code files in ${areas.size} folders: tests and claims of other areas read them, and their reds come back to this slice; consider a split by mechanism, or list the reads that other tests will see change under ## Slice Checks`);
  }
  return out.map((w) => `the plan: ${w}`);
}

/** The bullets of the `## Slice Checks` section of a plan that name no command: they are not checks. */
export function proseCheckWarningsOf(path) {
  if (!PLAN_DRAFT.test(basename(path)) || !existsSync(path)) return [];
  const parsed = safeParseFrontmatter(readFileSync(path, 'utf8'), { filePath: path });
  if (parsed.parseError) return [];
  return proseCheckWarnings(parsed.content ?? '').map((w) => `the plan: ${w}`);
}

/** The limits that a roster draft breaks (lib/roster.mjs); a draft with `limit-override` names the decision of the person that accepts it. */
function rosterDraftProblems(path, dir, root) {
  const parsed = safeParseFrontmatter(readFileSync(path, 'utf8'), { filePath: path });
  if (parsed.parseError || !Array.isArray(parsed.data?.slices)) return [];
  let stored = null;
  let decisions = [];
  try { stored = dir ? readDoc(dir, '03-slice.md')?.frontmatter?.slices ?? null : null; } catch { stored = null; }
  try { decisions = dir ? liveDecisions(decisionsOf(dir)) : []; } catch { decisions = []; }
  // A put moves each roster status as record set does; a reopen goes through record set --reopen.
  return [
    ...rosterMoveProblems(stored, parsed.data.slices),
    ...rosterLimitProblems(dir, parsed.data.slices, limitsOf(root), { stored, decisions, override: parsed.data['limit-override'] ?? null }),
  ].map((p) => `the roster: ${p}`);
}

/**
 * Put one draft: the cross-record checks first, then the checks and the write of `putDraft`.
 * `root` is the project root: its config sets the limits that the checks use.
 */
export function putChecked(dir, path, { root = null } = {}) {
  const size = bodySize(dir, path);
  const problems = [...draftProblems(path, dir, { root }), ...protectedProblems(dir, path), ...size.refusals];
  if (problems.length) return { name: basename(path), file: null, section: null, errors: problems };
  const prose = proseCheckWarningsOf(path);
  const r = putDraft(dir, path, { stepCount: planStepCountOf(path) });
  if (!r.errors.length) {
    const warnings = [...tripwireWarnings(path, dir), ...planSizeWarnings(path, dir), ...prose, ...size.warnings];
    if (warnings.length) r.warnings = warnings;
  }
  // The roster is the one stored copy of the slice facts: a put of it, of a slice record or of the
  // plan index brings the read-only copies in step (lib/roster.mjs).
  if (!r.errors.length && ROSTER_COPIES.test(basename(path))) syncRosterCopies(dir);
  // The roster and a plan: an effect map that names no measure, and a pair of a shared measure split across packets, warn.
  if (!r.errors.length && dir && (PLAN_DRAFT.test(basename(path)) || basename(path) === '03-slice.md')) {
    const measured = [
      ...(basename(path) === '03-slice.md' ? workflowAffectsErrors(dir, 'the roster') : []),
      ...packetPairWarnings(dir).map((w) => `${w.text}; the fix, for change propose: ${JSON.stringify(w.fix)}`),
    ];
    if (measured.length) r.warnings = [...(r.warnings ?? []), ...measured];
  }
  return r;
}
