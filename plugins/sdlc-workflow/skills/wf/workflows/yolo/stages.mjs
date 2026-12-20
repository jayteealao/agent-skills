import { carriedEvidenceClause, questionContract, reChallengeClause, testRunsClause } from '../../../../lib/stage-contract.mjs'
import { clip } from '../../../../lib/output-budget.mjs'
import { VERIFY_ROUND_CAP } from './chain.mjs'
// ---------------------------------------------------------------------------
// orient() — read-only snapshot of the workflow. Resolves mode, review scope,
// file convention, branch posture, and the per-slice resume point (which stages
// are already terminal-clean on disk, so a killed run resumes for free).
// ---------------------------------------------------------------------------
export async function orient() {
  const res = await spawnAgent(
    `You are the ORIENT step of an autonomous SDLC driver. READ-ONLY — do not write, edit, commit, or switch ` +
    `anything; just report. The project root is ${projectRoot} (absolute) — resolve every path under it and run ` +
    `git as \`${GIT} …\`.\n\n` +
    `Slug: ${slug}${slice ? `\nTarget slice: ${slice}  (slice mode)` : `\n(no slice given → slug mode)`}\n\n` +
    `0a. Run ${wf(`${WF_CMD} worktree leftovers "${projectRoot}" ${slug} --json`)} and return its \`branches\` list as ` +
    `leftoverBranches, exactly as printed (an empty list when it is empty).\n` +
    `0. Run ${wf(`${WF_CMD} status "${projectRoot}" ${slug} --json`)} first. It reads the records in code: the stage ` +
    `files of each slice, the roster status, the verify result and the convergence of each open slice (slices[]; sliceCounts counts the closed ones), the ` +
    `run record and the next command. Use its values where a step below names the same ` +
    `fact, and read a record only for a fact that the output lacks. Read a record with ${wf(`${REC('get')} <name>`)} ` +
    `(exit 1 = the record is absent), and list the records with ${wf(`${REC('list')}`)}. A record name such as ` +
    `03-slice.md is not a file path.\n` +
    `   Its \`drive\` block is the class of the workflow, computed in code by ` +
    `code from the workflow-type and the records. Copy its fields and do ` +
    `not derive them again: workflowType = drive.workflowType, reviewScope = drive.reviewScope (the rule of ` +
    `reviewScopeOf: the review-scope key wins; with no key, 'per-slice' only when 07-review-<slice>.md records ` +
    `exist and 07-review.md does not), and reviewDimension = drive.reviewDimension (null = the standard rubric ` +
    `selection; 'security' for an RCA that recommends a hotfix).\n` +
    `1. Read the index: run ${wf(`${REC('get')} index`)}. It is CURRENT STATE only: parse the keys this step ` +
    `names and nothing else. Do NOT read index-history.jsonl or history/ — finished history (old next-step ` +
    `commentary, finished sub-pass telemetry) is not state, and must not be mixed into the open deferrals or the ` +
    `charter you report. Parse: status, current-stage, branch-strategy (default 'none' if absent), ` +
    `branch, and base-branch. ALSO parse the \`runtime-evidence-deferrals\` list (if present): capture every entry ` +
    `whose \`cleared-by\` is null/absent (STILL OPEN) into priorDeferrals as ` +
    `{ slice, reason (verbatim), deferredAt (= deferred-at), clearedBy (= cleared-by, null if open), repeatOf ` +
    `(= repeat-of, omit if absent), ac (the acceptance criterion the entry names, when its reason names ` +
    `one), wallOwnership (= wall-ownership), clearingEvent (= clearing-event), clearingProbe (= clearing-probe) }. ` +
    `Omit already-cleared entries. Empty/absent list → priorDeferrals: [].\n` +
    `   ALSO parse the \`charter\` list (if present) into charter as { id, commitment (verbatim), status }. ` +
    `Empty/absent (e.g. a compressed lifecycle) → charter: [].\n` +
    `1b. DRIVER JOURNAL — read ${JOURNAL_PATH} if it exists (append-only JSONL; each line is one heartbeat: ` +
    `at, run, seq, event, agent, phase, stage, slice, status). Report priorJournal:
` +
    `   - present: true iff the file exists with at least one parseable line (absent/empty → ` +
    `{ present: false } and nothing else).
` +
    `   - entries: every entry of the newest run OTHER than this run (skip lines whose run is the runId you ` +
    `mint in step 1c), oldest first, each as { at, run, event, status, stage, slice } copied verbatim; omit a ` +
    `field the line lacks.
` +
    `   - nowAt: the current UTC time as ISO-8601, from the same clock you use in step 1c.
` +
    `   Report the entries only. The driver computes the liveness verdict from them in code.
` +
    (GIVEN_RUN_ID
      ? `1c. The runId of THIS run is '${GIVEN_RUN_ID}'. Report it as runId; do not mint another.\n`
      : `1c. Mint runId for THIS run: the current UTC timestamp in ISO-8601 basic form plus the slug — e.g. ` +
        `'20260726T143005Z-${slug}'. Report it as runId. (This script has no clock; you are the only step that does.)\n`) +
    `2. Read the roster from the slices[] of the status output (slice, roster). Run ${wf(`${REC('get')} 03-slice.md`)} ` +
    `only when the output has no slices. Capture EVERY slice slug in roster ` +
    `order, and record each entry's roster status from the \`roster\` of the status output (defined | in-progress | complete | ` +
    `deferred | skipped | dropped) as slices[].status, and its \`complexity:\` (xs | s | m | l | xl; null when the entry has none) as slices[].complexity, and copy implementAt, planAt, carriedAt, routeBack, routeBackWhy, firstStepSha and lastStepSha of its status row as they are (null when the row has none) — capture 'skipped' and 'dropped' entries too (the driver skips them itself; dropping them here ` +
    `would break slice-mode routing to the NEXT slice). When drive.singleScope is true (03-slice.md is absent: a ` +
    `forwarded rca, or a one-slice standard workflow with selected-slice set), synthesize a one-entry roster ` +
    `[selected-slice] (fall back to the slug if selected-slice is empty) and set singleScope=true; drive.reviewScope ` +
    `is then 'slug-wide' (one un-suffixed 07-review.md). Do NOT route to '/wf slice' for a single-scope workflow; a ` +
    `roster of one is complete.\n` +
    `2b. IMPLEMENT PROGRESS. For each slice whose implement is not done, run ` +
    `${wf(`${WF_CMD} step where "${projectRoot}" ${slug} <slice> --json`)}: planSteps = its total, stepsCommitted = the ` +
    `number of entries of its done list (0 when empty), and implementStops = its hardStops (the fail stops only). ` +
    `The command checks each step commit against the slice branch itself.\n` +
    `3. fileConvention = drive.fileConvention: 'suffixed' names the stage files 04-plan-<slice>.md, ` +
    `06-verify-<slice>.md and 07-review-<slice>.md; 'unsuffixed' names them 04-plan.md, 06-verify.md and 07-review.md.\n` +
    `4. Determine mode: 'slice' if a target slice was given, else 'slug'. In slice mode, confirm the target slice ` +
    `is in the roster — if not, set ok=false, blockReason, route='/wf slice ${slug}'.\n` +
    `5. READINESS GATE. yolo drives from PLAN onward only: it NEVER runs intake (the brief and the shape), which ` +
    `owns product-owner alignment, and it does not run intake again, mint a new branch or change base-branch. ` +
    `drive.class says what a driver may do: build and change-mode run plan, implement, verify and review; rca ` +
    `drives its single scope (the diagnosis is the intake, and 02-shape.md is its synthesized shape); ` +
    `self-managed (update-deps) and optimize drive their own paths (step 6); terminal-analysis, refused and small ` +
    `are never driven, and their missing 03-slice.md never routes to '/wf slice'.\n` +
    `   5a. When drive.drivable is false, set ok=false, and copy drive.blockReason to blockReason and drive.route ` +
    `to route as they are: the route names the command for the gap, or the workflow's own recorded next step. ` +
    `Skip 5b.\n` +
    `   5b. When drive.drivable is true, the workflow is ready to drive; apply the design gate below.\n` +
    `   DESIGN GATE (for drive.class build, change-mode and rca; a person confirms the design — yolo NEVER runs the ` +
    `design stage). ` +
    `Run ${wf(`${WF_CMD} design next "${projectRoot}" ${slug} --json`)} once and read its \`gate\`: the code applies ` +
    `the rule of the plan write (the brief, the contract, the approval and the pages on disk). Do not judge from the ` +
    `records whether the design is settled. A slice whose 03-slice-<slice>.md carries ux-impact: none changes nothing ` +
    `a person sees, so its plan does not wait for the design; a slice WITHOUT the field keeps the slug rule. When ` +
    `gate.settled is false and at least one roster slice whose plan is not yet complete lacks ux-impact: none, set ` +
    `ok=false, blockReason=gate.refusal, route=gate.route. When every such slice carries ux-impact: none, the run ` +
    `proceeds. Return designSettled = gate.settled.\n` +
    `6. For ALL roster slices (in roster order — the COMPLETE list, both modes; the full roster is needed so ` +
    `slice-mode can route to the next slice), check with ${wf(`${REC('list')}`)} and ${wf(`${REC('get')} <name>`)} which of ` +
    `plan/implement/verify/review already exist ` +
    `AND are terminal-clean, marking each 'done' | 'todo':\n` +
    `   - plan: artifact present AND frontmatter status: complete\n` +
    `   - implement: artifact present AND status: complete\n` +
    `   - verify: artifact present AND convergence ∈ {not-needed, converged} AND result: pass (a partial with an ` +
    `open runtime-evidence deferral stays 'todo' so the next verify re-challenges the wall)\n` +
    `     ALSO 'done', whatever its convergence: artifact present AND accepted-items is not empty AND result is not ` +
    `blocked-runtime-evidence-missing AND every failing or residual item that the artifact names is in ` +
    `accepted-items. A decision accepted those items and the verify gate cleared the slice on them; a new verify ` +
    `only accepts them again. An item that fails and is not in accepted-items keeps verify 'todo'.\n` +
    `   - review: artifact present AND verdict ∈ {ship, ship-with-caveats} AND metric-findings-blocker == 0\n` +
    `   In slug-wide review scope, mark every per-slice 'review' as 'n-a' (review runs once at slug level, not per slice).\n` +
    `   dependsOn: the slice's depends-on list in the roster of 03-slice.md ([] when it has none).\n` +
    `   For drive.class optimize: the roster is the one slice 'optimize'. Mark its plan 'done': the confirmed spec ` +
    `(02-optimize-spec.md) replaces the plan, so yolo drives verify and review only.\n` +
    `   For drive.class self-managed (update-deps): the roster is one slice, whose implement is 05-implement.md and ` +
    `whose verify is 06-verify.md, both un-suffixed; the review is slug-wide.\n` +
    `6b. For each slice, also classify WHY it still has work, as slices[].reverifyReason — this decides ` +
    `scheduling, so be precise:\n` +
    `   - 'new-work' — any of plan/implement/review is 'todo', OR verify is 'todo' because it was never run, ` +
    `is not converged, or has a SUBSTANTIVE residual (an AC failing for a code reason). This is real work.\n` +
    `   - 'deferral-rechallenge' — every stage is otherwise terminal-clean and the ONLY reason verify is 'todo' ` +
    `is that its result: partial carries an open runtime-evidence deferral. This is bookkeeping: ` +
    `the code is built and reviewed; what is missing is fresh proof about an environment wall.\n` +
    `   - 'none' — every stage is 'done' or 'n-a'.\n` +
    `6c. Copy issueRecords from the status output as it is ([] when it has none). Set slugReview: 'done' when the ` +
    `status output's review has verdict ship or ship-with-caveats and a reviewedHead, and either \`${GIT} rev-parse HEAD\` ` +
    `prints that commit or \`${GIT} diff --name-only <reviewedHead>..HEAD\` lists only paths under .ai/; else 'todo'.\n` +
    `7. Branch posture (READ-ONLY — report, never switch or create): run ` +
    `\`${GIT} branch --show-current\`. Report branch.current, branch.target (= 00-index.md branch), ` +
    `branch.base (= base-branch; when none is recorded, the default branch: the name that ` +
    `\`${GIT} symbolic-ref --short refs/remotes/origin/HEAD\` prints without its \`origin/\`, else main or master when ` +
    `that local branch exists, else empty), branch.strategy (= branch-strategy: dedicated | shared | none), branch.match ` +
    `(current === target, or target empty), and branch.exists — true iff branch.target resolves as a local ref ` +
    `(\`${GIT} rev-parse --verify --quiet refs/heads/<target>\`) OR an already-fetched ` +
    `remote-tracking ref (refs/remotes/origin/<target>); do NOT run \`git fetch\` or \`git ls-remote\` (no network). ` +
    `For strategy shared/none, or an empty target, set exists=false — yolo will not switch in those modes.\n` +
    `8. CLEARING-EVENT TRIPWIRE. Run ${wf(`${WF_CMD} defer check "${projectRoot}" ${slug} --json`)} once. It runs the ` +
    `recorded clearing-probe of each open deferral in code. For each entry of priorDeferrals, set clearingProbeHit ` +
    `to true when its entry in the output has state 'changed', false when 'unchanged', and omit it for 'no-probe'. ` +
    `Do NOT clear the deferral, do NOT edit 00-index.md, and do NOT treat a hit as evidence — this is a ` +
    `TRIPWIRE only: an event that has quietly come true gets noticed.\n\n` +
    `Return the structured orientation. Set ok=true only when the readiness gate passes.` +
    // orient mints RUN_ID, so it writes its own heartbeat with the id it just made.
    `\n\nDRIVER HEARTBEAT. Using the runId you minted in step 1c, append two lines with the command ` +
    `below, never by hand: one BEFORE you start reading — ` +
    `\`${lineCmd({ seq: 0, event: 'agent-start', agent: 'orient', phase: 'Orient' })} --run <runId>\` ` +
    `— and one immediately before you return — ` +
    `\`${lineCmd({ seq: 0, event: 'agent-end', agent: 'orient', phase: 'Orient' })} --run <runId> ` +
    `--status <ok|blocked> --errors <count of errors you recovered from>\`, adding --reason "<blockReason>" when ` +
    `blocked. This journal is how a human tells a live driver from a dead one; an append failure never changes ` +
    `what you do.`,
    { schema: ORIENT_RESULT, label: 'orient', phase: 'Orient', ...OPUS }
  )
  if (res) res.priorRun = judgeLiveness(res.priorJournal, res.runId)
  return res
}

