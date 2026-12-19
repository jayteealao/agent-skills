// The fields of a record that only the person, or the operation that owns them, writes.
//
// `record set`, `record put`, `record edit` and the `wf.records` functions of code mode write any
// field. These fields carry a choice of the person or the proof of one, so those writes refuse a
// change of them:
//
//   model-invocation               the consent of the person: consent grant / consent revoke
//   direction-confirmed-by,        the approval of the design: design approve
//   approval-commit, approved-text
//   image-gate: pass               the pictures of the approval: design approve
//   progress.design: skipped,      a skipped design: only when the index says ux-impact: none,
//   design-skip-reason             or with the proof of the person
//   skipped, ahead-of              the walk of a list: campaign skip / campaign ahead
//   affects (roster entry and      what a running list measures: once the build of the workflow
//     slice record)                began, a change set (slice-affects) changes it, or slice add by
//                                  the person
//   runtime-evidence-deferrals[]   cleared-by names a receipt (probe:<d>, verify:<d>) or
//     .cleared-by                  a live decision of the person (D-<n>); ship-override-authorization
//     .ship-override-authorization is the person's

import { decisionsOf, isLive } from './decisions.mjs';
import { agentFix, refuse } from './fix.mjs';
import { personProven } from './person-proof.mjs';
import { normalizeAffects } from './measures.mjs';
import { buildBeganAt } from './packet-scope.mjs';

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const at = (fm, path) => path.split('.').reduce((v, k) => (v == null ? undefined : v[k]), fm);

const OWNED = [
  { path: 'model-invocation', owner: 'consent grant (or consent revoke)', person: true },
  { path: 'direction-confirmed-by', owner: 'design approve' },
  { path: 'approval-commit', owner: 'design approve' },
  { path: 'approved-text', owner: 'design approve' },
  { path: 'skipped', owner: 'campaign skip (or campaign unskip)', person: true },
  { path: 'ahead-of', owner: 'campaign ahead', person: true },
];

/** Whether `value` names evidence or a decision of the person that exists in the workflow folder `dir`. */
function clearedByExists(dir, value) {
  const v = String(value ?? '').trim();
  if (!v) return true;
  // A receipt of a probe or verify run (probe:<descriptor>).
  if (/^(probe|verify|receipt)[-:]\S/.test(v)) return true;
  if (/^D-\d+$/.test(v)) {
    try { return decisionsOf(dir).some((e) => e.id === v && isLive(e) && e.by === 'person'); } catch { return false; }
  }
  return false;
}

/**
 * The slices whose effect map (`affects`) a write changes: on the roster (`slices[]`, by slug) or
 * on a slice record. A slice that the write adds counts when it names measures.
 */
function affectsChanged(b, a) {
  const of = (v) => JSON.stringify(normalizeAffects(v));
  if (Array.isArray(a.slices)) {
    const was = new Map((Array.isArray(b.slices) ? b.slices : []).filter((e) => e && typeof e === 'object').map((e) => [String(e.slug ?? e.slice), e]));
    return a.slices.filter((e) => e && typeof e === 'object' && of(e.affects) !== of(was.get(String(e.slug ?? e.slice))?.affects)).map((e) => String(e.slug ?? e.slice));
  }
  return a['slice-slug'] && of(a.affects) !== of(b.affects) ? [String(a['slice-slug'])] : [];
}

/**
 * The protected fields that a write of a record changes, each `{ field, why, fix }`. `before`
 * and `after` are the frontmatter of the record before and after the write; `dir` is the folder
 * of the workflow. A field of the person passes with the proof of the person.
 */
export function protectedChanges(before, after, { dir = null, env = process.env } = {}) {
  const b = before ?? {};
  const a = after ?? {};
  const out = [];
  let proven = null;
  const person = () => (proven ??= personProven('change a field of the person', { env }));
  for (const f of OWNED) {
    if (same(at(b, f.path), at(a, f.path))) continue;
    if (f.person && person()) continue;
    out.push({ field: f.path, why: `${f.path} is written by ${f.owner}`, fix: `Run ${f.owner}${f.person ? ' in the main session through wf_person' : ''}; a record write does not change it.` });
  }
  // What a running list measures changes by the person (lib/change-set.mjs), not by a record write.
  const moved = dir ? affectsChanged(b, a) : [];
  if (moved.length && buildBeganAt(dir, 'open')) {
    out.push({ field: 'affects', why: `the effect map (affects) of ${moved.join(', ')} is written by a change set (slice-affects) once the build began`, fix: 'Propose a change set with a slice-affects change (change propose); the person applies it. A record write does not change what the slices measure.' });
  }
  if (!same(b['image-gate'], a['image-gate']) && String(a['image-gate'] ?? '').trim() === 'pass') {
    out.push({ field: 'image-gate', why: 'image-gate: pass is written by design approve, from the pictures of the approval', fix: 'Run design approve; a record write does not set the image gate to pass.' });
  }
  const skips = (fm) => at(fm, 'progress.design') === 'skipped';
  const skipChanged = (skips(a) && !skips(b)) || (!same(b['design-skip-reason'], a['design-skip-reason']) && String(a['design-skip-reason'] ?? '').trim());
  if (skipChanged && String(a['ux-impact'] ?? b['ux-impact'] ?? '').trim() !== 'none' && !person()) {
    out.push({ field: 'progress.design', why: 'a skipped design needs ux-impact: none on the index, or the choice of the person', fix: 'Set ux-impact: none when the work changes nothing a person sees; else run the design stage, or ask the person and record the skip through wf_person.' });
  }
  const list = (fm) => (Array.isArray(fm['runtime-evidence-deferrals']) ? fm['runtime-evidence-deferrals'] : []);
  const was = list(b);
  list(a).forEach((d, i) => {
    const old = was[i] ?? {};
    if (!d || typeof d !== 'object') return;
    if (!same(old['cleared-by'], d['cleared-by']) && dir && !clearedByExists(dir, d['cleared-by'])) {
      out.push({ field: `runtime-evidence-deferrals[${i}].cleared-by`, why: `cleared-by ${d['cleared-by']} names no evidence and no decision of the person that exists`, fix: 'Clear a deferral with the receipt of the probe or verify run (probe:<descriptor>), or the D-id of a live decision of the person.' });
    }
    if (!same(old['ship-override-authorization'], d['ship-override-authorization']) && !person()) {
      out.push({ field: `runtime-evidence-deferrals[${i}].ship-override-authorization`, why: 'a ship override is the choice of the person', fix: 'Ask the person; the main session records the override through wf_person.' });
    }
  });
  return out;
}

/** Throw when a write of a record changes a protected field (see protectedChanges). */
export function assertNoProtectedChange(name, before, after, opts = {}) {
  const found = protectedChanges(before, after, opts);
  if (!found.length) return;
  throw refuse(`${name}: ${found.map((f) => f.why).join('; ')}`, agentFix(found.map((f) => f.fix).join(' ')));
}
