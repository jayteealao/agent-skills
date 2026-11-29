// driveVerify() — verify gets up to N=2 autonomous fix rounds (the reference
// does one fix round per invocation; a second invocation is round 2). A slice
// that is clean — including one whose only residual is environment-DEFERRED
// evidence — proceeds. Still-substantively-escalated after round 2 → HARD-STOP.
// An answered verify can accept the slice on the answer, or route back.
async function driveVerify(sliceArg, idx, extra = {}) {
  let last
  let probeCorrection = null   // set when a prior round was clean but its deferrals lacked probe receipts
  for (let round = 1; round <= 2; round++) {
    // Only the first round checks for a stop request: a stop never lands inside the fix loop.
    // The answer goes to every round: a fix round that drops it would undo the person's decision.
    // Round 1 of an xs or s slice is the verify that its implement agent ran in the same session.
    last = round === 1 && extra.first
      ? { stage: 'verify', slice: sliceArg, artifactPath: '', ...extra.first }
      : await runStage('verify', sliceArg, idx, { round, probeAcs: probeCorrection, stopCheck: round === 1 && !probeCorrection, answered: extra.answered || null, ...(extra.carry ? { carry: extra.carry } : {}) })
    // A null return = the verify subagent was skipped or died on a terminal API
    // error after retries (not a quality failure). Stop cleanly; resume retries it.
    if (!last) return { stage: 'verify', slice: sliceArg, status: 'hard-stop', artifactPath: '', terminal: {}, transient: true, hardStopReason: 'verify did not return (subagent skipped or hit a transient API error) — re-run to retry this slice; resume skips completed stages' }
    // The answer needs a new plan or new code: the walk goes back to that stage, before any gate.
    if (extra.answered && (last.routeBack === 'plan' || last.routeBack === 'implement')) return last
    // A first round that stopped for a code reason gets the second fix round.
    if (round === 1 && !extra.first && fixRoundLeft(last)) {
      log(`verify:${sliceArg} round 1 stopped for a code reason (result=${(last.terminal || {}).result}) — the second fix round runs`)
      continue
    }
    if (last.status === 'hard-stop' || last.status === 'stopped' || last.status === 'questions') return last
    // The person accepted the slice with its failing or residual items: it passes on that answer.
    // Only an answered verify can accept; no fix round runs after it. The accepted items stay in
    // terminal.acceptedItems with by 'person', so the hand-back names them.
    if (extra.answered && personAccepted(last.terminal)) {
      log(`verify:${sliceArg} accepted by ${extra.answered.by || 'person'} (${extra.answered.key || 'answer'}) with result=${(last.terminal || {}).result}`)
      return { ...last, accepted: true }
    }
    const t = last.terminal || {}
    if (verifyClean(t, last.residual)) {
      // Structurally clean — but the deferral law demands a probe receipt on every deferral
      // (section "Attempt before declare" of verify/_deferrals.md). verifyClean tolerates a missing receipt (the
      // v9.114 no-hard-gate lesson); probeGaps surfaces it here. First offense with a round
      // left → ONE corrective re-run that demands the receipt (or the evidence, if the wall
      // fell). Still probe-less after that → hard-stop: the law is not optional, and re-running
      // is cheap because resume skips completed stages.
      // A slice whose open deferrals the PO already authorized (ship-override-
      // authorization on the 00-index entry) is settled — demanding fresh probe
      // receipts there re-walls a run the PO explicitly unblocked.
      const sliceAuthorized = Array.isArray(idx.priorDeferrals) &&
        idx.priorDeferrals.some(p => p && p.slice === sliceArg && p.authorized === true)
      const gaps = sliceAuthorized ? [] : probeGaps(t, last.residual, notRuntimeAcs(last, idx.priorDeferrals))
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
        if (round < 2 && !probeCorrection) {
          probeCorrection = gaps.map(g => g.ac)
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
    if (round === 2) {
      return { ...last, status: 'hard-stop', hardStopReason: 'verify did not converge after 2 autonomous fix rounds (substantive issues remain)' }
    }
  }
  return last
}

// `fresh` names the deferrals that a verify of this run recorded with no probe receipt; without
// it, the probe re-challenges the open deferrals of earlier runs.
async function driveWallProbe(sliceArg, idx, fresh = null) {
  const open = Array.isArray(fresh) && fresh.length
    ? fresh.map(d => ({ slice: sliceArg, ac: d.ac, reason: d.reason }))
    : (idx.priorDeferrals || []).filter(d => d && d.slice === sliceArg && d.authorized !== true)
  const lines = open.map(d => `    • ${d.ac ? `${d.ac} — ` : ''}${d.reason || '(no reason recorded)'}` +
    `${d.clearingEvent ? ` [clearing event: ${d.clearingEvent}]` : ''}` +
    `${d.clearingProbe ? ` [clearing probe: ${d.clearingProbe}]` : ''}`).join('\n')
  return await spawnAgent(
    `WALL RE-CHALLENGE for slug '${slug}', slice '${sliceArg}'. This slice is already built, verified, and (where ` +
    `applicable) reviewed — its ONLY residue is open runtime-evidence deferral(s). Your job is NOT to re-verify ` +
    `the slice. It is to answer one question per wall: **does this wall still stand?**\n\n` +
    `${EOB}\n\n` +
    `Open deferrals recorded for this slice in the index (00-index.md):\n${lines || '    (none)'}\n\n` +
    `1. Run ${wf(`${WF_CMD} defer check "${projectRoot}" ${slug} --next ${sliceArg} --json`)} once. It runs the ` +
    `recorded clearing-probe of each open deferral in code; exit 1 only means that a deferral is needed now. For ` +
    `each entry of this slice: 'unchanged' → stands: true, with the probe and its output tail as the receipt, ` +
    `and do not probe it again; 'changed' → stands: false.\n` +
    `2. Only for an entry with state 'no-probe': run the capability probe named in its defer-reason once, and ` +
    `record the literal command plus a one-line output tail. Report stands: true when the wall is still there, ` +
    `stands: false when it has fallen.\n` +
    `Read-only: run the commands, write NOTHING — no artifacts, no index edits, no commits.` + steer('context') + `\n\n` +
    `Set escalateReason ONLY if you find something that genuinely warrants re-running the whole verify stage — ` +
    `the artifacts contradict the index, or a wall fell and its acceptance criterion now needs real evidence ` +
    `collected. Name it in one line; the driver records your reason as a decision so a later audit can see why ` +
    `the run chose bookkeeping over new work. If every wall still stands, leave escalateReason empty.` +
    WORK_RULES + talkClause('wall-probe', sliceArg) + heartbeatClause(`wall-probe:${sliceArg}`, 'Drive', 'wall-probe', sliceArg),
    { schema: WALL_PROBE_RESULT, label: `wall-probe:${sliceArg}`, phase: 'Drive', ...SONNET }
  )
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
async function classifyDecisions(res, idx) {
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
