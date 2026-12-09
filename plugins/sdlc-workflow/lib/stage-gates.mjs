// The facts that code checks before a stage ends (`wf.mjs record stage-done`).
//
// A stage says in its record what it found. These gates compare that record with facts that the
// stage cannot write by its word: the commit that the checkout is on, the results of the slice
// checks that wf saw, and the entries of the decision store.
import { spawnSync } from 'node:child_process';
import { basename } from 'node:path';
import { clip } from './output-budget.mjs';
import { decisionsOf, liveDecisions, settledByStanding } from './decisions.mjs';
import { INDEX_NAME, frontmatterOfDoc } from './records.mjs';
import { REVIEW_TARGET, carriedInto, isPass, readCarried, settleCommand } from './carried-reds.mjs';
import { isProse, readChecks, sliceCheckState } from './slice-checks.mjs';
import { stageFileOf } from './stage-done.mjs';
import { coveredAt } from './suite-runs.mjs';
import { STAGE_SUITES } from './test-profile.mjs';
import { acKey, itemKey, probeGaps, recordTerminal, verifyResultProblems } from './verify-gate.mjs';

const git = (root, args) => spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', windowsHide: true });
const list = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]);

/**
 * What blocks the end of a verify of a slice.
 *
 * - A `pass` holds only for the code that the checkout is on: `verified-head` names a commit, and
 *   the code of HEAD is the code of that commit (prose aside). The commit need not be an ancestor:
 *   an amend, a reword or a rebase that keeps the code keeps the pass. Each slice check of the plan
 *   is met on that code.
 * - A pass agrees with its own acceptance counts (lib/verify-gate.mjs verifyResultProblems).
 * - Each runtime-evidence deferral of the slice carries a probe receipt (probeGaps), as in a
 *   driven verify.
 * - An accept of failing items names who accepted, and the decision store holds that accept
 *   for each item (acceptHeld).
 * - A red that an earlier slice carried to this one (lib/carried-reds.mjs) is met here, on a run
 *   after the carry; so is a pass that an earlier slice owes this one.
 *
 * @returns {{ blocking: string[], fix: string }}
 */
