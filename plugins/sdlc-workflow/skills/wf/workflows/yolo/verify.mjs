import { acKey, notRuntimeAcs, probeGaps, runtimeDeferralCount, verifyClean } from '../../../../lib/verify-gate.mjs'
import { VERIFY_CALL_ROUNDS, VERIFY_ROUND_CAP } from './chain.mjs'

// driveVerify() — verify gets up to N=2 autonomous fix rounds (the reference
// does one fix round per invocation; a second invocation is round 2). A slice
// that is clean — including one whose only residual is environment-DEFERRED
// evidence — proceeds. Still-substantively-escalated after round 2 → HARD-STOP.
// An answered verify can accept the slice on the answer, or route back.
// The rounds that one call may run: VERIFY_CALL_ROUNDS, or fewer when the slice has used part of its cap
// (chain.mjs). extra.roundsBefore is the verify rounds of the slice that ran before this call: each
// agent's prompt names its round of the slice, out of VERIFY_ROUND_CAP (out of VERIFY_CALL_ROUNDS for
// the verify of an xs or s slice, whose first round ran in its implement agent).
// The result carries verifyRounds, the verify agents that this call ran.
export async function driveVerify(sliceArg, idx, extra = {}) {
  const used = { n: 0 }
  const res = await verifyRounds(sliceArg, idx, extra, used)
  return res ? { ...res, verifyRounds: used.n } : res
}

