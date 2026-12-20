// The rules of a clean verify and of its deferrals (lib/verify-gate.mjs): the functions that
// record stage-done runs for a hand-run verify, and that the yolo driver copies for a driven one.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  acKey, classificationIndex, isRuntimeEvidenceClass, itemKey, notRuntimeAcs, probeGaps, reconcileDeferrals,
  acceptCloses, acceptLeavesOpen, notAccepted, recordTerminal, runtimeDeferralCount, verifyClean, verifyResultProblems, verifyRosterStatus,
} from '../../lib/verify-gate.mjs';

// A verify terminal of a converged loop with a known, empty residual.
const converged = (over = {}) => ({ convergence: 'converged', result: 'partial', substantiveResidual: false, ...over });

test('verifyClean: a plain pass is clean', () => {
  assert.equal(verifyClean({ convergence: 'converged', result: 'pass' }, []), true);
  assert.equal(verifyClean({ convergence: 'not-needed', result: 'pass' }, undefined), true);
});

test('verifyClean: null terminal or non-converged loop is never clean', () => {
  assert.equal(verifyClean(null, []), false);
  assert.equal(verifyClean({ convergence: 'escalated', result: 'pass' }, []), false);
});

test('verifyClean: a substantive residual hard-stops even when converged', () => {
  assert.equal(verifyClean(converged({ result: 'pass', substantiveResidual: true }), []), false);
  assert.equal(verifyClean(converged({ substantiveResidual: true, deferrals: [{ ac: 'AC1' }] }), []), false);
});

test('verifyClean: a deferral-only partial is clean via terminal.deferrals[]', () => {
  assert.equal(verifyClean(converged({ deferrals: [{ ac: 'AC1', reason: 'no device' }] }), []), true);
});

test('verifyClean: a deferral parked in residual[] is clean (the v9.114.0 false-stop fix)', () => {
  // The scenario the fix targets: subagent parks the plan-authorized deferral in the
  // sibling residual[] with empty terminal.deferrals[]. Must be treated as clean.
  assert.equal(
    verifyClean(converged({ deferrals: [] }), [{ ac: 'AC2', reason: 'live service unreachable here' }]),
    true
  );
});

test('verifyClean: a partial with NOTHING recorded stays un-clean', () => {
  assert.equal(verifyClean(converged({ deferrals: [] }), []), false);
  assert.equal(verifyClean(converged({ deferrals: [] }), undefined), false);
});

test('verifyClean: a partial whose only residual is an ac-LESS note is NOT clean (the hole this fix closes)', () => {
  // residual[] is the broader "deferred / could-not-fix" bucket. An ac-less note would
  // pass a bare `.length > 0` check yet record nothing for /wf ship to block on. The gate
  // must agree with collectDeferrals, which drops ac-less entries — so this HARD-STOPs.
  assert.equal(verifyClean(converged({ deferrals: [] }), [{ finding: 'flaky teardown', reason: 'x' }]), false);
  // ...and an ac-less entry in terminal.deferrals[] is likewise not enough on its own.
  assert.equal(verifyClean(converged({ deferrals: [{ reason: 'no ac named' }] }), []), false);
  // But mixing an ac-less note WITH a real ac-bearing deferral is clean (the deferral carries it).
  assert.equal(
    verifyClean(converged({ deferrals: [] }), [{ finding: 'note' }, { ac: 'AC3', reason: 'gated' }]),
    true
  );
});

// ---------------------------------------------------------------------------
// probeGaps — the deferral-LAW compliance check verifyClean deliberately does NOT
// enforce. Returns ac-bearing deferral entries (deduped by ac, both arrays) with no
// non-empty `probe`. A non-empty result drives ONE corrective re-run, then a hard-stop.
// ---------------------------------------------------------------------------
test('probeGaps: every deferral receipted ⇒ no gaps', () => {
  assert.deepEqual(
    probeGaps({ deferrals: [{ ac: 'AC1', reason: 'r', probe: 'adb devices → none' }] }, []),
    []
  );
  assert.deepEqual(probeGaps({ deferrals: [] }, []), []);
});

