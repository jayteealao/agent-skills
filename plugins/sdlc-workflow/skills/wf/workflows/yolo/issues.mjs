import { issueKeyOf, issueRecordOf } from '../../../../lib/issue-keys.mjs'

// The investigation of one issue: a read-only agent that writes only the record 05i-issue-<key>.md.
export async function investigateIssue(issue, final) {
  const key = issueKeyOf(issue.id)
  const record = issueRecordOf(key)
  return await spawnAgent(
    `ISSUE INVESTIGATION for slug '${slug}', issue ${issue.id}${final ? ' (SECOND INVESTIGATION: the first one left facts out)' : ''}. ` +
    `READ-ONLY on the code: edit no source file, make no commit, switch no branch. The project root is ${projectRoot} ` +
    `(absolute); run git as \`${GIT} …\`.\n\n` +
    `The issue, posted by ${issue.by}: "${String(issue.text || '').slice(0, 1200)}"${(issue.refs || []).length ? ` {${issue.refs.join(', ')}}` : ''}.\n\n` +
    `First tell the poster that the issue is taken (the placement tells them where it goes): ` +
    `${wf(`${WF_CMD} talk reply "${projectRoot}" ${slug} ${issue.id} --as driver --text "investigating: the placement follows in this thread"`)}.\n\n` +
    `Read ${referenceRoot}/_issue-investigate.md with ${READ_TOOL} and follow it: reproduce the issue, find its cause with ` +
    `file:line and the commit that brought it in (also on the side branches of this run: \`${GIT} branch --list "verify/${slug}/*" "side/${slug}/*"\`), ` +
    `find the slice that owns it, judge whether the confirmed scope of the workflow covers it, and judge for EACH open ` +
    `slice of ${wf(`${WF_CMD} status "${projectRoot}" ${slug} --json`)} (every slice that is not complete, skipped or dropped) ` +
    `whether its scope covers it, citing the line of its slice record. Do not choose where the issue goes: the driver places it in code.\n\n` +
    `Write the record as the draft ${DRAFT_DIR}/${record} (frontmatter type: issue-investigation, slug: ${slug}, issue: ${issue.id}, ` +
    `key: ${key}, from: ${issue.by}${final ? ', attempt: 2' : ''}), then put it: ${wf(REC('put', record))}. Return { ok: true, record: '${record}' }, ` +
    `or { ok: false, note } when the record could not be put.` +
    heartbeatClause(`investigate:${issue.id}`, 'Drive', 'investigate', null),
    { schema: INVESTIGATED, label: `investigate:${issue.id}`, phase: 'Drive', ...SONNET }
  )
}

// One agent applies the placements of a boundary: `issue place --apply` for each issue.
export async function placeIssues(ids, { after, running = [], reviewOpen = false, final = [] } = {}) {
  const lines = ids.map(id => `- ${wf(`${WF_CMD} issue place "${projectRoot}" ${slug} ${id} --apply${running.length ? ` --running ${running.join(',')}` : ''}${reviewOpen ? ' --review-open' : ''}${final.includes(id) ? ' --final' : ''} --json`)}`).join('\n')
  return await spawnAgent(
    `ISSUE PLACEMENT for slug '${slug}', after slice '${after}'. Run each command below once, in this order, and change ` +
    `nothing else: the command chooses the rung and does it.\n${lines}\n\n` +
    `Return { results: [...] } with one entry for each issue: { id, status, rung, target, action, why } from placement of ` +
    `the JSON output, already and waiting when the output has them, and error (the first line of stderr) when the command failed.` +
    heartbeatClause(`place:${after}`, 'Drive', 'place', after),
    { schema: PLACED, label: `place:${after}`, phase: 'Drive', ...HAIKU }, // copies command output; Haiku approved 2026-12-09
  )
}

// The kinds of an issue in the order of investigation (lib/talk.mjs ISSUE_KINDS); no kind comes last.
const KIND_ORDER = ['regression', 'bug', 'flaky', 'docs']
const idNum = (id) => Number(String(id || '').replace(/\D/g, '')) || 0

