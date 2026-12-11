import { FIX_SLOTS } from '../../../../lib/enums.mjs'
import { clip } from '../../../../lib/output-budget.mjs'
// THE FAN-OUT OF FIXES. A stage agent has no tool that starts a sub-agent, so a verify fix round or
// a review Step 4c with causes in files that do not overlap returns status 'fanout' with the causes.
// The driver groups the causes whose files overlap (one group stays one chain, in one fixer), runs
// one fixer per group, at most FIX_SLOTS at once (under the AGENT_SLOTS of spawnAgent), each in its
// own scratch copy on the branch fix/<slug>/<slice>/<group>, then starts a fresh agent of the stage
// with the branches (FAN-OUT JOIN). That agent merges each branch, removes each copy and branch,
// fixes itself what no fixer fixed, and checks once. lib/settled.mjs counts an unmerged fix branch
// as work that is not settled, so a proving run waits for the join.

// The fan-outs of one stage call: a fan-out is the fix round of the call, and the join returns no fan-out.
export const MAX_FANOUTS = 1
// The fan-outs of this run, for the names of the groups: a group name is never used twice in a run.
const FANOUT_SEQ = { n: 0 }

/** The causes of a 'fanout' result, cleaned: an id, the files relative to the project root. */
export function fanoutCauses(res) {
  const list = Array.isArray(res && res.causes) ? res.causes : []
  return list.filter(c => c && String(c.id || '').trim()).map(c => ({
    ...c,
    id: String(c.id).trim(),
    files: [...new Set((Array.isArray(c.files) ? c.files : []).map(repoPath).filter(Boolean))],
    blockedBy: c.blockedBy && String(c.blockedBy).trim() ? String(c.blockedBy).trim() : null,
  }))
}

/**
 * The groups of the causes: causes that share a file, directly or through another cause, are one
 * group and stay one chain. A cause that waits for a held question is blocked; a cause that names no
 * file may touch any file, so no fixer takes it.
 * Returns { groups: [[cause, …]], blocked: [cause], unknown: [cause] }.
 */
export function fanoutGroups(causes) {
  const blocked = causes.filter(c => c.blockedBy)
  const unknown = causes.filter(c => !c.blockedBy && !c.files.length)
  const open = causes.filter(c => !c.blockedBy && c.files.length)
  const parent = open.map((_, i) => i)
  const root = (i) => (parent[i] === i ? i : (parent[i] = root(parent[i])))
  const owner = new Map()
  open.forEach((c, i) => {
    for (const f of c.files) {
      const key = f.toLowerCase()
      if (owner.has(key)) parent[root(i)] = root(owner.get(key))
      else owner.set(key, i)
    }
  })
  const byRoot = new Map()
  open.forEach((c, i) => byRoot.set(root(i), [...(byRoot.get(root(i)) || []), c]))
  return { groups: [...byRoot.values()], blocked, unknown }
}

/** Run the jobs (functions that return a promise) through parallel(), at most `limit` at once. */
export async function inSlots(jobs, limit) {
  let running = 0
  const waiters = []
  const take = () => (running < limit ? (running++, Promise.resolve()) : new Promise(r => waiters.push(r)))
  const free = () => { const next = waiters.shift(); if (next) next(); else running-- }
  return await parallel(jobs.map(job => async () => {
    await take()
    try { return await job() } finally { free() }
  }))
}

/** The branch and the copy of one group. */
export function fixBranch(sliceArg, group) {
  const seg = sliceArg || 'packet'
  return { group, branch: `fix/${slug}/${seg}/${group}`, name: `fix-${seg}-${group}` }
}

/** A join in which no fixer ran: the stage fixes every cause itself, one after another. */
export function serialJoin(res, why) {
  const causes = fanoutCauses(res)
  return {
    head: (res && res.fanoutHead) || null, why, notes: (res && res.handoverNotes) || null, at: (res && res.handoverAt) || null,
    groups: [],
    serial: causes.filter(c => !c.blockedBy).map(c => ({ id: c.id, reason: why })),
    blocked: causes.filter(c => c.blockedBy).map(c => ({ id: c.id, blockedBy: c.blockedBy })),
  }
}