test('probeGaps: a probe-less deferral is the only gap returned', () => {
  const gaps = probeGaps({ deferrals: [
    { ac: 'AC1', reason: 'r1', probe: 'firebase projects:list → 0 projects' },
    { ac: 'AC2', reason: 'r2' },   // no probe
  ] }, []);
  assert.equal(gaps.length, 1);
  assert.equal(gaps[0].ac, 'AC2');
});

test('probeGaps: an empty / whitespace probe counts as missing', () => {
  assert.equal(probeGaps({ deferrals: [{ ac: 'AC1', reason: 'r', probe: '' }] }, []).length, 1);
  assert.equal(probeGaps({ deferrals: [{ ac: 'AC1', reason: 'r', probe: '   ' }] }, []).length, 1);
});

test('probeGaps: a probe on the residual copy credits the terminal copy of the same ac (dedupe either array)', () => {
  // terminal copy carries no probe; the residual-parked copy of the SAME ac does → compliant.
  assert.deepEqual(
    probeGaps({ deferrals: [{ ac: 'AC1', reason: 'r' }] }, [{ ac: 'AC1', reason: 'r', probe: 'env KEY unset' }]),
    []
  );
});

test('probeGaps: ac-less notes are ignored (match collectDeferrals)', () => {
  assert.deepEqual(probeGaps({ deferrals: [{ reason: 'no ac named' }] }, [{ note: 'flaky teardown' }]), []);
});

test('probeGaps: gaps are drawn from BOTH arrays and deduped by ac', () => {
  const gaps = probeGaps(
    { deferrals: [{ ac: 'AC1', reason: 'a' }] },                        // no probe
    [{ ac: 'AC1', reason: 'a' }, { ac: 'AC2', reason: 'b' }]            // AC1 dup (no probe), AC2 new (no probe)
  );
  assert.deepEqual(gaps.map(g => g.ac).sort(), ['AC1', 'AC2']);
});

test('acKey: extracts and normalizes the leading AC token across label shapes', () => {
  assert.equal(acKey('AC2'), acKey('AC2 — three consecutive turns are heard'));
  assert.equal(acKey('ac-7a'), acKey('AC 7a'));
  assert.equal(acKey('AC3.1'), acKey('ac3.1 — decimal sub-criterion'));
  // free-form labels fall back to the whole trimmed string — distinct labels stay distinct
  assert.notEqual(acKey('latency budget'), acKey('cold-start budget'));
  assert.notEqual(acKey('AC2'), acKey('AC21'));
});

test('probeGaps: a bare residual copy dedupes against the labeled, receipted terminal copy (Playster false HARD-STOP)', () => {
  // the exact shape that burned two Playster runs: fully-labeled + receipted in
  // terminal.deferrals[], bare duplicate in residual[]
  const t = { deferrals: [{ ac: 'AC2 — three consecutive turns are heard', probe: 'adb devices → 1 device' }] };
  const residual = [{ ac: 'AC2' }];
  assert.deepEqual(probeGaps(t, residual), []);
});

test('probeGaps: normalization never credits a receipt to a genuinely different AC', () => {
  const t = { deferrals: [{ ac: 'AC2 — heard', probe: 'probe ran' }] };
  const residual = [{ ac: 'AC3' }];
  const gaps = probeGaps(t, residual);
  assert.equal(gaps.length, 1);
  assert.equal(gaps[0].ac, 'AC3');
});

test('isRuntimeEvidenceClass: an absent classification is no disagreement (leave the entry alone)', () => {
  assert.equal(isRuntimeEvidenceClass(undefined), true);
  assert.equal(isRuntimeEvidenceClass(''), true);
  assert.equal(isRuntimeEvidenceClass('   '), true);
});