// ensureBranch() — DEDICATED strategy only (the control flow gates on it). Mirrors
// implement.md Step 0, item 11, so yolo lands the run on the slug branch BEFORE any stage
// runs, instead of leaving plan/implement to mint it mid-chain: if the slug branch
// already exists (local or an already-fetched remote-tracking ref) → switch to it;
// if it does NOT exist → CREATE it from base-branch (fall back to the current HEAD
// when no base-branch is recorded). Never stash or force — a switch/create that git
// refuses because it would clobber uncommitted work HARD-STOPs (ok:false), exactly
// as the manual flow refuses. Read-only otherwise: no commits, no other writes.
export async function ensureBranch(idx) {
  const target = idx.branch.target
  const base = idx.branch.base || ''
  const createCmd = base
    ? `\`${GIT} switch -c ${target} ${base}\``
    : `\`${GIT} switch -c ${target}\` (no base-branch recorded → branch from the current HEAD)`
  const baseStep = base
    ? `6. If the base branch '${base}' itself does not exist (the create fails for that reason) → return ` +
      `{ ok: false, reason: 'base-branch ${base} does not exist; cannot create ${target}' }.\n`
    : ''
  return await spawnAgent(
    `Autonomous branch posture for SDLC slug '${slug}' (branch-strategy: dedicated). The working tree is on ` +
    `'${idx.branch.current}' but the workflow's dedicated branch is '${target}'. Land the tree on '${target}' NOW, ` +
    `before any stage runs. Run git as \`${GIT} …\`; make NO ` +
    `commits and change nothing else.\n\n` +
    `1. If \`${GIT} branch --show-current\` is already '${target}', return ` +
    `{ ok: true, switched: false, action: 'already-on-branch' }.\n` +
    `2. Does '${target}' exist? Check WITHOUT network: \`${GIT} rev-parse --verify --quiet ` +
    `refs/heads/${target}\` (local) and refs/remotes/origin/${target} (already-fetched remote). Do NOT run ` +
    `\`git fetch\` / \`git ls-remote\`.\n` +
    `3. If it EXISTS (local or remote-tracking) → \`${GIT} switch ${target}\` (auto-creates a local ` +
    `tracking branch from origin when only the remote ref exists). On success return ` +
    `{ ok: true, switched: true, action: 'switched' }.\n` +
    `4. If it does NOT exist → CREATE it from the base branch: ${createCmd}. On success return ` +
    `{ ok: true, switched: true, action: 'created', from: '${base || idx.branch.current}' }.\n` +
    `5. If git REFUSES because uncommitted changes would be overwritten → DO NOT stash, force, or commit. Return ` +
    `{ ok: false, reason: 'switching/creating ${target} would clobber uncommitted work on ${idx.branch.current}' }.\n` +
    baseStep +
    `Report the action you took.` +
    heartbeatClause('branch', 'Orient', 'branch', null),
    {
      schema: {
        type: 'object',
        required: ['ok'],
        properties: {
          ok: { type: 'boolean' },
          switched: { type: 'boolean' },
          action: { type: 'string' },   // already-on-branch | switched | created
          from: { type: 'string' },      // base the branch was created from (created only)
          reason: { type: 'string' },
        },
      },
      label: 'branch', phase: 'Orient', ...HAIKU, // mechanical git; pinned per _subagents.md
    }
  )
}