/** One line for the log: what the fixers did. */
export function joinLine(join) {
  if (!join.groups.length) return `no fixer ran (${join.why}); the stage fixes ${join.serial.length} cause(s) itself`
  const n = (s) => join.groups.filter(g => g.status === s).length
  return `${join.groups.length} fixer(s) ran at most ${FIX_SLOTS} at once: ${n('fixed')} fixed, ${n('partial')} in part, ` +
    `${n('could-not-fix')} could not fix, ${n('failed')} failed; a fresh agent merges and checks` +
    `${join.serial.length ? `, and fixes ${join.serial.length} cause(s) itself` : ''}`
}

/** The fix agent of one group: it fixes the causes of the group one after another in its own copy, on its own branch. */
export async function fixAgent(stage, sliceArg, causes, spec, head) {
  const label = `fix:${sliceArg || 'packet'}:${spec.group}`
  const lines = causes.map(c => `- ${c.id}: ${c.why || ''}${c.fix ? ` Fix: ${c.fix}` : ''} Files: ${c.files.join(', ')}.` +
    `${c.check ? ` Check: ${c.check}` : ''}${c.codeBug ? ' (a code bug)' : ''}`).join('\n')
  return await spawnAgent(
    `FIX AGENT of the ${stage} of ${sliceArg ? `slice '${sliceArg}'` : 'the work packet'} of slug '${slug}'. The ` +
    `${stage} stage found these causes, and no other fixer touches their files:\n${lines}\n\n` +
    `(1) Run ${wf(`${WF_CMD} worktree add "${projectRoot}" ${slug} ${spec.name} ${head}`)}. It prints the path of your copy. In the ` +
    `copy, run \`git switch -c ${spec.branch}\`. When git says the branch exists, change nothing and return { ok: false, note: 'the branch exists' }.\n` +
    `(2) Fix the causes one after another, in the order above. For each one, follow the prompt of ` +
    `${referenceRoot}/_fix-prompt.md yourself${stage === 'verify' ? ' (with its [verify] lines)' : ''}, with its [code bug] lines for a code bug: the minimal ` +
    `patch, the method of the fix, and its check run to an exit status. Run only the check of the code you touched: ` +
    `no whole or long suite (the ${stage} agent checks once after the merge). Edit, build and check only in the copy ` +
    `(\`cd "<the copy>" && …\`, or \`git -C "<the copy>" …\`), never in ${projectRoot}. Install or build inside the copy; ` +
    `never link node_modules or a build folder into it with a junction or a symlink.\n` +
    `(3) Commit each fix in the copy, on ${spec.branch}, with the files of the fix by path: \`<type>: <what the fix does>\`, ` +
    `in product words, with no slug, stage, slice or id.\n` +
    `(4) When the check of a cause still fails after a second try, revert your change of that cause in the copy ` +
    `(\`git -C "<the copy>" reset --hard <the commit before it>\`, or \`git checkout -- <its files>\` before a commit) and name it in couldNotFix with the reason. Do not improve it with a third patch.\n` +
    `(5) Write no record, no finding, no decision and no step: the ${stage} agent records each fix. Do not merge, and do not remove the copy.\n` +
    `Return { ok: true, branch: '${spec.branch}', worktree: <the copy>, head: <\`git -C "<the copy>" rev-parse HEAD\`>, ` +
    `fixed: [{ id, commit, check: '<command> → exit <N>', method: 'as-prescribed' | 'deviated: <why>', regressionTest }], ` +
    `couldNotFix: [{ id, reason }], note }.` +
    WORK_RULES + heartbeatClause(label, 'Drive', 'fix', sliceArg),
    { schema: FIX_RESULT, label, phase: 'Drive', ...SONNET }
  )
}

/**
 * The fan-out of a stage result: the groups, the fixers (at most FIX_SLOTS at once), and the join
 * that the fresh agent of the stage merges. A fixer that did not return, or returned ok: false,
 * leaves its causes to the stage, which fixes them itself.
 */