test('isRuntimeEvidenceClass: the runtime-evidence family agrees with the driver', () => {
  assert.equal(isRuntimeEvidenceClass('runtime-evidence'), true);
  assert.equal(isRuntimeEvidenceClass('environment-negotiable'), true);   // wall-ownership vocabulary
  assert.equal(isRuntimeEvidenceClass('external'), true);
  assert.equal(isRuntimeEvidenceClass('RUNTIME-EVIDENCE'), true);         // case-insensitive
});

test('isRuntimeEvidenceClass: anything else is a disagreement to reconcile', () => {
  assert.equal(isRuntimeEvidenceClass('build-capability'), false);
  assert.equal(isRuntimeEvidenceClass('scope'), false);
  assert.equal(isRuntimeEvidenceClass('code-owned'), false);
});

test('classificationIndex: a recorded DECISION outranks the index ledger for the same AC', () => {
  const outcome = {
    ran: [{ stage: 'verify', slice: 's1', decisions: [{ class: 'implementation-detail', ac: 'AC-NC1', classification: 'build-capability' }] }],
  };
  const map = classificationIndex(outcome, [{ slice: 's1', ac: 'AC-NC1', wallOwnership: 'external' }]);
  const rec = map.get(acKey('AC-NC1'));
  assert.equal(rec.classification, 'build-capability');
  assert.equal(rec.source, 'recorded-decision');
});

test('classificationIndex: the index ledger supplies a classification when no decision does', () => {
  const map = classificationIndex({ ran: [] }, [{ slice: 's1', ac: 'AC4', wallOwnership: 'code-owned' }]);
  assert.equal(map.get(acKey('AC4')).source, 'index-ledger');
});

test('reconcileDeferrals: the exact incident — a decision reclassifies AC-NC1 out of the ship-block list', () => {
  const outcome = {
    ran: [{
      stage: 'verify', slice: 'notif',
      decisions: [{ class: 'implementation-detail', ac: 'AC-NC1', classification: 'build-capability', decision: 'AC-NC1 stays a build-capability deferral, NOT runtime-evidence' }],
    }],
  };
  const collected = [
    { slice: 'notif', ac: 'AC-NC1', reason: 'release build unavailable' },
    { slice: 'notif', ac: 'AC-NC2', reason: 'no device attached', probe: 'adb devices -> (empty)' },
  ];
  const { deferrals, reconciled } = reconcileDeferrals(outcome, collected, []);
  // the reclassified AC leaves the list /wf ship blocks on ...
  assert.deepEqual(deferrals.map(d => d.ac), ['AC-NC2']);
  // ... and is REPORTED rather than dropped, carrying who said so and why
  assert.equal(reconciled.length, 1);
  assert.equal(reconciled[0].ac, 'AC-NC1');
  assert.equal(reconciled[0].recordedClassification, 'build-capability');
  assert.equal(reconciled[0].source, 'recorded-decision');
  assert.match(reconciled[0].note, /canonical/);
});

test('reconcileDeferrals: label variance does not defeat reconciliation (acKey-normalized)', () => {
  const outcome = { ran: [{ stage: 'verify', decisions: [{ ac: 'AC2', classification: 'build-capability' }] }] };
  const { deferrals, reconciled } = reconcileDeferrals(outcome, [{ slice: 's1', ac: 'AC2 — three consecutive turns are heard' }], []);
  assert.equal(deferrals.length, 0);
  assert.equal(reconciled.length, 1);
});

test('reconcileDeferrals: agreement is silent — nothing is moved and nothing is reported', () => {
  const outcome = { ran: [{ stage: 'verify', decisions: [{ ac: 'AC2', classification: 'runtime-evidence' }] }] };
  const collected = [{ slice: 's1', ac: 'AC2', reason: 'no emulator', probe: 'adb devices' }];
  const { deferrals, reconciled } = reconcileDeferrals(outcome, collected, []);
  assert.deepEqual(deferrals, collected);
  assert.deepEqual(reconciled, []);
});

