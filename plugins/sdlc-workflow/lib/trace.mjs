// `status recap <slug> trace`: acceptance criterion × slice × test × evidence rung × commit, with
// the orphans both ways, read-only. It writes no recap and reconciles no index.
//
// It reads what the records hold: the acceptance criteria of `02-shape.md` and of each
// `03-slice-<slice>.md`, the `ac-evidence` rows of each `06-verify-<slice>.md` (the commit each
// ran at, `verified-head`), the `source-head` of a study record that another workflow consumes,
// `source-refs` of the index (the tickets the work answers), and the named sign-offs (approval
// decisions keyed `sign-off:<scope>`). Each evidence cell gets one of four states, by a compare
// with the code now: current, stale, failed, missing. `acKey` (lib/verify-gate.mjs) names an AC.
import { execFileSync } from 'node:child_process';

import { decisionsOf } from './decisions.mjs';
import { INDEX_NAME, frontmatterOfDoc, listDocs, readDoc } from './records.mjs';
import { workflowDir } from './records-root.mjs';
import { acKey } from './verify-gate.mjs';

export const EVIDENCE_STATES = Object.freeze(['current', 'stale', 'failed', 'missing']);

const AC_RE = /\bAC[-\s]?\d[\w.]*/gi;
const FAILED = new Set(['not-met', 'not met', 'fail', 'failed', 'partially met', 'partial']);

const defaultGit = (cwd, args) => {
  try { return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; }
};

/** The AC keys that a text names, in order, once each. */
export function acKeysOf(text) {
  const seen = new Set();
  for (const m of String(text ?? '').matchAll(AC_RE)) seen.add(acKey(m[0]));
  return [...seen];
}

