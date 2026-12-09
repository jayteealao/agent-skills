// The evidence of a running slice, for a reviewer who judges whether the slice does its plan:
// the slice and its plan, each step as recorded with its commit, the commits of the branch since
// the slice started, the files the plan names and the files that changed, the steers, notes and
// rules that bind the slice, and its checks. It gathers; it does not judge. Whether a step with no
// commit skipped real work, or a test edit weakened a test, is the reviewer's call
// (reference/yolo/_fidelity.md).
import { execFileSync } from 'node:child_process';

import { sectionOf } from './brief.mjs';
import { decisionShort, decisionsOf, liveDecisions, wholeAnswerAt } from './decisions.mjs';
import { readRules, ruleCheckLine, ruleLine } from './project-rules.mjs';
import { readDoc } from './records.mjs';
import { workflowDir } from './records-root.mjs';
import { checkLine, checksOf } from './slice-checks.mjs';
import { planDocOf, readPlan, readSteps, stepCheckout, whereOf } from './steps.mjs';

/** The characters of the text of one plan step in the evidence; the plan record holds the rest. */
export const STEP_TEXT_CAP = 900;
/** The most commits that the evidence lists. */
export const COMMIT_CAP = 80;

const git = (cwd, args) => {
  try { return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 32 * 1024 * 1024 }).trim(); } catch { return null; }
};

