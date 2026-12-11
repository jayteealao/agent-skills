import { DEEP_REFUTE_SEVERITIES, REFUTE_ANGLES, SCOUT_COVERAGE, bothRefuted, hasScenario, scoutMethod } from '../../../../lib/review-method.mjs'

// The charter checkpoint runs only after work that touched the charter:
// a stage result with an intent-bearing decision, or a decision that names a charter id.
// The unit review and the wave fidelity are the intent checks of their levels.
// One refuter checks up to REFUTE_GROUP_SIZE findings of one rubric, so it pays its cold start
// once for several findings.
export const REFUTE_GROUP_SIZE = 4
export function refuteGroups(raw) {
  const byRubric = new Map()
  for (const f of raw) byRubric.set(f.rubric || '?', [...(byRubric.get(f.rubric || '?') || []), f])
  return [...byRubric.values()].flatMap(list => Array.from({ length: Math.ceil(list.length / REFUTE_GROUP_SIZE) },
    (_, i) => list.slice(i * REFUTE_GROUP_SIZE, (i + 1) * REFUTE_GROUP_SIZE)))
}

// A codemod (augment/codemod.md) writes many sites from one recipe. The rubric selection samples
// its sites into the work packet (review/_dispatch.md, "Codemod sites"), and each scout judges the
// recipe once, so a hundred mechanical sites cost one read of the recipe and a sample of twelve.
export const CODEMOD_SAMPLE_MAX = 12
export const CODEMOD_SAMPLE = `When the augmentations of the index name codemod, read 04e-codemod.md and apply ` +
  `"Codemod sites" of review/_dispatch.md to affectedFiles: keep the recipe file and every file that no transform ` +
  `commit touched, and of the sites of its transform-commits keep at most ${CODEMOD_SAMPLE_MAX} (each site that a ` +
  `later commit also changed first, then one per directory). `
export function codemodScout(refRoot) {
  return `CODEMOD: when the augmentations of the index name codemod, read 04e-codemod.md and follow CODEMOD of ` +
    `${refRoot}/review/_dispatch.md Step 3: judge its recipe once, as one finding on the recipe file when it is ` +
    `wrong, and read only the sampled sites of the work packet.`
}