// ---------------------------------------------------------------------------
// runStage() — THE core wrapper. Points a fresh subagent at the on-disk
// reference and overrides only the interactive gate. This is "wrap, not fork":
// yolo inherits every future improvement to plan/implement/verify/review for
// free, with zero duplicated stage logic. An agent that hands over for a fresh
// context is followed at once by a fresh agent of the same stage (withHandovers).
// ---------------------------------------------------------------------------
// A verify or review agent may return 'fanout' (fanout.mjs): the driver runs the fixers, and the
// next agent of the stage gets the join; a hand-over after the join keeps it.
export async function runStage(stage, sliceArg, idx, extra = {}) {
  const label = `${stage}${sliceArg ? ':' + sliceArg : ''}`
  let join = null
  const once = (h) => {
    if (h && h.join) join = h.join
    const more = { ...(h && !h.join ? { handover: h } : {}), ...(join ? { fanoutJoin: join } : {}) }
    return runStageOnce(stage, sliceArg, idx, Object.keys(more).length ? { ...extra, ...more } : extra)
  }
  return await withHandovers(once, label, log, clauseIn('fanout', stage) ? (res) => runFixers(stage, sliceArg, res) : null)
}

// The hand-overs of one stage in a row. A stage that fills its context saves its place and returns
// status 'handover'; it is not a stop of the run, and the person is not needed. `once(handover)` runs
// one agent of the stage, with the hand-over before it (null for the first). Past MAX_HANDOVERS in a
// row the stage hard-stops, so a stage that cannot make progress does not loop.
// A 'fanout' result goes to `fanout` (runFixers), and the next agent gets { join }; past MAX_FANOUTS
// the join holds no fixer, so the stage fixes the causes itself, and a stage that fans out after that hard-stops.
export const MAX_HANDOVERS = 3
export async function withHandovers(once, label, say = () => {}, fanout = null) {
  let res = await once(null)
  let fans = 0
  for (let n = 1; res && (res.status === 'handover' || res.status === 'fanout');) {
    if (res.status === 'fanout') {
      fans++
      if (fans > MAX_FANOUTS + 1) {
        return { ...res, status: 'hard-stop', hardStopReason: `${label} returned 'fanout' again after its fixers were joined: it makes no progress.` }
      }
      const join = fanout && fans <= MAX_FANOUTS ? await fanout(res) : serialJoin(res, fanout ? 'the stage fanned out once already' : 'this stage does not fan out')
      say(`${label}: ${joinLine(join)}`)
      res = await once({ join })
      continue
    }
    const at = res.handoverAt || null
    if (n > MAX_HANDOVERS) {
      return { ...res, status: 'hard-stop', hardStopReason: `${label} handed over for a fresh context ${MAX_HANDOVERS} times in a row${at ? `, the last at ${at}` : ''}: it makes no progress. ${res.stopReason || ''}`.trim() }
    }
    say(`${label}: handed over for a fresh context${at ? ` at ${at}` : ''}; a fresh agent goes on (${n} of ${MAX_HANDOVERS})`)
    res = await once({ n, at, reason: res.stopReason || null, notes: res.handoverNotes || null })
    n++
  }
  return res
}

// The rule of a full context: hand over, never stop the run. 'stopped' belongs to the stop-request check,
// and the driver reads it as the person's stop, so a stage that stopped for its context ended the run.
export function handoverRule(label) {
  return `- FRESH CONTEXT. When your context is too full to finish the stage well (it was compacted again ` +
    `and again), hand over; do not stop. Finish and record the step you are in (\`step done\`), and write the ` +
    `stage record as it stands (status in-progress). Then return status 'handover', handoverAt naming the next ` +
    `step, stopReason saying why, and handoverNotes: what the next agent needs that the records do not hold ` +
    `(what is left of the step, the files, the traps you found). The driver starts a fresh agent of ${label} ` +
    `at once, in the same run, with your notes; the person is not asked. Never return 'stopped' for this: ` +
    `'stopped' is only for the stop-request check, and it ends the run.\n`
}