/** The paths in backticks of a text that look like files: `crates/a/b.rs`, `src/x.ts`. */
export function namedFiles(text) {
  const out = new Set();
  for (const m of String(text ?? '').matchAll(/`([^`\s:#]+\.[A-Za-z0-9]{1,8})(?:[:#][^`\s]*)?`/g)) {
    const p = m[1].replace(/^\.\//, '');
    if (/[/\\]/.test(p) || /\.[a-z]{1,5}$/i.test(p)) out.add(p.replace(/\\/g, '/'));
  }
  return [...out];
}

/** The rows of the current run of a slice: the rows after its last `complete`. */
function currentRun(slugDir, slice) {
  const mine = readSteps(slugDir).filter((r) => r.slice === slice);
  let from = 0;
  mine.forEach((r, i) => { if (r.event === 'complete') from = i + 1; });
  return mine.slice(from);
}

/**
 * The evidence of one slice: `{ slice, base, head, goal, steps, order, commits, files, binding, checks, reads }`.
 * `checkout` is the git checkout of the work (a worktree), else the project.
 */
export function fidelityEvidence(projectRoot, slug, slice, { checkout = null } = {}) {
  const dir = workflowDir(projectRoot, slug);
  const cwd = checkout ?? stepCheckout(projectRoot);
  const sliceDoc = readDoc(dir, `03-slice-${slice}.md`);
  const planDoc = planDocOf(dir, slice);
  const plan = readPlan(planDoc?.body ?? '');
  const where = whereOf(dir, slice);
  const run = currentRun(dir, slice);

  // The base: the HEAD when the first step of this run started.
  const firstStart = run.find((r) => r.event === 'start' && r.head);
  const base = firstStart?.head ?? null;
  const head = git(cwd, ['rev-parse', 'HEAD']);

  // Each step of the plan, with its text and what the record says of it.
  const doneBy = new Map(where.done.map((d) => [d.n, d]));
  const subjectOf = new Map(run.filter((r) => r.event === 'done' && r.sha && !r.noChange).map((r) => [r.sha, r.subject ?? null]));
  const steps = plan.steps.map((s) => {
    const d = doneBy.get(s.n);
    const raw = (plan.texts.get(s.n) ?? []).join('\n').trim();
    const text = raw.length > STEP_TEXT_CAP ? `${raw.slice(0, STEP_TEXT_CAP)}… (the whole step: the plan record)` : raw;
    const state = d ? (d.noChange ? 'done, no change' : 'done') : where.current?.n === s.n ? 'running' : where.stopped?.n === s.n ? `stopped: ${where.stopped.reason ?? where.stopped.kind}` : 'not done';
    return { n: s.n, title: s.title, state, sha: d && !d.noChange ? d.sha ?? null : null, subject: d?.sha && !d.noChange ? subjectOf.get(d.sha) ?? null : null, files: namedFiles(raw), text };
  });
  // The order in which the steps were done, as the record has it.
  const order = run.filter((r) => r.event === 'done').map((r) => r.step);

  // The commits since the base, each with its files, and the step that names it (or none).
  // A step done with no change records the HEAD it ended on, which is another step's commit: it names none.
  const stepOfSha = new Map(where.done.filter((d) => d.sha && !d.noChange).map((d) => [d.sha, d.n]));
  const otherSlices = new Map(readSteps(dir).filter((r) => r.event === 'done' && r.sha && r.slice !== slice).map((r) => [r.sha, r.slice]));
  let commits = [];
  if (base && head) {
    const log = git(cwd, ['log', '--reverse', '--format=%x1e%H%x09%s', '--name-only', `${base}..HEAD`]) ?? '';
    commits = log.split('\x1e').filter((b) => b.trim()).map((b) => {
      const [first, ...rest] = b.trim().split(/\r?\n/);
      const [sha, subject] = first.split('\t');
      const step = stepOfSha.get(sha) ?? null;
      return { sha: sha.slice(0, 12), subject, step, ...(step === null && otherSlices.has(sha) ? { slice: otherSlices.get(sha) } : {}), files: rest.filter(Boolean) };
    });
  }
  const moreCommits = Math.max(0, commits.length - COMMIT_CAP);
  if (moreCommits) commits = commits.slice(-COMMIT_CAP);

  // The files: those the plan names, those that changed, and the named ones that did not.
  const likely = sectionOf(planDoc?.body ?? '', 'Likely Files / Areas to Touch') ?? '';
  const named = [...new Set([...namedFiles(likely), ...steps.flatMap((s) => s.files)])];
  const changed = base && head ? (git(cwd, ['diff', '--name-only', `${base}..HEAD`]) ?? '').split(/\r?\n/).filter(Boolean) : [];
  const changedSet = new Set(changed);
  const untouched = named.filter((f) => !changedSet.has(f) && !changed.some((c) => c.endsWith(`/${f}`)));
  const tests = changed.filter((f) => /(^|\/)(tests?|__tests__|spec)\/|_test\.|\.test\.|\.spec\.|_tests?\.rs$/.test(f));

  // What binds the slice: its steers and notes, every live steer, and the project rules with their checks.
  const live = liveDecisions(decisionsOf(dir), { slice });
  const binding = {
    steers: live.filter((e) => e.kind === 'steer' || e.kind === 'note').map((e) => decisionShort(e, { answer: 400, where: (x) => wholeAnswerAt(x, slug) })),
    rules: readRules(projectRoot, { slug }).map((r) => ({ rule: ruleLine(r), ...(ruleCheckLine(r) ? { check: ruleCheckLine(r) } : {}) })),
  };

  const goal = sliceDoc ? Object.fromEntries(['Goal', 'Scope', 'Acceptance Criteria'].map((h) => [h, sectionOf(sliceDoc.body, h)]).filter(([, v]) => v)) : {};
  const checks = checksOf(dir, slice).map(checkLine);
  const planChecks = sectionOf(planDoc?.body ?? '', 'Slice Checks');

  return {
    slug, slice, checkout: cwd.replace(/\\/g, '/'), base, head,
    goal, steps, order, current: where.current, stopped: where.stopped,
    commits, moreCommits,
    files: { named, changed, untouched, tests },
    binding, checks, planChecks,
    reads: {
      diff: base ? `git -C "${cwd.replace(/\\/g, '/')}" diff ${base.slice(0, 12)}..HEAD -- <files>` : null,
      commit: 'git -C "<checkout>" show <sha>',
      plan: `wf_read { "slug": "${slug}", "items": [{ "op": "record get", "full": true, "name": "04-plan-${slice}" }] }`,
    },
  };
}

/**
 * The steps done with no change whose planned files no commit of the slice touched:
 * `[{ n, title, files }]`. A file that another step changed is not named. With no base (no step
 * started with a HEAD), nothing is known, and the list is empty.
 */
export function untouchedNoChangeSteps(e) {
  if (!e?.base) return [];
  const untouched = new Set(e.files?.untouched ?? []);
  return (e.steps ?? [])
    .filter((s) => s.state === 'done, no change')
    .map((s) => ({ n: s.n, title: s.title, files: (s.files ?? []).filter((f) => untouched.has(f)) }))
    .filter((s) => s.files.length);
}

/** One warning line for those steps, or null. */
export function untouchedNoChangeLine(rows) {
  if (!rows?.length) return null;
  const each = rows.map((r) => `step ${r.n} (${r.files.slice(0, 3).join(', ')}${r.files.length > 3 ? `, and ${r.files.length - 3} more` : ''})`).join('; ');
  return `done with no change, and no commit of the slice touched the files that the plan names for it: ${each}. Check that the work was not skipped; when it was not needed, say why in the implement record`;
}

/** The evidence as text, for a reader. */
export function fidelityText(e) {
  const out = [`# Evidence: ${e.slug} ${e.slice}`, '', `checkout: ${e.checkout}`, `base: ${e.base ?? '(no step started)'} · HEAD: ${e.head ?? '?'}`];
  out.push('', '## Goal', '', ...Object.entries(e.goal).map(([h, v]) => `### ${h}\n\n${v}`));
  out.push('', '## Steps', '', `Done in this order: ${e.order.join(', ') || 'none'}${e.current ? ` · running: ${e.current.n}` : ''}${e.stopped ? ` · stopped at ${e.stopped.n}` : ''}`);
  for (const s of e.steps) {
    out.push('', `### ${s.n}. ${s.title} — ${s.state}${s.sha ? ` (${s.sha.slice(0, 12)}${s.subject ? `: ${s.subject}` : ''})` : ''}`);
    if (s.text) out.push('', s.text);
  }
  out.push('', '## Commits since the base', '');
  if (e.moreCommits) out.push(`(${e.moreCommits} older commits not listed)`);
  for (const c of e.commits) out.push(`- ${c.sha} ${c.step !== null ? `[step ${c.step}]` : c.slice ? `[slice ${c.slice}]` : '[no step]'} ${c.subject} — ${c.files.join(', ') || 'no files'}`);
  if (!e.commits.length) out.push('none');
  out.push('', '## Files', '', `- named by the plan and not changed: ${e.files.untouched.join(', ') || 'none'}`, `- tests changed: ${e.files.tests.join(', ') || 'none'}`, `- changed: ${e.files.changed.length}`);
  out.push('', '## Steers and notes of the slice', '', ...(e.binding.steers.length ? e.binding.steers.map((l) => `- ${l}`) : ['none']));
  out.push('', '## Project rules', '', ...(e.binding.rules.length ? e.binding.rules.map((r) => `- ${r.rule}${r.check ? `\n  ${r.check}` : ''}`) : ['none']));
  out.push('', '## Checks', '', ...(e.planChecks ? [e.planChecks, ''] : []), ...(e.checks.length ? e.checks.map((l) => `- ${l}`) : ['none recorded']));
  out.push('', '## Reads', '', `- the diff: ${e.reads.diff ?? '(no base)'}`, `- one commit: ${e.reads.commit}`, `- the whole plan: ${e.reads.plan}`);
  return `${out.join('\n')}\n`;
}