export function verifyGate(dir, slice, { checkout, planBody = '', projectRoot = null }) {
  const index = frontmatterOfDoc(dir, INDEX_NAME) ?? {};
  const verify = frontmatterOfDoc(dir, stageFileOf(dir, '06-verify', slice, index));
  const blocking = [];
  if (!verify) return { blocking, fix: '' };
  const fixes = [];
  if (String(verify.result ?? '') === 'pass') {
    const head = git(checkout, ['rev-parse', 'HEAD']);
    const vh = String(verify['verified-head'] ?? '').trim();
    if (head.status === 0) {
      const tip = head.stdout.trim();
      const at = vh ? git(checkout, ['rev-parse', '--verify', '--quiet', `${vh}^{commit}`]) : null;
      if (!vh) blocking.push('the record says pass and names no verified-head');
      else if (at.status !== 0) blocking.push(`verified-head ${vh.slice(0, 8)} is not a commit that git finds here`);
      else {
        // The trees are compared, not the history: a rewritten commit with the same code still holds.
        const sha = at.stdout.trim();
        const d = git(checkout, ['diff', '--name-only', sha, tip]);
        const code = d.status === 0 ? d.stdout.split(/\r?\n/).filter(Boolean).filter((f) => !isProse(f)) : ['(git cannot compare the commits)'];
        const files = `${code.slice(0, 3).join(', ')}${code.length > 3 ? `, and ${code.length - 3} more` : ''}`;
        if (code.length) blocking.push(git(checkout, ['merge-base', '--is-ancestor', sha, tip]).status === 0
          ? `code changed after verified-head ${vh.slice(0, 8)} (${files})`
          : `the code differs from verified-head ${vh.slice(0, 8)}, which this branch does not hold (${files})`);
      }
      if (blocking.length) fixes.push('Run the checks of the slice on the code as it is now, then write verified-head with the HEAD sha.');
    }
    const st = sliceCheckState(dir, slice, { checkout, planBody });
    blocking.push(...st.blocking);
    for (const c of st.unmet) blocking.push(`the check "${c.name}" is not met`);
    const owed = carriedInto(dir, slice, readChecks(dir)).filter((e) => e.state === 'owed');
    for (const e of owed) blocking.push(isPass(e) ? `the owed pass "${e.name}" of ${e.from?.slug}:${e.from?.slice} is not met here` : `the red "${e.name}" that ${e.from?.slug}:${e.from?.slice} carried to this slice is not met here`);
    if (owed.length) fixes.push(`Run each owed pass and fix each red carried to this slice, then record it met: ${owed.map((e) => settleCommand(e, slice)).join('; ')}. A red in an owed pass came after its verified head: fix it here.`);
    // The red tests that the implement sent forward: none is still red in a suite run at this code.
    const forwarded = projectRoot ? forwardedTests(dir, slice) : [];
    if (forwarded.length) {
      const runs = STAGE_SUITES.verify.map((suite) => ({ suite, c: coveredAt(projectRoot, suite, null) })).filter((x) => x.c.receipt && !x.c.changed.length);
      const before = blocking.length;
      if (!runs.length) blocking.push(`the implement sent ${forwarded.length} red test(s) to this verify (${forwarded.slice(0, 3).join(', ')}), and no suite ran at this code`);
      for (const t of forwarded) {
        const red = runs.find((x) => x.c.failed.includes(t));
        if (red) blocking.push(`the test ${t} that the implement sent to this verify is still red in the ${red.suite} suite`);
      }
      if (blocking.length > before) fixes.push(`Fix each red test that the implement sent forward, re-read its claim for the new play, or carry it with step check --carry-to; then run the ${STAGE_SUITES.verify.join(' and ')} suites at this code (profile run). A verify that cannot make one green writes partial or fail.`);
    }
    if (st.blocking.length || st.unmet.length) fixes.push('Run each slice check that is named through wf (step check --run "<command>", or talk job and step check --job <id>). When a check still fails, the result is not pass: write partial or fail, or record the accept.');
  }
  // A pass that its own counts contradict (also checked when the record is written).
  const contradictions = verifyResultProblems(verify);
  if (contradictions.length) {
    blocking.push(...contradictions);
    fixes.push('Write the result that the evidence supports: record set 06-verify-<slice> result=partial (or fail).');
  }
  // Every runtime-evidence deferral of the slice carries the receipt of its capability probe, in a
  // hand-run verify as in a driven one.
  const t = recordTerminal(verify, index, slice);
  const gaps = probeGaps({ deferrals: t.deferrals.filter((d) => d.own) }, []);
  if (gaps.length) {
    blocking.push(...gaps.map((g) => `the deferral runtime-evidence-deferrals[${g.at}] (${g.reason ?? g.ac}) has no probe receipt`));
    const g = gaps[0];
    const probe = g.clearingProbe ? `its clearing-probe \`${g.clearingProbe}\`, or the capability probe of the wall,` : 'the capability probe of the wall (verify/_deferrals.md, "Attempt before declare")';
    fixes.push(`Run ${probe} now, and write the command and the last line of its output into the entry: record set index 'runtime-evidence-deferrals[${g.at}].probe=<command> -> <output tail>'. A wall that the code owns is no deferral: set its wall-ownership to code-owned and fix it.`);
  }
  const by = String(verify['accepted-by'] ?? '').trim();
  const items = list(verify['accepted-items']).map(String);
  if (by || items.length) {
    const held = acceptHeld(liveDecisions(decisionsOf(dir)), slice, by, items);
    if (!by) blocking.push('the record lists accepted items and does not say who accepted them');
    else if (!held.ok) blocking.push(`the record says that ${by === 'person' ? 'the person' : by === 'delegate' ? 'a delegate' : by} accepted failing items, and the decision store holds no such accept for ${slice}${held.missing.length ? ` (no accept of ${held.missing.join(', ')})` : ''}`);
    if (!by || !held.ok) {
      const keys = (items.length ? items : ['<item>']).map((i) => `verify-accept:${slice}:${i}`);
      fixes.push(by === 'delegate'
        ? `A delegate accepts each item with its own entry: ${keys.map((k) => `decide add --by delegate --key ${k}`).join('; ')}.`
        : `Hold the question for the person with its keys, one per item: ${keys.map((k) => `decide hold --key ${k} --question "Accept ${k.split(':').pop()} as it is?"`).join('; ')}. An answer of the person to one key verify-accept:${slice} holds only when it names every item.`);
    }
  }
  return { blocking, fix: fixes.join(' ') };
}

