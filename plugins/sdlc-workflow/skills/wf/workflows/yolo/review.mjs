// The charter checkpoint runs only after work that touched the charter:
// a stage result with an intent-bearing decision, or a decision that names a charter id.
// The unit review and the wave fidelity are the intent checks of their levels.
// One refuter checks up to REFUTE_GROUP_SIZE findings of one rubric, so it pays its cold start
// once for several findings.
const REFUTE_GROUP_SIZE = 4
function refuteGroups(raw) {
  const byRubric = new Map()
  for (const f of raw) byRubric.set(f.rubric || '?', [...(byRubric.get(f.rubric || '?') || []), f])
  return [...byRubric.values()].flatMap(list => Array.from({ length: Math.ceil(list.length / REFUTE_GROUP_SIZE) },
    (_, i) => list.slice(i * REFUTE_GROUP_SIZE, (i + 1) * REFUTE_GROUP_SIZE)))
}

// A path of a finding or of the work packet: relative to the project root, with forward slashes.
function repoPath(p) {
  const root = String(projectRoot).replace(/\\/g, '/').replace(/\/+$/, '')
  let s = String(p || '').trim().replace(/\\/g, '/')
  if (root && s.toLowerCase().startsWith(`${root.toLowerCase()}/`)) s = s.slice(root.length + 1)
  return s.replace(/^\.\//, '')
}

// driveReview() — default (reviewFanout, on unless args pass false): hoist the
// dimension scan to the workflow for true parallelism, give every finding a refuter,
// then hand the merge, triage and fix loop to a wrapped review.md writer. The writer
// merges the findings into the ledger with `wf.mjs findings add` and writes the review
// file whole from it. Opt-out (args.reviewFanout === false): wrap review.md in ONE
// subagent (it runs the scouts and refuters itself per the reference).
// With extra.ledgerOnly, the walk put the defects of a fidelity row or a try-out in the findings
// ledger: the writer fixes them and nothing scans the work packet.
// Every path gives the decisions of the review writer their classes here, so each walk that
// runs a review (a slice chain, the slug-wide review, update-deps) classifies them the same way.
async function driveReview(sliceArg, idx, extra = {}) {
  if (extra.ledgerOnly) {
    return await classifyDecisions(await runStage('review', sliceArg, idx, { stopCheck: true, ledgerOnly: true }), idx)
  }
  if (OPT.reviewFanout === false) {
    return await classifyDecisions(await runStage('review', sliceArg, idx, { stopCheck: true, answered: extra.answered || null }), idx)
  }
  phase('Review')
  // The fan-out agents journal too, so the watch and the status see the review run.
  const beat = (label) => heartbeatClause(label, 'Review', 'review', sliceArg) +
    ` The two journal lines are the only writes of this agent.`
  const base = idx.branch.base
  const diffRange = sliceArg ? sliceRange(sliceArg, idx) : `${base}...HEAD`
  // An answered review runs the writer again with the answer, over the ledger of the last run.
  if (extra.answered) {
    return await classifyDecisions(await runStage('review', sliceArg, idx, { stopCheck: true, answered: extra.answered }), idx)
  }
  // 0. Select the rubrics the way the wrapped review stage does (review/_stage.md Step 2 +
  //    review/_select.md), so the fan-out reviews the same dimensions a manual review would.
  //    An RCA-forwarded workflow carries a recommended rubric (idx.reviewDimension) — it is
  //    always selected.
  const selection = await spawnAgent(
    `SELECT REVIEW RUBRICS for slug '${slug}'${sliceArg ? `, slice '${sliceArg}'` : ''}. READ-ONLY — write nothing.\n\n` +
    `Read ${referenceRoot}/review/_stage.md "# Step 2: Select Review Commands" and ${referenceRoot}/review/_select.md, ` +
    `then apply them to this change: read the index with ${wf(`${REC('get')} index`)} (workflow-type), the ` +
    `shape and slice records with ${wf(`${REC('get')} <name>`)}, and \`${GIT} diff --stat ${diffRange}\` plus the diff itself. Honor ` +
    `the core set (correctness, security, performance, architecture, and intent-fidelity for a lifecycle slug), ` +
    `the signal-driven rules, and the selection constraints (minimum and maximum).` +
    `${idx.reviewDimension ? ` Always include '${idx.reviewDimension}' (the forwarded RCA's recommended rubric).` : ''}` +
    `\n\n` +
    `Return affectedFiles: every file that \`${GIT} diff --name-only ${diffRange}\` prints, and each ` +
    `file that calls, imports or tests code that the diff changes (find them with \`rg -n <name> "${projectRoot}"\` ` +
    `on the changed exports and names). Give each path relative to the project root, with forward slashes. ` +
    `Return rubrics: one entry per selected rubric as { rubric, file, focus, reason }, where file is the rubric's ` +
    `path relative to ${referenceRoot} (review/<name>.md, or design/audit.md / design/critique.md for the two ` +
    `design dimensions) and focus is the alias section to read, or empty for the whole rubric. Return ` +
    `steeringPresent: true when the steering command prints at least one entry, false otherwise.` + steer('context') +
    stopCheck() + ` When the stop-request check stops you, return rubrics: [], stopped: true and ` +
    `stopReason; otherwise return stopped: false.` + beat('select-rubrics'),
    { schema: RUBRIC_SELECTION, label: 'select-rubrics', phase: 'Review', ...SONNET }
  )
  if (selection && selection.stopped === true) {
    return { stage: 'review', slice: sliceArg || undefined, status: 'stopped', stopReason: selection.stopReason || 'stop request', artifactPath: '', terminal: {} }
  }
  // The work packet: the scouts look only in these files, and a finding elsewhere is dropped.
  const affected = (selection && Array.isArray(selection.affectedFiles) ? selection.affectedFiles : []).map(repoPath).filter(Boolean)
  const inPacket = new Set(affected)
  const packetLine = affected.length
    ? ` Look for issues ONLY in the files of the work packet: ${JSON.stringify(affected)}. Report only an issue that ` +
      `the change makes or touches; do not report debt that the change did not cause.`
    : ''
  const rubrics =(selection && Array.isArray(selection.rubrics) && selection.rubrics.length)
    ? selection.rubrics.filter(r => r && r.rubric && r.file)
    : [...new Set([idx.reviewDimension, 'correctness', 'security', 'performance', 'architecture'].filter(Boolean))]
        .map(r => ({ rubric: r, file: `review/${r}.md`, focus: '' }))
  if (!selection) log('review fan-out: rubric selection did not return — scouting the core set (correctness, security, performance, architecture)')
  // 1. Parallel read-only dimension scouts. Each returns findings in the shape of the ledger.
  const shape = `Return each finding as { id, dimension, severity (BLOCKER|HIGH|MED|LOW|NIT), confidence, file, line, ` +
    `issue, evidence, fix, preExisting, changesAcceptance }, per ${referenceRoot}/review/_dispatch.md Step 3: ` +
    `preExisting is true when the diff does not touch the flagged lines; changesAcceptance is true when the fix ` +
    `changes an acceptance check of the slice, a confirmed design board or a 02c-craft.md line. Write nothing.`
  const findingsOf = (s) => (s && Array.isArray(s.findings) ? s.findings : [])
  const scoutJobs = rubrics.map(r => () => spawnAgent(
    `READ-ONLY review of slug '${slug}'${sliceArg ? `, slice '${sliceArg}'` : ''} along the '${r.rubric}' rubric ONLY` +
    `${r.focus ? ` (focus: ${r.focus})` : ''}. Read ${referenceRoot}/${r.file}` +
    `${r.focus ? ` — only the '${r.focus}' section` : ' in full'}, and ${referenceRoot}/review/_severity.md for the ` +
    `severity scale and the finding rules. Inspect the diff: \`${GIT} diff ${diffRange}\`. Report only ` +
    `findings the diff supports, with dimension '${r.rubric}'.${packetLine} ${shape}\n\n${EOB}` + steer('context') +
    beat(`scout:${r.rubric}${r.focus ? ':' + r.focus : ''}`),
    { schema: FINDINGS_SCHEMA, label: `scout:${r.rubric}${r.focus ? ':' + r.focus : ''}`, phase: 'Review', ...SONNET }
  ).then(s => findingsOf(s).map(f => ({ ...f, dimension: f.dimension || r.rubric }))))
  // Standing steering — one more scout whose rubric is the user's steer entries, in the same batch
  // as the rubric scouts. It runs only when rubric selection saw an entry, and it reads the
  // entries itself (never a copy).
  const steering = !!selection && selection.steeringPresent === true
  if (steering) {
    scoutJobs.push(() => spawnAgent(
      `READ-ONLY review of slug '${slug}'${sliceArg ? `, slice '${sliceArg}'` : ''} along the standing-steering ` +
      `rubric ONLY. Inspect the diff: \`${GIT} diff ${diffRange}\`. Use dimension 'steering'.` +
      `${packetLine} ${shape}\n\n${EOB}` + steer('scout') + beat('scout:steering'),
      { schema: FINDINGS_SCHEMA, label: 'scout:steering', phase: 'Review', ...SONNET }
    ).then(s => findingsOf(s).map(f => ({ ...f, dimension: 'steering' }))))
  }
  const scanned = (await parallel(scoutJobs)).filter(Boolean).flat()
  // A finding outside the work packet gets no refuter: the merge would drop it anyway.
  const raw = inPacket.size ? scanned.filter(f => !f || !f.file || inPacket.has(repoPath(f.file))) : scanned
  if (raw.length < scanned.length) log(`review fan-out: ${scanned.length - raw.length} finding(s) outside the work packet dropped`)
  // 2. Every finding gets a refuter. One refuter checks up to REFUTE_GROUP_SIZE findings
  //    of one rubric. A refuted finding stays, with the refuter's reason: the ledger keeps it.
  const withIds = raw.map((f, i) => ({ ...f, id: f && f.id ? `${f.dimension}:${f.id}` : `f${i + 1}`, rubric: f.dimension }))
  const groups = refuteGroups(withIds)
  const checked = await parallel(groups.map((g, gi) => () =>
    spawnAgent(
      `Adversarially REFUTE ${g.length === 1 ? 'this code-review finding' : `each of these ${g.length} code-review findings`}. ` +
      `A finding is refuted when the code does not do what it says, when a guard elsewhere prevents the failure, ` +
      `or when the failure cannot happen with the inputs that reach the code. Read the code at HEAD in ` +
      `${projectRoot} (read-only); do not reason from the finding's text alone. When you cannot refute a finding, ` +
      `it stands. Findings: ${JSON.stringify(g)}. Return { verdicts: [{ id, refuted, reason }] }, one for each ` +
      `finding, each reason with file:line.` + steer('refute') +
      beat(`refute:${g.length === 1 ? g[0].id : `${g[0].rubric || 'group'}#${gi + 1}`}`),
      { schema: REFUTE_GROUP, label: `refute:${g.length === 1 ? g[0].id : `${g[0].rubric || 'group'}#${gi + 1}`}`, phase: 'Review', ...SONNET }
    ).then(v => g.map(f => {
      const hit = v && Array.isArray(v.verdicts) ? v.verdicts.find(x => x && x.id === f.id) : null
      const { id, rubric, ...finding } = f
      return hit && hit.refuted === true ? { ...finding, refuted: String(hit.reason || 'refuted') } : finding
    }))
  ))
  const findings = checked.filter(Boolean).flat()
  const refuted = findings.filter(f => f.refuted).length
  log(`review fan-out: ${raw.length} raw findings → ${findings.length - refuted} stand, ${refuted} refuted (kept in the ledger with the refuter's reason)`)
  const dimensions = [...new Set([...rubrics.map(r => r.rubric), ...(steering ? ['steering'] : [])])]
  // 3. Wrapped writer — review.md owns the ledger merge, triage, fix loop and review file.
  const res = await runStage('review', sliceArg, idx, {
    scan: { dimensions, findings, affectedFiles: affected, files: [...new Set(rubrics.map(r => r.file))] },
    ...(extra.answered ? { answered: extra.answered } : {}),
  })
  return await classifyDecisions(res, idx)
}

// The slug-wide review, the run's target after every slice verified. The review runs once: it
// fixes every finding itself, one step and one commit at a time, and stops. It asks nothing,
// sends nothing back, and does not scan its own fix commits again; the person runs /wf review
// again to review further. Returns the slug outcome.
async function slugWideReview(idx, results) {
  // A review of an earlier run cleared this code, and this run built nothing on it.
  if (idx.slugReview === 'done' && codeMoved === 0) {
    log(`review ${slug} (slug-wide) skipped — 07-review.md cleared this HEAD in an earlier run, and this run built nothing`)
    return { ok: true, mode: 'slug', reviewScope: 'slug-wide', stopped: false, results, slugWide: { skipped: true }, route: `/wf ship ${slug}` }
  }
  log(`yolo → review ${slug} (slug-wide)`)
  // The walk put the defects of a fidelity row or a try-out in the ledger: the review fixes
  // them and does not scan the work packet again.
  const dispatched = await driveReview(null, idx, OPT.reviewFindings === true
    ? { ledgerOnly: true }
    : { answered: answeredFor(ANSWERED, 'review', null) })
  const out = (at, reason, extra = {}) => stopOut(at, reason, { mode: 'slug', reviewScope: 'slug-wide', results, ...extra })
  // A null return = the review subagent was skipped or died on a transient error: a re-run retries it.
  if (!dispatched) {
    return out('review', 'the slug-wide review did not return (subagent skipped or hit a transient API error) — re-run to retry it; resume skips completed stages', { transient: true, route: `/wf yolo ${slug}` })
  }
  const { res: rev, stop } = await settle(dispatched, idx, null)
  if (stop === 'stop-request') return out('stop-request', `${rev.stopReason || 'stop request'} — stopped before the slug-wide review`, { route: `/wf yolo ${slug}` })
  if (stop === 'questions') return { mode: 'slug', reviewScope: 'slug-wide', ...questionStop(rev), results, slugWide: rev }
  if (rev.status === 'hard-stop' || evaluateGate('review', rev) === 'hard-stop') {
    return out('review', rev.hardStopReason || ((rev.terminal || {}).couldNotFixBlockers ? `the review could not fix ${rev.terminal.couldNotFixBlockers} BLOCKER finding(s)` : 'slug-wide review did not clear the gate'), { slugWide: rev, route: `address the review blockers, then re-run /wf yolo ${slug}` })
  }
  return { ok: true, mode: 'slug', reviewScope: 'slug-wide', stopped: false, results, slugWide: rev, route: `/wf ship ${slug}` }
}