export async function runFixers(stage, sliceArg, res) {
  const causes = fanoutCauses(res)
  const head = res && typeof res.fanoutHead === 'string' && res.fanoutHead.trim() ? res.fanoutHead.trim() : null
  if (!head) return serialJoin(res, 'the fan-out named no fanoutHead to start the fixers from')
  const { groups, blocked, unknown } = fanoutGroups(causes)
  if (groups.length < 2) return serialJoin(res, groups.length ? 'the causes share files, so they stay one chain' : 'no cause names its files')
  FANOUT_SEQ.n += 1
  const specs = groups.map((g, i) => fixBranch(sliceArg, `${stage}${FANOUT_SEQ.n}-${i + 1}`))
  const out = await inSlots(groups.map((g, i) => () => fixAgent(stage, sliceArg, g, specs[i], head)), FIX_SLOTS)
  const join = {
    head, why: null, notes: (res && res.handoverNotes) || null, at: (res && res.handoverAt) || null,
    groups: groups.map((g, i) => {
      const r = out[i]
      const ids = g.map(c => c.id)
      const base = { group: specs[i].group, branch: specs[i].branch, name: specs[i].name, causes: ids }
      if (!r || r.ok !== true) return { ...base, status: 'failed', fixed: [], couldNotFix: [], note: (r && r.note) || 'the fixer did not return' }
      const fixed = (Array.isArray(r.fixed) ? r.fixed : []).filter(x => x && ids.includes(String(x.id)))
      const fixedIds = fixed.map(x => String(x.id))
      const couldNotFix = ids.filter(id => !fixedIds.includes(id)).map(id => {
        const c = (Array.isArray(r.couldNotFix) ? r.couldNotFix : []).find(x => x && String(x.id) === id)
        return { id, reason: (c && c.reason) || 'the fixer did not name it fixed' }
      })
      const status = !couldNotFix.length ? 'fixed' : fixed.length ? 'partial' : 'could-not-fix'
      return { ...base, status, fixed, couldNotFix, worktree: r.worktree || null, note: r.note || null }
    }),
    serial: unknown.map(c => ({ id: c.id, reason: 'it names no file, so it may touch the files of a fixer' })),
    blocked: blocked.map(c => ({ id: c.id, blockedBy: c.blockedBy })),
  }
  return join
}

/** The prompt clause of a verify or review agent that may fan its fixes out. */
export function fanoutClause(stage) {
  const where = stage === 'review' ? 'Step 4c of review/_stage.md' : 'the fix round of verify.md (Step 8)'
  return `\n\nFAN-OUT OF FIXES. You have no tool that starts a sub-agent; the driver has. When ${where} has at least ` +
    `two causes to fix whose files do not overlap (a cause: ${stage === 'review' ? 'a root-cause group of Step 4b' : 'an issue triaged Fix'}), do not fix them ` +
    `one after another. Edit no code first. Save your place as for a hand-over (record the step you are in, write the ` +
    `stage record as it stands), and return status 'fanout' with fanoutHead (\`git rev-parse HEAD\` of the checkout ` +
    `you work in), handoverNotes (your triage and what the next agent needs) and causes: [{ id, why, fix, check, files, ` +
    `codeBug, changesBehaviour, blockedBy }], one entry per cause: files are the paths that its fix changes, relative ` +
    `to the project root; blockedBy is the key of a held question whose answer the fix waits for. The driver runs one ` +
    `fixer per group of causes, at most ${FIX_SLOTS} at once, each in its own copy on fix/${slug}/<slice>/<group>; causes ` +
    `that share a file go to one fixer, one after another. Then a fresh agent of this stage merges the branches and ` +
    `checks (FAN-OUT JOIN). With one cause, or causes that all share files, fix them yourself.`
}