// The order in which open issues are investigated: an issue that blocks a stage first, then by
// kind, then by id (the order they were posted).
export function issueOrder(open) {
  const kindRank = (k) => { const n = KIND_ORDER.indexOf(String(k || '')); return n < 0 ? KIND_ORDER.length : n }
  return [...(open || [])].sort((a, b) =>
    (a.blockingStage ? 0 : 1) - (b.blockingStage ? 0 : 1) || kindRank(a.issueKind) - kindRank(b.issueKind) || idNum(a.id) - idNum(b.id))
}

// The investigations of the issues of one run (id → { done, final, issue, result, placedOnce }),
// held to two caps: at most `maxParallel` at once, and `maxPerRun` in all (a second investigation,
// for the facts that the first left out, counts too). `investigate(issue, final)` starts one
// agent and returns its promise. `earlier` names the issue keys that an earlier run investigated:
// their records are placed, not written again. `finished` holds the slices that ended in this run:
// an issue delivered to one of their stages and not closed is placed again.
export function issueInvestigations({ maxParallel, maxPerRun, investigate, log = () => {}, earlier = [], answered = [] }) {
  const runs = new Map()
  const finished = new Set()
  const report = { investigated: [], placed: [], held: [], notStarted: [], waits: [] }
  let started = 0
  const active = () => [...runs.values()].filter(r => !r.done).length
  const canStart = () => started < maxPerRun && active() < maxParallel

  function start(open) {
    report.waits = []
    for (const i of issueOrder(open)) {
      if (runs.has(i.id) || i.placed) continue
      // An earlier run investigated it: its record is placed, not written again.
      if (earlier.includes(issueKeyOf(i.id))) {
        runs.set(i.id, { done: true, final: false, issue: i, reused: true, result: { record: issueRecordOf(issueKeyOf(i.id)) } })
        log(`issue ${i.id} has an investigation from an earlier run (${issueRecordOf(issueKeyOf(i.id))}) — placing it, not investigating it again`)
        continue
      }
      if (started >= maxPerRun) {
        if (!report.notStarted.includes(i.id)) { report.notStarted.push(i.id); log(`issue ${i.id} is not investigated in this run: ${maxPerRun} were (issues.maxPerRun); the next run takes it`) }
        continue
      }
      // One slot past the cap is kept for an investigation that blocks a stage: it never waits
      // behind the others. The others wait for a free slot.
      const limit = i.blockingStage ? maxParallel + 1 : maxParallel
      if (active() >= limit) {
        report.waits.push({ id: i.id, why: `all ${limit} investigation slots are busy`, ...(i.blockingStage ? { blocks: i.blockingStage } : {}) })
        continue
      }
      startOne(i, false)
    }
  }
  // Each run counts against issues.maxPerRun, the second run for the facts left out too.
  function startOne(issue, final) {
    started++
    const run = { done: false, final, issue }
    run.promise = investigate(issue, final).catch(() => null).then(r => { run.done = true; run.result = r; return r })
    runs.set(issue.id, run)
    log(`yolo → investigate issue ${issue.id} (from ${issue.by})${final ? ' again, for the facts that were left out' : ''}, alongside the next slice`)
  }

  // The issues to place now: each finished investigation, each refused delivery, each delivery
  // to a stage that ended without it, and each issue held for the person (an answer may be in).
  function toPlace(open) {
    const ids = []
    for (const i of open) {
      const run = runs.get(i.id)
      if (run && !run.done) continue
      if (run && run.done && !run.placedOnce) { ids.push(i.id); continue }
      if (!i.placed) continue
      const text = String(i.placed.text || '')
      const target = (text.match(/→ (\S+:\S+)/) || [])[1]
      const ended = target && target !== 'review:slug-wide' && finished.has(target.split(':')[1])
      // A held issue waits for its answer: it is placed again only when the person answered it,
      // in the answers of the launch or in the read of this boundary (talk read --issues).
      const held = /held for the person/.test(text)
      const isAnswered = held && (i.answered === true || answered.some(a => a && a.key === `issue-${issueKeyOf(i.id)}`))
      if ((i.refused || []).length || ended || isAnswered) ids.push(i.id)
    }
    return ids
  }

  return { runs, finished, report, active, canStart, start, startOne, toPlace, started: () => started }
}
