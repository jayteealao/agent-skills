// Copies of lib/issue-place.mjs: lint:drift compares them.
const issueKeyOf = (talkId) => `t${String(talkId ?? '').replace(/\D/g, '')}`
const issueRecordOf = (key) => `05i-issue-${key}.md`

// The investigation of one issue: a read-only agent that writes only the record 05i-issue-<key>.md.
async function investigateIssue(issue, final) {
  const key = issueKeyOf(issue.id)
  const record = issueRecordOf(key)
  return await spawnAgent(
    `ISSUE INVESTIGATION for slug '${slug}', issue ${issue.id}${final ? ' (SECOND INVESTIGATION: the first one left facts out)' : ''}. ` +
    `READ-ONLY on the code: edit no source file, make no commit, switch no branch. The project root is ${projectRoot} ` +
    `(absolute); run git as \`${GIT} …\`.\n\n` +
    `The issue, posted by ${issue.by}: "${String(issue.text || '').slice(0, 1200)}"${(issue.refs || []).length ? ` {${issue.refs.join(', ')}}` : ''}.\n\n` +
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
async function placeIssues(ids, { after, running = [], reviewOpen = false, final = [] } = {}) {
  const lines = ids.map(id => `- ${wf(`${WF_CMD} issue place "${projectRoot}" ${slug} ${id} --apply${running.length ? ` --running ${running.join(',')}` : ''}${reviewOpen ? ' --review-open' : ''}${final.includes(id) ? ' --final' : ''} --json`)}`).join('\n')
  return await spawnAgent(
    `ISSUE PLACEMENT for slug '${slug}', after slice '${after}'. Run each command below once, in this order, and change ` +
    `nothing else: the command chooses the rung and does it.\n${lines}\n\n` +
    `Return { results: [...] } with one entry for each issue: { id, status, rung, target, action, why } from placement of ` +
    `the JSON output, already and waiting when the output has them, and error (the first line of stderr) when the command failed.` +
    heartbeatClause(`place:${after}`, 'Drive', 'place', after),
    { schema: PLACED, label: `place:${after}`, phase: 'Drive', ...SONNET }
  )
}