/**
 * The owed passes that block the end of the packet review: each one owed to the review itself
 * (`@review`), to a slice of the workflow, or to a slice that left the roster (a red owed to a
 * slice keeps its own gate, verifyGate of that slice). The review's run of every suite settles each
 * one, recorded with step check on the slice that owes it.
 *
 * @returns {{ blocking: string[], fix: string }}
 */
export function owedAtReviewGate(dir) {
  const rows = readChecks(dir);
  const targets = [...new Set([REVIEW_TARGET, ...readCarried(dir).map((e) => e.to).filter(Boolean)])];
  const owed = targets.flatMap((t) => carriedInto(dir, t, rows).filter((e) => e.state === 'owed' && (isPass(e) || t === REVIEW_TARGET)).map((e) => ({ e, t })));
  if (!owed.length) return { blocking: [], fix: '' };
  return {
    blocking: owed.map(({ e, t }) => `${isPass(e) ? 'the owed pass' : 'the carried red'} "${e.name}" of ${e.from?.slug}:${e.from?.slice} is owed by ${t === REVIEW_TARGET ? 'this review' : t}`),
    fix: `Record each one met on the code as it is now: ${owed.map(({ e, t }) => settleCommand(e, t, { named: true })).join('; ')}. A covered suite reuses its receipt. A red there came after the verify that passed: the review fixes it, as for any finding.`,
  };
}

/** The ways that a red test leaves an implement, in `red-tests` of the implement record. */
export const RED_OUTCOMES = ['removed', 'ignored', 'deferred'];

/**
 * What blocks the end of an implement: a red suite receipt at the code that the slice ends with
 * (lib/suite-runs.mjs), with a red test that `red-tests` of the implement record does not settle.
 * Each entry is `{ test, outcome: removed|ignored|deferred, reason, fixed-by }`: a removed or
 * ignored test has a reason, and a deferred one names in `fixed-by` the slice or the event that
 * fixes it. A red receipt that names no test is settled by an entry whose test is `suite:<suite>`.
 *
 * @returns {{ blocking: string[], red: { suite: string, tests: string[] }[] }}
 */
export function redTestGate(projectRoot, dir, slice, { suites }) {
  const index = frontmatterOfDoc(dir, INDEX_NAME) ?? {};
  const record = frontmatterOfDoc(dir, stageFileOf(dir, '05-implement', slice, index)) ?? {};
  const entries = list(record['red-tests']).filter((e) => e && typeof e === 'object');
  const blocking = [];
  const red = [];
  for (const suite of suites) {
    const c = coveredAt(projectRoot, suite, null);
    if (!c.receipt || c.receipt.result !== 'fail' || c.changed.length) continue;
    const tests = c.failed.length ? c.failed : [`suite:${suite}`];
    red.push({ suite, tests });
    for (const t of tests) {
      const e = entries.find((x) => String(x.test ?? '').trim() === t);
      if (!e) { blocking.push(`the ${suite} suite is red at HEAD, and red-tests does not settle ${t}`); continue; }
      const outcome = String(e.outcome ?? '');
      if (!RED_OUTCOMES.includes(outcome)) blocking.push(`red-tests: ${t} has outcome "${outcome}", not one of ${RED_OUTCOMES.join(', ')}`);
      else if (outcome === 'deferred' && !String(e['fixed-by'] ?? '').trim()) blocking.push(`red-tests: ${t} is deferred and names no fixed-by (the slice or the event that fixes it)`);
      else if (outcome !== 'deferred' && !String(e.reason ?? '').trim()) blocking.push(`red-tests: ${t} is ${outcome} with no reason`);
    }
  }
  return { blocking, red };
}