// The prompt of the fresh agent after a hand-over: it goes on from the saved place, it does not start again.
export function resumeAfterHandover(handover, label, sliceArg) {
  if (!handover) return ''
  return `\nRESUME AFTER A HAND-OVER (${handover.n} of ${MAX_HANDOVERS}). An earlier agent of ${label} ` +
    `handed over for a fresh context${handover.at ? ` at ${handover.at}` : ''}${handover.reason ? ` (${handover.reason})` : ''}. ` +
    `Go on from its place; do not start the stage again. ` +
    (sliceArg ? `Read the steps it recorded: ${wf(`${WF_CMD} step where "${projectRoot}" ${slug} ${sliceArg}`)}. ` : '') +
    `Read the stage record as it stands. Start at the first step that is not done; never redo a done step or ` +
    `undo its commit.${handover.notes ? ` Its notes: ${clip(String(handover.notes), 4000, 'the stage record and the recorded steps hold the rest')}` : ''}\n`
}

// The review writer has no tool that starts a sub-agent: it runs the second pass over its fix
// commits itself. A driver pass would need a second writer run to merge, fix and write the record again.
export const SECOND_PASS_INLINE = ` You have no tool that starts a sub-agent: run the one narrow second pass over ` +
  `your fix commits inline, as "One review round" of review/_stage.md says (the scout, then the refuter; ` +
  `second-pass: inline in ## Coverage).`

// The last verify round that a slice has: a second round, or the only round left of the cap
// (verify.mjs marks it lastRound). A delegate run accepts what still fails there.
export function lastVerifyRound(extra = {}) {
  return (extra.round || 1) >= 2 || extra.lastRound === true
}