test('reconcileDeferrals: no recorded classifications at all ⇒ pass-through untouched', () => {
  const collected = [{ slice: 's1', ac: 'AC1', reason: 'x' }];
  const { deferrals, reconciled } = reconcileDeferrals({ ran: [] }, collected, []);
  assert.equal(deferrals, collected);   // same array, no copy
  assert.deepEqual(reconciled, []);
});

// An accept clears a verify only when the agent named every item that still fails and each one
// is accepted; a residual it left out is unknown, not clean.
test('verifyClean: an accept clears only the failing items it names', () => {
  const t = (o) => ({ convergence: 'escalated', result: 'fail', substantiveResidual: false, acceptedItems: [{ item: 'AC-9', by: 'D-4' }], ...o });
  assert.equal(verifyClean(t({ failingItems: ['AC-9'] }), []), true);
  assert.equal(verifyClean(t({ failingItems: ['AC-9 the slow path', 'AC-3'] }), []), false);
  assert.equal(verifyClean(t({}), []), false, 'no failingItems: the accept cannot be checked');
  assert.equal(verifyClean(t({ failingItems: ['AC-9'], substantiveResidual: undefined }), []), false);
  assert.equal(verifyClean({ convergence: 'converged', result: 'partial', deferrals: [{ ac: 'AC1' }] }, []), false, 'a partial with no residual answer is not clean');
});

test('itemKey: an item is one item whatever its case, punctuation or the text after a colon', () => {
  assert.equal(itemKey('strength-gap'), itemKey('Strength gap: 3 of 5 lifts pass'));
  assert.equal(itemKey('AC-3'), itemKey('ac3: the chart is late'));
  assert.notEqual(itemKey('strength-gap'), itemKey('speed-gap'));
  const t = { convergence: 'escalated', result: 'fail', substantiveResidual: false, acceptedItems: [{ item: 'strength-gap', by: 'D-1' }] };
  assert.equal(verifyClean({ ...t, failingItems: ['Strength gap: 3 of 5'] }, []), true);
  assert.equal(verifyClean({ ...t, failingItems: ['Strength gap: 3 of 5', 'speed gap'] }, []), false);
});

test('probeGaps: a residual whose recorded classification is not runtime-evidence owes no receipt (the SC-10 hard-stop)', () => {
  // The shape of the run: result partial, no deferrals, a residual with an ac, and the verify's
  // own decision classifying that ac build-capability.
  const res = { decisions: [{ ac: 'SC-10', classification: 'build-capability' }], residual: [{ ac: 'SC-10', reason: 'T-65 narrow claim unasserted' }] };
  const t = { result: 'partial', convergence: 'converged', deferrals: [] };
  assert.equal(probeGaps(t, res.residual).length, 1, 'without the classification it is a gap');
  assert.deepEqual(probeGaps(t, res.residual, notRuntimeAcs(res, [])), []);
  // The entry's own classification, and the index ledger, count the same way.
  assert.deepEqual(probeGaps(t, [{ ac: 'SC-10', classification: 'scope' }]), []);
  assert.deepEqual(probeGaps(t, res.residual, notRuntimeAcs({}, [{ ac: 'SC-10', classification: 'build-capability' }])), []);
  // A run decision that says runtime-evidence wins over the ledger: the receipt is owed again.
  assert.equal(probeGaps(t, res.residual, notRuntimeAcs({ decisions: [{ ac: 'SC-10', classification: 'runtime-evidence' }] }, [{ ac: 'SC-10', classification: 'build-capability' }])).length, 1);
});