/**
 * The red tests that the implement of a slice sent forward to its verify: entries of `red-tests`
 * that are `deferred` with `fixed-by` naming verify or the slice itself. One line each, with the
 * class and the reason that the implement gave.
 */
function forwardedEntries(dir, slice) {
  const index = frontmatterOfDoc(dir, INDEX_NAME) ?? {};
  const record = frontmatterOfDoc(dir, stageFileOf(dir, '05-implement', slice, index)) ?? {};
  return list(record['red-tests'])
    .filter((e) => e && typeof e === 'object' && e.outcome === 'deferred' && String(e.test ?? '').trim())
    .filter((e) => { const to = String(e['fixed-by'] ?? '').trim(); return to === slice || /^verify\b/.test(to); });
}

/** The names of the red tests that the implement of a slice sent forward to its verify. */
export function forwardedTests(dir, slice) {
  return forwardedEntries(dir, slice).map((e) => String(e.test).trim());
}

export function deferredToVerifyLines(dir, slice) {
  // A long reason is cut with the marker of the read of the whole one.
  const index = frontmatterOfDoc(dir, INDEX_NAME) ?? {};
  const at = `record get ${basename(dir)} ${stageFileOf(dir, '05-implement', slice, index).replace(/\.md$/, '')} --field red-tests`;
  return forwardedEntries(dir, slice)
    .map((e) => `- ${String(e.test)}${e.class ? ` (${e.class})` : ''}${e.reason ? ` — ${clip(String(e.reason).replace(/\s+/g, ' '), 300, at)}` : ''}`);
}

const ACCEPT_BY = (e) => e.by === 'person' || e.by === 'delegate' || settledByStanding(e.by);

/**
 * Does the decision store hold the accept that a verify record names? `by` is `person`, `delegate`
 * or a decision id; `items` are the accepted items.
 * - person: a live answer of the person with the key `verify-accept:<slice>:<item>` for each item,
 *   or one `verify-accept:<slice>` whose answer names every item;
 * - delegate: a live entry by a delegate with the key `verify-accept:<slice>:<item>` for each item;
 * - D-n: that live entry is an answer by the person, a delegate or a standing rule, in the scope
 *   of the slice.
 * @returns {{ ok: boolean, missing: string[] }}
 */
export function acceptHeld(live, slice, by, items) {
  const forSlice = (e) => !e.scope?.slice || e.scope.slice === slice;
  // An item is named by its key (itemKey): `AC3 fails` and `ac3` are one item, and so are `strength-gap` and `Strength gap: 3 of 5`.
  const prefix = `verify-accept:${slice}:`;
  const keyed = (who, item) => live.some((e) => who(e) && e.kind === 'answer' && String(e.key ?? '').startsWith(prefix) && itemKey(String(e.key).slice(prefix.length)) === itemKey(item));
  if (by === 'person' || by === 'delegate') {
    const who = (e) => e.by === by;
    const whole = by === 'person' ? live.filter((e) => who(e) && e.kind === 'answer' && e.key === `verify-accept:${slice}`) : [];
    const named = (item) => whole.some((e) => String(e.answer ?? '').replace(/[-\s]/g, '').toUpperCase().includes(acKey(item)));
    const missing = items.filter((i) => !keyed(who, i) && !named(i));
    return { ok: items.length > 0 && !missing.length, missing };
  }
  if (/^D-\d+$/.test(by)) {
    const e = live.find((x) => x.id === by);
    return { ok: Boolean(e && e.kind === 'answer' && ACCEPT_BY(e) && forSlice(e)), missing: [] };
  }
  return { ok: false, missing: [] };
}