export async function runStageOnce(stage, sliceArg, idx, extra = {}) {
  const sliceClause = sliceArg ? `, slice '${sliceArg}'` : ''
  // The round of the slice (verify.mjs sliceRound), out of the cap of its verify rounds.
  const sliceRound = extra.sliceRound || extra.round
  const roundClause = clauseIn('round', stage) && sliceRound > 1
    ? ` This is autonomous verify ROUND ${sliceRound} of ${extra.roundsOf || VERIFY_ROUND_CAP}: a prior round already ran a fix pass; ` +
      `resolve only what still fails.`
    : ''
  // A corrective probe round: a prior verify round returned structurally clean but deferred
  // these AC(s) with no capability-probe receipt. It is a demand for the receipt, not a fix pass.
  const probeClause =
    clauseIn('probe', stage) && Array.isArray(extra.probeAcs) && extra.probeAcs.length
      ? ` CORRECTIVE PROBE ROUND — a prior round deferred these AC(s) WITHOUT a capability-probe receipt: ` +
        `${extra.probeAcs.join(', ')}. For EACH, execute the capability probe NOW (if the prior round did not) ` +
        `and attach its receipt — the literal command you ran + a one-line output tail — to that deferral's ` +
        `\`probe\` field (and to interactive-verification-defer-reason). If a probe shows the wall no longer ` +
        `stands, produce the evidence INSTEAD of the deferral. A deferral still carrying no probe after this ` +
        `round will hard-stop the run.`
      : ''
  // The receipts cover code: a whole run never repeats on code that a green run covered.
  const runsClause = clauseIn('runs', stage) ? testRunsClause(CONTRACT) : ''
  // A verify at the tip after an earlier verify of the slice failed: it starts from that verify's evidence.
  const c = clauseIn('carry', stage) && extra.carry && extra.carry.sha ? extra.carry : null
  const carryClause = c ? carriedEvidenceClause(c, CONTRACT) : ''
  // Open prior deferrals: `defer check` first, then a fresh probe only where the check found a change.
  const deferCmd = `${WF_CMD} defer check "${projectRoot}" ${slug}${sliceArg ? ` --next ${sliceArg}` : ''}`
  const reChallenge = clauseIn('reChallenge', stage) ? reChallengeClause(idx.priorDeferrals, deferCmd) : ''
  // A plan that is out of date: the code changed under it.
  const refreshClause = clauseIn('refresh', stage) && extra.refresh
    ? ` PLAN REFRESH: 04-plan-${sliceArg}.md already exists, and it is out of date: ${extra.refresh.reason}.` +
      ` Run plan.md's review mode on the existing plan (review-and-fix, not a fresh plan): read the code at HEAD ` +
      `that the plan touches, then fix the plan so it matches the code as built and the current sibling plans. ` +
      `Rewrite per ${referenceRoot}/_additive-write.md with trigger scope-change. Do NOT edit the sibling plans ` +
      `or the master 04-plan.md.`
    : ''
  // A plan written ahead: the slice before it is still being built.
  const aheadClause = clauseIn('ahead', stage) && extra.ahead
    ? ` PLAN AHEAD: slice '${extra.ahead}' is being built in the checkout now, so its code is not all there yet. ` +
      `Plan slice '${sliceArg}' from the code at HEAD and from the plan record of '${extra.ahead}' ` +
      `(\`${REC('get', `04-plan-${extra.ahead}.md`)}\`): treat what that plan builds as built. Do not wait for it, and do ` +
      `not read files that are changing under you twice to chase a moving state. The driver checks this plan ` +
      `against the code before its implement starts.`
    : ''
  // A verify that runs behind: in a copy of the repo, on a side branch at the last commit of the
  // slice. It runs its fix loop there; the driver merges the branch at the next slice boundary. A
  // per-slice review follows it in the same copy, on the same branch.
  const behindClause = clauseIn('behind', stage) && extra.behind ? behindText(stage, sliceArg, extra.behind, idx) : ''
  // An implement while the work of slices before it runs behind: their fix commits reach this
  // agent as hand-overs in the talk, and it merges them at a safe step.
  const besideClause = clauseIn('beside', stage) && extra.beside ? besideText(sliceArg, extra.beside) : ''
  // An implement that takes the fix branch of an earlier verify that the merge stage could not merge.
  const carriedBranch = stage === 'implement' ? CARRIED_BRANCHES.get(sliceArg) : null
  const carriedClause = carriedBranch
    ? `\n\nCARRIED FIX BRANCH. The fix commits of the verify of slice '${carriedBranch.from}' are on the branch ` +
      `${carriedBranch.branch}, and the merge stage could not merge them${carriedBranch.conflicts.length ? ` (a conflict in ${carriedBranch.conflicts.join(', ')})` : ''}. ` +
      `Merge the branch at the end of the first step whose files it touches, or before your slice checks: ` +
      `\`${GIT} merge --no-ff -m "merge: <what the fixes do, in product words>" ${carriedBranch.branch}\`. Resolve a ` +
      `conflict so that the change of each side holds; never take one whole side, and never delete or weaken a test. ` +
      `When you cannot make both changes hold, run \`${GIT} merge --abort\` and return status 'hard-stop' with the files ` +
      `in hardStopReason. Leave the branch as it is.`
    : ''
  // An implement in a side checkout: another slice is built in the main checkout at the same time.
  const sideClause = clauseIn('side', stage) && extra.side
    ? `\n\nSIDE CHECKOUT. Slice '${extra.side.with}' is being built in ${projectRoot} at the same time, and the two ` +
      `plans share no file. Build slice '${sliceArg}' in its own copy of the repo:\n` +
      `(1) Run ${wf(`${WF_CMD} worktree add "${projectRoot}" ${slug} ${extra.side.name} <headStart>`)}, with the commit ` +
      `id that you return as headStart. It prints the path of the copy. In the copy, run \`git switch -c ${extra.side.branch}\`.\n` +
      `(2) Make every edit, static check, slice check and commit in the copy: start each such command there ` +
      `(\`cd "<the copy>" && …\`). Never edit a file of ${projectRoot} outside the copy.\n` +
      `(3) Run each \`wf.mjs step\` command from inside the copy too (\`cd "<the copy>" && ${WF_CMD} step …\`), with ` +
      `the project root ${projectRoot} as its argument: \`--sha HEAD\` is then the HEAD of the copy.\n` +
      `(4) Do not run \`wf.mjs receipt\`: it runs in the main checkout. Verify runs the suites after the merge.\n` +
      `(5) Install or build inside the copy; never link node_modules or a build folder into it with a junction or a symlink.\n` +
      `(6) Do not merge, and do not remove the copy: the driver merges ${extra.side.branch} and removes the copy. ` +
      `Return the HEAD of the copy as headEnd.`
    : ''
  const dimensionHint =
    stage === 'review' && idx.reviewDimension
      ? ` Default review rubric: '${idx.reviewDimension}' — the forwarded RCA recommended a build flavor whose ` +
        `default dimension is '${idx.reviewDimension}' (the review reference does not auto-apply it for ` +
        `workflow-type: rca, so honor it here); widen to additional dimensions only if the diff warrants.`
      : ''
  const scopeHint =
    clauseIn('scope', stage)
      ? ` Review scope is '${idx.reviewScope}' (per 00-index.md): ${idx.reviewScope === 'slug-wide'
          ? 'write the single 07-review.md over the whole branch diff (git diff ' + idx.branch.base + '...HEAD)'
          : 'write 07-review-' + sliceArg + '.md over git diff ' + sliceRange(sliceArg, idx, extra.behind ? extra.behind.branch : 'HEAD') + ' for this slice'}.${dimensionHint}` +
        SECOND_PASS_INLINE
      : ''
  // The review fan-out ran the scouts and the refuters: the writer merges their findings into the ledger.
  const scan = clauseIn('scan', stage) && extra.scan ? extra.scan : null
  const scanClause = scan
    ? `\n\nREVIEW SCAN GIVEN. A parallel scan per rubric has ALREADY run (${scan.dimensions.join(', ')}), and a ` +
      `refuter checked every finding. Skip Steps 2, 3 and 3b of review/_stage.md. At Step 4, write ` +
      `${DRAFT_DIR}/found.json as { "dimensions": ${JSON.stringify(scan.dimensions)}, ` +
      `"affectedFiles": ${JSON.stringify(scan.affectedFiles || [])}, "cleared": ${JSON.stringify(scan.cleared || [])}, ` +
      `"findings": <the list below, unchanged> } and run ${wf(`${WF_CMD} findings add "${projectRoot}" ${slug} ${DRAFT_DIR}/found.json --source review --run ${RUN_ID}${sliceArg ? ` --slice ${sliceArg}` : ''}`)}. A finding with \`refuted\` stays refuted; re-check a ` +
      `survivor you doubt, but do not drop it. Write ## Coverage of the review file from this coverage of the ` +
      `scouts: ${JSON.stringify(scan.coverage || [])}; dropped with no scenario: ${Number(scan.noScenario) || 0}; ` +
      `not confirmed: the ids that findings add prints as not confirmed.` +
      ` Findings: ${JSON.stringify(scan.findings)}` +
      promptFedLine(scan.files, `${DRAFT_DIR}/${sliceArg ? `07-review-${sliceArg}.md` : '07-review.md'} (the draft: run ${wf(`${REC('put')}`)} after you write it)`)
    : clauseIn('scan', stage) && extra.ledgerOnly
    ? `\n\nFINDINGS FROM THE WALK. The walk put the defects of a fidelity row or a try-out in the findings ` +
      `ledger. Skip Steps 1 to 4 of review/_stage.md: scan nothing but the second pass over your own fix commits. Start at Step 4b with the open findings that ` +
      `${wf(`${WF_CMD} findings list "${projectRoot}" ${slug} --open`)} prints, and fix them at Step 4c. ` +
      `A finding keyed decision:<key> is a carried decision that the review did not find honored: after its fix, ` +
      `judge its row of ## Decision Fidelity in 07-review.md again, with file:line evidence, against its row of ` +
      `## Outcome Checks in 03-slice.md when the roster has one. Write honored only when the code does what the ` +
      `decision says, in full. A finding keyed ci-<check> is a CI check that failed on the PR of the packet: read ` +
      `its log with gh run view --log-failed, and make it pass.` +
      ((extra.fidelityMissing || []).length
        ? ` MISSING FIDELITY ROWS. ## Decision Fidelity in 07-review.md has no row for these carried decisions: ` +
          `${extra.fidelityMissing.join(', ')}. Judge each one by "Decision Fidelity table" of ` +
          `${referenceRoot}/review/intent-fidelity.md (its text is in carried-decisions of the work packet file that ` +
          `origin-packet of 00-index.md names): one verdict with file:line evidence, and its row in the table, in the ` +
          `order of the work packet file. A narrowed or dropped key is a finding decision:<key>: put it in the ledger ` +
          `with findings add and fix it at Step 4c like the others. With no open finding this is still your work: ` +
          `write the rows and the review record with them.`
        : '')
    : ''
  const label = `${stage}${sliceArg ? ':' + sliceArg : ''}`
  const briefCmd = `${WF_CMD} brief "${projectRoot}" ${slug} ${stage}${sliceArg ? ` ${sliceArg}` : ''}`
  return await spawnAgent(
    `Execute the SDLC '${stage}' stage for slug '${slug}'${sliceClause}, FULLY AUTONOMOUSLY (no human in the loop).` +
    // The stop-request check is the first thing the agent does, so it comes first in the prompt.
    `${extra.stopCheck === true ? stopCheck() : ''}\n\n` +
    `${clauseIn('boundary', stage) ? EOB : ''}${workRulesFor(stage)}\n\n` +
    `1. Run ${wf(`${WF_CMD} progress set "${projectRoot}" ${slug} --run ${RUN_ID} --driver yolo --stage ${stage}${sliceArg ? ` --slice ${sliceArg}` : ''} --status running --walk ${WALK}`)}. It records where the run stands.\n` +
    `2. Run ${wf(`${briefCmd}`)} and read its output in full. It is your brief, built by code from the records: the ` +
    `## Card of the stage (its rules), the slice and its acceptance criteria, the plan sections of the stage, ` +
    `the test suites with the time box, and the live decisions in scope. A live decision in the brief is an ` +
    `answer: do not ask it again.\n` +
    `3. Read ${referenceRoot}/${stage}.md IN FULL and follow it VERBATIM to do the stage's real work and write ` +
    `its record(s): write each as a draft under ${DRAFT_DIR}/ and run ${wf(`${REC('put')} <name>`)}, per ` +
    `${referenceRoot}/_records.md.` +
    questionContract(stage, CONTRACT) + (DELEGATE ? delegateClause(stage) : '') + answeredClause(extra.answered, stage, sliceArg) +
    (clauseIn('settledItems', stage) ? settledItemsClause(sliceArg) : '') +
    (clauseIn('delegateAccept', stage) && DELEGATE && lastVerifyRound(extra) ? delegateAcceptClause(sliceArg, undefined, idx.reviewScope) : '') +
    `${roundClause}${probeClause}${reChallenge}${scopeHint}${refreshClause}${aheadClause}${scanClause}${behindClause}${runsClause}${carryClause}` + steer('writer', sliceArg) + handoffClause(stage, sliceArg) + talkClause(stage, sliceArg) +
    requiresClause(`${referenceRoot}/${stage}.md`) + `\n\n` +
    `Operating rules:\n` +
    `- GROUNDED PROGRESS (${referenceRoot}/_grounded-progress.md): before reporting progress or terminal state, ` +
    `audit each claim against a tool result from THIS run. Report only work you can point to evidence for; if ` +
    `something is not yet verified, say so; a failing check is reported as failing with its output; every count ` +
    `you return derives from an artifact or tool result you opened this run, never from memory of your own edits.\n` +
    `- EARLY-STOP GUARD (${referenceRoot}/_autonomy-guards.md): before ending, check your last paragraph — if it ` +
    `is a plan, a question, or a promise about work you have not done, do that work now; end only when the stage ` +
    `contract is complete, or you return questions or a hard-stop.\n` +
    preambleClause() +
    `- Your mandate is ONLY the '${stage}' stage${extra.selfVerify ? ' and its verify (SELF VERIFY below)' : ''} for ${sliceArg ? `slice '${sliceArg}'` : `slug '${slug}'`}. Do ` +
    `NOT run other stages, do NOT claim completion of other slices or of the whole workflow, and do NOT recommend ` +
    `routes beyond what this stage's reference itself returns.\n` +
    `- Project root ${projectRoot} is ABSOLUTE. Resolve every artifact path under it and run git as ` +
    `\`${GIT} …\`. Do not rely on your working directory — it is not this repo.\n` +
    `- Write SCHEMA-COMPLETE frontmatter: a strict validator enforces the full sdlc/v1 frontmatter and rejects an ` +
    `incomplete write. Match the reference's artifact contract field-for-field.\n` +
    `- Record EVERY autonomous decision into the artifact (## Assumptions / ## Fix Status / ## Verify-Owned ` +
    `Fixes, per the reference) so this run is exactly as auditable as a human-gated one. Nothing dies silently ` +
    `inside an artifact.\n` +
    `- When you stop, still finish the artifact in its honest terminal state, then return status 'hard-stop' ` +
    `with hardStopReason, or status 'questions' with the questions. When the stop is a fault of wf itself (a wf ` +
    `command that fails against its own docs, a missing option), not of the project, also return wfBug { title, body }: ` +
    `the run end files it as a report of wf.\n` +
    handoverRule(label) + resumeAfterHandover(extra.handover, label, sliceArg) +
    (clauseIn('fanout', stage) ? (extra.fanoutJoin ? joinClause(extra.fanoutJoin, stage, sliceArg) : fanoutClause(stage)) : '') +
    (clauseIn('steps', stage) ? implementStepsClause(sliceArg || slug, extra.retry === true) : '') +
    sideClause + besideClause + carriedClause +
    (clauseIn('selfVerify', stage) && extra.selfVerify && sliceArg ? selfVerifyClause(sliceArg, idx, deferCmd) : '') +
    (clauseIn('sliceStatus', stage) && sliceArg ? sliceStatusClause(sliceArg) : '') +
    CONTROL_FILE_RULE + deadDriverClause(idx.priorRun) + DECISION_CONTRACT + `\n\n` +
    `Return the terminal state: stage, slice, status ('complete' when the gate is clean, 'hard-stop' when you ` +
    `stopped, 'questions' when an intent-bearing decision waits for the person, 'handover' with handoverAt when you ` +
    `handed over for a fresh context` +
    `${clauseIn('fanout', stage) && !extra.fanoutJoin ? ", 'fanout' with fanoutHead and causes when FAN-OUT OF FIXES applies" : ''}` +
    `${extra.stopCheck === true ? ", 'stopped' when the stop-request check stopped you" : ''}), the primary ` +
    `artifactPath, and terminal fields: ${terminalFieldsOf(stage)}${extra.selfVerify ? ` (and for the verify of SELF VERIFY: ${terminalFieldsOf('verify')})` : ''} — plus the questions, the class-stamped decisions you recorded, any ` +
    `residual (could-not-fix) notes, your recovered-error list, routeBack when the answered ` +
    `question asks for one or your plan does not hold, and steeringHonored (plus steeringConflict when a steering entry stopped you) when a ` +
    `steer entry exists.` +
    // A review that writes the missing rows of ## Decision Fidelity journals in the phase Fidelity: the
    // campaign walk reads it to know that a run was spent on those rows (campaign.mjs fidelityRunSpent).
    heartbeatClause(label, (extra.fidelityMissing || []).length ? 'Fidelity' : 'Drive', stage, sliceArg),
    { schema: STAGE_RESULT, label, phase: 'Drive', ...stageModel(stage) }
  )
}