test('runtimeDeferralCount: counts each runtime-evidence AC once, and no build-capability one', () => {
  const t = { deferrals: [{ ac: 'AC1 — heard', probe: 'p' }] };
  const residual = [{ ac: 'AC1' }, { ac: 'SC-10', reason: 'narrow claim' }, { ac: 'AC5', classification: 'scope' }];
  assert.equal(runtimeDeferralCount(t, residual), 2);
  assert.equal(runtimeDeferralCount(t, residual, notRuntimeAcs({ decisions: [{ ac: 'SC-10', classification: 'build-capability' }] }, [])), 1);
});

// ---------------------------------------------------------------- the verify record

const idx = (list) => ({ 'runtime-evidence-deferrals': list });

test('verifyRosterStatus: a partial is deferred only when its residue is runtime-evidence deferrals on a converged loop', () => {
  const open = [{ slice: 'api', reason: 'no device', 'cleared-by': null, probe: 'adb devices -> none' }];
  assert.equal(verifyRosterStatus({ result: 'pass' }, idx([]), 'api'), 'complete');
  assert.equal(verifyRosterStatus({ result: 'partial', convergence: 'converged', 'interactive-verification': 'deferred' }, idx(open), 'api'), 'deferred');
  assert.equal(verifyRosterStatus({ result: 'partial', convergence: 'escalated', 'interactive-verification': 'deferred' }, idx(open), 'api'), 'in-progress');
  // One AC beside the deferral is not met: that is residue.
  assert.equal(verifyRosterStatus({ result: 'partial', convergence: 'converged', 'metric-acceptance-met': 1, 'metric-acceptance-total': 3 }, idx(open), 'api'), 'in-progress');
  assert.equal(verifyRosterStatus({ result: 'partial', convergence: 'converged', 'metric-acceptance-met': 2, 'metric-acceptance-total': 3 }, idx(open), 'api'), 'deferred');
  // No counts and no deferred annotation: the residue is unknown, so not deferred.
  assert.equal(verifyRosterStatus({ result: 'partial', convergence: 'converged' }, idx(open), 'api'), 'in-progress');
  // A wall that the code owns is no runtime-evidence deferral.
  assert.equal(verifyRosterStatus({ result: 'partial', convergence: 'converged', 'interactive-verification': 'deferred' }, idx([{ ...open[0], 'wall-ownership': 'code-owned' }]), 'api'), 'in-progress');
  // A cleared entry is no deferral.
  assert.equal(verifyRosterStatus({ result: 'partial', convergence: 'converged', 'interactive-verification': 'deferred' }, idx([{ ...open[0], 'cleared-by': 'probe-1' }]), 'api'), 'in-progress');
});

test('verifyRosterStatus: a partial whose failing items a decision accepted settles the slice', () => {
  const open = [{ slice: 'api', reason: 'no device', 'cleared-by': null, probe: 'adb devices -> none' }];
  const accepted = { result: 'partial', convergence: 'escalated', 'accepted-by': 'D-1199', 'accepted-items': ['AC-3', 'AC-4'] };
  assert.equal(verifyRosterStatus(accepted, idx([]), 'api'), 'complete');
  // An open runtime-evidence deferral beside the accept still holds the release.
  assert.equal(verifyRosterStatus(accepted, idx(open), 'api'), 'deferred');
  // An accept that names no one, or no item, settles nothing; nor does a missing runtime evidence.
  assert.equal(verifyRosterStatus({ ...accepted, 'accepted-by': '' }, idx([]), 'api'), 'in-progress');
  assert.equal(verifyRosterStatus({ ...accepted, 'accepted-items': [] }, idx([]), 'api'), 'in-progress');
  assert.equal(verifyRosterStatus({ ...accepted, result: 'blocked-runtime-evidence-missing' }, idx([]), 'api'), 'in-progress');
});

