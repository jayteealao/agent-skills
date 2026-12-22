// The views of the work of wf that a page of an artifact can show. A page names a view and may
// name a workflow, and gets only the fields below: no text of a record, no path, no cost.
import { runStates } from './progress.mjs';
import { readLedger } from './findings.mjs';
import { workflowDir } from './records-root.mjs';
import { liveSlices, openSlices, rosterEntries } from './roster.mjs';
import { statusOf } from './wf-status.mjs';

const text = (v, n = 160) => (v == null ? null : String(v).slice(0, n));

export async function artifactWorkflows(root) {
  const s = await statusOf(root);
  return (s.workflows ?? []).slice(0, 200).map((w) => {
    let all = [];
    try { all = liveSlices(rosterEntries(workflowDir(root, w.slug))); } catch { /* a workflow with no roster yet */ }
    return { slug: text(w.slug), title: text(w.title ?? w.slug), stage: text(w.stage), status: text(w.status), group: text(w.group), slices: all.length, done: all.length - openSlices(all).length, updated: text(w.updatedAt), run: text(w.progress?.state) };
  });
}
export async function artifactSlices(root, { slug } = {}) {
  if (!slug) return [];
  const s = await statusOf(root, slug);
  return (s.slices ?? []).map((x) => ({ slice: text(x.slice), status: text(x.roster), plan: text(x.plan), implement: text(x.implement), verify: text(x.verify), result: text(x.result), complexity: text(x.complexity), after: (x.dependsOn ?? []).map((d) => text(d)) }));
}
export async function artifactFindings(root, { slug } = {}) {
  if (!slug) return [];
  const l = readLedger(workflowDir(root, slug));
  return (l?.findings ?? []).filter((f) => f.status === 'open').slice(0, 300).map((f) => ({ id: text(f.id), severity: text(f.severity), title: text(f.title ?? f.summary), file: text(f.file), slice: text(f.slice) }));
}
export async function artifactRuns(root) {
  return runStates(root).slice(0, 50).map((r) => ({ slug: text(r.slug), state: text(r.outcome), stage: text(r.p?.stage), slice: text(r.p?.slice), at: text(r.p?.updatedAt), says: text(r.line) }));
}