export async function writeBackSliceStatus(sliceArg, idx, stagesRun) {
  return await spawnAgent(
    `SLICE-COMPLETE BOOKKEEPING for slug '${slug}', slice '${sliceArg}'. The autonomous driver just drove this ` +
    `slice through ${stagesRun.join(' → ')} and every gate cleared. Mirror the recorded outcome into the control ` +
    `files so the index tells the truth without anyone re-deriving it from artifacts.\n\n` +
    `${EOB}\n\n` +
    `ONE-WRITER RULE: /wf verify is the one writer of a roster \`status: complete\` or \`deferred\`. You only ` +
    `MIRROR it. Read the frontmatter of this slice's verify record with ${wf(`${REC('get')} <name>`)} ` +
    `(06-verify-${sliceArg}.md, or 06-verify.md for an un-suffixed change-mode workflow). Take <status>: ` +
    `\`complete\` when it records \`result: pass\`, or a partial whose failing items are all in \`accepted-items\` ` +
    `with \`accepted-by\` set; \`deferred\` when it records \`result: partial\` and its only ` +
    `residue, apart from accepted items, is open runtime-evidence deferrals. Any other result: write nothing and say so in note.\n` +
    `1. When verify did not already set this slice's roster status to <status>, set it with ` +
    `${wf(`${REC('set')} 03-slice "slices[${sliceArg}].status=<status>"`)}. The roster is the one stored copy of the ` +
    `slice statuses: that write brings the index, the slice record and the slice counts in step, so write none ` +
    `of them. When the workflow has no roster, write nothing and say so. Never change an entry that close set to \`skipped\`.\n` +
    `2. Change NOTHING else. Do not touch stage artifacts, do not advance \`current-stage\` past this slice, do ` +
    `not edit another slice's entry, and never mark the WORKFLOW complete — the driver stops before ship and ` +
    `the workflow is not done.\n` +
    `3. After the roster holds the status, run ${wf(`${WF_CMD} decide tidy "${projectRoot}" ${slug} --apply`)}: it ends ` +
    `the steers and the notes of slices that are done, so the later slices do not read them.\n` +
    `4. Run \`${GIT} worktree list\`. When a scratch worktree of this slice is left, name it in your note: a ` +
    `stage must remove what it made.` +
    CONTROL_FILE_RULE + deadDriverClause(idx.priorRun) + `\n\n` +
    `Return { ok, wrote: [<the records you actually changed>], note }.` +
    heartbeatClause(`writeback:${sliceArg}`, 'Drive', 'writeback', sliceArg),
    {
      schema: {
        type: 'object',
        required: ['ok'],
        properties: {
          ok: { type: 'boolean' },
          wrote: { type: 'array', items: { type: 'string' } },
          note: { type: 'string' },
        },
      },
      label: `writeback:${sliceArg}`, phase: 'Drive', ...HAIKU, // mechanical index edit; pinned per _subagents.md
    }
  )
}