test('an accept that leaves a failing criterion out keeps the slice in progress', () => {
  const v = {
    status: 'complete', result: 'fail', convergence: 'escalated', 'accepted-by': 'D-1358',
    'accepted-items': ['AC-1: the key passes', 'AC-4: decisions over its top', 'AC-4: the corners', 'AC-6: the lofted climb'],
    'ac-evidence': [{ ac: 'AC-1', result: 'not-met' }, { ac: 'AC-3', result: 'met' }, { ac: 'AC-4', result: 'not-met' }, { ac: 'AC-5', result: 'partial' }, { ac: 'AC-6', result: 'not-met' }, { ac: 'AC-8', result: 'not-met' }],
  };
  assert.deepEqual(acceptLeavesOpen(v, idx([]), 'api'), ['AC-8']);
  assert.equal(verifyRosterStatus(v, idx([]), 'api'), 'in-progress');
  const whole = { ...v, 'accepted-items': [...v['accepted-items'], 'AC-8: the tick cost'] };
  assert.equal(verifyRosterStatus(whole, idx([]), 'api'), 'complete');
  assert.equal(acceptCloses({ ...whole, status: 'awaiting-input' }, idx([]), 'api'), false, 'a verify that waits is not closed');
  // A runtime-evidence deferral is not a failing item of the accept.
  assert.deepEqual(acceptLeavesOpen(v, idx([{ slice: 'api', ac: 'AC-8', 'cleared-by': null }]), 'api'), []);
});

test('notAccepted: an accept in free words stands in for a criterion; an accept by number does not', () => {
  assert.deepEqual(notAccepted(['AC-1'], ['the tick cost']), []);
  assert.deepEqual(notAccepted(['AC-1', 'AC-2'], ['the tick cost']), ['AC-1', 'AC-2']);
  assert.deepEqual(notAccepted(['AC-1', 'AC-2'], ['AC-1 and AC-2 as they are']), []);
  assert.deepEqual(notAccepted(['Strength gap: 3 of 5'], ['strength-gap']), []);
});

test('recordTerminal: an index entry is keyed by its ac, else its reason, and keeps its position and receipt', () => {
  const t = recordTerminal({ result: 'partial', convergence: 'converged' }, idx([{ slice: 'ui', reason: 'x' }, { slice: 'api', ac: 'AC2', probe: 'p' }, { slice: 'api', reason: 'no key' }]), 'api');
  assert.deepEqual(t.deferrals.map((d) => [d.ac, d.at, d.probe ?? null]), [['AC2', 1, 'p'], ['no key', 2, null]]);
  assert.deepEqual(probeGaps(t, []).map((g) => g.at), [2]);
});

test('verifyResultProblems: a pass that a mock rung, an unmet AC or a deferred check contradicts', () => {
  assert.deepEqual(verifyResultProblems({ result: 'partial', 'metric-acceptance-met': 0, 'metric-acceptance-total': 2 }), []);
  assert.deepEqual(verifyResultProblems({ result: 'pass', 'metric-acceptance-met': 2, 'metric-acceptance-total': 2 }), []);
  assert.equal(verifyResultProblems({ result: 'pass', 'metric-acceptance-mock-rung': 1 }).length, 1);
  assert.equal(verifyResultProblems({ result: 'pass', 'metric-acceptance-met': 1, 'metric-acceptance-total': 2 }).length, 1);
  assert.equal(verifyResultProblems({ result: 'pass', 'interactive-verification': 'deferred' }).length, 1);
});

test('the verify reference writes metric-acceptance-mock-rung where verifyResultProblems reads it: the verify record', async () => {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(new URL('../../skills/wf/reference/verify/_artifact.md', import.meta.url), 'utf8');
  const line = text.split('\n').find((l) => l.includes('metric-acceptance-mock-rung'));
  assert.ok(line, 'the reference names the field');
  assert.match(line, /the verify record gets `metric-acceptance-mock-rung` in its frontmatter/);
  assert.doesNotMatch(line, /`00-index\.md` gets[^.]*metric-acceptance-mock-rung/);
});