const section = (body, heading) => {
  const lines = String(body ?? '').split(/\r?\n/);
  const at = lines.findIndex((l) => new RegExp(`^#+\\s+${heading}\\s*$`, 'i').test(l));
  if (at < 0) return '';
  const level = /^#+/.exec(lines[at])[0].length;
  let end = at + 1;
  while (end < lines.length && !(/^#+\s/.test(lines[end]) && /^#+/.exec(lines[end])[0].length <= level)) end += 1;
  return lines.slice(at + 1, end).join('\n');
};

/**
 * The state of one evidence row against the code now. `changed(head)` lists the files that
 * changed from that commit to HEAD, or null when git does not know the commit.
 */
export function evidenceState(row, changed) {
  if (!row) return { state: 'missing' };
  if (FAILED.has(String(row.result ?? '').toLowerCase())) return { state: 'failed', head: row['verified-head'] ?? null };
  const head = String(row['verified-head'] ?? '').trim();
  if (!head) return { state: 'missing', why: 'the evidence names no commit' };
  const files = changed(head);
  const refresh = row.command ?? null;
  if (files === null) return { state: 'stale', head, why: `git does not know ${head}`, refresh };
  const covers = Array.isArray(row.covers) && row.covers.length ? row.covers.map((f) => String(f).replace(/\\/g, '/')) : null;
  const touched = files.filter((f) => !f.startsWith('.ai/') && (!covers || covers.some((c) => f === c || f.startsWith(`${c.replace(/\/+$/, '')}/`))));
  return touched.length ? { state: 'stale', head, touched, refresh } : { state: 'current', head };
}

/** The trace of a workflow. `{ slug, sourceRefs, rows, orphans, sources, signOffs, head }`. */
export function traceOf(root, slug, { cwd = root, git = defaultGit } = {}) {
  const dir = workflowDir(root, slug);
  const index = frontmatterOfDoc(dir, INDEX_NAME) ?? {};
  const head = (git(cwd, ['rev-parse', 'HEAD']) ?? '').trim() || null;
  const cache = new Map();
  const changed = (sha) => {
    if (!cache.has(sha)) {
      const out = git(cwd, ['diff', '--name-only', `${sha}..HEAD`]);
      cache.set(sha, out === null ? null : out.split(/\r?\n/).map((s) => s.trim().replace(/\\/g, '/')).filter(Boolean));
    }
    return cache.get(sha);
  };
  const shapeAcs = acKeysOf(section(readDoc(dir, '02-shape.md')?.body, 'Acceptance Criteria'));
  const sliceFm = frontmatterOfDoc(dir, '03-slice.md');
  const slices = (Array.isArray(sliceFm?.slices) ? sliceFm.slices : []).map((s) => (typeof s === 'string' ? s : s?.slug)).filter(Boolean);
  const acSlices = new Map();
  for (const s of slices) {
    for (const k of acKeysOf(section(readDoc(dir, `03-slice-${s}.md`)?.body, 'Acceptance Criteria'))) {
      if (!acSlices.has(k)) acSlices.set(k, []);
      acSlices.get(k).push(s);
    }
  }
  const evidence = new Map();
  for (const s of slices) {
    const v = frontmatterOfDoc(dir, `06-verify-${s}.md`);
    for (const row of Array.isArray(v?.['ac-evidence']) ? v['ac-evidence'] : []) {
      if (!row?.ac) continue;
      evidence.set(`${acKey(row.ac)}\u0000${s}`, { ...row, 'verified-head': row['verified-head'] ?? v['verified-head'] ?? null });
    }
  }
  const allAcs = [...new Set([...shapeAcs, ...acSlices.keys()])];
  const rows = [];
  for (const ac of allAcs) {
    const owners = acSlices.get(ac) ?? [];
    if (!owners.length) { rows.push({ ac, slice: null, test: null, rung: null, ...evidenceState(null, changed) }); continue; }
    for (const s of owners) {
      const row = evidence.get(`${ac}\u0000${s}`) ?? null;
      rows.push({ ac, slice: s, test: row?.test ?? row?.command ?? null, rung: row?.rung ?? null, ...evidenceState(row, changed) });
    }
  }
  const known = new Set(allAcs.flatMap((ac) => (acSlices.get(ac) ?? []).map((s) => `${ac}\u0000${s}`)));
  const orphans = {
    acWithoutSlice: allAcs.filter((ac) => !(acSlices.get(ac) ?? []).length),
    acWithoutEvidence: rows.filter((r) => r.slice && r.state === 'missing').map((r) => `${r.ac} (${r.slice})`),
    evidenceWithoutAc: [...evidence.keys()].filter((k) => !known.has(k)).map((k) => k.replace('\u0000', ' (') + ')'),
  };
  const sources = [];
  for (const name of listDocs(dir)) {
    const fm = frontmatterOfDoc(dir, name);
    const at = String(fm?.['source-head'] ?? '').trim();
    if (!at) continue;
    const files = changed(at);
    sources.push({ record: name, 'source-head': at, state: files === null ? 'stale' : files.filter((f) => !f.startsWith('.ai/')).length ? 'stale' : 'current', ...(files ? { drift: files.filter((f) => !f.startsWith('.ai/')).length } : { why: `git does not know ${at}` }) });
  }
  const signOffs = decisionsOf(dir).filter((d) => d.kind === 'approval' && /^sign-off:/.test(String(d.key ?? '')))
    .map((d) => ({ key: d.key, answer: d.answer ?? null, by: d.by ?? null, at: d.at ?? null }));
  return { slug, head, sourceRefs: Array.isArray(index['source-refs']) ? index['source-refs'] : [], rows, orphans, sources, signOffs };
}

/** The trace for a person: one line per cell, then the orphans, the sources and the sign-offs. */
export function traceText(t) {
  const lines = [`Trace of ${t.slug} at ${t.head ? t.head.slice(0, 12) : 'an unknown HEAD'}${t.sourceRefs.length ? `; it answers ${t.sourceRefs.join(', ')}` : ''}:`];
  for (const r of t.rows) {
    const where = r.slice ? `${r.ac} × ${r.slice}` : `${r.ac} × no slice`;
    const ev = [r.test, r.rung, r.head ? r.head.slice(0, 12) : null].filter(Boolean).join(', ');
    lines.push(`- ${where}: ${r.state}${ev ? ` (${ev})` : ''}${r.state === 'stale' && r.refresh ? `; refresh with ${r.refresh}` : ''}${r.why ? `; ${r.why}` : ''}`);
  }
  if (!t.rows.length) lines.push('- no acceptance criterion found');
  const o = t.orphans;
  if (o.acWithoutSlice.length) lines.push(`AC in no slice: ${o.acWithoutSlice.join(', ')}`);
  if (o.acWithoutEvidence.length) lines.push(`AC with no evidence: ${o.acWithoutEvidence.join(', ')}`);
  if (o.evidenceWithoutAc.length) lines.push(`Evidence for no known AC: ${o.evidenceWithoutAc.join(', ')}`);
  for (const s of t.sources) lines.push(`Source ${s.record}: ${s.state} at ${s['source-head'].slice(0, 12)}${s.drift ? ` (${s.drift} file(s) changed since)` : ''}`);
  lines.push(t.signOffs.length ? `Sign-offs: ${t.signOffs.map((s) => `${s.key} by ${s.by}`).join('; ')}` : 'Sign-offs: none recorded');
  return lines.join('\n');
}