// One implement agent for the whole slice. A re-run resumes after the last committed step.
export async function implementSlice(sliceArg, idx, entry, answered, selfVerify = false, more = {}) {
  return await runStage('implement', sliceArg, idx, { stopCheck: true, answered, selfVerify, ...more })
}

export async function planFreshness(sliceArg, since = null) {
  const r = await spawnAgent(
    `PLAN FRESHNESS CHECK for slice '${sliceArg}' of slug '${slug}'. READ-ONLY — write, edit and commit nothing. ` +
    `The project root ${projectRoot} is ABSOLUTE; run git as \`${GIT} …\`.\n\n${EOB}\n\n` +
    (since ? `0. Run ${wf(`${WF_CMD} slice-files "${projectRoot}" ${slug} ${sliceArg} ${since} --json`)}. Slice '${since}' was built after ` +
      `this plan was written. When the output has "known": true and an empty "shared" list, the two slices change no ` +
      `common file: return stale: [] at once, and skip the steps below.\n` : '') +
    `1. Read the plan IN FULL with \`${REC('get', `04-plan-${sliceArg}.md --full`)}\`. Its frontmatter carries ` +
    `\`files:\` and \`edges:\`.\n` +
    `2. Find the commits since the plan was last written: \`${GIT} log --oneline <the last commit ` +
    `that changed ${WF_DIR}/slice-${sliceArg}.yaml>..HEAD\`, or the last 20 commits ` +
    `when that file is not committed.\n` +
    `3. Read the files and interfaces that the plan names, as they are at HEAD.\n` +
    `4. The plan is stale only when the code at HEAD contradicts it, so an implement would follow wrong steps: ` +
    `a file it edits moved or changed shape, an interface it calls changed, or work it plans already exists. ` +
    `New code that the plan does not touch does not make it stale. Return stale: [{ slice: '${sliceArg}', ` +
    `reason }] when it is stale, and stale: [] when it still fits.` + steer('context') +
    heartbeatClause(`plan-check:${sliceArg}`, 'Drive', 'plan-check', sliceArg),
    { schema: PLAN_CHECK_RESULT, label: `plan-check:${sliceArg}`, phase: 'Drive', ...SONNET }
  )
  const s = ((r && r.stale) || []).find(x => x && x.slice === sliceArg)
  return s ? { fresh: false, reason: s.reason || 'the code changed under the plan' } : { fresh: true }
}

// fidelityLook() — the fidelity look of a slice whose implement just ended: a fresh reader at the
// review tier reads the evidence of the slice (lib/fidelity.mjs, `progress evidence`) against its
// plan, steers, rules and goals, while its verify can still act on what it finds. Drift goes to
// the slice in the talk, as the driver; the verdict goes to the commentary. It changes no file.
export async function fidelityLook(sliceArg) {
  const watch = `node "${SKILL_DIR}/scripts/yolo-watch.mjs"`
  return await spawnAgent(
    `FIDELITY LOOK for slice '${sliceArg}' of slug '${slug}', after its implement. READ-ONLY on the code: edit no file, ` +
    `make no commit. The project root ${projectRoot} is ABSOLUTE; run git as \`${GIT} …\`.\n\n` +
    `1. Read the evidence of the slice whole: ${wf(`${WF_CMD} progress evidence "${projectRoot}" ${slug} ${sliceArg}`)}. ` +
    `It judges nothing. Read the earlier fidelity verdicts of the slice in ${WF_DIR}/commentary.md (lines of event fidelity), ` +
    `so you do not raise a settled item again.\n` +
    `2. Answer from the evidence, the diff and the commits it names (\`${GIT} diff\`, \`${GIT} show\`), never from the stage's own report: ` +
    `Steps: is each step that the record calls done done in the code; a step recorded with no change whose plan asks for a test, ` +
    `a read, a doc or code first; work in a commit that no step names. Scope: does each scope item and criterion have code or a ` +
    `test behind it (a planned file nobody changed is a lead, not a verdict). Steers and rules: apply each rule's check: to the diff. ` +
    `Tests: a test weakened, deleted or ignored to pass. Evidence: a run that a check asks for and that did not finish. ` +
    `Goals: the long-term goals that the steers and rules name.\n` +
    `3. On drift, tell the slice once, so its verify fixes it or replies with its reason: ` +
    `${wf(`${WF_CMD} talk post "${projectRoot}" ${slug} --as driver --to ${sliceArg} --key fidelity-${sliceArg} --text "<the items, one line each: what, the evidence, what to do>"`)}.\n` +
    `4. Append your verdict to the commentary: \`${watch} note "${projectRoot}" ${slug} --event fidelity\` with the verdict on stdin ` +
    `(on track in one line, or drift with each item on one line).\n\n` +
    `Return { onTrack, items: [{ item, evidence, action, unsure }], posted: <the talk id or null> }: at most 8 items, the most serious first.` +
    heartbeatClause(`fidelity:${sliceArg}`, 'Drive', 'fidelity', sliceArg),
    { schema: FIDELITY_RESULT, label: `fidelity:${sliceArg}`, phase: 'Drive', ...SONNET }
  )
}

// rosterNow() — the roster as it is now, between two slices. A person or a campaign can
// change the order (campaign slice-order), retire a slice, or add one while a slice runs, and
// orient read the roster only once, at the start. This script reads no file itself, so a
// small agent runs the status command, and rewalk() takes the order from its answer. The same
// agent reads the open issues of the talk, for the placement of issues (issueBoundary), and runs the
// stop-request check, so a stop request holds between two slices whatever the next agent does.
export async function rosterNow(afterSlice) {
  const fresh = await spawnAgent(
    `ROSTER RE-READ for slug '${slug}', after slice '${afterSlice}'. READ-ONLY — write, edit and commit nothing.\n\n` +
    `1. Run ${wf(`${WF_CMD} status "${projectRoot}" ${slug} --full --json`)} once. Return its slices[] in the order of the ` +
    `output, each as { slice, roster, dependsOn, fresh, uxImpact, complexity, estimatedSteps, carriedAt, planAt, changedBy } with the values ` +
    `copied as they are. Do not reorder, add or leave out an entry. Return its sliceTotal as total, copied as it is, not counted by you. When the command fails, return { slices: [] }.\n` +
    `2. Run ${wf(`${WF_CMD} talk read "${projectRoot}" ${slug} --as driver --issues --open --json`)} once. Return its ` +
    `issues[] as issues, each as { id, by, text, refs, placed, refused, answered, issueKind, blockingStage } copied as they are (answered, issueKind and blockingStage only when the output has them; [] when it fails).\n` +
    `3. Run \`node "${WATCH}" stop-check "${projectRoot}" ${slug}\` once. It prints one JSON line: return its "stop" ` +
    `as stop, and its "reason" as stopReason when stop is true. When the command fails, return stop: false.\n` +
    `Read no other file.` +
    heartbeatClause(`roster:${afterSlice}`, 'Drive', 'roster', afterSlice),
    { schema: ROSTER_NOW, label: `roster:${afterSlice}`, phase: 'Drive', ...HAIKU }, // copies command output; Haiku approved 2026-12-09
  )
  if (fresh && fresh.stop === true) seeStop(fresh.stopReason)
  return fresh
}