async function verifyRounds(sliceArg, idx, extra, used) {
  const max = Math.max(1, Math.min(VERIFY_CALL_ROUNDS, Number(extra.maxRounds) || VERIFY_CALL_ROUNDS))
  const roundsOf = extra.first ? VERIFY_CALL_ROUNDS : VERIFY_ROUND_CAP
  const sliceRound = (round) => Math.min(roundsOf, (Number(extra.roundsBefore) || 0) + round)
  let last
  let probeCorrection = null   // set when a prior round was clean but its deferrals lacked probe receipts
  // A verify that is clean except for missing probe receipts gets its one corrective re-run even on
  // the last round of the cap: it is cheap, and it fixes no code.
  let limit = max
  for (let round = 1; round <= limit; round++) {
    // Only the first round checks for a stop request: a stop never lands inside the fix loop.
    // The answer goes to every round: a fix round that drops it would undo the person's decision.
    // Round 1 of an xs or s slice is the verify that its implement agent ran in the same session.
    last = round === 1 && extra.first
      ? { stage: 'verify', slice: sliceArg, artifactPath: '', ...extra.first }
      : (used.n++, await runStage('verify', sliceArg, idx, { round, sliceRound: sliceRound(round), roundsOf, lastRound: round === limit, probeAcs: probeCorrection, stopCheck: round === 1 && !probeCorrection, answered: extra.answered || null, ...(extra.carry ? { carry: extra.carry } : {}) }))
    // A null return = the verify subagent was skipped or died on a terminal API
    // error after retries (not a quality failure). Stop cleanly; resume retries it.
    if (!last) return { stage: 'verify', slice: sliceArg, status: 'hard-stop', artifactPath: '', terminal: {}, transient: true, hardStopReason: 'verify did not return (subagent skipped or hit a transient API error) — re-run to retry this slice; resume skips completed stages' }
    // The answer needs a new plan or new code: the walk goes back to that stage, before any gate.
    if (extra.answered && (last.routeBack === 'plan' || last.routeBack === 'implement')) return last
    const t0 = last.terminal || {}
    // The terminal did not clear, but the verify record says a held decision accepted the slice
    // (an accept the person recorded while this agent waited on its held question): the record is
    // what orient and record stage-done read, so the slice passes and is never sent back.
    if (last.status !== 'stopped' && last.status !== 'questions' && !verifyClean(t0, last.residual) && recordAccepted(t0.record)) {
      log(`verify:${sliceArg} accepted by ${t0.record.acceptedBy} in the verify record (${t0.record.acceptedItems.join(', ')}) with result=${t0.result || t0.record.result}`)
      return { ...last, status: 'complete', accepted: true }
    }
    // A first round that stopped for a code reason gets the second fix round.
    if (round < limit && !extra.first && fixRoundLeft(last)) {
      log(`verify:${sliceArg} round 1 stopped for a code reason (result=${(last.terminal || {}).result}) — the second fix round runs`)
      continue
    }
    if (last.status === 'hard-stop' || last.status === 'stopped' || last.status === 'questions') return last
    // The person accepted the slice with its failing or residual items: it passes on that answer.
    // An answered verify accepts with by 'person'; any verify accepts with the id of a decision of
    // the person that the answers or the decision store hold. No fix round runs after it. The
    // accepted items stay in terminal.acceptedItems, so the hand-back names them.
    if (personAccepted(last.terminal, { answered: extra.answered || null })) {
      log(`verify:${sliceArg} accepted by ${(extra.answered && extra.answered.by) || 'person'} (${(extra.answered && extra.answered.key) || 'decision store'}) with result=${(last.terminal || {}).result}`)
      return { ...last, accepted: true }
    }
    const t = last.terminal || {}
    if (verifyClean(t, last.residual)) {
      // Structurally clean — but the deferral law demands a probe receipt on every deferral
      // (section "Attempt before declare" of verify/_deferrals.md). verifyClean tolerates a missing receipt (the
      // v9.114 no-hard-gate lesson); probeGaps surfaces it here. First offense → ONE corrective
      // re-run, on the last round of the cap too, that demands the receipt (or the evidence, if the wall
      // fell). Still probe-less after that → hard-stop: the law is not optional, and re-running
      // is cheap because resume skips completed stages.
      const gaps = probeGaps(t, last.residual, notRuntimeAcs(last, idx.priorDeferrals))
      // A missing receipt first gets the wall probe: one short agent. When every wall of the
      // gap still stands, its fresh receipts go on the deferrals and the clean result stands.
      // Only a wall that fell, or a probe that did not answer, earns the full verify again.
      if (gaps.length && !probeCorrection) {
        const wp = await driveWallProbe(sliceArg, idx, gaps)
        const walls = (wp && Array.isArray(wp.walls)) ? wp.walls : []
        const receipt = (g) => walls.find(w => w && acKey(w.ac) === acKey(g.ac) && w.stands === true && typeof w.probe === 'string' && w.probe.trim())
        if (gaps.every(receipt)) {
          const attach = (d) => (d && d.ac && !d.probe && receipt(d) ? { ...d, probe: receipt(d).probe } : d)
          log(`verify:${sliceArg} clean; the wall probe attached fresh receipts to ${gaps.length} deferral(s) (${gaps.map(g => g.ac).join(', ')}) — no second verify`)
          return {
            ...last,
            terminal: { ...t, deferrals: (Array.isArray(t.deferrals) ? t.deferrals : []).map(attach) },
            residual: Array.isArray(last.residual) ? last.residual.map(attach) : last.residual,
          }
        }
        log(`verify:${sliceArg} the wall probe did not confirm every wall of ${gaps.map(g => g.ac).join(', ')} — the full verify runs again`)
      }
      if (gaps.length) {
        if (!probeCorrection) {
          probeCorrection = gaps.map(g => g.ac)
          if (round === limit) limit++
          log(`verify:${sliceArg} clean but ${gaps.length} deferral(s) carry no capability-probe receipt (${probeCorrection.join(', ')}) — one corrective re-run to attach receipts (or produce evidence if the wall fell)`)
          continue
        }
        return { ...last, status: 'hard-stop', hardStopReason: `deferral(s) still carry no capability-probe receipt after a corrective re-run: ${gaps.map(g => g.ac).join(', ')} — attach the literal probe command + output tail per verify/_deferrals.md §"Attempt before declare", or produce the evidence if the wall no longer stands` }
      }
      const deferred = runtimeDeferralCount(t, last.residual, notRuntimeAcs(last, idx.priorDeferrals))
      if (deferred > 0) log(`verify:${sliceArg} clean with ${deferred} runtime-evidence deferral(s) — recorded in 00-index runtime-evidence-deferrals; review proceeds, /wf ship blocks until cleared`)
      return last
    }
    // Bare blocked-runtime-evidence-missing means the subagent left a user-observable
    // AC un-evidenced WITHOUT applying the deferral the law requires. Proceeding
    // would silently drop that AC — HARD-STOP and make it re-runnable.
    if (t.result === 'blocked-runtime-evidence-missing') {
      return { ...last, status: 'hard-stop', hardStopReason: 'a user-observable AC has no runtime evidence and was not deferred — re-run /wf verify (it should defer un-producible evidence) or /wf probe in a capable environment; never fabricated' }
    }
    log(`verify:${sliceArg} round ${round} → convergence=${t.convergence} result=${t.result} substantiveResidual=${t.substantiveResidual === true}`)
    // The implement agent of an xs or s slice already ran its own 2 verify rounds: no verify agent follows.
    if (extra.first) {
      return { ...last, status: 'hard-stop', hardStopReason: `the verify in the implement agent of '${sliceArg}' did not converge after its 2 fix rounds (substantive issues remain)` }
    }
    if (round >= limit) {
      return { ...last, status: 'hard-stop', hardStopReason: `verify did not converge after ${round} autonomous fix round${round === 1 ? '' : 's'} (substantive issues remain)` }
    }
  }
  return last
}