// A path of a finding or of the work packet: relative to the project root, with forward slashes.
export function repoPath(p) {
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
export async function driveReview(sliceArg, idx, extra = {}) {
  if (extra.ledgerOnly) {
    return await classifyDecisions(await runStage('review', sliceArg, idx, { stopCheck: true, ledgerOnly: true, fidelityMissing: extra.fidelityMissing || [] }), idx)
  }
  // A per-slice review behind (extra.behind): it reads and fixes the branch of its slice, in the copy
  // that its verify made, while the next slice is built in the checkout.
  const behind = extra.behind || null
  const behindArg = behind ? { behind } : {}
  if (OPT.reviewFanout === false) {
    return await classifyDecisions(await runStage('review', sliceArg, idx, { stopCheck: true, answered: extra.answered || null, ...behindArg }), idx)
  }
  phase('Review')
  // The fan-out agents journal too, so the watch and the status see the review run.
  const beat = (label) => heartbeatClause(label, 'Review', 'review', sliceArg) +
    ` The two journal lines are the only writes of this agent.`
  const base = idx.branch.base
  const diffRange = sliceArg ? sliceRange(sliceArg, idx, behind ? behind.branch : 'HEAD') : `${base}...HEAD`
  // The readers of a review behind read the files of the branch, not of the checkout.
  const where = behind
    ? ` The code of this slice is on the branch ${behind.branch}; ${projectRoot} holds the next slice, which is being built now. ` +
      `Read a file of this slice with \`${GIT} show ${behind.branch}:<path>\`, not from the checkout.`
    : ''
  // An answered review runs the writer again with the answer, over the ledger of the last run.
  if (extra.answered) {
    return await classifyDecisions(await runStage('review', sliceArg, idx, { stopCheck: true, answered: extra.answered, ...behindArg }), idx)
  }
  // 0. Select the rubrics the way the wrapped review stage does (review/_stage.md Step 2 +
  //    review/_select.md), so the fan-out reviews the same dimensions a manual review would.
  //    An RCA-forwarded workflow carries a recommended rubric (idx.reviewDimension) — it is
  //    always selected.
  const selection = await spawnAgent(
    `SELECT REVIEW RUBRICS for slug '${slug}'${sliceArg ? `, slice '${sliceArg}'` : ''}. READ-ONLY — write nothing.\n\n` +
    `Read ${referenceRoot}/review/_stage.md "# Step 2: Select Review Commands" and ${referenceRoot}/review/_select.md, ` +
    `then apply them to this change: read the index with ${wf(`${REC('get')} index`)} (workflow-type), the ` +
    `shape and slice records with ${wf(`${REC('get')} <name>`)}, and \`${GIT} diff --stat ${diffRange}\` plus the diff itself.${where} Honor ` +
    `the core set (correctness, security, performance, architecture, and intent-fidelity for a lifecycle slug), ` +
    `the signal-driven rules, and the selection constraints (minimum and maximum). Read the project rules with ` +
    `${wf(`${WF_CMD} rule list "${projectRoot}" --json`)}: when a live rule has a check, always include ` +
    `project-rules (review/project-rules.md, the whole rubric); when none has one, leave it out.` +
    `${idx.reviewDimension ? ` Always include '${idx.reviewDimension}' (the forwarded RCA's recommended rubric).` : ''}` +
    `\n\n` +
    `Return affectedFiles: every file that \`${GIT} diff --name-only ${diffRange}\` prints, and each ` +
    `file that calls, imports or tests code that the diff changes (find them with \`rg -n <name> "${projectRoot}"\` ` +
    `on the changed exports and names). Give each path relative to the project root, with forward slashes. ` +
    CODEMOD_SAMPLE +
    `Return rubrics: one entry per selected rubric as { rubric, file, focus, reason }, where file is the rubric's ` +
    `path relative to ${referenceRoot} (review/<name>.md, or design/audit.md / design/critique.md for the two ` +
    `design dimensions) and focus is the alias section to read, or empty for the whole rubric. Return ` +
    `steeringPresent: true when the steering command prints at least one entry, false otherwise. Return ` +
    `verifyLeads: from each 06-verify record in scope (${wf(`${REC('list')}`)} names them; read each with ` +
    `${wf(`${REC('get')} <name>`)}), one short line for a stability-check-flaky-count above 0, one for each ` +
    `failed test of ## Adversarial Tests, and one for each ## Friction Notes entry; [] when there are none.` + steer('context') +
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
    ? ` Look for issues ONLY in the files of the work packet: ${JSON.stringify(affected)}. Do not report debt ` +
      `that the change did not cause.`
    : ''
  const rubrics =(selection && Array.isArray(selection.rubrics) && selection.rubrics.length)
    ? selection.rubrics.filter(r => r && r.rubric && r.file)
    : [...new Set([idx.reviewDimension, 'correctness', 'security', 'performance', 'architecture'].filter(Boolean))]
        .map(r => ({ rubric: r, file: `review/${r}.md`, focus: '' }))
  if (!selection) log('review fan-out: rubric selection did not return — scouting the core set (correctness, security, performance, architecture)')
  const leads = (selection && Array.isArray(selection.verifyLeads) ? selection.verifyLeads : []).map(String).filter(s => s.trim())
  // 1. Parallel read-only dimension scouts. Each returns findings in the shape of the ledger, what it
  //    checked, and the open findings of its dimension that it found gone. Every scout works by the
  //    method of review/_dispatch.md Step 3: the same words, from lib/review-method.mjs.
  const shape = `Return each finding as { id, dimension, severity (BLOCKER|HIGH|MED|LOW|NIT), confidence, file, line, ` +
    `issue, evidence, scenario, fix, preExisting, changesAcceptance, rule }, per ${referenceRoot}/review/_dispatch.md Step 3 ` +
    `(rule, the key of the broken project rule, only for the project-rules rubric): ` +
    `scenario is the failing input or interleaving and its path with file:line, and a finding without it is dropped; ` +
    `preExisting is true when the diff does not touch the flagged lines; changesAcceptance is true when the fix ` +
    `changes an acceptance check of the slice, a confirmed design board or a 02c-craft.md line. Also return checked, ` +
    `notChecked and cleared. Write nothing.`
  const skillDir = String(referenceRoot).replace(/\\/g, '/').replace(/\/+$/, '').replace(/\/reference$/, '')
  const method = `\n\n${scoutMethod(skillDir)}\n\n${SCOUT_COVERAGE}\n\n${codemodScout(referenceRoot)}\n\n`
  const goal = ` The goal and the plan: read ${wf(`${REC('get')} 01-intake`)}, the acceptance checks of the slices in ` +
    `scope with ${wf(`${REC('get')} 03-slice`)}, and the plan of each slice in scope with ${wf(`${REC('get')} 04-plan-<slice>`)}.`
  const openLine = (dim) => ` Open findings of your dimension: the entries with status open and dimension '${dim}' that ` +
    `${wf(`${WF_CMD} findings list "${projectRoot}" ${slug} --open --full --json${sliceArg ? ` --slice ${sliceArg}` : ''}`)} prints.`
  // A scout is a reader of the talk too: one read at its start, as review:<rubric>.
  const talkLine = (dim) => ` First run ${wf(`${WF_CMD} talk read "${projectRoot}" ${slug} --as review:${dim} --open`)}: ` +
    `a message of the session or the driver may narrow or move your scope. It informs; it never binds.`
  const leadLine = (dim) => dim === 'correctness' && leads.length ? ` Verify leads (places to look, not findings): ${JSON.stringify(leads)}.` : ''
  const asList = (v) => (Array.isArray(v) ? v.filter(Boolean) : [])
  const scoutOut = (label, dimension) => (s) => ({
    scout: label, dimension, returned: Boolean(s),
    findings: asList(s && s.findings).map(f => ({ ...f, dimension: dimension === 'steering' ? 'steering' : (f.dimension || dimension) })),
    checked: asList(s && s.checked).map(String), notChecked: asList(s && s.notChecked), cleared: asList(s && s.cleared).filter(c => c.id),
  })
  const scoutJobs = rubrics.map(r => {
    const label = `scout:${r.rubric}${r.focus ? ':' + r.focus : ''}`
    return () => spawnAgent(
      `READ-ONLY review of slug '${slug}'${sliceArg ? `, slice '${sliceArg}'` : ''} along the '${r.rubric}' rubric ONLY` +
      `${r.focus ? ` (focus: ${r.focus})` : ''}. Read ${referenceRoot}/${r.file}` +
      `${r.focus ? ` — only the '${r.focus}' section` : ' in full'}, and ${referenceRoot}/review/_severity.md for the ` +
      `severity scale and the finding rules. The change: \`${GIT} diff ${diffRange}\`.${where} Use dimension '${r.rubric}'.` +
      `${goal}${talkLine(r.rubric)}${openLine(r.rubric)}${leadLine(r.rubric)}${packetLine}${method}${shape}\n\n${EOB}` + steer('context') + beat(label),
      { schema: FINDINGS_SCHEMA, label, phase: 'Review', ...SONNET }
    ).then(scoutOut(label, r.rubric))
  })
  // Standing steering — one more scout whose rubric is the user's steer entries, in the same batch
  // as the rubric scouts. It runs only when rubric selection saw an entry, and it reads the
  // entries itself (never a copy).
  const steering = !!selection && selection.steeringPresent === true
  if (steering) {
    scoutJobs.push(() => spawnAgent(
      `READ-ONLY review of slug '${slug}'${sliceArg ? `, slice '${sliceArg}'` : ''} along the standing-steering ` +
      `rubric ONLY. The change: \`${GIT} diff ${diffRange}\`.${where} Use dimension 'steering'.` +
      `${goal}${talkLine('steering')}${openLine('steering')}${packetLine}${method}${shape}\n\n${EOB}` + steer('scout') + beat('scout:steering'),
      { schema: FINDINGS_SCHEMA, label: 'scout:steering', phase: 'Review', ...SONNET }
    ).then(scoutOut('scout:steering', 'steering')))
  }
  const scouts = (await parallel(scoutJobs)).filter(Boolean)
  const scanned = scouts.flatMap(s => s.findings)
  // What each scout checked, for ## Coverage of the review file; a scout that found nothing and
  // checked nothing did not look.
  const coverage = scouts.map(s => ({ scout: s.scout, checked: s.checked, notChecked: s.notChecked, findings: s.findings.length, ...(s.returned ? {} : { returned: false }) }))
  const cleared = scouts.flatMap(s => s.cleared.map(c => ({ id: String(c.id), reason: String(c.reason || '') })))
  // A finding outside the work packet gets no refuter: the merge would drop it anyway.
  const inScope = inPacket.size ? scanned.filter(f => !f || !f.file || inPacket.has(repoPath(f.file))) : scanned
  if (inScope.length < scanned.length) log(`review fan-out: ${scanned.length - inScope.length} finding(s) outside the work packet dropped`)
  // A finding with no failure scenario is not a finding: it is dropped before refutation and counted.
  const raw = inScope.filter(hasScenario)
  const noScenario = inScope.length - raw.length
  if (noScenario) log(`review fan-out: ${noScenario} finding(s) with no scenario dropped`)
  // 2. Refuters by severity, all on Sonnet at high effort (SONNET). A group of up to
  //    REFUTE_GROUP_SIZE BLOCKER and HIGH findings of one rubric gets two refuters, one from each
  //    angle: a finding falls only when both refute it. A group of the other findings gets one refuter. A refuted finding stays, with the
  //    reason: the ledger keeps it.
  const withIds = raw.map((f, i) => ({ ...f, id: f && f.id ? `${f.dimension}:${f.id}` : `f${i + 1}`, rubric: f.dimension }))
  const isDeep = (f) => DEEP_REFUTE_SEVERITIES.includes(f.severity)
  const refutePrompt = (g, angle, label) =>
    `Adversarially REFUTE ${g.length === 1 ? 'this code-review finding' : `each of these ${g.length} code-review findings`}. ` +
    `A finding is refuted when the code does not do what it says, when a guard elsewhere prevents the failure, ` +
    `or when the failure cannot happen with the inputs that reach the code. Read the code ${behind ? `of the branch ${behind.branch} (\`${GIT} show ${behind.branch}:<path>\`)` : `at HEAD in ${projectRoot}`} ` +
    `(read-only); do not reason from the finding's text alone. When you cannot refute a finding, ` +
    `it stands.${angle ? ` Angle: ${angle.text}` : ''} Findings: ${JSON.stringify(g)}. Return { verdicts: [{ id, refuted, reason }] }, ` +
    `one for each finding, each reason with file:line.` + steer('refute') + beat(label)
  const verdictOf = (v, id) => (v && Array.isArray(v.verdicts) ? v.verdicts.find(x => x && x.id === id) : null) || null
  const strip = (f, why) => { const { id, rubric, ...finding } = f; return why ? { ...finding, refuted: why } : finding }
  const groupLabel = (g, gi) => `refute:${g.length === 1 ? g[0].id : `${g[0].rubric || 'group'}#${gi + 1}`}`
  const refuteJobs = [
    ...refuteGroups(withIds.filter(f => !isDeep(f))).map((g, gi) => () => {
      const label = groupLabel(g, gi)
      return spawnAgent(refutePrompt(g, null, label), { schema: REFUTE_GROUP, label, phase: 'Review', ...SONNET })
        .then(v => g.map(f => { const hit = verdictOf(v, f.id); return strip(f, hit && hit.refuted === true ? String(hit.reason || 'refuted') : null) }))
    }),
    ...refuteGroups(withIds.filter(isDeep)).map((g, gi) => () => Promise.all(REFUTE_ANGLES.map(angle => {
      const label = `${groupLabel(g, gi)}:${angle.key}`
      return spawnAgent(refutePrompt(g, angle, label), { schema: REFUTE_GROUP, label, phase: 'Review', ...SONNET })
    })).then(vs => g.map(f => strip(f, bothRefuted(vs.map(v => verdictOf(v, f.id))))))),
  ]
  const findings = (await parallel(refuteJobs)).filter(Boolean).flat()
  const refuted = findings.filter(f => f.refuted).length
  log(`review fan-out: ${raw.length} raw findings → ${findings.length - refuted} stand, ${refuted} refuted (kept in the ledger with the refuter's reason)`)
  const dimensions = [...new Set([...rubrics.map(r => r.rubric), ...(steering ? ['steering'] : [])])]
  // 3. Wrapped writer — review.md owns the ledger merge, triage, fix loop and review file.
  const res = await runStage('review', sliceArg, idx, {
    scan: { dimensions, findings, affectedFiles: affected, files: [...new Set(rubrics.map(r => r.file))], cleared, coverage, noScenario },
    ...(extra.answered ? { answered: extra.answered } : {}),
    ...behindArg,
  })
  return await classifyDecisions(res, idx)
}