// `fresh` names the deferrals that a verify of this run recorded with no probe receipt; without
// it, the probe re-challenges the open deferrals of earlier runs.
export async function driveWallProbe(sliceArg, idx, fresh = null) {
  const open = Array.isArray(fresh) && fresh.length
    ? fresh.map(d => ({ slice: sliceArg, ac: d.ac, reason: d.reason }))
    : (idx.priorDeferrals || []).filter(d => d && d.slice === sliceArg)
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

// The words of the work behind, for its agent: a verify makes the copy and the branch, a per-slice
// review takes them over. When a fix touches a file that the slice being built also changes, the two
// agents settle it in the talk; neither waits for the end of the other.
export function behindText(stage, sliceArg, b, idx) {
  const me = `${stage}:${sliceArg}`
  const to = b.next || 'driver'
  const review = stage === 'review'
  return `\n\n${review ? 'REVIEW' : 'VERIFY'} BEHIND. The next slice is being built in ${projectRoot} now, so the code there is not the code ` +
    `of this slice. ${review ? 'Review' : 'Verify'} slice '${sliceArg}' at commit ${b.sha}, in its own copy of the repo:\n` +
    (review
      ? `(1) Its verify made the copy on the branch ${b.branch}. Run ${wf(`${WF_CMD} worktree add "${projectRoot}" ${slug} ${b.name} ${b.sha}`)}: it prints ` +
        `the path of that copy. Check that \`git -C "<the copy>" branch --show-current\` prints ${b.branch}; when it does not, change nothing and return status 'hard-stop' with what it prints.\n` +
        `(2) Read the code of the slice in the copy, and the diff \`git diff ${sliceRange(sliceArg, idx, b.branch)}\`. Build and run every check in the copy ` +
        `(\`cd "<the copy>" && …\`), never in ${projectRoot}. Each wf.mjs command and each record keeps the project root ${projectRoot}.\n` +
        `(3) Make each fix and each commit in the copy, on ${b.branch}. Never edit or commit in ${projectRoot}.\n`
      : `(1) Run ${wf(`${WF_CMD} worktree add "${projectRoot}" ${slug} ${b.name} ${b.sha}`)}. It prints the ` +
        `path of the copy. In the copy, run \`git switch -c ${b.branch}\`. When git says that the branch exists, it holds the fix commits of an earlier run: stop, change nothing, and return status 'hard-stop' with that as the reason.\n` +
        `(2) Read the code, build, and run every check in the copy: start each such command there ` +
        `(\`cd "<the copy>" && …\`, or \`git -C "<the copy>" …\`), never in ${projectRoot}. Each wf.mjs command and ` +
        `each record keeps the project root ${projectRoot}. Install or build inside the copy; never link ` +
        `node_modules or a build folder into it with a junction or a symlink.\n` +
        `(3) Run the fix loop as verify.md says (Step 8), in the copy: make each fix and each commit there, on ` +
        `${b.branch}. Never edit or commit in ${projectRoot}.\n`) +
    `(3a) Hand each fix commit over at once${b.next ? `, to slice '${b.next}', which is being built now` : ''}: ` +
    `${wf(`${WF_CMD} talk post "${projectRoot}" ${slug} --as ${me} --to ${to} --kind handover --refs <the commit>,<each file> --key fix-<the commit> --text "<what the fix changes, and whether it changes behaviour or only tests>"`)}. That agent merges ${b.branch} at its next safe step, so a ` +
    `fix is never lost and never waits for the end. What is still on the branch at the end, the driver merges. When a ` +
    `fix touches a file that the slice being built changes too, say so in the text, and settle the file with that agent in the talk; neither of you waits for the end of the other.\n` +
    `(3b) When that agent asks whether more fixes are coming, or tells you that it changes a file, reply with what is left and how long you expect ` +
    `it to take.\n` +
    `(3c) When your verdict is written, post it: \`--kind done --to ${to} --text "the ${stage} of ` +
    `${sliceArg}: <pass or fail>, <n> fix commits, the last one <commit>"\`.\n` +
    `(4) Do not remove the copy and do not merge. Return the HEAD of the copy as headEnd ` +
    `(\`git -C "<the copy>" rev-parse HEAD\`); it is ${b.sha} when you made no commit.`
}
export function besideText(sliceArg, beside) {
  const list = (Array.isArray(beside) ? beside : [beside]).filter(b => b && b.slice && b.branch)
  if (!list.length) return ''
  const one = list.length === 1 ? list[0] : null
  const who = (b) => `verify:${b.slice}${b.review ? ` or review:${b.slice}` : ''}`
  const branch = one ? one.branch : '<the branch of that slice>'
  const ask = one ? `verify:${one.slice}` : 'verify:<that slice>'
  return `\n\nVERIFY BESIDE YOU. ${list.map(b => `The verify of slice '${b.slice}'${b.review ? ', then its review,' : ''} runs now, in its own copy of the repo, on ` +
      `the branch ${b.branch}.`).join(' ')} It may fix code that you build on.\n` +
    `(1) A message of kind handover from ${list.map(who).join(' or ')} names a fix commit. Merge the branch${one ? '' : ' of that slice'} at the ` +
    `end of the step that you are in: \`${GIT} merge --no-ff -m "merge: <what the fix does, in product words>" ` +
    `${branch}\`. The message names no slug, slice or branch. Reply in the thread with the merge ` +
    `commit, and close the thread.\n` +
    `(2) On a conflict, resolve it: read both sides, and write the file so that the change of each side holds. ` +
    `Never take one whole side to make it merge, and never delete or weaken a test to make it merge. A ` +
    `generated file (a snapshot, stored results, a lock file) is not merged by hand: take your side, and make ` +
    `it again in the step that generates it. Run the static check of your step after the merge. When you ` +
    `cannot make both changes hold, run \`${GIT} merge --abort\`, say so in the thread, and go on: the driver's ` +
    `merge stage takes it at the end of your slice.\n` +
    `(3) Before a step that the plan marks (after-merge), and before any step that generates stored results or ` +
    `takes a measurement, ask whether more fixes are coming: ${wf(`${WF_CMD} talk post "${projectRoot}" ${slug} --as implement:${sliceArg} --to ${ask} --wants-reply --fallback "go on with the step" --text "I am about to <the step>. Are more fixes coming, and how long?"`)}, then wait with \`talk wait\`. When the ` +
    `reply says that a fix comes soon, do other steps first when the plan allows it, else wait for the hand-over. ` +
    `Before you change a file that a fix of it touched, tell it in the talk (\`--to ${ask} --text "I change <file>: <what>"\`): the two of you settle a shared file there, and neither waits for the end of the other.\n` +
    `(4) Before your slice checks, merge the branch once more, so the checks run on both changes.\n` +
    `(5) Do not delete the branch or its copy: the driver does. When the verify has not posted its verdict ` +
    `at your end, post \`--kind done --to ${ask}\` with your last commit: the driver merges ` +
    `the fixes that come after it.`
}