// ---------------------------------------------------------------------------
// CORRECTIVE CLASSIFICATION ROUND. A decision with no `class` stamp is a
// hole in the run's headline guarantee ("intent-bearing escapes: 0"), and ~25% of
// recorded decisions arrived that way in every run measured. The probe-receipt
// pattern applies — one corrective round, then report honestly — but the corrective
// round is deliberately NOT a re-run of the stage: re-running `implement` to fetch a
// missing label would rebuild code for a bookkeeping gap. Instead a cheap read-only
// agent reads the artifact the stage already wrote and classifies what it left bare.
// Anything it still cannot classify stays `unclassified` and is reported as SUSPECT.
// ---------------------------------------------------------------------------
export async function classifyDecisions(res, idx) {
  if (!res || !Array.isArray(res.decisions)) return res
  const bare = res.decisions.filter(d => d && !(d.class && String(d.class).trim()))
  if (!bare.length) return res
  const listed = bare.map((d, i) => `    ${i + 1}. ${d.decision || d.what || d.summary || JSON.stringify(d)}`).join('\n')
  const out = await spawnAgent(
    `DECISION CLASSIFICATION (read-only) for slug '${slug}', stage '${res.stage}'` +
    `${res.slice ? `, slice '${res.slice}'` : ''}. The stage recorded these decisions WITHOUT the mandatory ` +
    `\`class\` stamp:\n${listed}\n\n` +
    `Read ${referenceRoot}/_decision-classes.md IN FULL, then read the stage record with ${wf(`${REC('get')} <name>`)} ` +
    `(${res.artifactPath || 'the record of that stage'}) for the context each decision was made in. ` +
    `Classify EACH as 'implementation-detail' or 'intent-bearing' by that file's six tests. Write nothing.\n\n` +
    `Two rules that decide this round's worth:\n` +
    `- When a decision could plausibly be intent-bearing, classify it 'intent-bearing'. The cost of a false ` +
    `intent-bearing flag is the user reading one extra line; the cost of a false implementation-detail is an ` +
    `intent-bearing decision an autonomous run made silently, which is the exact escape this taxonomy exists ` +
    `to prevent.\n` +
    `- If you genuinely cannot tell from the artifact, return class 'unclassified' with a reason. Do NOT guess ` +
    `to fill the field — a guessed label is worse than an admitted gap, because it looks like knowledge.` +
    steer('classify') + `\n\n` +
    `Return { classified: [{ index (1-based, from the list above), class, why }] }.` +
    heartbeatClause(`classify:${res.stage}${res.slice ? ':' + res.slice : ''}`, 'Drive', 'classify', res.slice),
    {
      schema: {
        type: 'object',
        required: ['classified'],
        properties: {
          classified: {
            type: 'array',
            items: {
              type: 'object',
              required: ['index', 'class'],
              properties: {
                index: { type: 'number' },
                class: { type: 'string' },
                why: { type: 'string' },
              },
            },
          },
        },
      },
      label: `classify:${res.stage}${res.slice ? ':' + res.slice : ''}`, phase: 'Drive', ...SONNET,
    }
  )
  if (!out || !Array.isArray(out.classified)) return res
  for (const c of out.classified) {
    const target = bare[(c && c.index || 0) - 1]
    if (!target || !c.class) continue
    const cls = String(c.class).trim()
    if (cls && cls !== 'unclassified') {
      target.class = cls
      target.classifiedBy = 'corrective-round'   // provenance: not the stage's own stamp
      if (c.why) target.classReason = c.why
    }
  }
  const still = (res.decisions || []).filter(d => d && !(d.class && String(d.class).trim())).length
  log(`decision classes: ${bare.length} unstamped in ${res.stage}${res.slice ? ':' + res.slice : ''} → ${bare.length - still} classified, ${still} still unclassifiable (reported as suspect, never folded into the zero)`)
  return res
}