/** The prompt clause of the fresh agent after a fan-out: merge each branch, clean up, fix the rest, check once. */
export function joinClause(join, stage, sliceArg) {
  if (!join) return ''
  const plans = sliceArg ? `the slice (\`${REC('get', `04-plan-${sliceArg}.md`)}\`)` : 'the slices in scope'
  const git = 'git -C "<your checkout>"'
  const merged = join.groups.filter(g => g.status === 'fixed' || g.status === 'partial')
  const rows = join.groups.map(g => `- ${g.branch} (copy ${g.name}): ${g.status}; causes ${g.causes.join(', ')}` +
    `${g.fixed.length ? `; fixed ${g.fixed.map(x => `${x.id}${x.commit ? ` in ${x.commit}` : ''}${x.method ? ` (${x.method})` : ''}${x.regressionTest ? `, test ${x.regressionTest}` : ''}`).join(', ')}` : ''}` +
    `${g.couldNotFix.length ? `; could not fix ${g.couldNotFix.map(x => `${x.id} (${x.reason})`).join(', ')}` : ''}${g.note ? `; note: ${g.note}` : ''}`).join('\n')
  const rest = [
    ...join.serial.map(x => `${x.id} (${x.reason})`),
    ...join.groups.filter(g => g.status === 'failed').flatMap(g => g.causes.map(id => `${id} (its fixer failed: ${g.note})`)),
  ]
  const left = join.groups.flatMap(g => g.couldNotFix.map(x => x.id))
  return `\n\nFAN-OUT JOIN. You are the ${stage} agent after a fan-out: an earlier agent returned 'fanout' at ${join.head || 'its HEAD'}${join.at ? ` (at ${join.at})` : ''}, ` +
    `and the driver ${join.groups.length ? 'ran the fixers' : `ran no fixer: ${join.why}`}. Go on from its place: do not triage again, and do not return 'fanout' again.` +
    `${join.notes ? ` Its notes: ${clip(String(join.notes), 4000, 'the stage record holds the rest')}` : ''}\n` +
    (rows ? `The fixers:\n${rows}\n` : '') +
    `<your checkout> is the checkout where you work (the copy when you verify or review behind).\n` +
    (merged.length
      ? `(a) Merge each branch with a fix, one after another: \`${git} merge --no-ff -m "merge: <what the fix does, in product words>" <branch>\`. ` +
        `The message names no slug, slice or branch.\n` +
        mergeConflictSteps(git, plans, 'your checkout', true, ['(a1)', '(a2)']) +
        `When you cannot make both changes hold, run \`${git} merge --abort\`, and fix the causes of that branch yourself (read its diff as a guide).\n` +
        `(b) Read each merged fix against its cause and the method of its fix (rule 5 of ${referenceRoot}/_fix-loop.md). Revert a wrong one (\`${git} revert -m 1 <the merge>\`) and treat its cause as could-not-fix.\n`
      : '') +
    (join.groups.length
      ? `(c) Remove every copy and branch of the fixers, merged or not: ${wf(`${WF_CMD} worktree remove "${projectRoot}" ${slug} <copy>`)} for each copy, then ` +
        `\`${git} branch -d <branch>\` (\`-D\` for a branch whose work you did not merge). No fix branch may stay: a proving run waits until none is left.\n`
      : '') +
    (rest.length ? `(d) Fix these causes yourself, one after another, as your reference says for a stage with no sub-agent tool: ${rest.join('; ')}.\n` : '') +
    (left.length ? `(e) A fixer could not fix ${left.join(', ')}: try each once yourself, or record it could-not-fix with the fixer's reason.\n` : '') +
    (join.blocked.length ? `Causes that wait for an answer: ${join.blocked.map(x => `${x.id} (${x.blockedBy})`).join(', ')}. They wait for it.\n` : '') +
    `(f) Record each fix as your reference says (${stage === 'review' ? 'findings set <id> fixed --commit <the fix commit>' : '## Verify-Owned Fixes, with Method and the commit'}). ` +
    `Then check once: screen what each fix touched, then ${stage === 'review' ? 'run item 4 of Step 4c' : 'run the re-check of verify/_fix-round.md (every slice check once at HEAD when nothing is open)'}.`
}
