export const meta = {
  name: 'wf-yolo',
  description: 'Autonomous SDLC lifecycle driver. Drives an already-intaked slug through plan→implement→verify→review. Each stage agent gets a brief built by code (the stage card, the slice, the plan section, the decisions in scope), settles implementation detail itself, and returns an intent-bearing decision as a question: the run stops, the main session asks and records the answer, and the next run carries it. Stops before ship, unless the person said yes at the start that a clean run ships on its own (merge and release). Runs on Claude Code (Workflow), pi (SubagentWorkflow) and Codex (wf.mjs drive).',
  phases: [
    { title: 'Orient', detail: 'read 00-index + roster; resolve scope, file convention, branch posture (create/switch dedicated), resume point' },
    { title: 'Drive', detail: 'sequential plan→implement→verify[→review] per slice; questions stop the run' },
    { title: 'Review', detail: 'default: parallel per-dimension scouts + a refuter for every finding, merged into the findings ledger (reviewFanout: false opts out)' },
    { title: 'Ship', detail: 'only with a ship-unattended yes of the person for this run: one agent ships a clean run; a hard stop routes to /wf ship' },
  ],
}
// Built from skills/wf/workflows/yolo/ by `npm run generate` (scripts/build-drivers.mjs): edit the modules, not this file.
// --- module: lib/env-rules.mjs ---
// The rules of the environment that every agent meets, and the skill-dir line that carries them.
// lib/skill-dir.mjs gives the line its own folder; the yolo driver gives it the folder of its
// reference root. The build of the driver (scripts/build-drivers.mjs) inlines this module, so it
// stays pure: no import, and nothing but declarations.

/**
 * The rules of the environment that every agent meets: the blocks of the hooks, the waits, the
 * tools of the main session. An agent that no brief built gets them from the SubagentStart hook.
 * skills/wf/workflows/optimize.js copies the text; lint:drift compares the copy.
 */
const ENV_RULES = 'ENV: search with `fd` and `rg`, never `find` or `grep` (a hook blocks them). Never `sleep`: wait with `wf_wait`, or run a long command as a job (`talk job`). Make each wf call with the wf tools; the shell form is the fallback. `update_plan` and `TodoWrite` belong to the main session. Start no more sub-agents at a time than your brief allows (6 when it names no number).';

/** The line that binds `<skill-dir>` to the folder `d` (forward slashes) for an agent that did not load the skill, then the rules of the environment. */
function skillDirLineOf(d) {
  return `skill-dir: ${d}\n` +
    `Each \`<skill-dir>\` in a file you read is this folder, and each \`wf.mjs\` command runs as \`node "${d}/scripts/wf.mjs" …\`. ` +
    'Never search the disk for wf.mjs, a script or the plugin folder.' + `\n${ENV_RULES}`;
}
// --- module: lib/enums.mjs ---
// The values that the records, the commands and the drivers share. Each module imports them
// from here. The schema (schemas/frontmatter.schema.json) holds the same enums, and
// `npm run lint:drift` checks that they are equal. The build of the yolo driver
// (scripts/build-drivers.mjs) inlines this module.
//
// No import here, and nothing but declarations: records.mjs and derive.mjs read these on every
// write, and the driver build refuses an impure module.

/** The statuses of a slice in the roster (03-slice.md). */
const ROSTER_STATUSES = Object.freeze(['defined', 'in-progress', 'complete', 'deferred', 'skipped', 'dropped']);

/** A slice whose roster status is one of these is done: no stage of it is left to run. */
const SLICE_DONE = Object.freeze(new Set(['complete', 'deferred', 'skipped', 'dropped']));

/**
 * A slice whose roster status is one of these is closed: nobody reads a note or a message to it,
 * and stage-done never changes its status. A deferred slice is done but not closed: it still waits
 * on the evidence of its deferral, and a verify of it runs again.
 */
const SLICE_CLOSED = Object.freeze(new Set(['complete', 'skipped', 'dropped']));

/** The values of `progress.<stage>` in the index. */
const PROGRESS_VALUES = Object.freeze(['not-started', 'in-progress', 'complete', 'skipped']);

/** The `status` of the index of a workflow. `ship finish` writes `shipped`. */
const WORKFLOW_STATUSES = Object.freeze(['active', 'complete', 'closed', 'shipped']);

/** The size of a slice, from its estimated steps (lib/derive.mjs complexityOf). */
const COMPLEXITY = Object.freeze(['xs', 's', 'm', 'l', 'xl']);

/** The `ux-impact` of a change or a slice. */
const UX_IMPACT = Object.freeze(['none', 'visual', 'flow', 'new-surface']);

/** The ux-impact values that need a design stage. */
const DESIGN_UX_IMPACT = Object.freeze(new Set(['visual', 'flow', 'new-surface']));

/** The change modes (a fix, a hotfix or a refactor): one slice, and stage files with no slice suffix. */
const CHANGE_MODES = Object.freeze(['fix', 'hotfix', 'refactor']);

/** The verdicts of a review that let a workflow ship. */
const REVIEW_CLEAN_VERDICTS = Object.freeze(['ship', 'ship-with-caveats']);

/** A slice whose implement failed this many times since the last retry is a split question. */
const SPLIT_AFTER_STOPS = 2;

// The numbers that the prose of skills/wf/reference states too. The prose writes each one after a
// marker, `<!-- n:NAME -->6`, and `npm run lint:drift` checks that the two agree.

/** The agents that a run of a driver starts at once, the wave size of every host (args.agentSlots overrides it). */
const AGENT_SLOTS = 6;

/** The fix agents that run at once, under AGENT_SLOTS. */
const FIX_SLOTS = 3;

/** The longest command that `step check --run` runs itself, in minutes; a longer check is a job. */
const CHECK_RUN_MINUTES = 8;
// --- module: lib/verify-gate.mjs ---
// The rules of a clean verify and of its deferrals, in one place: `record stage-done verify`
// (lib/stage-gates.mjs) runs them for a hand-run verify, and the yolo driver runs the same
// functions for a driven one: the build of the driver (scripts/build-drivers.mjs) inlines this
// module. So it stays pure: no import, and nothing but declarations.

/** A deferral entry is open while its cleared-by names nothing (absent, null or blank). */
const isOpenDeferral = (d) => Boolean(d && typeof d === 'object' && String(d['cleared-by'] ?? '').trim() === '');

/** True when a classification says runtime evidence (runtime-evidence, environment-negotiable, external), or says nothing. */
function isRuntimeEvidenceClass(cls) {
  const s = String(cls || '').trim().toLowerCase()
  if (!s) return true
  return s === 'runtime-evidence' || s === 'environment-negotiable' || s === 'external'
}

/** The canonical identity of an acceptance criterion: the leading AC token (AC2, AC-7a, AC 3.1) without case or separators, else the trimmed label. A labeled and a bare copy of one AC count once. */
function acKey(ac) {
  const s = String(ac ?? '').trim()
  const m = s.match(/^AC[-\s]?[\w.]+/i)
  return (m ? m[0] : s).replace(/[-\s]/g, '').toUpperCase()
}

/**
 * The identity of an accepted or failing item: the AC token of acKey when the item starts with one;
 * else the text before its first ':' without case, punctuation or spaces. "strength-gap" and
 * "Strength gap: 3 of 5 pass" are one item.
 */
function itemKey(item) {
  const s = String(item ?? '').trim()
  if (/^AC[-\s]?[\w.]+/i.test(s)) return acKey(s)
  const head = s.includes(':') ? s.slice(0, s.indexOf(':')) : s
  return head.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
}

const AC_TOKEN = /\bAC[-\s]?\d\w*(?:\.\d+)?/gi

/**
 * The failing items that no accepted item names. An accepted item names each criterion whose token
 * (AC-4) stands in its text, or the item with its own itemKey. An accepted item with no token is a
 * description in free words: each one stands in for one failing item, so an accept in words is not
 * read as an accept that forgot something.
 */
function notAccepted(failing, accepted) {
  const items = (accepted || []).map((i) => String(i ?? '').trim()).filter(Boolean)
  const named = new Set(items.flatMap((i) => [itemKey(i), ...(i.match(AC_TOKEN) || []).map(acKey)]))
  const keys = new Set((failing || []).map(itemKey))
  const left = (failing || []).filter((i) => !named.has(itemKey(i)))
  const free = items.filter((i) => !(i.match(AC_TOKEN) || []).length && !keys.has(itemKey(i))).length
  return left.length > free ? left : []
}

/** The stage results of a driver outcome: each chain of a slug run, or the one chain of a slice run, and the slug-wide review once. */
function stageResults(o) {
  if (!o) return []
  const chains = Array.isArray(o.results) ? o.results : (o.ran ? [{ ran: o.ran }] : [])
  const out = chains.flatMap(c => (c && c.ran) || [])
  if (o.slugWide && !out.includes(o.slugWide)) out.push(o.slugWide)
  return out
}

/** acKey → { classification, source } of the run: a classification that a stage decision recorded outranks the one of the index ledger. */
function classificationIndex(o, priorDeferrals) {
  const map = new Map()   // acKey → { classification, source }
  // Lower precedence: the index ledger read at orientation.
  for (const d of (priorDeferrals || [])) {
    if (!d || !d.ac) continue
    const cls = d.classification || d.wallOwnership
    if (cls) map.set(acKey(d.ac), { classification: String(cls), source: 'index-ledger' })
  }
  // Higher precedence: a classification this run's own stage decisions recorded.
  for (const r of stageResults(o)) {
    for (const d of (r && r.decisions) || []) {
      if (!d || !d.ac || !d.classification) continue
      map.set(acKey(d.ac), { classification: String(d.classification), source: 'recorded-decision' })
    }
  }
  return map
}

/** Move each deferral that a recorded classification names other than runtime evidence out of the ship-block list, into `reconciled`, with a note. */
function reconcileDeferrals(o, deferrals, priorDeferrals) {
  const map = classificationIndex(o, priorDeferrals)
  if (!map.size) return { deferrals, reconciled: [] }
  const kept = []
  const reconciled = []
  for (const d of deferrals) {
    const rec = map.get(acKey(d && d.ac))
    if (!rec || isRuntimeEvidenceClass(rec.classification)) { kept.push(d); continue }
    reconciled.push({
      ...d,
      driverDerived: 'runtime-evidence',
      recordedClassification: rec.classification,
      source: rec.source,
      note: `the run's ${rec.source === 'recorded-decision' ? 'own recorded decision' : 'index deferral ledger'} classifies this as '${rec.classification}', not a runtime-evidence deferral — the recorded classification is canonical and this entry is NOT in the /wf ship block list`,
    })
  }
  return { deferrals: kept, reconciled }
}

/** The acKeys that a recorded classification (the index ledger, then the decisions of the result) names other than runtime evidence: they owe no probe receipt. */
function notRuntimeAcs(res, priorDeferrals) {
  const out = new Set()
  for (const p of (priorDeferrals || [])) {
    const cls = p && p.ac && (p.classification || p.wallOwnership)
    if (cls && !isRuntimeEvidenceClass(cls)) out.add(acKey(p.ac))
  }
  for (const d of ((res && res.decisions) || [])) {
    if (!d || !d.ac || !d.classification) continue
    if (isRuntimeEvidenceClass(d.classification)) out.delete(acKey(d.ac))
    else out.add(acKey(d.ac))
  }
  return out
}

/** The runtime-evidence deferrals of one verify result, each AC once, receipted or not. */
function runtimeDeferralCount(t, residual, notRuntime = null) {
  const keys = new Set()
  for (const arr of [t && t.deferrals, residual]) {
    if (!Array.isArray(arr)) continue
    for (const d of arr) {
      if (!d || !d.ac) continue
      if (d.classification && !isRuntimeEvidenceClass(d.classification)) continue
      if (notRuntime && notRuntime.has(acKey(d.ac))) continue
      keys.add(acKey(d.ac))
    }
  }
  return keys.size
}

/** The runtime-evidence deferrals (across `t.deferrals` and `residual`, each AC once) that carry no probe receipt: a non-empty `probe` on any copy of the AC credits it. */
function probeGaps(t, residual, notRuntime = null) {
  const probed = new Set()       // acKey → some copy carries a non-empty probe
  const gapEntry = new Map()     // acKey → first probe-less entry seen (dedupe by acKey)
  const scan = (arr) => {
    if (!Array.isArray(arr)) return
    for (const d of arr) {
      if (!d || !d.ac) continue   // ac-less notes are not deferrals — ignored (matches collectDeferrals)
      // A recorded classification other than runtime-evidence is canonical: no receipt is owed.
      if (d.classification && !isRuntimeEvidenceClass(d.classification)) continue
      if (notRuntime && notRuntime.has(acKey(d.ac))) continue
      if (typeof d.probe === 'string' && d.probe.trim() !== '') probed.add(acKey(d.ac))
      else if (!gapEntry.has(acKey(d.ac))) gapEntry.set(acKey(d.ac), d)
    }
  }
  scan(t && t.deferrals)
  scan(residual)
  const gaps = []
  for (const [ac, entry] of gapEntry) if (!probed.has(ac)) gaps.push(entry)
  return gaps
}

/**
 * Is a verify clean enough to go on? A pass, or a partial whose only residue is ac-bearing
 * deferrals, on a converged (or not-needed) loop with no substantive residual; or an accept
 * that names every failing item. Unknown residual is not clean.
 */
function verifyClean(t, residual) {
  if (!t) return false
  // An item that a live decision accepts is cleared, whatever its kind: a decision of the person, a
  // standing answer, or a delegate accept. The verify agent lists it in acceptedItems with the id of
  // that decision, and keeps it out of substantiveResidual. Missing evidence that is not deferred is
  // never accepted this way. The accept clears the slice only when the agent named its failing
  // items (failingItems) and each of them is accepted: an accept of one item never clears another.
  // A substantiveResidual the agent left out is read as true: unknown is not clean.
  const residualKnown = t.substantiveResidual === false
  if (Array.isArray(t.acceptedItems) && t.acceptedItems.length > 0 && residualKnown &&
    t.result !== 'blocked-runtime-evidence-missing' && Array.isArray(t.failingItems)) {
    const accepted = new Set(t.acceptedItems.map(a => itemKey(a && a.item)))
    if (t.failingItems.every(i => accepted.has(itemKey(i)))) return true
  }
  const converged = t.convergence === 'converged' || t.convergence === 'not-needed'
  if (!converged || t.substantiveResidual === true) return false
  if (t.result === 'pass') return true
  if (!residualKnown) return false
  const hasAc = (arr) => Array.isArray(arr) && arr.some((d) => d && d.ac)
  return t.result === 'partial' && (hasAc(t.deferrals) || hasAc(residual))
}

// ---------------------------------------------------------------- the verify record

/** The open deferral entries of the index that a slice recorded or absorbed, each with its position in the list. */
function sliceDeferrals(index, slice) {
  const list = Array.isArray(index?.['runtime-evidence-deferrals']) ? index['runtime-evidence-deferrals'] : [];
  return list.map((d, at) => ({ d, at }))
    .filter(({ d }) => isOpenDeferral(d))
    .filter(({ d }) => d.slice === slice || (Array.isArray(d['absorbed-by']) && d['absorbed-by'].includes(slice)));
}

/**
 * The verify record of a slice in the shape of a driver's verify terminal, for verifyClean and
 * probeGaps: `result` and `convergence` of the record, its open deferrals (an index entry with no
 * `ac` is keyed by its reason), and `substantiveResidual`. The residue is known from the
 * acceptance counts (an AC that is neither met nor a runtime-evidence deferral is residue), or,
 * with no counts, from `interactive-verification: deferred`; else it is unknown.
 */
function recordTerminal(verify, index, slice) {
  const deferrals = sliceDeferrals(index, slice).map(({ d, at }) => ({
    ac: String(d.ac ?? d.reason ?? `${d.slice}#${at}`),
    reason: d.reason ?? null,
    at,
    ...(typeof d.probe === 'string' ? { probe: d.probe } : {}),
    ...(d.classification || d['wall-ownership'] ? { classification: String(d.classification ?? d['wall-ownership']) } : {}),
    own: d.slice === slice,
    clearingProbe: typeof d['clearing-probe'] === 'string' ? d['clearing-probe'] : null,
  }));
  const t = { result: String(verify?.result ?? ''), convergence: String(verify?.convergence ?? ''), deferrals };
  const met = verify?.['metric-acceptance-met'];
  const total = verify?.['metric-acceptance-total'];
  if (typeof met === 'number' && typeof total === 'number') t.substantiveResidual = total - met > runtimeDeferralCount(t, []);
  else if (verify?.['interactive-verification'] === 'deferred') t.substantiveResidual = false;
  return t;
}

/**
 * The contradictions of a verify record that says pass: a mock rung counted as evidence, an AC
 * that is not met, or a deferred interactive check. [] when the record does not say pass.
 */
function verifyResultProblems(fm) {
  if (!fm || fm.result !== 'pass') return [];
  const out = [];
  const mock = fm['metric-acceptance-mock-rung'];
  if (typeof mock === 'number' && mock > 0) out.push(`result: pass but metric-acceptance-mock-rung is ${mock}: a mock, static or asserted rung does not evidence a user-observable AC. Climb to a live rung (for a task AC: re-read the system of record, live, or record a cited attestation, attested), or defer the AC (interactive-verification: deferred and a runtime-evidence-deferrals entry) and write result: partial`);
  const met = fm['metric-acceptance-met'];
  const total = fm['metric-acceptance-total'];
  if (typeof met === 'number' && typeof total === 'number' && total > 0 && met < total) out.push(`result: pass but metric-acceptance-met (${met}) < metric-acceptance-total (${total}): evidence each unmet AC, or write result: partial or fail`);
  if (fm['interactive-verification'] === 'deferred') out.push('result: pass but interactive-verification: deferred: a deferred AC has no runtime evidence, so write result: partial');
  return out;
}

/**
 * What an accept of a verify record leaves open: each criterion that its `ac-evidence` calls not-met
 * or failed, that is no open runtime-evidence deferral of the slice, and that no item of
 * `accepted-items` names. [] for a record with no accept, or with no list of items (an older record).
 */
function acceptLeavesOpen(verify, index, slice) {
  const items = Array.isArray(verify?.['accepted-items']) ? verify['accepted-items'].filter((i) => String(i ?? '').trim()) : [];
  if (!String(verify?.['accepted-by'] ?? '').trim() || !items.length) return [];
  const deferred = new Set(sliceDeferrals(index, slice).map(({ d }) => acKey(d.ac ?? '')).filter(Boolean));
  const failing = (Array.isArray(verify['ac-evidence']) ? verify['ac-evidence'] : [])
    .filter((e) => e && /^(not[- ]met|fail(ed)?)$/i.test(String(e.result ?? '')) && /^AC/i.test(String(e.ac ?? '').trim()))
    .map((e) => String(e.ac).trim())
    .filter((ac) => !deferred.has(acKey(ac)));
  return notAccepted(failing, items);
}

/**
 * Does the accept of a verify record close the verify? True when it names every failing item and the
 * record waits for nothing. A missing runtime evidence is never accepted this way.
 */
function acceptCloses(verify, index, slice) {
  const items = Array.isArray(verify?.['accepted-items']) ? verify['accepted-items'].filter((i) => String(i ?? '').trim()) : [];
  return !!String(verify?.['accepted-by'] ?? '').trim() && items.length > 0 && String(verify.result ?? '') !== 'blocked-runtime-evidence-missing' &&
    String(verify.status ?? '') !== 'awaiting-input' && !acceptLeavesOpen(verify, index, slice).length;
}

/**
 * Where a verify leaves its slice in the roster: `complete` for a pass, `deferred` for a clean
 * partial whose only residue is open runtime-evidence deferrals, and `in-progress` for each other
 * outcome. A partial or fail whose failing items a decision accepted (`accepted-by` and
 * `accepted-items`; `record stage-done verify` checks the accept against the decision store first)
 * settles the slice like a pass: `complete`, or `deferred` while an open runtime-evidence deferral
 * of the slice stands. With a failing item that the accept leaves out, the slice stays `in-progress`. A missing runtime evidence is never accepted this way.
 */
function verifyRosterStatus(verify, index, slice) {
  const t = recordTerminal(verify, index, slice);
  if (t.result === 'pass') return 'complete';
  if (acceptCloses(verify, index, slice)) {
    return runtimeDeferralCount(t, []) > 0 ? 'deferred' : 'complete';
  }
  if (t.result === 'partial' && runtimeDeferralCount(t, []) > 0 && verifyClean(t, [])) return 'deferred';
  return 'in-progress';
}
// --- module: lib/stage-contract.mjs ---
// The stage contract of a driven stage agent: how it settles a decision or asks the person, what
// it returns, and the clauses of its runs (the test receipts, the evidence of an earlier verify, the
// re-challenge of the open deferrals). The yolo driver puts them in each stage prompt. The build of
// the driver (scripts/build-drivers.mjs) inlines this module, so it stays pure: it imports only pure
// modules, and holds nothing but declarations.
//
// `c`, the context: { wfCmd, projectRoot, slug, referenceRoot, delegate, wf }. `wf(cli)` shows one
// call of wf in a prompt (the driver renders the tool call first on Claude); by default the line.

/** The context of a contract, with the plain renderer when none is given. */
function contractContext({ wfCmd, projectRoot, slug, referenceRoot, delegate = false, wf = (cli) => `\`${cli}\`` }) {
  return { wfCmd, projectRoot, slug, referenceRoot, delegate: delegate === true, wf }
}

// A decided question: the Decisions of the brief list each live answer with its key, and say
// when a question is answered.
function sameQuestionClause(c) {
  return `Before you ask, run ${c.wf(`${c.wfCmd} decide answered "${c.projectRoot}" ${c.slug} --key <key>`)}: a live answer settles it. `
}

// HOLD AND WAIT. How a stage asks the person and stays alive: it holds the question (the watch
// sends it to the person at once), names the work that the answer blocks, does the rest, and
// blocks in `decide wait` until the answer comes. Both modes use
// it. In delegate mode it is for the questions that the person kept: a steer, a rule or a note
// that says "ask me first" outranks the delegation, and a return of 'questions' would end the run.
function holdAndWaitClause(stage, c) {
  return `Hold the question: run ${c.wf(`${c.wfCmd} decide hold "${c.projectRoot}" ${c.slug} --key <key> --question "<the question>" --stage ${stage} --options "<a>|<b>" --recommended "<a>" --class intent --blocks <cause ids>`)}, with --slice <your slice> when you run on a slice. ` +
    `--blocks names what the answer blocks: the ids of the causes (a red, a finding, a check) whose work waits for it; leave it out when the answer blocks all of your work. ` +
    `Give --class intent to a question of intent, and --class default:<key> to a question that a key of ` +
    `\`standing list\` covers. When the hold prints "settled ... by standing rule", the person chose that answer before: ` +
    `settle the question by it, list it in decisions with standingKey <key>, and go on with no wait. Otherwise the command puts the question in the index, and ` +
    `the person is told when you hold it, so they can answer it while you work. Keep doing the work that the answer does not block. ` +
    `The work it blocks waits: do not start a long or whole run whose result the answer could change (wf refuses one without --reason). When no work that the answer does not block is left, wait for the answer: run ${c.wf(`${c.wfCmd} decide wait "${c.projectRoot}" ${c.slug} --key <each key that you hold, with commas between the keys> --stage ${stage}`)}, ` +
    `with --slice <your slice> when you run on a slice. One wf_wait tool call blocks for 9 minutes at most. ` +
    `A shell call blocks for 4 minutes at most: give it a timeout of 5 minutes (300000 ms). The hold sent the question to the person already. The wait ` +
    `prints one of two results. "answered": the line gives the answer. "still waiting": run the same ` +
    `command again at once, and do nothing else between the calls. The wait has no limit: run the command ` +
    `again each time it prints "still waiting", for as long as it takes. A long wait is not a failure, and it ` +
    `is never a reason to return, to hard-stop or to settle the decision yourself. Never wait in another way, ` +
    `and never end your turn while a question that you hold has no answer. When the command prints ` +
    `"answered", settle the question by that answer in this run, record it as a decision with class ` +
    `'intent-bearing' and the id that the line gives, and go on with the stage. When the answer changes the ` +
    `plan, use the route-back rules of this stage. Return status 'questions' only ` +
    `when the command itself fails twice in a row. In that case, look again for each ` +
    `question that still has no answer: (1) run \`decide answered\` with its key again. (2) When that prints no answer, ` +
    `run ${c.wf(`${c.wfCmd} decide list "${c.projectRoot}" ${c.slug} --kind answer --json`)}, with --slice <your slice> ` +
    `when you run on a slice, and find an entry made after the held-at time of the question that answers the ` +
    `same question under another key. Settle the question by that entry, and cite its id in the decision ` +
    `that you record. (3) Settle each answered question in this run when its work fits this stage. When the ` +
    `answer changes the plan, use the route-back rules of this stage. Then finish the artifact honestly ` +
    `(status: awaiting-input, each open question recorded), and return status 'questions' with only the ` +
    `questions that are still open, in questions: { key (a short stable name), question (one sentence the ` +
    `person can answer without the artifact), options (2 to 4), recommended (one of the options), why (one ` +
    `line) }. Batch every open question of this stage in that one return. Questions are not a failure: the ` +
    `main session asks them, and the next run carries the answers.`
}

function questionContract(stage, c) {
  return `\n\nQUESTION CONTRACT. Wherever the reference asks the user (AskUserQuestion) or pauses for a human, ` +
    `DO NOT ask. Settle an implementation-detail decision yourself by the card of your brief, and record it. ` +
    `An intent-bearing decision (per ${c.referenceRoot}/_decision-classes.md) is a question. ` +
    sameQuestionClause(c) +
    (c.delegate
      ? `Otherwise follow DELEGATE MODE below.`
      : `Otherwise do not settle it yet. ` + holdAndWaitClause(stage, c)) +
    (stage === 'verify'
      ? ` FIX ROUND (verify): when you have no tool that starts a sub-agent, return the fixes whose files do not overlap ` +
        `as a fan-out when your prompt says how (FAN-OUT OF FIXES), and make the others yourself, one after another, per ` +
        `"No sub-agent tool" in ${c.referenceRoot}/verify/_fix-round.md. Never return ` +
        `'hard-stop' or routeBack because no fix sub-agent exists.` +
        ` RETURN CONTRACT (verify): set the terminal state honestly — convergence: not-needed | converged | ` +
        `escalated; result: pass | fail | partial | blocked-runtime-evidence-missing. Record each deferral ` +
        `EXACTLY ONCE, in terminal.deferrals [{ac, reason, probe}] with the literal probe command and a one-line ` +
        `output tail of THIS run; residual carries only what is not a deferral. Set substantiveResidual: true ` +
        `iff an acceptance criterion still fails for a CODE reason after the fix round. Return status ` +
        `'complete' when convergence is not-needed or converged, substantiveResidual is false, and result is ` +
        `pass or a partial with at least one recorded deferral. Return status 'complete' also when every item ` +
        `that still fails is in terminal.acceptedItems. Otherwise return status 'hard-stop' with the terminal state ` +
        `as it is: after a first round that fails for a code reason, the driver runs a second fix round.`
      : '') +
    (stage === 'review'
      ? ` RETURN CONTRACT (review): the review asks the person nothing and routes nothing back. It fixes or ` +
        `dismisses every finding at Steps 4b and 4c of review/_stage.md, one fix step and one commit for each group, in ` +
        `your own session or through the fixers of a fan-out, whose branches you merge and check. Return status 'complete' with ` +
        `terminal.couldNotFixBlockers (the BLOCKER findings set could-not-fix). Return status 'hard-stop' only ` +
        `when a BLOCKER is could-not-fix. Never return status 'questions' or routeBack.`
      : '') +
    (stage === 'plan' || stage === 'implement'
      ? ` RETURN CONTRACT (${stage}): status 'complete' when the artifact is status: complete; 'hard-stop' on a ` +
        `blocking ambiguity that is not a decision for the person.`
      : '')
}

// The receipts cover code: a whole run never repeats on code that a green run covered.
function testRunsClause(c) {
  return ` TEST RUNS: the ## Tests section of your brief says what the suite receipts cover. Run no whole suite ` +
    `that \`${c.wfCmd} profile covered "${c.projectRoot}" <suite>\` reports covered; rerun only what failed and ` +
    `what changed, with the command that \`${c.wfCmd} profile affected "${c.projectRoot}"\` prints. ` +
    `SETTLE, THEN PROVE: while a question that you hold waits for its answer, or a fix branch of your slice is not merged, ` +
    `screen only (profile affected, the fast suite, the checks of the touched code). wf refuses a whole full, heavy or golden ` +
    `run, and a job of the command of a measure, until then, unless you give --reason "<why it runs now>". Run them once, ` +
    `when nothing is open. Name a red test that is known (flaky, or not your slice's) once, with step check --known "<test>" ` +
    `--reason "<why>": a run whose only red tests are known reds meets its check, so it does not run again for them.`
}

// A verify at the tip after an earlier verify of the slice failed: it starts from that verify's
// evidence. `carry` is { sha, artifact, result, failed }.
function carriedEvidenceClause(carry, c) {
  return ` CARRIED EVIDENCE: an earlier verify of this slice ran at commit ${carry.sha}` +
    `${carry.artifact ? ` and wrote ${carry.artifact}` : ''}${carry.result ? ` (result ${carry.result})` : ''}` +
    `${(carry.failed || []).length ? `; what did not pass there: ${carry.failed.join('; ')}` : ''}. Read that record first. ` +
    `Its passing checks stand for the code that did not change since ${carry.sha}. Run the checks that failed there, ` +
    `and the tests of the files that changed since (\`${c.wfCmd} profile affected "${c.projectRoot}"\`), not the whole ` +
    `suite from scratch.` +
    (carry.fixHere
      ? ' THE STAGE THAT FINDS A RED FIXES IT: that verify did not converge, and this verify fixes each item that did not pass ' +
        'there itself, in its fix round (verify.md Step 8): the fix, the rerun of what failed, and the end run (_long-runs.md) when ' +
        'a fix changes behaviour. Nothing goes back to implement. When an item cannot be fixed here, hold a question for the person.'
      : '')
}

// reChallengeClause() — fold the run's OPEN prior deferrals (from orient's
// priorDeferrals) into a RE-CHALLENGE block for the verify prompt. A deferral recorded
// by an earlier run is a CLAIM to re-test, never a fact to inherit — the Crumb
// stale-creds incident (a carried-forward "Firebase creds unavailable" paired with a
// mocked 0-issues verify) is exactly what this stops. Empty list → '' (no clause).
// The check is code: `wf.mjs defer check` runs each recorded clearing-probe, and an entry it
// reports `unchanged` is not probed again (verify/_deferrals.md).
function reChallengeClause(priorDeferrals, deferCmd) {
  if (!Array.isArray(priorDeferrals) || !priorDeferrals.length) return ''
  // A wall that the code owns is no runtime-evidence deferral: no probe of the environment clears it.
  priorDeferrals = priorDeferrals.filter(d => !d || isRuntimeEvidenceClass(d.classification || d.wallOwnership))
  if (!priorDeferrals.length) return ''
  const lines = priorDeferrals.map(d => {
    const parts = [`slice '${(d && d.slice) || '?'}'`, `reason: ${(d && d.reason) || '(none recorded)'}`]
    if (d && d.deferredAt) parts.push(`deferred-at: ${d.deferredAt}`)
    if (d && d.repeatOf) parts.push(`repeat-of: ${d.repeatOf}`)
    return `    • ${parts.join(' — ')}`
  }).join('\n')
  return ` PRIOR DEFERRALS — RE-CHALLENGE. Earlier runs recorded these OPEN runtime-evidence deferrals ` +
    `(00-index.md, cleared-by: null):\n${lines}\n` +
    `These are CLAIMS recorded by earlier runs, NOT facts. Do NOT inherit any of them. First run ` +
    `\`${deferCmd || 'wf.mjs defer check <root> <slug> --next <slice>'}\`: it runs each recorded clearing-probe. ` +
    `An entry that it reports 'unchanged' still stands: keep it, with that probe and its output as this run's ` +
    `receipt, and do not probe it again. For an entry that it reports 'changed' or 'no-probe', and whose ` +
    `constraint could touch what you are verifying now, run its capability probe FRESH in THIS run: a wall that ` +
    `no longer stands must be verified now (produce the evidence and clear the deferral); a wall that still ` +
    `stands gets a FRESH probe receipt on this run's deferral — never the old reason copied forward.`
}
// --- module: lib/output-budget.mjs ---
// The size of what a wf read returns. A read gives a summary by default and the whole on
// `--full`; JSON carries no null or empty field. These helpers keep each output inside its budget.

/** The value with every null, undefined, empty string, empty array and empty object field dropped, at every depth. */
function compact(v) {
  if (Array.isArray(v)) return v.map(compact);
  if (!v || typeof v !== 'object' || v instanceof Date) return v;
  const out = {};
  for (const [k, x] of Object.entries(v)) {
    const c = compact(x);
    if (c === null || c === undefined || c === '') continue;
    if (Array.isArray(c) && !c.length) continue;
    if (c && typeof c === 'object' && !Array.isArray(c) && !(c instanceof Date) && !Object.keys(c).length) continue;
    out[k] = c;
  }
  return out;
}

/**
 * The value with every null, undefined and empty string field dropped, at every depth. Empty
 * arrays and objects stay, so the shape of a result does not change with its content. The JSON
 * of every wf.mjs output goes through it.
 */
function lean(v) {
  if (Array.isArray(v)) return v.map(lean);
  if (!v || typeof v !== 'object' || v instanceof Date) return v;
  const out = {};
  for (const [k, x] of Object.entries(v)) if (x !== null && x !== undefined && x !== '') out[k] = lean(x);
  return out;
}

/** The JSON text of a wf output: lean, on one line. */
const jsonText = (v) => JSON.stringify(lean(v));

/**
 * A text cut to `n` characters. With no `where`, whitespace runs become one space and a cut ends
 * in an ellipsis. With `where`, the place that holds the whole text (a decision key, a record, a
 * file), the text keeps its lines and a cut ends in `[cut at <n> of <total> characters: <where>]`;
 * with `{ fromEnd: true }` the last `n` characters stay and the marker comes first.
 */
function clip(text, n, where, { fromEnd = false } = {}) {
  if (where == null) {
    const s = String(text ?? '').replace(/\s+/g, ' ').trim();
    return s.length > n ? `${s.slice(0, Math.max(0, n - 1)).trimEnd()}…` : s;
  }
  const s = String(text ?? '');
  if (s.length <= n) return s;
  return fromEnd
    ? `[cut to the last ${n} of ${s.length} characters: ${where}] ${s.slice(-n)}`
    : `${s.slice(0, n)} [cut at ${n} of ${s.length} characters: ${where}]`;
}

/**
 * The first `n` items of a list (the last with `{ fromEnd: true }`), and the marker of what was
 * left out (null when nothing was): `[<left> of <total> left out: <where>]`.
 */
function clipList(items, n, where, { fromEnd = false } = {}) {
  const list = [...(items ?? [])];
  const left = list.length - n;
  if (left <= 0) return { items: list, cut: null };
  return { items: fromEnd ? list.slice(left) : list.slice(0, n), cut: `[${left} of ${list.length} left out: ${where}]` };
}

/**
 * The lines that fit in `budget` characters, in their order, and how many did not. With
 * `{ fromEnd: true }` the last lines are kept (the newest of a list in the order of writing).
 */
function fitLines(lines, budget, { fromEnd = false } = {}) {
  const list = fromEnd ? [...lines].reverse() : [...lines];
  const kept = [];
  let used = 0;
  for (const l of list) {
    if (used + l.length + 1 > budget) break;
    kept.push(l);
    used += l.length + 1;
  }
  if (fromEnd) kept.reverse();
  return { lines: kept, more: lines.length - kept.length };
}
// --- module: lib/review-method.mjs ---
// The method of a review scout, and the tiers of its refuters. One source for the two prompts: the
// scout prompt of review/_dispatch.md Step 3 holds SCOUT_METHOD and SCOUT_COVERAGE word for word
// (a unit test checks it), and the yolo driver builds its scout prompt from the same constants.
// Pure: the driver build inlines this module.

/** What a scout does before it reports a finding. `<skill-dir>` is the skill folder of the run. */
const SCOUT_METHOD = [
  'METHOD. Do these before you report any finding:',
  '1. Read what the change is for: the acceptance checks of the slices in scope, their plan steps, and the goal of the intake.',
  '2. Read each changed function whole. Find its callers with `rg -n "<name>"` and read them, and read its tests. A changed',
  '   contract breaks its callers: follow it into them, also into files that the diff does not touch.',
  '3. For each candidate, write its scenario: the input or the interleaving that fails, and the path it takes, citing',
  '   file:line on that path, lines outside the diff included. A candidate with no scenario is not a finding.',
  '4. Before you say that the change misuses a dependency, read the installed source of that dependency, per',
  '   `<skill-dir>/reference/_source-study.md` (the `study-sources` skill).',
  'Grade each finding by the impact that its scenario reaches in this codebase. The severity anchor of the rubric is the',
  'ceiling, not the grade. A "missing X" with no failure path is LOW or NIT.',
  'Report only issues that the change makes or touches.',
].join('\n');

/** What a scout returns besides its findings: what it checked, what it could not, and the open findings it cleared. */
const SCOUT_COVERAGE = [
  'COVERAGE. Return "checked": the sections of the rubric that you worked through. Return "notChecked": one',
  '{ "what", "why" } for each section or file that you could not check. An empty findings list with an empty',
  'checked list reads as "did not look".',
  'OPEN FINDINGS. Check each open finding of your dimension again at HEAD. When it is still there, report it again',
  'as a finding. When it is gone, list it under "cleared" as { "id", "reason" }, the reason with file:line. Do not',
  'clear a finding that you did not check.',
].join('\n');

/** The method block with the skill folder of the run in place of `<skill-dir>`. */
const scoutMethod = (skillDir) => SCOUT_METHOD.replace(/<skill-dir>/g, String(skillDir ?? '<skill-dir>'));

/** True when a finding carries a failure scenario: the input or interleaving and its path. */
const hasScenario = (f) => Boolean(f && typeof f.scenario === 'string' && f.scenario.trim());

/** The severities whose findings get two refuters at high effort; the others get one. */
const DEEP_REFUTE_SEVERITIES = Object.freeze(['BLOCKER', 'HIGH']);

/** The two angles of the refuters of a BLOCKER or HIGH finding. */
const REFUTE_ANGLES = Object.freeze([
  { key: 'guard', text: 'Look upstream: find the guard, the caller or the type that keeps the failing input or interleaving from reaching this code.' },
  { key: 'run', text: 'Run the scenario in your head line by line at HEAD: show where it does not happen as written.' },
]);

/**
 * The verdict of a finding that two refuters checked: it falls only when both refute it, and it
 * stands when either one cannot. Returns the reason of the refuters, or null when it stands.
 */
function bothRefuted(verdicts) {
  const list = (verdicts ?? []).filter(Boolean);
  if (list.length < 2 || !list.every((v) => v.refuted === true)) return null;
  return list.map((v) => String(v.reason || 'refuted')).join(' | ');
}
// --- module: lib/issue-keys.mjs ---
// The names of the issue records and questions, by the talk id of the issue. lib/issue-place.mjs
// and the yolo driver use them; the build of the driver (scripts/build-drivers.mjs) inlines this
// module, so it stays pure: no import, and nothing but declarations.

/** The record of the investigation of an issue, by its talk id: `T-12` → `05i-issue-t12.md`. */
const issueKeyOf = (talkId) => `t${String(talkId ?? '').replace(/\D/g, '')}`;
const issueRecordOf = (key) => `05i-issue-${key}.md`;
/** The key of the question to the person about an issue. */
const issueQuestionKey = (key) => `issue-${key}`;
// --- module: args ---
// ===========================================================================
// /wf yolo — the autonomous lifecycle driver.
//
// yolo settles each implementation-detail gate itself, by the `## Card` of the
// stage reference, and stops only for an intent-bearing decision.
//
// The Workflow runtime gives THIS SCRIPT no filesystem access — only agent()
// subagents have tools. So every artifact write is done by a stage subagent
// that reads the SAME on-disk reference the manual command reads and follows it
// verbatim. It starts from its brief (`wf.mjs brief`), which code builds from the
// records. The script is pure orchestration: orient → select stage → run it as a
// subagent → gate on its structured return → loop.
//
// QUESTIONS. A stage holds a question and waits for the answer in `decide wait`:
// the watch sends the question to the main session, the session asks the person
// (or answers for a person who is away), and the stage goes on in its own context.
// The wait has no limit. No call continues a parked agent, so a stage that cannot
// wait ends the run: it finishes its artifact as awaiting-input and returns the
// question with a key, the options and a recommended option. The main session asks the person,
// records the answer with `wf.mjs decide add`, and launches the next run with
// args.answered. The stage that asked runs again with the answer.
//
// What a probe of the runtime found: a subagent Write hits the same plugin hooks
// as a main-session Write and persists to real disk — BUT subagents inherit the
// parent session cwd, so every path passed in MUST be absolute. We hard-fail on
// a missing/relative arg rather than risk writing into an `undefined/.ai/...`
// tree.
// ===========================================================================

// ---- args contract (the /wf yolo reference passes these absolute paths) ----
//   projectRoot   absolute repo root of the workflow
//   recordsRoot   (optional) the folder of all workflows; the wf-dir is <recordsRoot>/<slug>
//   referenceRoot absolute path to skills/wf/reference (where plan.md … live)
//   slug          the workflow slug to drive
//   slice         (optional) one slice → slice mode; absent → slug mode
//   reviewFanout  (optional, default true) the parallel per-dimension review; pass false to opt out
//   planAhead     (optional, default true) the plan of the next slice is written during the
//                 implement of this one; pass false to plan each slice only when its turn comes
//   verifyBehind  (optional, default true) the verify of a slice runs in a scratch worktree on a
//                 side branch at the last commit of the slice, during the implement of the next
//                 slice; its fix commits are merged at the next slice boundary; pass false to
//                 verify each slice in the main checkout before the next slice starts
//   pairSlices    (optional, default false) two slices whose plans share no file are built at
//                 the same time, the second one in a scratch worktree on a side branch
//   answered      (optional) the answers of the questions that stopped the last run, each
//                 { key, id (the decision id), question, answer, by, stage, slice }
//   delegate      (optional, default false) the person delegated the intent-bearing decisions
//                 of this run: a stage settles each by its recommended option and records it
//                 with --by delegate, and the run asks nothing
//   ship          (optional, default false) the person's ship-unattended yes of this run: a slug
//                 run that ends clean runs a ship agent (merge and release) in place of the route
//                 to /wf ship; the hard stops of ship still stop it
//   host          (optional, default 'claude') the host that runs this script: 'claude' (the
//                 Workflow tool), 'pi' (pi-subagents' workflow runner) or 'codex' (wf.mjs drive)
//   agentSlots    (optional, default 6) the agents that may run at once. No launch passes it
//                 today: 6 is the wave size of every host (reference/_subagents.md)
//   steeringShown (optional) the steering vetoes that an earlier stop showed the person
//                 (outcome.steeringShown): the steering checkpoint does not stop on them again
//   runId         (optional) the run id of this run, from a caller that has a clock (wf.mjs
//                 drive); absent, the orient agent mints one
//   reviewFindings (optional, default false) the walk put defects of a fidelity row or a
//                 try-out in the findings ledger: the slug-wide review fixes them and scans
//                 only its own fix commits
//   fidelityMissing (optional) the keys of the carried decisions that have no row of
//                 ## Decision Fidelity in 07-review.md: the slug-wide review writes each row,
//                 even on a HEAD that an earlier review cleared
// args may arrive as a JSON object or — depending on how the caller encodes the
// Workflow invocation — as a JSON string. Tolerate both so a stringified payload
// doesn't silently fail the object check (the Workflow runtime can hand a
// JSON-encoded args through verbatim as one string).
let OPT = args
if (typeof OPT === 'string') { try { OPT = JSON.parse(OPT) } catch { OPT = null } }
if (!OPT || typeof OPT !== 'object') {
  return { ok: false, stopped: true, reason: 'yolo requires args { projectRoot, referenceRoot, slug, [slice] } as a JSON object (or JSON string) with absolute paths.' }
}
const { projectRoot, referenceRoot, slug } = OPT
const slice = OPT.slice && String(OPT.slice).trim() ? String(OPT.slice).trim() : null
// What this run drives, in progress.json: the staging of a relaunch gives it back, so the relaunch drives the same.
const WALK = slice ? `slice:${slice}` : 'all'
// The steering vetoes that an earlier stop showed the person (outcome.steeringShown of that run).
const SHOWN_STEERING = new Set((Array.isArray(OPT.steeringShown) ? OPT.steeringShown : []).map(String))
const DELEGATE = OPT.delegate === true
// The person's yes, asked at the start of this run, that a clean run ships on its own: merge and release.
const SHIP = OPT.ship === true
// Overlapping work in slug mode. Each one keeps the order of the slices; none changes a gate.
const PLAN_AHEAD = OPT.planAhead !== false
const VERIFY_BEHIND = OPT.verifyBehind !== false
const PAIR_SLICES = OPT.pairSlices === true
const HOST = ['claude', 'pi', 'codex'].includes(OPT.host) ? OPT.host : 'claude'
const GIVEN_RUN_ID = typeof OPT.runId === 'string' && /^[A-Za-z0-9._-]{1,120}$/.test(OPT.runId.trim()) ? OPT.runId.trim() : null
// The answers that the main session recorded since the last run. Each reaches the stage that asked it.
const ANSWERED = (Array.isArray(OPT.answered) ? OPT.answered : []).filter(a => a && typeof a === 'object' && String(a.answer || '').trim())
for (const [k, v] of Object.entries({ projectRoot, referenceRoot, slug })) {
  if (!v || typeof v !== 'string' || !v.trim()) {
    // Never let a path arg be undefined — it silently writes into cwd.
    return { ok: false, stopped: true, reason: `yolo: required arg '${k}' is missing. Pass an absolute path/slug; a relative or undefined value would write artifacts into the wrong tree.` }
  }
}
// The reference root is the absolute path of <skill-dir>/reference: every prompt and script path is built from it.
if (!/^([A-Za-z]:)?[\\/]/.test(referenceRoot) || !/[\\/]reference[\\/]*$/.test(referenceRoot)) {
  return { ok: false, stopped: true, reason: `yolo: referenceRoot '${referenceRoot}' is not the absolute path of <skill-dir>/reference. Pass the reference folder of the skill, as the skill-dir line names it.` }
}

// Model and reasoning effort for every agent() call. Explicit ids, because an alias
// can lag a new release; the config may name others (TIER_IDS below). OPUS: orient, the
// plan/implement/verify stages, the review writer, and update-deps exec. HAIKU: the bookkeeping agents, which run
// fixed commands or copy data and judge nothing. SONNET: every other agent.
// On pi and Codex the three tiers name no model: each agent runs on the model of the
// session (pi) or of the Codex config (Codex), at the tier's effort. The models block
// still names a model per stage on every host.
const tier = (model, effort) => (HOST === 'claude' ? { model, effort } : { effort })
// Codex has no file-read tool: there, one shell command that prints the whole file is the read.
const READ_TOOL = HOST === 'codex' ? 'one shell command that prints the whole file (`Get-Content -Raw <path>` or `cat <path>`)' : 'the file-read tool'
const SHELL_READ = HOST === 'codex' ? '' : 'a shell read, '
// The `models` block of .ai/sdlc-config.json, passed in the args. Its keys `opus`, `sonnet` and
// `haiku` name the model of each tier (on every host); an unnamed tier runs on its default id
// below (on Claude only). A tier key that names a tier alias runs on that tier's default.
const MODELS = OPT.models && typeof OPT.models === 'object' ? OPT.models : {}
const TIER_IDS = { opus: 'claude-opus-5-5', sonnet: 'claude-sonnet-5-5', haiku: 'claude-haiku-5-5' }
function tierOf(name, effort) {
  const m = typeof MODELS[name] === 'string' ? MODELS[name].trim() : ''
  if (!m || TIER_IDS[m]) return tier(TIER_IDS[m || name], effort)
  return { model: m, effort }
}
const SONNET = tierOf('sonnet', 'high')
const OPUS = tierOf('opus', 'medium')
const HAIKU = tierOf('haiku', 'medium')
// The model of each stage agent comes from the same block. A stage names a tier alias, which
// follows that tier, or any model id that the host can run; an id runs at the effort of Opus.
// A stage that is not named runs on the Opus tier.
const MODEL_ALIASES = { opus: OPUS, sonnet: SONNET, haiku: HAIKU }
function stageModel(stage) {
  const m = typeof MODELS[stage] === 'string' ? MODELS[stage].trim() : ''
  if (!m) return OPUS
  return MODEL_ALIASES[m] || { model: m, effort: OPUS.effort }
}

// ---- issues: investigate, then place --------------------------------------------------
// A stage posts an issue outside its own criteria on the talk (talk post --issue); the
// person's issues come through the session the same way. At each boundary between slices the
// driver starts a read-only investigate agent for each new issue, at most ISSUE_MAX_PARALLEL
// at once and ISSUE_MAX_PER_RUN in a run, and does not wait for it: the investigations run
// alongside the next slice. At the next boundary one place agent runs `issue place --apply`
// for each finished investigation, each refused or ended delivery, and each issue held for
// the person. The rung is chosen in code (lib/issue-place.mjs), never by an agent.
const ISSUE_MAX_PARALLEL = Number.isInteger(OPT.issues && OPT.issues.maxParallel) && OPT.issues.maxParallel > 0 ? OPT.issues.maxParallel : 3
const ISSUE_MAX_PER_RUN = Number.isInteger(OPT.issues && OPT.issues.maxPerRun) && OPT.issues.maxPerRun > 0 ? OPT.issues.maxPerRun : 12
// --- module: calls ---
// The wf-dir: the one folder of this workflow, its drafts included. A linked project keeps it in
// the records clone: the staging step prints the folder of all workflows as recordsRoot.
const RECORDS_ROOT = typeof OPT.recordsRoot === 'string' && OPT.recordsRoot.trim()
  ? OPT.recordsRoot.trim().replace(/\\/g, '/').replace(/\/+$/, '')
  : `${projectRoot}/.ai/workflows`
const WF_DIR = `${RECORDS_ROOT}/${slug}`

// ---------------------------------------------------------------------------
// External Output Boundary — re-asserted to every fresh-context subagent.
// They do NOT inherit it from the dispatcher, so each stage prompt embeds it.
// The prompt also carries the wf-dir line: each `<wf-dir>/` path of a reference is in it.
// ---------------------------------------------------------------------------
const EOB =
  `wf-dir: ${WF_DIR}\n\n` +
  `EXTERNAL OUTPUT BOUNDARY: workflow artifact paths (<wf-dir>/…), stage names/numbers, ` +
  `slash-command names, sub-agent names, and control-file metadata are PRIVATE implementation context. They ` +
  `must NEVER appear in any external-facing output — commit messages, branch names, PR text, release notes, ` +
  `code comments, or docs. Translate to product language (user-visible change, rationale, affected areas, ` +
  `verification, risk) and leak-check before any commit or push.`

// ---------------------------------------------------------------------------
// DRIVER LIVENESS. The single hardest failure in the field was not a wrong
// decision, it was SILENCE: a slug-mode driver died ~17 min into a run, the
// harness task registry lost the task entirely ("Task not found"), and the user
// came back two hours later to nothing. A resuming session then asserted the dead
// driver was "still running" from the mere EXISTENCE of its trail — and the user
// made a stop/continue call on that fiction.
//
// The fix is a heartbeat with a real clock. This SCRIPT has neither filesystem
// access nor Date.now() (the Workflow runtime withholds both so runs stay
// resumable) — but its subagents have both. So the heartbeat rides the subagents:
// every dispatched agent appends one line when it starts and one when it ends, to
// a per-slug append-only journal. That gives any later reader two things nothing
// else provides: a real timestamp, and an observable CADENCE (the gaps between
// entries) to judge silence against. A driver between agents is a driver making
// progress. Silent for longer than its own longest gap, a driver whose newest entry
// is an agent-start is presumed dead; one whose newest entry is an agent-end stopped.
//
// Diagnostic, never a gate: a failed append never fails a stage.
// ---------------------------------------------------------------------------
const JOURNAL_PATH = `${WF_DIR}/.driver-journal.jsonl`
// The folder of the skill, the `<skill-dir>` of every reference. A stage agent did not load the
// skill, so a reference that says `node "<skill-dir>/scripts/wf.mjs"` gives it no folder, and an
// agent with no folder searched the whole disk for wf.mjs. Every agent() call of this script goes
// through spawnAgent, which puts SKILL_DIR_LINE first in the prompt: the line of lib/env-rules.mjs,
// with the rules of the environment.
const SKILL_DIR = String(referenceRoot).replace(/\\/g, '/').replace(/\/+$/, '').replace(/\/reference$/, '')
const SKILL_DIR_LINE = skillDirLineOf(SKILL_DIR)
// The deterministic workflow commands: brief, decide, step, progress, defer, findings.
const WF_CMD = `node "${SKILL_DIR}/scripts/wf.mjs"`
// --- wf calls: the same text in yolo.js and optimize.js (tests/unit/driver-wf-calls.test.mjs) ---
// The operations of wf (lib/ops/render.mjs opsTable), written into the staged copy of this script
// by scripts/stage-yolo-driver.mjs. On Claude a prompt shows each call of wf as the call of a tool
// of the wf MCP server, then its command line; with no table, or on Codex and pi, the command line.
const WF_OPS = null
const WF_TOOLS_LINE = 'The wf tools (wf_read, wf_run, wf_step, wf_decide, wf_wait, …) are loaded: make each call of wf as the tool call that is shown first. Run the CLI form only when a tool call fails because the server is down.'
/** The call of wf of a command line, as the tool call of the server, or null. Mirrors callOf of lib/ops/forms.mjs. */
function wfCall(cli) {
  if (HOST !== 'claude' || !WF_OPS) return null
  const m = /^node\s+"[^"]*[\\/](wf|campaign|orchestrate|optimize|goal|prototype|ideate-sources|design-boards)\.mjs"\s+([\s\S]*)$/.exec(String(cli).trim())
  if (!m) return null
  const argv = [...m[2].matchAll(/"((?:[^"\\]|\\.)*)"|(<[^<>\n]*>\S*|\S+)/g)].map((x) => (x[1] !== undefined ? x[1] : x[2]))
  const words = m[1] === 'wf' ? argv : [m[1], ...argv]
  let name = null
  for (let n = Math.min(4, words.length); n >= 1 && !name; n -= 1) if (WF_OPS[words.slice(0, n).join(' ')]) name = words.slice(0, n).join(' ')
  if (!name) return null
  const o = WF_OPS[name]
  const rest = words.slice(name.split(' ').length)
  const fields = {}
  const pos = []
  const dash = []
  for (let i = 0; i < rest.length; i += 1) {
    const a = rest[i]
    if (a === '--') { dash.push(...rest.slice(i + 1)); break }
    if (a.startsWith('--')) {
      const f = a.slice(2)
      if (o.b.includes(f)) fields[f] = true
      else { fields[f] = rest[i + 1]; i += 1 }
    } else pos.push(a)
  }
  const fill = (list, values) => {
    let spare = values.length - list.filter((p) => !p[1]).length
    for (let k = 0; k < list.length && values.length; k += 1) {
      const [pn, optional, variadic] = list[k]
      if (optional && spare <= 0) continue
      if (optional) spare -= 1
      const v = variadic ? values.splice(0, Math.max(1, values.length - list.slice(k + 1).filter((q) => !q[1]).length)) : [values.shift()]
      if (pn) fields[pn] = v.length === 1 ? v[0] : v
    }
  }
  fill(o.p.filter((p) => !p[3]), pos)
  fill(o.p.filter((p) => p[3]), dash)
  delete fields.root
  delete fields.json
  for (const [file, inline] of Object.entries(o.i || {})) if (fields[file] !== undefined) { delete fields[file]; fields[inline] = '<the content of that file, inline>' }
  const order = { slug: 0, slice: 1, stage: 2 }
  const sorted = Object.entries(fields).sort(([a], [b]) => (order[a] ?? 9) - (order[b] ?? 9))
  const body = (pairs) => `{ ${pairs.map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ')} }`
  if (o.t === 'wf_read') {
    const slugPair = sorted.find(([k]) => k === 'slug')
    return `wf_read { ${slugPair ? `"slug": ${JSON.stringify(slugPair[1])}, ` : ''}"items": [${body([['op', name], ...sorted.filter(([k]) => k !== 'slug')])}] }`
  }
  return `${o.t} ${body([['op', name], ...sorted])}`
}
/** A call of wf in a prompt: `<tool call>` (CLI: `<line>`) on Claude, else `<line>`. */
const wf = (cli) => { const c = wfCall(cli); return c ? `\`${c}\` (CLI: \`${cli}\`)` : `\`${cli}\`` }
// --- end of wf calls ---
// The agents that run at once: the plan ahead, the verify behind, the review scouts and refuters
// and the issue investigations overlap, and the host refuses agents past its limit. Each agent
// takes a slot; a call with no free slot waits for one. The limit is AGENT_SLOTS (lib/enums.mjs), the
// wave size of every host, unless a caller passes args.agentSlots.
const RUN_SLOTS = Number.isInteger(OPT.agentSlots) && OPT.agentSlots > 0 ? OPT.agentSlots : AGENT_SLOTS
let agentsRunning = 0
const slotWaiters = []
const takeSlot = () => (agentsRunning < RUN_SLOTS ? (agentsRunning++, Promise.resolve()) : new Promise(r => slotWaiters.push(r)))
// A freed slot goes to the next call that waits, so the count stays the same.
const freeSlot = () => { const next = slotWaiters.shift(); if (next) next(); else agentsRunning-- }
// The driver writes the end of each agent that returned through the next agent it starts
// (AGENT_ENDS of prompts.mjs): the journal does not depend on the agent's own end line.
// Every agent is the default agent of the Workflow runtime: the driver passes no agentType and no
// tools, and that agent has no tool that starts a sub-agent. A stage agent therefore runs each
// sub-agent prompt of its reference itself (_subagents.md, "No sub-agent tool"), and the prompts
// that depend on it say so (SECOND_PASS_INLINE of stages.mjs).
const spawnAgent = async (prompt, opts) => {
  const label = opts && opts.label
  const start = label ? AGENT_ENDS.starts.get(label) : null
  if (start) AGENT_ENDS.starts.delete(label)
  await takeSlot()
  const catchUp = endsDueClause(AGENT_ENDS.due.splice(0))
  let res = null
  try {
    res = await agent(`${SKILL_DIR_LINE}${HOST === 'claude' && WF_OPS ? `\n${WF_TOOLS_LINE}` : ''}${catchUp}\n\n${prompt}`, opts)
    return res
  } finally {
    freeSlot()
    if (start) AGENT_ENDS.due.push(driverEndCmd(start, res))
  }
}
// Every git command of a prompt names the project root in quotes: a root may hold a space.
const GIT = `git -C "${projectRoot}"`
// The records of the workflow (_records.md): an agent reads them with `record get`, changes a field with
// `record set`, and writes a whole record as a draft that `record put` checks and writes.
const REC = (verb, rest) => `${WF_CMD} record ${verb} "${projectRoot}" ${slug}${rest ? ` ${rest}` : ''}`
const DRAFT_DIR = `${WF_DIR}/.draft`
// --- module: watch ---
// runId is minted by orient (the first subagent — it has the clock this script
// lacks) and threaded into every later heartbeat so one run's entries are
// separable from a previous run's in the same file.
let RUN_ID = ''
let AGENT_SEQ = 0

// An agent appends a journal line with the `line` command of
// yolo-watch, never as text it builds by hand. The command writes the line through
// JSON.stringify and stamps `at`, so a Windows path always parses. The fields go as flags, not
// as one JSON argument: Windows PowerShell 5.1 strips the inner double quotes of an argument.
// The command (lineCmd of prompts.mjs) names the workflow, not a file, so the line reaches the
// journal wherever the records live.
const WATCH = `${SKILL_DIR}/scripts/yolo-watch.mjs`
// The agent-end line says why the agent stopped.
const END_FLAGS = `--status <the status you return> --errors <the number of tool errors, rejected writes and schema ` +
  `retries you RECOVERED from, 0 if none>. When your status is not complete, add --reason "<one line: why you ` +
  `stopped>". When you hard-stop, add --hard-stop-reason "<the same line>". When you route back, add ` +
  `--route-back <the stage you route back to>`

// ---------------------------------------------------------------------------
// STOP AT THE NEXT BOUNDARY. The person says "stop
// after the current verify" in chat; the main session writes
// .ai/run/<slug>/.control.json through scripts/yolo-watch.mjs control. This
// script cannot read the file, so the agent that starts each stage reads it, fresh,
// by path, before it writes its start heartbeat. When the request holds, the agent does no work,
// the check command writes a 'stop-honoured' journal line, and the agent returns status 'stopped', and the driver ends cleanly with stoppedAt
// 'stop-request'. Only stage-boundary agents check:
// a stop never lands inside a verify fix round or between the review scouts.
// A stop request is a control signal, not steering: it says WHEN the driver ends,
// never HOW a stage works.
// ---------------------------------------------------------------------------
// The stop request is a run file of this machine, in the project, never in the records folder.
const CONTROL_PATH = `${projectRoot}/.ai/run/${slug}/.control.json`
const stopCheck = () => stopCheckClause(`node "${WATCH}" stop-check "${projectRoot}" ${slug}`)
// --- module: rules ---
// CONTROL-FILE OWNERSHIP. While a driver is live, that slug's
// 00-index.md and the global INDEX.md are DRIVER-OWNED. Two writers mutating them
// blind produced repeated "File has been modified since read" clusters — and once,
// a DEAD driver's last write ambushed a foreground read two hours later. The rule
// is the same in both directions: change an index field with `record set`, which merges in
// one step, and re-read INDEX.md immediately before an edit of it.
const CONTROL_FILE_RULE =
  `\n\nCONTROL-FILE DISCIPLINE. The index of this workflow (00-index.md) and ` +
  `${RECORDS_ROOT}/INDEX.md are shared control files that another session may also be editing. ` +
  `Change an index field with ${wf(`${REC('set')} index key=value ...`)} (a dotted key names one field of a map): it ` +
  `merges the change in one step, so it loses no field of another writer. Write a draft of the whole index only ` +
  `for a list change with text entries: get the index with ${wf(`${REC('get')} index`)} IMMEDIATELY before you write ` +
  `the draft ${DRAFT_DIR}/00-index.md, and run ${wf(`${REC('put')} 00-index.md`)} at once. ` +
  `Never edit ${RECORDS_ROOT}/INDEX.md: the scripts rebuild it. If a write of the index is rejected as ` +
  `modified-since-read, the other writer moved: get the index again, re-derive your change against the NEW ` +
  `content, and retry ONCE. Never force a stale write through.`



// CONTEXT AND COMMAND OUTPUT. A stage agent cannot see its own token count. Implement agents
// stopped with steps left because they guessed that the rest would not fit, and test and build
// logs filled most of their context. The host compacts a full conversation, and each step is
// already committed, so the agent never stops for context; logs go to files.
const LOG_DIR = `${projectRoot}/.ai/run/logs`
const CONTEXT_RULE =
  `\n\nCONTEXT. Never stop or hard-stop because you think your context is filling up. ` +
  `The host compacts your conversation when it is full, and you continue after it; each step you commit is ` +
  `kept. Stop only for the reasons that the stage reference gives. The one way to pass work on for a fresh ` +
  `context is the FRESH CONTEXT hand-over, when your prompt gives it.`
const OUTPUT_RULE =
  `\n\nCOMMAND OUTPUT. Keep build and test logs out of your context. Run a suite of the test profile with ` +
  `${wf(`${WF_CMD} profile run "${projectRoot}" <suite>`)} or ${wf(`${WF_CMD} receipt`)}: each writes the output to a log ` +
  `file and prints the result, the log path and, when the suite fails, the end of the log. Run any other ` +
  `build, test or check command with its output in a file of ${LOG_DIR} (\`<command> > <file> 2>&1\`), read ` +
  `its exit status, and search the file for the failures. Never print a whole log, and never let a long ` +
  `command write to your terminal. Read the stage files (the brief, the records, the plan) and the source ` +
  `files you change in full whenever you need them.`
const LONG_RULE =
  `\n\nLONG COMMANDS. Never start a command in the background with \`&\` or a background tool, and never end your ` +
  `turn to wait for one: the host takes your result when your turn ends, and the work that still runs is lost. ` +
  `A command that can take longer than ${CHECK_RUN_MINUTES} minutes, and a server or an emulator that you need while you work, ` +
  `is a job: start it with ${wf(`${WF_CMD} talk job "${projectRoot}" ${slug} --as <your name> --name <short-name> -- "<the command line>"`)}, then run ${wf(`${WF_CMD} talk wait "${projectRoot}" ${slug} --as <your name> --job <id>`)} ` +
  `again each time it prints "still waiting". The wait also returns for a message: act on it, then wait again. ` +
  `Start independent jobs at once, not one after another: a screen at any time, and a run whose result nothing open ` +
  `(a held question, an unmerged fix) can change. Keep working while they run, and wait for each when you need its result.`
const RESOURCE_RULE =
  `\n\nSHARED RESOURCES. Run ${wf(`${WF_CMD} talk resources "${projectRoot}" ${slug}`)} once before your first build or ` +
  `test command. When it names a resource that your command uses, hold it first with \`talk wait --claim ` +
  `<key>\`, and start the command as a job with \`--claim <key>\`. The hosts of the project are among its resources; ` +
  `wf knows none of its own. Never use a resource that another agent holds.`
const JOBS_RULE =
  `\n\nYour name is <stage>:<slice>; with no slice, <stage>:slug-wide. The forms of each command are in ` +
  `${referenceRoot}/_talk.md. Before you return, stop your own jobs (${wf(`${WF_CMD} talk jobs "${projectRoot}" ${slug} --stop --as <your name>`)}) and remove each scratch worktree that you made.`
const WORK_RULES = CONTEXT_RULE + OUTPUT_RULE + LONG_RULE + RESOURCE_RULE + JOBS_RULE

const STEER_CMD = `${WF_CMD} decide list "${projectRoot}" ${slug} --kind steer`
// The command of one slice gives the rules of the project, the steers in the scope of the slice
// and the notes that earlier stages left for it. The whole list of a long packet is too long to read.
const steerCmdOf = (slice) => (slice && slice !== 'slug-wide'
  ? `${WF_CMD} decide list "${projectRoot}" ${slug} --kind steer,note --slice ${slice} --rules`
  : `${STEER_CMD} --rules`)
// The campaign walk runs yolo on one packet slug at a time; yolo reads no campaign file.
const steer = steeringClause






// `class` IS REQUIRED ON EVERY RECORDED DECISION. The driver's headline
// guarantee to the user is "intent-bearing escapes: 0". That number is only worth
// the classification behind it, and in every run measured ~25% of recorded
// decisions came back with no class at all (11/43, 4/15, 5/10, 40/173) — silently
// defaulted to 'unclassified' and then folded into the reassuring zero. An
// unclassified decision is a GAP in the guarantee, not a third class.
//
// RECOVERED ERRORS ARE REPORTED, NOT SWALLOWED. One run's outcome said
// "0 errors" while 6 of 15 subagents had hit rejected writes and schema retries
// they recovered from. The script cannot see a subagent's tool history, so the
// subagent reports its own: honest self-accounting beats a confident zero.
const DECISION_CONTRACT =
  `\n\nDECISION RECORDING CONTRACT.\n` +
  `- EVERY decision you record carries a \`class\` stamp per ${referenceRoot}/_decision-classes.md. There are ` +
  `exactly two values: \`implementation-detail\` (yours to settle autonomously) and \`intent-bearing\` (never ` +
  `yours — it is a question, per the question contract). Omitting the stamp is not a neutral act: it silently ` +
  `weakens the run's "intent-bearing escapes: 0" report into a number nobody can trust. When a decision is ` +
  `hard to classify and it can be undone inside this packet (no push, no deleted data, no change to a contract ` +
  `line that a later packet reads), settle it by your recommended option, stamp it \`implementation-detail\` with ` +
  `contested: true, and continue: the hand-back lists it. Only a doubtful decision that cannot be undone inside ` +
  `the packet is \`intent-bearing\` and a question.\n` +
  `- Return each decision as an object carrying at least { class, decision } and, where it resolves a specific ` +
  `acceptance criterion, { ac, classification } naming what you concluded that AC is (e.g. ` +
  `classification: 'build-capability' vs 'runtime-evidence'). The run report treats YOUR recorded ` +
  `classification as canonical — it will not re-derive a different one behind your back.\n` +
  `- Report \`errors\`: [{ what, recovered }] for every tool error, rejected write, or schema retry you hit ` +
  `and recovered from this stage (empty list if none). A recovered error is not a failure and will not stop ` +
  `the run. The run report counts them.`
// The context of the stage contract (lib/stage-contract.mjs): the commands, the paths and the mode of this run.
const CONTRACT = { wfCmd: WF_CMD, projectRoot, slug, referenceRoot, delegate: DELEGATE, wf }
// --- module: state ---
// The faults of wf that stopped a stage of this run (a stage result's wfBug).
const WF_BUGS = []
// The stop request that an agent of this run found. The script cannot read the control file, so
// each agent that checks it (every stage agent, and the roster read between slices) tells the
// driver (seeStop); from then on the driver starts no further stage: driveChain, the verify
// behind and the slug-wide review read it before each start.
const STOP_SEEN = { reason: null }

// driveChain() — run stages sequentially for one slice, skipping any already
// terminal-clean on disk (free resume), gating each per policy, HARD-STOPping
// (and returning the trail) when the policy says so.
//
// `bounded` marks a slice scheduled as a re-challenge sweep rather than as
// new work. Its verify runs as a cheap WALL PROBE first, and only escalates to a
// full verify dispatch for a reason the driver can name and records as a decision.
// Each stage's decisions pass through one corrective classification round.
// A chain that completes writes the slice's status back to the control files.
// A stage that returns questions stops the chain. The relaunch carries the answers in
// args.answered: each answer reaches the stage that asked it. An answered stage can route
// back to an earlier stage; that stage and every later stage run again with the answer.
// Implements that cleared in this run: a plan written before them can be out of date.
let codeMoved = 0
// The newest build of an earlier run ({ slice, at }, or { unknown: true } when a slice was built and
// no time was recorded). A plan older than it is checked against the code before its implement.
let PRIOR_BUILD = null
// The slices whose plan is written again before their implement: issues were carried in after it.
const CARRIED_ISSUES = new Set()
// The slices whose implement routed back to plan, with why: their plan is written again from it.
const ROUTED_BACK = new Map()
// The fix branches of a verify behind that the merge stage could not merge, by the slice whose
// implement merges them: { branch, from, conflicts }. The run goes on, and stops only when no
// slice is left to take one.
const CARRIED_BRANCHES = new Map()
// --- module: schemas ---
// ---------------------------------------------------------------------------
// Schemas — force structured returns so the orchestrator gates on real fields.
// ---------------------------------------------------------------------------
const ORIENT_RESULT = {
  type: 'object',
  required: ['ok', 'slug', 'mode', 'reviewScope', 'fileConvention', 'branch', 'slices', 'designSettled', 'priorJournal'],
  properties: {
    ok: { type: 'boolean' },
    blockReason: { type: 'string' },
    route: { type: 'string' },
    slug: { type: 'string' },
    mode: { enum: ['slug', 'slice'] },
    targetSlice: { type: ['string', 'null'] },
    // The side branches that a stopped run left with commits that HEAD lacks (wf.mjs worktree leftovers).
    leftoverBranches: { type: 'array', items: { type: 'object', properties: { branch: { type: 'string' }, kind: { type: 'string' }, slice: { type: 'string' }, ahead: { type: 'number' } } } },
    reviewScope: { enum: ['per-slice', 'slug-wide'] },
    workflowType: { type: 'string' },
    // The design gate of the slug: true when no design is needed or the design is settled. A slice
    // added during the run whose ux-impact is not none is driven only when this is true.
    designSettled: { type: 'boolean' },
    // 'done' when 07-review.md has verdict ship or ship-with-caveats and nothing but records changed
    // since its reviewed-head; the run then reviews the slug again only when it built something.
    slugReview: { enum: ['done', 'todo'] },
    // The issue keys that already have an investigation record (05i-issue-<key>.md).
    issueRecords: { type: 'array', items: { type: 'string' } },
    // single-scope workflow (a forwarded rca, or a one-slice standard workflow): 03-slice.md is absent and
    // orient synthesized a one-entry roster [selected-slice]. Stage files are un-suffixed; reviewScope is slug-wide.
    singleScope: { type: 'boolean' },
    // honored default review rubric — an rca whose recommended-next is hotfix → 'security'; empty = standard
    // dimension selection. Threaded into the review stage so yolo respects the RCA's recommended build flavor.
    reviewDimension: { type: ['string', 'null'] },
    // The run's own identity, minted by orient because it holds the clock this
    // script does not. Every later heartbeat carries it, so one run's journal entries
    // stay separable from a prior run's in the same append-only file.
    runId: { type: 'string' },
    // The PREVIOUS driver's journal, reported raw. orient() turns it into
    // idx.priorRun with judgeLiveness(): the verdict is arithmetic, so code owns it.
    priorJournal: {
      type: 'object',
      required: ['present', 'nowAt'],
      properties: {
        present: { type: 'boolean' },
        nowAt: { type: 'string' },
        entries: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              at: { type: 'string' }, run: { type: 'string' }, event: { type: 'string' },
              status: { type: 'string' }, stage: { type: 'string' }, slice: { type: 'string' },
            },
          },
        },
      },
    },
    // Open runtime-evidence-deferrals read verbatim from 00-index.md (cleared-by: null only).
    // driveVerify appends a RE-CHALLENGE clause from these so a prior run's wall is re-PROBED, never
    // inherited as fact; the hand-back rolls them into deferralPressure. Visibility, not a new gate.
    priorDeferrals: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          slice: { type: 'string' },
          reason: { type: 'string' },
          deferredAt: { type: 'string' },   // iso-8601 from the index
          // The brief asks for null on an open deferral, so null and a string both pass.
          clearedBy: { type: ['string', 'null'] },     // null/absent = still open
          repeatOf: { type: ['string', 'null'] },      // earlier slice with the same wall
          // The LEDGER's own classification of this wall. The index is the
          // authoritative record of what a deferral IS; when the driver's end-of-run
          // re-derivation disagrees, the ledger wins and the disagreement is reported
          // as `reconciled`, never silently re-labeled.
          ac: { type: ['string', 'null'] },              // the AC the entry names, when it names one
          wallOwnership: { type: 'string' },   // code-owned | environment-negotiable | external
          // The one-line, side-effect-free command that answers "has the
          // clearing event happened yet?". Run at the cheap moments (orientation,
          // /wf status) purely as a TRIPWIRE — a hit routes to /wf probe, it never
          // clears the deferral itself (the probe stage still owns evidence).
          clearingEvent: { type: ['string', 'null'] },
          clearingProbe: { type: ['string', 'null'] },
          clearingProbeHit: { type: 'boolean' },   // true = the event appears satisfied → route to /wf probe
        },
      },
    },
    // The charter (00-index `charter:`): the intake's 3–7 positive commitments.
    // yolo runs a cheap fidelity checkpoint every K slices asking "is the build still
    // advancing each commitment?"; a `broken` verdict is a stop. Empty/absent on
    // compressed lifecycles (no charter) → no checkpoints.
    charter: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          commitment: { type: 'string' },
          status: { type: 'string' },   // honored | at-risk | broken
        },
      },
    },
    fileConvention: { enum: ['suffixed', 'unsuffixed'] },
    branch: {
      type: 'object',
      required: ['current', 'target', 'match', 'strategy'],
      properties: {
        current: { type: 'string' },
        target: { type: 'string' },
        base: { type: 'string' },
        // 'dedicated' → yolo lands the tree on the slug branch up front, creating it
        // from base-branch if it does not exist yet (mirrors implement.md Step 0, item 11).
        // 'shared'/'none' → yolo NEVER switches; the drive runs on the checked-out
        // tree. Default 'none' if the field is somehow absent (conservative: no switch).
        strategy: { enum: ['dedicated', 'shared', 'none'] },
        // does branch.target already resolve as a local OR already-fetched remote-tracking
        // ref (no network fetch)? Informational — ensureBranch re-checks authoritatively.
        exists: { type: 'boolean' },
        match: { type: 'boolean' },
      },
    },
    slices: {
      type: 'array',
      items: {
        type: 'object',
        required: ['slice', 'stages'],
        properties: {
          slice: { type: 'string' },
          // The build of the slice, copied from the status output: the newest implement write, the
          // plan write, an issue carried in, and the first and last commit of its newest step run.
          implementAt: { type: ['string', 'null'] },
          planAt: { type: ['string', 'null'] },
          carriedAt: { type: ['string', 'null'] },
          // An implement or a verify that routed back to plan after the plan was written: the plan is written again first.
          routeBack: { type: ['string', 'null'] },
          routeBackWhy: { type: ['string', 'null'] },
          // Whether the accept of its verify closed it, judged in code by the status (settleAccepted).
          verifyAccepted: { type: ['boolean', 'null'] },
          firstStepSha: { type: ['string', 'null'] },
          lastStepSha: { type: ['string', 'null'] },
          // roster status from the roster of 03-slice.md (defined | in-progress |
          // complete | deferred | skipped). Slug-mode skips 'skipped' entries instead of
          // driving them into a HARD-STOP (Waypoint 2026-07-14: a 6.7-h run
          // died on an already-skipped slice with a conforming skip record).
          status: { type: 'string' },
          // WHY this slice still has work. The distinction decides scheduling:
          // 'new-work' (a stage was never run, or is not terminal) is the work a run
          // exists for; 'deferral-rechallenge' (every stage terminal-clean, the only
          // residue an open deferral) is BOOKKEEPING. A driver launched
          // for a slug-wide review once spent its whole life on the second kind and
          // died before starting the first, so the two are scheduled separately.
          reverifyReason: { type: 'string' },   // new-work | deferral-rechallenge | none
          // the slice's depends-on list in 03-slice.md: the walk runs a slice after these.
          dependsOn: { type: 'array', items: { type: 'string' } },
          // the slice's complexity in 03-slice.md (xs | s | m | l | xl): an xs or s slice verifies in its implement agent.
          complexity: { type: ['string', 'null'] },
          // From `wf.mjs step where`: the plan's step count, the done steps, and the
          // implement hard-stops since the slice's last complete implement or retry.
          planSteps: { type: 'number' },
          stepsCommitted: { type: 'number' },
          implementStops: { type: 'number' },
          stages: {
            type: 'object',
            // each ∈ 'done' (present + terminal-clean on disk) | 'todo' | 'n-a'
            properties: {
              plan: { type: 'string' },
              implement: { type: 'string' },
              verify: { type: 'string' },
              review: { type: 'string' },
            },
          },
        },
      },
    },
  },
}

// The questions of a 'questions' return: of a stage, and of the self verify of an implement.
const STAGE_QUESTIONS = {
  type: 'array',
  items: {
    type: 'object',
    required: ['key', 'question'],
    properties: {
      key: { type: 'string' }, question: { type: 'string' },
      options: { type: 'array', items: { type: 'string' } },
      recommended: { type: 'string' }, why: { type: 'string' },
    },
  },
}
const STAGE_RESULT = {
  type: 'object',
  required: ['stage', 'status', 'artifactPath', 'terminal'],
  properties: {
    stage: { type: 'string' },
    slice: { type: 'string' },
    // 'stopped' — the agent found a stop or pause request in .control.json and did no work.
    // 'questions' — the stage met intent-bearing decisions that no live answer settles.
    // 'handover' — the agent saved its place and handed over for a fresh context; the driver
    // starts a fresh agent of the same stage at once (runStage), so the run goes on.
    // 'fanout' — a verify or review fix round with causes whose files do not overlap: the driver runs
    // one fixer per group of causes in parallel (fanout.mjs), then a fresh agent of the stage merges
    // the fix branches and checks (FAN-OUT JOIN).
    status: { enum: ['complete', 'hard-stop', 'stopped', 'questions', 'handover', 'fanout'] },
    // The step where a 'handover' (or a 'fanout') resumes, and what the fresh agent needs that the records do not hold.
    handoverAt: { type: 'string' },
    handoverNotes: { type: 'string' },
    // A 'fanout': the commit the fixers start from, and the causes to fix. files: the paths that the fix
    // changes, relative to the project root; blockedBy: the key of a held question that the fix waits for.
    fanoutHead: { type: 'string' },
    causes: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'files'],
        properties: {
          id: { type: 'string' }, why: { type: 'string' }, fix: { type: 'string' }, check: { type: 'string' },
          files: { type: 'array', items: { type: 'string' } }, blockedBy: { type: 'string' },
          changesBehaviour: { type: 'boolean' }, codeBug: { type: 'boolean' },
        },
      },
    },
    // The questions of a 'questions' return (the question contract).
    questions: STAGE_QUESTIONS,
    // An answered implement or verify that needs a new plan or new code, or one whose plan does not hold.
    routeBack: { enum: ['plan', 'implement'] },
    // The implement: HEAD before its work and HEAD when it returns. Equal ids mean it made no commit.
    headStart: { type: 'string' },
    headEnd: { type: 'string' },
    // The implement of an xs or s slice: the verify that it ran in the same session, as a verify result.
    verify: {
      type: 'object',
      required: ['status', 'terminal'],
      properties: {
        status: { enum: ['complete', 'hard-stop', 'questions'] },
        artifactPath: { type: 'string' },
        terminal: { type: 'object' },
        residual: { type: 'array' },
        questions: STAGE_QUESTIONS,
        hardStopReason: { type: 'string' },
        sliceWriteBack: { type: 'object', properties: { ok: { type: 'boolean' }, wrote: { type: 'array', items: { type: 'string' } }, note: { type: 'string' } } },
      },
    },
    // The slice-status mirror that the verify agent did as its last step.
    sliceWriteBack: { type: 'object', properties: { ok: { type: 'boolean' }, wrote: { type: 'array', items: { type: 'string' } }, note: { type: 'string' } } },
    stopReason: { type: 'string' },
    artifactPath: { type: 'string' },
    terminal: {
      type: 'object',
      properties: {
        statusField: { type: 'string' },   // plan/implement → complete | awaiting-input
        convergence: { type: 'string' },    // verify → not-needed | converged | escalated
        result: { type: 'string' },         // verify → pass | fail | partial | blocked-runtime-evidence-missing
        verdict: { type: 'string' },        // review → ship | ship-with-caveats | dont-ship
        blockerCount: { type: 'number' },   // review → metric-findings-blocker (OPEN)
        couldNotFixBlockers: { type: 'number' },   // review → BLOCKER findings set could-not-fix
        // verify → user-observable ACs DEFERRED because the environment genuinely
        // could not produce runtime evidence (each written as verify/_deferrals.md's
        // `interactive-verification: deferred` escape hatch + registered in
        // 00-index.md runtime-evidence-deferrals; /wf ship later blocks on them).
        // `probe` is the literal capability-probe command + one-line output tail the
        // subagent executed THIS run to establish the wall (attempt-before-declare —
        // section "Attempt before declare" of verify/_deferrals.md). A deferral with no probe is challenged by
        // probeGaps()/driveVerify with one corrective re-run before it is accepted.
        deferrals: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              ac: { type: 'string' },
              reason: { type: 'string' },
              probe: { type: 'string' },
            },
          },
        },
        // verify → TRUE if any AC still fails / is partially met for a CODE reason
        // (the behavior is wrong) after the fix round — as opposed to merely lacking
        // un-producible runtime evidence. This is the load-bearing distinction: a
        // substantive residual still HARD-STOPs; a pure-deferral residual does not.
        substantiveResidual: { type: 'boolean' },
        // verify → the failing items that a decision accepts: { item, by } where by is the id of a
        // live decision, 'delegate' for a delegate accept, or 'person' when the answer of the
        // person accepts the slice with its items. An accepted item is cleared.
        acceptedItems: {
          type: 'array',
          items: { type: 'object', required: ['item', 'by'], properties: { item: { type: 'string' }, by: { type: 'string' } } },
        },
        // verify → every item that still fails after the fix rounds, accepted or not ([] when none).
        failingItems: { type: 'array', items: { type: 'string' } },
        // verify → the verify record as it stands when the agent returns: its status, result,
        // accepted-by and accepted-items, and acceptHeld (record stage-done verify ran with no
        // refusal, so the decision store holds the accept). The driver falls back to it when the
        // terminal does not clear (recordAccepted).
        record: {
          type: 'object',
          properties: {
            status: { type: 'string' },
            result: { type: 'string' },
            acceptedBy: { type: 'string' },
            acceptedItems: { type: 'array', items: { type: 'string' } },
            acceptHeld: { type: 'boolean' },
          },
        },
      },
    },
    // Recorded autonomous calls. Every entry MUST carry a `class` stamp
    // (implementation-detail | intent-bearing) per _decision-classes.md; an entry
    // that resolves a specific AC also carries { ac, classification }, and THAT
    // classification is canonical over anything the driver would re-derive.
    decisions: {
      type: 'array',
      items: {
        type: 'object',
        // class is required (rules.js, _decision-classes.md): an unstamped decision cost a corrective
        // classify agent (verify.mjs classifyDecisions), which now serves results of older drivers only.
        required: ['decision', 'class'],
        properties: {
          decision: { type: 'string' },
          class: { enum: ['implementation-detail', 'intent-bearing'] },
          // A doubtful decision that the stage settled because it can be undone inside the packet.
          contested: { type: 'boolean' },
          ac: { type: 'string' },
          classification: { type: 'string' },
          // The standing key whose answer settled a held question with no ask (decide hold --class).
          standingKey: { type: 'string' },
          slice: { type: 'string' },
        },
      },
    },
    // Deferred / could-not-fix notes that are NOT deferrals. A deferral lives
    // in terminal.deferrals[] once, with its probe; duplicating it here is what the
    // one-writer-per-fact rule now forbids (the driver still tolerates the old shape
    // when it appears, so a stale subagent can't false-stop a compliant slice).
    residual: {
      type: 'array',
      items: {
        type: 'object',
        required: ['reason'],
        properties: {
          ac: { type: 'string' },
          reason: { type: 'string' },
          probe: { type: 'string' },
          slice: { type: 'string' },
        },
      },
    },
    // Errors this subagent hit AND RECOVERED FROM (tool errors, rejected
    // writes, schema retries). Self-reported because the script cannot see a
    // subagent's tool history. A run that says "0 errors" while its agents were
    // quietly retrying is lying, and this is the field that stops it.
    errors: {
      type: 'array',
      items: {
        type: 'object',
        properties: { what: { type: 'string' }, recovered: { type: 'boolean' } },
      },
    },
    hardStopReason: { type: 'string' },
    // A stop caused by a fault of wf itself (a command that fails against its own docs, a missing
    // option), not by the project: the run end files it as a report of wf.
    wfBug: { type: 'object', properties: { title: { type: 'string' }, body: { type: 'string' } } },
    // Standing steering — the stage artifact's `steering-honored:` list, returned so the
    // hand-back can show it, and the entry a steering stop names.
    steeringHonored: { type: 'array', items: { type: 'string' } },
    steeringConflict: { type: 'string' },
  },
}

const FINDINGS_SCHEMA = {
  type: 'object',
  required: ['findings'],
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'severity', 'file', 'issue', 'scenario'],
        // The finding shape of the findings ledger (_findings-ledger.md), plus a run-local id.
        properties: {
          id: { type: 'string' },
          dimension: { type: 'string' },
          severity: { enum: ['BLOCKER', 'HIGH', 'MED', 'LOW', 'NIT'] },
          file: { type: 'string' },
          line: { type: 'string' },
          issue: { type: 'string' },
          confidence: { type: 'string' },
          evidence: { type: 'string' },
          // The failing input or interleaving and its path, with file:line. A finding without it is dropped.
          scenario: { type: 'string' },
          fix: { type: 'string' },
          preExisting: { type: 'boolean' },
          changesAcceptance: { type: 'boolean' },
          // The key of the project rule whose check the line breaks: the project-rules rubric only.
          rule: { type: 'string' },
        },
      },
    },
    // What the scout worked through, and what it could not check: an empty list of findings with an
    // empty checked list reads as "did not look".
    checked: { type: 'array', items: { type: 'string' } },
    notChecked: { type: 'array', items: { type: 'object', properties: { what: { type: 'string' }, why: { type: 'string' } } } },
    // The open findings of its dimension that the scout checked again and found gone, with the reason.
    cleared: { type: 'array', items: { type: 'object', required: ['id', 'reason'], properties: { id: { type: 'string' }, reason: { type: 'string' } } } },
  },
}

const RUBRIC_SELECTION = {
  type: 'object',
  required: ['rubrics'],
  properties: {
    rubrics: {
      type: 'array',
      items: {
        type: 'object',
        required: ['rubric', 'file'],
        properties: {
          rubric: { type: 'string' },
          file: { type: 'string' },   // relative to the reference root: review/<name>.md or design/<audit|critique>.md
          focus: { type: 'string' },  // alias section to read; empty = the whole rubric
          reason: { type: 'string' },
        },
      },
    },
    // true iff the store held a live steer entry when this agent read it — the driver then adds the
    // steering-compliance scout. Read at review time, so a mid-run edit counts.
    steeringPresent: { type: 'boolean' },
    // The stop-request check runs here, at the review boundary, before any scout starts.
    stopped: { type: 'boolean' },
    stopReason: { type: 'string' },
    // The files of the work packet: the changed files, and the files that call, import or test
    // the changed code. The scouts look only there, and the merge drops a finding elsewhere.
    affectedFiles: { type: 'array', items: { type: 'string' } },
    // The leads of the verify records for the correctness scout: the flaky count, the adversarial
    // failures and the friction notes, one short line each.
    verifyLeads: { type: 'array', items: { type: 'string' } },
  },
}

const VERDICT_SCHEMA = {
  type: 'object',
  required: ['refuted'],
  properties: { refuted: { type: 'boolean' }, reason: { type: 'string' } },
}
// The verdicts of one grouped refuter.
const REFUTE_GROUP = {
  type: 'object',
  required: ['verdicts'],
  properties: {
    verdicts: {
      type: 'array',
      items: { type: 'object', required: ['id', 'refuted'], properties: { id: { type: 'string' }, refuted: { type: 'boolean' }, reason: { type: 'string' } } },
    },
  },
}

// ---------------------------------------------------------------------------
// BOUNDED RE-VERIFY. A terminal-clean slice whose only residue is an open deferral
// gets a WALL PROBE: `wf.mjs defer check` runs the recorded clearing-probes in code,
// nothing else. If a wall fell, the evidence is now producible and a full verify is
// warranted — with a reason the driver can name. If the walls still stand, the slice
// needs no further work this run.
// ---------------------------------------------------------------------------
const WALL_PROBE_RESULT = {
  type: 'object',
  required: ['walls'],
  properties: {
    walls: {
      type: 'array',
      items: {
        type: 'object',
        required: ['ac', 'stands'],
        properties: {
          ac: { type: 'string' },
          stands: { type: 'boolean' },   // false = the wall fell; the evidence is producible now
          probe: { type: 'string' },     // literal command + one-line output tail, run THIS round
          note: { type: 'string' },
        },
      },
    },
    // The driver escalates to a full re-verify only for a reason it can NAME. A
    // subagent that finds the artifacts contradict the index says so here.
    escalateReason: { type: 'string' },
  },
}

// The plan check of a slice whose plan was written before code changed under it: a read-only agent.
const PLAN_CHECK_RESULT = {
  type: 'object',
  required: ['stale'],
  properties: {
    stale: {
      type: 'array',
      items: { type: 'object', required: ['slice', 'reason'], properties: { slice: { type: 'string' }, reason: { type: 'string' } } },
    },
  },
}

const ROSTER_NOW = {
  type: 'object',
  required: ['slices'],
  properties: {
    // The number of slices that the status output gives: fewer copied rows make the read unusable.
    total: { type: ['integer', 'null'] },
    slices: {
      type: 'array',
      items: {
        type: 'object',
        required: ['slice'],
        properties: {
          slice: { type: 'string' },
          roster: { type: ['string', 'null'] },
          dependsOn: { type: 'array', items: { type: 'string' } },
          // A slice added during the run is driven only when it has no stage record yet (fresh)
          // and its design gate holds (uxImpact none, or the design of the slug is settled).
          fresh: { type: 'boolean' },
          uxImpact: { type: ['string', 'null'] },
          complexity: { type: ['string', 'null'] },
          estimatedSteps: { type: ['integer', 'null'] },
          // An issue carried into the slice, or a change of its criteria (a split, a merge), after
          // its plan: the plan is refreshed before the implement.
          carriedAt: { type: ['string', 'null'] },
          planAt: { type: ['string', 'null'] },
          // A change set or the person added or removed the slice during the run (`change set 3`).
          changedBy: { type: ['string', 'null'] },
        },
      },
    },
    // The open issues of the talk (talk read --issues): the placer of the run is this driver.
    issues: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string' }, by: { type: 'string' }, text: { type: 'string' },
          refs: { type: 'array', items: { type: 'string' } },
          placed: { type: ['object', 'null'] },
          refused: { type: 'array' },
          // The person answered the question held for it: it is placed again now.
          answered: { type: 'boolean' },
          // Its kind, and the stage that it blocks: the queue takes them first (issues.mjs issueOrder).
          issueKind: { type: 'string' },
          blockingStage: { type: 'string' },
        },
      },
    },
    // The stop-request check between two slices: the driver starts no further stage on a stop.
    stop: { type: 'boolean' },
    stopReason: { type: 'string' },
  },
}
// FIDELITY_RESULT — the fidelity look of a slice after its implement (stages.mjs fidelityLook).
const FIDELITY_RESULT = {
  type: 'object',
  required: ['onTrack'],
  properties: {
    onTrack: { type: 'boolean' },
    items: {
      type: 'array',
      items: { type: 'object', properties: { item: { type: 'string' }, evidence: { type: 'string' }, action: { type: 'string' }, unsure: { type: 'boolean' } } },
    },
    // The talk post that told the stage of the drift, when there was one.
    posted: { type: ['string', 'null'] },
  },
}
const INVESTIGATED = {
  type: 'object',
  required: ['ok'],
  properties: { ok: { type: 'boolean' }, record: { type: 'string' }, note: { type: 'string' } },
}
const PLACED = {
  type: 'object',
  required: ['results'],
  properties: {
    results: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string' }, status: { type: ['string', 'null'] }, rung: { type: ['string', 'number', 'null'] },
          target: { type: ['string', 'null'] }, action: { type: ['string', 'null'] }, why: { type: ['string', 'null'] },
          already: { type: 'boolean' }, waiting: { type: ['string', 'null'] }, error: { type: ['string', 'null'] },
        },
      },
    },
  },
}

// pairCheck() — whether the plans of two slices share a file. Code compares the lists; the
// agent only runs the command, because this script reads no file itself.
const PAIR_CHECK = {
  type: 'object',
  required: ['known', 'shared'],
  properties: { known: { type: 'boolean' }, shared: { type: 'array', items: { type: 'string' } } },
}

// mergeSide() — the merge stage: merge the side branch of a slice with a merge commit, and remove
// the copy. A conflict is resolved so that the change of each side holds. A merge that cannot be
// made is aborted and reported: the driver stops with the branch kept, so no fix is left behind.
// `head` is the commit the checkout is on after the merge: the next verify behind starts there.
// `owed`: the names of the owed passes that step check --owe printed; `owedNone`: it owed none,
// because the slice has no check. The driver reads the owe from these alone.
// FIX_RESULT — one fixer of a fan-out: its branch and copy, and what it fixed or could not fix.
const FIX_RESULT = {
  type: 'object',
  required: ['ok'],
  properties: {
    ok: { type: 'boolean' }, branch: { type: 'string' }, worktree: { type: 'string' }, head: { type: 'string' },
    fixed: {
      type: 'array',
      items: { type: 'object', required: ['id'], properties: { id: { type: 'string' }, commit: { type: 'string' }, check: { type: 'string' }, method: { type: 'string' }, regressionTest: { type: 'string' } } },
    },
    couldNotFix: { type: 'array', items: { type: 'object', required: ['id'], properties: { id: { type: 'string' }, reason: { type: 'string' } } } },
    note: { type: 'string' },
  },
}

const MERGE_RESULT = {
  type: 'object',
  required: ['ok'],
  properties: {
    ok: { type: 'boolean' }, merged: { type: 'boolean' }, conflicts: { type: 'array', items: { type: 'string' } },
    resolved: { type: 'array', items: { type: 'string' } }, regenerate: { type: 'array', items: { type: 'string' } },
    note: { type: 'string' }, head: { type: 'string' },
    owed: { type: 'array', items: { type: 'string' } }, owedNone: { type: 'boolean' },
  },
}

// CHECKPOINT_RESULT — the charter fidelity checkpoint's structured return.
const CHECKPOINT_RESULT = {
  type: 'object',
  required: ['commitments'],
  properties: {
    commitments: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'status'],
        properties: {
          id: { type: 'string' },
          status: { enum: ['honored', 'at-risk', 'broken'] },
          note: { type: 'string' },
        },
      },
    },
    summary: { type: 'string' },
    // Standing steering — the steer entries (read fresh by the checkpoint) that the built
    // code contradicts. A 'veto' violation stops the run; a 'preference' one is surfaced.
    steeringViolations: {
      type: 'array',
      items: {
        type: 'object',
        required: ['entry', 'kind'],
        properties: {
          entry: { type: 'string' },
          kind: { enum: ['veto', 'preference'] },
          note: { type: 'string' },
        },
      },
    },
  },
}


// SHIP_RESULT — the unattended ship agent: shipped, or the hard stop that stopped it, with each
// choice it settled for the person and each step that ran.
const SHIP_RESULT = {
  type: 'object',
  required: ['shipped'],
  properties: {
    shipped: { type: 'boolean' },
    stoppedAt: { type: 'string' },
    reason: { type: 'string' },
    choices: { type: 'array', items: { type: 'object', required: ['key', 'answer'], properties: { key: { type: 'string' }, answer: { type: 'string' }, by: { type: 'string' } } } },
    done: { type: 'array', items: { type: 'string' } },
    mergeSha: { type: 'string' },
    releaseTag: { type: 'string' },
  },
}

const RUN_END_RESULT = {
  type: 'object',
  required: ['ended'],
  properties: { ended: { type: 'boolean' }, worktreesKept: { type: 'array', items: { type: 'string' } } },
}
// --- module: gates ---
// The answer of the person accepted the slice with its failing items: verify lists each of them
// in terminal.acceptedItems with by 'person', or with by the id of the decision that accepts them.
// A decision id counts when it is an answer that reached this stage (`answered`, with each of its
// `all`), or when the verify record names it in accepted-by and the decision store holds it
// (terminal.record, see recordAccepted): an answer the person gave while the verify agent waited on
// its held question reaches the store, not the answers that the chain started with.
function personAccepted(t, { answered = null, record = null } = {}) {
  if (!t || !Array.isArray(t.acceptedItems)) return false
  // An accept of some items never clears the ones that the verify still calls failing.
  if (Array.isArray(t.failingItems) && notAccepted(t.failingItems, t.acceptedItems.map(a => a && a.item)).length) return false
  const ids = new Set([answered && answered.id, ...((answered && Array.isArray(answered.all)) ? answered.all.map(x => x && x.id) : [])].filter(Boolean).map(String))
  const rec = record || t.record || null
  const held = (by) => recordAccepted(rec) && String(rec.acceptedBy).trim() === by
  return t.acceptedItems.some(a => {
    const by = String((a && a.by) || '').trim()
    if (!by) return false
    if (by === 'person') return !!answered || held('person')
    return /^D-\d+$/.test(by) && (ids.has(by) || held(by))
  })
}

// recordAccepted() — the verify record, as the verify agent read it when it returned
// (terminal.record), says a held decision accepted the slice: status complete, accepted-by set,
// accepted-items not empty, no bare blocked-runtime-evidence-missing, and `record stage-done verify`
// ran with no refusal (acceptHeld: its gate checks the accept against the decision store) and named no
// failing item that the accept leaves open. The same
// record clears the slice for orient and for record stage-done, so the driver never sends it back.
function recordAccepted(rec) {
  if (!rec || typeof rec !== 'object') return false
  const items = Array.isArray(rec.acceptedItems) ? rec.acceptedItems.filter(i => String(i ?? '').trim()) : []
  return String(rec.status || '') === 'complete' && !!String(rec.acceptedBy || '').trim() && items.length > 0 &&
    rec.acceptHeld === true && String(rec.result || '') !== 'blocked-runtime-evidence-missing'
}

// behindPassed() — the verify that ran behind, at the last commit of its slice, settles the slice:
// a clean result whose deferrals carry their probe receipts, or a partial whose failing items a
// decision accepted (in its terminal, or in the verify record on a held accept, or on the answer
// that reached it), as driveVerify accepts it. Such a slice is not verified again because the next
// slice moved the branch: when fix commits join the tip, its checks are owed passes of the stage that verifies next.
function behindPassed(raw, priorDeferrals, answered = null) {
  if (!raw || raw.status === 'stopped' || raw.status === 'questions' || (answered && raw.routeBack)) return false
  const t = raw.terminal || {}
  if (recordAccepted(t.record)) return true
  if (answered && personAccepted(t, { answered })) return true
  return raw.status === 'complete' && verifyClean(t, raw.residual) && probeGaps(t, raw.residual, notRuntimeAcs(raw, priorDeferrals)).length === 0
}

// What did not pass in a verify result, for the verify that runs after it: its residual items and
// its stop reason, at most 20.
function failedItems(raw) {
  if (!raw) return []
  return [
    ...(Array.isArray(raw.residual) ? raw.residual.map(d => d && (d.ac ? `${d.ac}${d.reason ? `: ${d.reason}` : ''}` : d.item || d.reason)).filter(Boolean) : []),
    ...(raw.hardStopReason ? [raw.hardStopReason] : []),
  ].slice(0, 20)
}

// evaluateGate() — defensive double-check that a 'complete' status is backed by
// terminal fields that actually clear the gate (catches a subagent mis-report).
function evaluateGate(stage, res) {
  const t = (res && res.terminal) || {}
  if (stage === 'verify') {
    return verifyClean(t, res && res.residual) || recordAccepted(t.record) ? 'proceed' : 'hard-stop'   // same rule as driveVerify — deferral-only partial or held accept proceeds
  }
  if (stage === 'review') {
    // The review fixes every finding itself: only a BLOCKER that it could not fix stops the run.
    if (typeof t.couldNotFixBlockers === 'number') return t.couldNotFixBlockers === 0 ? 'proceed' : 'hard-stop'
    return REVIEW_CLEAN_VERDICTS.includes(t.verdict) && (t.blockerCount || 0) === 0 ? 'proceed' : 'hard-stop'
  }
  return res && res.status === 'complete' ? 'proceed' : 'hard-stop'   // plan / implement / shape
}

// collectDeferrals() — gather the runtime-evidence deferrals every verify stage
// recorded, across whichever shape this outcome took (slice mode → outcome.ran;
// slug mode → outcome.results[].ran). They are the run's ship-blocking residue:
// the hand-back names them so the user knows what /wf ship will refuse until a
// /wf probe (or a re-verify in a capable environment) clears each one.
function collectDeferrals(o) {
  const out = []
  const seen = new Set()
  const push = (slice, ac, reason, probe) => {
    if (!ac) return
    // acKey-normalized so a labeled terminal copy and a bare residual copy of the
    // same AC count once (same normalization probeGaps uses).
    const key = `${slice || ''}::${acKey(ac)}`
    if (seen.has(key)) return
    seen.add(key)
    // `probe` (the capability-probe receipt) rides through to the ship-block hand-back so
    // /wf ship's block list and the run summary show RECEIPTED deferrals — omitted when absent.
    out.push(probe ? { slice, ac, reason, probe } : { slice, ac, reason })
  }
  for (const r of stageResults(o)) {
    if (!r || r.stage !== 'verify') continue
    const t = r.terminal || {}
    if (Array.isArray(t.deferrals)) for (const d of t.deferrals) push(r.slice || (d && d.slice), d && d.ac, d && d.reason, d && d.probe)
    // Verify subagents sometimes park the deferral in the sibling residual[] instead of
    // terminal.deferrals[] (the same mis-placement verifyClean now tolerates). Surface
    // those too — entries carrying an `ac` — so the run's ship-block hand-back isn't
    // blind to a mis-placed deferral. Enforcement is the 00-index registry the subagent
    // writes regardless of array; this only keeps the run summary honest. Dedup by
    // (slice, ac) so a deferral recorded in BOTH arrays counts once.
    if (Array.isArray(r.residual)) for (const d of r.residual) if (d && d.ac) push(r.slice || d.slice, d.ac, d.reason, d.probe)
  }
  return out
}

// ---------------------------------------------------------------------------
// A FAIL SURVIVES INTO THE OUTCOME.
// The v9.134-era conflation ran the other way: verify recorded two ACs as
// substantive FAILS with zero deferrals, and the driver's outcome listed them as
// deferrals. A deferral is a promise that evidence is missing; a fail is a
// statement that the behavior is wrong. Reporting the second as the first tells the
// user to go collect evidence for a defect. So the run report carries verify's
// recorded fail semantics explicitly, beside the deferrals, never merged into them.
// ---------------------------------------------------------------------------
function collectSubstantiveFailures(o) {
  const out = []
  for (const r of stageResults(o)) {
    if (!r || r.stage !== 'verify') continue
    const t = r.terminal || {}
    if (t.result === 'fail' || t.substantiveResidual === true) {
      out.push({ slice: r.slice || null, result: t.result || null, substantiveResidual: t.substantiveResidual === true, artifactPath: r.artifactPath || null })
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// HONEST ERROR ACCOUNTING. One run reported "0 errors" while 6 of 15
// subagents had hit recovered tool errors, including schema rejections refilled
// with ""/"n-a" junk. Two sources, both available to this script:
//   • self-reported: each subagent returns the errors it recovered from (the
//     script cannot see a subagent's tool history, so it asks).
//   • driver-observed: an agent() that returns null died or was skipped — that is
//     a FATAL error for that step, and the run already knows it.
// The count alone is this plan's scope. The junk-value schema refills are the
// EVIDENCE-SCHEMA-CONTRACT's surface (stage-conditional required fields) and are
// cited there, not redefined here.
// ---------------------------------------------------------------------------
function collectSubagentErrors(o) {
  const agents = []
  let recovered = 0
  let fatal = 0
  const consider = (r) => {
    if (!r) { fatal++; agents.push({ agent: '(a subagent returned nothing — skipped or died after retries)', fatal: true }); return }
    const errs = Array.isArray(r.errors) ? r.errors : []
    if (!errs.length) return
    recovered += errs.length
    agents.push({ agent: `${r.stage || '?'}${r.slice ? ':' + r.slice : ''}`, recovered: errs.length, what: errs.map(e => (e && e.what) || '').filter(Boolean) })
  }
  for (const r of stageResults(o)) consider(r)
  if (!recovered && !fatal) return null
  return { recovered, fatal, agents }
}

// deferralPressure() — the hand-back rollup of deferrals. Combines the OPEN prior deferrals orient read
// from 00-index (recorded by earlier runs) with THIS run's new deferrals into one pressure
// headline: { open, oldestDeferredAt, repeatWalls }. It makes the standing pile visible in
// every yolo hand-back instead of only inside artifacts — the bot-backend pattern (the same
// 22–24 live-voice ACs deferred run after run with no escalating visibility). Visibility
// only: NO new gate (plan.md's repeat-deferral tripwire already governs retirement).
// oldestDeferredAt is lexicographic-min over ISO-8601 strings (= chronological); yolo scripts
// have no clock, so only prior entries (read from disk) carry a date. Returns null when empty.
function deferralPressure(priorDeferrals, runDeferrals) {
  const prior = Array.isArray(priorDeferrals) ? priorDeferrals : []
  const run = Array.isArray(runDeferrals) ? runDeferrals : []
  if (!prior.length && !run.length) return null
  const seen = new Set()
  let open = 0, repeatWalls = 0, oldestDeferredAt = null
  const consider = (slice, key, deferredAt, repeatOf) => {
    const k = `${slice || ''}::${key || ''}`
    if (seen.has(k)) return
    seen.add(k)
    open++
    if (repeatOf) repeatWalls++
    if (deferredAt && (!oldestDeferredAt || String(deferredAt) < String(oldestDeferredAt))) oldestDeferredAt = deferredAt
  }
  // One key for both sides: the AC when the entry names one, else its reason. A ledger entry and
  // this run's copy of the same deferral count once. A ledger entry whose wall the code owns is no
  // runtime-evidence deferral (the same rule as reconcileDeferrals), so it adds no pressure.
  const keyOf = (d) => (d && d.ac) ? acKey(d.ac) : (d && d.reason)
  for (const d of prior) {
    if (d && !isRuntimeEvidenceClass(d.classification || d.wallOwnership)) continue
    consider(d && d.slice, keyOf(d), d && d.deferredAt, d && d.repeatOf)
  }
  for (const d of run) consider(d && d.slice, keyOf(d), null, null)
  return { open, oldestDeferredAt, repeatWalls }
}

// clearingTripwire() — the tripwire rollup. orient ran each open deferral's recorded
// `clearing-probe` (one bounded command apiece) and reported whether the event
// looks satisfied. This turns the hits into a hand-back line. It is a TRIPWIRE and
// nothing more: no deferral is cleared, no index is edited, no gate moves. The
// probe stage still owns evidence — this only ensures that an event which has
// quietly come true gets NOTICED, instead of an AC shipping uncleared while its
// emulator sat booted on the same screen.
function clearingTripwire(priorDeferrals) {
  const hits = (priorDeferrals || []).filter(d => d && d.clearingProbeHit === true)
  if (!hits.length) return null
  return hits.map(d => ({
    slice: d.slice || null,
    ac: d.ac || null,
    clearingEvent: d.clearingEvent || null,
    clearingProbe: d.clearingProbe || null,
  }))
}




// ownRouteBack() — an implement or a verify that stopped and asks for a new plan on its own word, with
// no answer that the driver passed to it: the slice gets one new plan in this run (chain.mjs).
function ownRouteBack(stage, res) {
  return !!res && (stage === 'implement' || stage === 'verify') && res.status === 'hard-stop' && res.routeBack === 'plan'
}

// fixRoundLeft() — whether a verify that returned 'hard-stop' stopped for a code reason only: an
// acceptance criterion still fails after its fix round. A steering conflict, a question for the
// person, a route back, missing evidence that was not deferred, or an accepted verify is not fixed
// by another round.
function fixRoundLeft(res) {
  if (!res || res.status !== 'hard-stop' || res.routeBack || res.transient || res.accepted === true) return false
  // A record that a held decision accepted is never sent back to implement.
  if (res.terminal && recordAccepted(res.terminal.record)) return false
  if (res.steeringConflict && String(res.steeringConflict).trim()) return false
  if (/^\s*steering\b/i.test(String(res.hardStopReason || ''))) return false
  if (Array.isArray(res.questions) && res.questions.length) return false
  const t = res.terminal
  if (!t || typeof t !== 'object' || t.result === 'blocked-runtime-evidence-missing') return false
  if (verifyClean(t, res.residual)) return false
  return t.substantiveResidual === true || t.convergence === 'escalated' || t.result === 'fail' || t.result === 'partial'
}
// --- module: digest ---
function touchesCharter(results, charter) {
  const ids = (charter || []).map(c => c && c.id).filter(Boolean)
  return (results || []).some(r => ((r && r.decisions) || []).some(d => d && (d.class === 'intent-bearing' ||
    ids.some(id => String(d.decision || '').split(/[^A-Za-z0-9]+/).includes(id)))))
}

// sliceTable() — the run-end digest of the hand-back: a markdown table with one row per slice and
// one cell per stage, the status of the stage and a link to its record. The slug-wide review is a
// row of its own. Null when no stage ran.
function sliceTable(o) {
  const order = ['plan', 'implement', 'verify', 'review']
  const rows = new Map()
  for (const r of stageResults(o)) {
    if (!r || !order.includes(r.stage)) continue
    const key = r.slice || 'slug-wide'
    if (!rows.has(key)) rows.set(key, {})
    const status = r.skipped ? 'skipped' : (r.status || '?')
    rows.get(key)[r.stage] = r.artifactPath ? `${status} ([record](${r.artifactPath}))` : status
  }
  if (!rows.size) return null
  return [`| slice | ${order.join(' | ')} |`, `|${'---|'.repeat(order.length + 1)}`,
    ...[...rows].map(([s, cells]) => `| ${s} | ${order.map(st => cells[st] || '-').join(' | ')} |`)].join('\n')
}

// steeringDigest() — the hand-back's steering line: what each stage said it honored,
// the stages that stopped on a steering conflict, and the checkpoint violations.
// Null when nothing in the run reported steering (no steer entry, or no entry applied).
function steeringDigest(o) {
  const stages = stageResults(o)
  const honored = []
  const conflicts = []
  for (const r of stages) {
    if (!r) continue
    for (const h of r.steeringHonored || []) {
      if (h && String(h).trim()) honored.push({ slice: r.slice || null, stage: r.stage, honored: String(h).trim() })
    }
    if (r.steeringConflict && String(r.steeringConflict).trim()) {
      conflicts.push({ slice: r.slice || null, stage: r.stage, entry: String(r.steeringConflict).trim() })
    }
  }
  const violations = ((o && o.charterCheckpoints) || [])
    .flatMap(cp => ((cp && cp.steeringViolations) || []).map(v => ({ throughSlice: cp.throughSlice, ...v })))
  if (!honored.length && !conflicts.length && !violations.length) return null
  return { honored, conflicts, violations }
}

// decisionDigest() — the end-of-run rollup. Groups EVERY autonomous decision the run
// recorded (across all chains) by its class stamp (`class: implementation-detail`), so the
// human's post-run inspection is one structured section, not twelve artifacts. An
// intent-bearing stamp on an autonomous record is the tell that the policy overstepped —
// surfaced under `intentBearing` so it can't hide. Pure, like the other rollups.
// `unclassified` IS A GAP, NOT A CLASS. The old shape defaulted a missing
// stamp to 'unclassified', counted it as just another bucket, and let the headline
// "intent-bearing: 0" absorb it. But an unclassified decision is precisely a
// decision nobody has checked for intent — folding it into the zero inverts what
// the number means. So it is counted separately, it never lands in `byClass`, and
// the guarantee it qualifies is stated: 'exact' when everything is classified,
// 'suspect' when anything is not.
function decisionDigest(o) {
  const stages = stageResults(o)
  const groups = {}
  let total = 0
  const intentBearing = []
  const unclassified = []
  for (const r of stages) {
    for (const d of (r && r.decisions) || []) {
      if (!d) continue
      total++
      const cls = d.class && String(d.class).trim()
      if (!cls) {
        unclassified.push({ slice: r.slice, stage: r.stage, decision: d.decision || d.what || d.summary || '' })
        continue
      }
      groups[cls] = (groups[cls] || 0) + 1
      if (cls === 'intent-bearing') intentBearing.push({ slice: r.slice, stage: r.stage, decision: d.decision || d.what || d.summary || '' })
    }
  }
  if (!total) return null
  return {
    total,
    byClass: groups,
    intentBearing,
    unclassified,
    // The doubtful decisions that a stage settled because they can be undone inside the packet.
    contested: stages.flatMap(r => ((r && r.decisions) || [])
      .filter(d => d && d.contested === true).map(d => ({ slice: r.slice, stage: r.stage, decision: d.decision || '' }))),
    // The load-bearing qualifier. 'suspect' means the run cannot honestly claim
    // zero intent-bearing escapes — some decisions were never checked.
    intentBearingGuarantee: unclassified.length ? 'suspect' : 'exact',
  }
}

// The held questions that a standing answer settled with no ask, each with the command that makes
// its key asked again.
function standingSettledOf(o) {
  const out = []
  for (const r of stageResults(o)) {
    for (const d of (r && r.decisions) || []) {
      const key = d && typeof d.standingKey === 'string' ? d.standingKey.trim() : ''
      if (!key) continue
      out.push({ slice: r.slice || null, stage: r.stage || null, key, decision: d.decision || '', revoke: `/wf project standing, then ask about ${key} again` })
    }
  }
  return out
}

// The verify items that a decision accepted this run, from every verify result: the person's
// answer (by 'person'), a live decision (by its id), or a delegate accept (by 'delegate').
function acceptedResiduals(o) {
  const out = []
  for (const r of stageResults(o)) {
    const t = (r && r.terminal) || {}
    for (const a of Array.isArray(t.acceptedItems) ? t.acceptedItems : []) {
      if (a && a.item) out.push({ slice: r.slice || null, item: String(a.item), by: String(a.by || '?') })
    }
  }
  return out
}
// --- module: roster ---
// Liveness of the PREVIOUS driver, judged in code from the journal entries orient reports.
// The yardstick is the run's own cadence: past its longest inter-entry gap (and a 20-minute
// floor, so a run with one slow first agent is not called dead), a newest entry that is an
// agent-start means that agent never returned and its writes may be half-finished
// (presumedDead); a newest agent-end means every agent returned (stoppedCleanly). Entries
// of THIS run (ownRunId) are excluded: orient writes its own heartbeat before it reads.
// An unparseable clock yields neither verdict — a journal that exists proves nothing.
function judgeLiveness(journal, ownRunId) {
  if (!journal || journal.present !== true || !Array.isArray(journal.entries)) return { present: false }
  const all = journal.entries
    .filter(e => e && typeof e.at === 'string' && !Number.isNaN(Date.parse(e.at)) && (!ownRunId || e.run !== ownRunId))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
  if (!all.length) return { present: false }
  const newest = all[all.length - 1]
  const entries = newest.run ? all.filter(e => e.run === newest.run) : all
  let longestGapMinutes = 0
  for (let i = 1; i < entries.length; i++) {
    longestGapMinutes = Math.max(longestGapMinutes, (Date.parse(entries[i].at) - Date.parse(entries[i - 1].at)) / 60000)
  }
  const now = Date.parse(journal.nowAt || '')
  // No clock from orient: the age of the newest entry is unknown, so no verdict is made from it.
  const clockUnknown = Number.isNaN(now)
  const minutesSinceLastEntry = Number.isNaN(now) ? 0 : Math.max(0, (now - Date.parse(newest.at)) / 60000)
  const quiet = !Number.isNaN(now) && minutesSinceLastEntry > Math.max(longestGapMinutes, 20)
  const out = {
    present: true,
    runId: newest.run || journal.runId || '',
    lastEntryAt: newest.at,
    lastEvent: newest.event || '',
    lastStage: newest.stage || '',
    lastSlice: newest.slice || '',
    minutesSinceLastEntry,
    longestGapMinutes,
    clockUnknown,
    presumedDead: quiet && newest.event === 'agent-start',
    stoppedCleanly: quiet && newest.event === 'agent-end',
  }
  if (newest.event === 'agent-end' && newest.status) out.lastStatus = newest.status
  return out
}

// orientGaps() — the checks of orient's result that the run cannot go on without. A strategy that
// is not one of the three is read as one that takes no commits: no work runs beside other work. A
// design gate that orient did not report is not settled. Returns { stop, route, notes }; it also
// sets idx.branch.commits and idx.designSettled to the values the run uses.
function orientGaps(idx) {
  const notes = []
  const b = idx.branch || (idx.branch = {})
  const strategy = String(b.strategy || '')
  if (!['dedicated', 'shared', 'none'].includes(strategy)) notes.push(`branch-strategy '${strategy || '(none)'}' is not dedicated, shared or none: no work runs beside other work in this run`)
  b.commits = strategy === 'dedicated' || strategy === 'shared'
  if (typeof idx.designSettled !== 'boolean') { notes.push('orient did not report the design gate: a slice added with a ux-impact other than none waits for the next run'); idx.designSettled = false }
  if (idx.priorRun && idx.priorRun.present === true && idx.priorRun.clockUnknown === true) notes.push('no clock from orient; the liveness of the previous driver is unknown')
  if (strategy === 'dedicated' && !String(b.target || '').trim()) {
    return { stop: 'strategy dedicated has no target branch', route: 'set the branch of the workflow in 00-index.md (or set branch-strategy to shared)', notes }
  }
  if (!String(b.base || '').trim()) {
    return { stop: 'no base branch: the index records no base-branch and the repository has no default branch', route: 'set base-branch in 00-index.md', notes }
  }
  return { stop: null, route: '', notes }
}

// settleAccepted() — the status judged in code whether the accept of a verify closed it
// (verifyAccepted); it outranks the stage marks that orient wrote. A slice that routes back is left.
function settleAccepted(slices) {
  for (const s of slices || []) {
    if (!s || !s.stages || typeof s.verifyAccepted !== 'boolean' || s.routeBack === 'plan') continue
    s.stages.verify = s.verifyAccepted ? 'done' : 'todo'
    const open = Object.values(s.stages).includes('todo')
    if (!open) s.reverifyReason = 'none'
    else if (!s.verifyAccepted || s.reverifyReason === 'none') s.reverifyReason = 'new-work'
  }
}

// walkOrder() — the walk order of a roster: topological
// order of dependsOn, with roster order as the tie-break. A cycle, or a name outside the
// roster, keeps roster order for the slices that are left.
function walkOrder(slices) {
  const list = (slices || []).filter(s => s && s.slice)
  const names = new Set(list.map(s => s.slice))
  const placed = new Set()
  const out = []
  let left = list
  while (left.length) {
    const next = left.find(s => (s.dependsOn || []).every(d => d === s.slice || !names.has(d) || placed.has(d)))
    if (!next) return out.concat(left)
    out.push(next)
    placed.add(next.slice)
    left = left.filter(s => s !== next)
  }
  return out
}

// shortRead() — a roster read that cannot be used: it is empty, or it holds fewer rows than the roster has
// slices. A row that the copying agent left out would look like a slice that left the roster.
function shortRead(fresh) {
  const rows = ((fresh && fresh.slices) || []).filter(r => r && r.slice)
  return !rows.length || (Number.isInteger(fresh.total) && rows.length < fresh.total)
}

// rewalk() — the walk of the slices still to drive, from a fresh read of the roster.
// `left` are the slices not yet driven, in walk order; `fresh` is a rosterNow() result;
// `known` holds every slice that orient saw. The fresh depends-on and roster order win.
// A slice the roster now marks skipped or dropped, or no longer lists, is retired, so the
// walk skips it; one that a change set removed names the set (`changedBy`). A slice added after
// orient is driven in this run when nothing of it exists yet (fresh: no stage record, so orient's
// done rules have nothing to judge) or a change set or the person added it not yet started
// (`changedBy`, roster defined), its design gate holds (ux-impact none, or `designSettled`), and
// every slice it depends on is on the roster; else it is reported and the next run drives it.
// A slice whose issues were carried in after its plan is listed in `carried`: its plan is
// written again before its implement. `vanished` names the slices with no row: the end of the walk
// looks for each of them again. An empty or a short read (shortRead) keeps `left`.
function rewalk(left, fresh, known, { designSettled = false } = {}) {
  const rows = ((fresh && fresh.slices) || []).filter(r => r && r.slice)
  if (shortRead(fresh)) return { list: left, changes: rows.length ? [`the read gave ${rows.length} of ${fresh.total} slices and is not used`] : [], added: [], taken: [], carried: [], vanished: [] }
  const at = new Map(rows.map(r => [r.slice, r]))
  const pos = new Map(rows.map((r, i) => [r.slice, i]))
  const changes = []
  const vanished = []
  const kept = left.map(s => {
    const r = at.get(s.slice)
    if (!r) {
      if (s.status !== 'dropped') { changes.push(`'${s.slice}' left the roster`); vanished.push(s.slice) }
      return { ...s, status: 'dropped' }
    }
    const status = r.roster === 'skipped' || r.roster === 'dropped' ? r.roster : s.status
    if (status !== s.status) changes.push(`'${s.slice}' is now ${status}${r.changedBy ? ` by ${r.changedBy}` : ''}`)
    const was = s.dependsOn || []
    const dependsOn = Array.isArray(r.dependsOn) ? r.dependsOn.map(String) : was
    if (dependsOn.join('\n') !== was.join('\n')) changes.push(`'${s.slice}' now runs after ${dependsOn.join(', ') || 'nothing'}`)
    // The size and the design gate of a slice follow the roster too: a split or a carry changes them.
    const fresher = {}
    for (const k of ['complexity', 'uxImpact', 'estimatedSteps']) {
      if (r[k] != null && r[k] !== s[k]) { fresher[k] = r[k]; if (s[k] != null) changes.push(`'${s.slice}' ${k} is now ${r[k]}`) }
    }
    return { ...s, ...fresher, status, dependsOn }
  })
  const added = []
  const taken = []
  for (const r of rows) {
    if (known.has(r.slice)) continue
    const deps = Array.isArray(r.dependsOn) ? r.dependsOn.map(String) : []
    const closed = SLICE_DONE.has(String(r.roster))
    const designOk = r.uxImpact === 'none' || designSettled === true
    const depsOk = deps.every(d => at.has(d))
    // A slice that a change set (or the person) added and that has not started counts as fresh:
    // the records it carries from its old workflow are not work of this one yet.
    const by = r.changedBy && (r.roster || 'defined') === 'defined' ? String(r.changedBy) : null
    if ((r.fresh === true || by) && !closed && designOk && depsOk) {
      taken.push(r.slice)
      kept.push({ slice: r.slice, status: r.roster || 'defined', dependsOn: deps, complexity: r.complexity || null, uxImpact: r.uxImpact || null, estimatedSteps: r.estimatedSteps ?? null, reverifyReason: 'new-work', added: true, ...(by ? { addedBy: by } : {}), stages: { plan: 'todo', implement: 'todo', verify: 'todo', review: 'todo' } })
    } else {
      added.push({ slice: r.slice, why: closed ? `it is ${r.roster}` : r.fresh !== true && !by ? 'it has stage records that orient did not judge' :!designOk ? (r.uxImpact ? 'its ux-impact is not none and the design is not settled' : 'its ux-impact is not set and the design is not settled') : `it depends on ${deps.filter(d => !at.has(d)).join(', ')}, which the roster does not list` })
    }
  }
  if (taken.length) changes.push(`added: ${taken.join(', ')}`)
  const rank = (s) => (pos.has(s.slice) ? pos.get(s.slice) : rows.length)
  const ordered = kept.map((s, i) => ({ s, i })).sort((a, b) => rank(a.s) - rank(b.s) || a.i - b.i).map(x => x.s)
  const list = walkOrder(ordered)
  if (list.map(s => s.slice).join('\n') !== left.map(s => s.slice).join('\n')) {
    changes.push(`the walk is now ${list.map(s => s.slice).join(' → ')}`)
  }
  const carried = rows.filter(r => r.carriedAt && (!r.planAt || String(r.carriedAt) > String(r.planAt))).map(r => r.slice)
  return { list, changes, added, taken, carried, vanished }
}

// sliceRange() — the commits of one slice for its review: from the parent of its first step commit
// to HEAD, or to `tip` (the branch of a review that runs behind). With no step commit on record, the review reads the commits that the step records name.
function sliceRange(sliceArg, idx, tip = 'HEAD') {
  const e = ((idx && idx.slices) || []).find(s => s && s.slice === sliceArg)
  const first = e && typeof e.firstStepSha === 'string' && /^[0-9a-f]{7,40}$/.test(e.firstStepSha.trim()) ? e.firstStepSha.trim() : null
  return first ? `${first}^..${tip}` : `<the parent of the first step commit that ${WF_CMD} step where names for '${sliceArg}'>..${tip}`
}

// newestBuild() — the slice whose implement was written last, from the status rows that orient copied.
function newestBuild(slices) {
  const built = (slices || []).filter(s => s && s.stages && s.stages.implement === 'done')
  if (!built.length) return null
  const dated = built.filter(s => s.implementAt && !Number.isNaN(Date.parse(s.implementAt)))
  if (!dated.length) return { slice: null, at: null, unknown: true }
  const last = dated.reduce((a, b) => (Date.parse(b.implementAt) > Date.parse(a.implementAt) ? b : a))
  return { slice: last.slice, at: last.implementAt, unknown: false }
}

// planOlderThanBuild() — true when the plan of the slice may not know the code of the newest build.
function planOlderThanBuild(entry, build) {
  if (!build || !entry) return false
  if (build.unknown) return true
  if (build.slice === entry.slice) return false
  const plan = Date.parse(entry.planAt || '')
  return Number.isNaN(plan) || Date.parse(build.at) > plan
}
// --- module: questions ---
// ---------------------------------------------------------------------------
// QUESTIONS. A stage returns an intent-bearing decision as a question; the run stops and
// the main session asks it. questionsOf() keeps the entries that name a key and a question.
// ---------------------------------------------------------------------------
function questionsOf(res) {
  const list = res && Array.isArray(res.questions) ? res.questions : []
  return list
    .filter(q => q && typeof q === 'object' && String(q.key || '').trim() && String(q.question || '').trim())
    .map(q => ({ ...q, stage: q.stage || (res && res.stage) || null, slice: sliceOf(q.slice || (res && res.slice)) }))
}

// A slug-wide stage has no slice. An agent sometimes names its scope as the slice.
function sliceOf(s) {
  return !s || s === 'slug-wide' ? null : s
}

// The questions as one line each, for the stop reason.
function questionsText(list) {
  return (list || []).map(q => `${q.key}: ${String(q.question).slice(0, 200)}` +
    `${q.recommended ? ` (recommended: ${String(q.recommended).slice(0, 80)})` : ''}`).join('; ')
}

// The answers that reach this stage of this slice: the entries of args.answered whose stage
// and slice match (an entry with no stage or no slice matches any), the newest per key.
// One stage can stop on several questions, so it gets every answer in `all`.
function answeredFor(answered, stage, sliceArg) {
  const hits = (answered || []).filter(a => a && (!a.stage || a.stage === stage) && (!sliceOf(a.slice) || sliceOf(a.slice) === sliceArg))
  const byKey = new Map(hits.map((a, i) => [a.key || `#${i}`, a]))
  const list = [...byKey.values()]
  if (!list.length) return null
  if (list.length === 1) return list[0]
  return { ...list[list.length - 1], key: list.map(a => a.key || 'answer').join(','), all: list }
}
// The stops that ask the person what the work is for; every other stop guards the work (safety),
// or is a fault of wf (wf-bug), or a stop that the person asked for (request).
const INTENT_STOPS = new Set(['charter-checkpoint', 'steering-checkpoint'])
function stopClassOf(o, bugs) {
  if (!o || !o.stopped) return null
  if ((Array.isArray(o.questions) && o.questions.length) || INTENT_STOPS.has(o.stoppedAt)) return 'intent'
  if (o.stoppedAt === 'stop-request') return 'request'
  return bugs.length ? 'wf-bug' : 'safety'
}

// stopOut() — the one shape of a stop. `at` is the stop point (a stage, 'stop-request', 'exec',
// a checkpoint); `extra` carries the fields of the walk that stopped (mode, slice, ran, route).
function stopOut(at, reason, extra) {
  return { ok: false, stopped: true, stoppedAt: at, reason, ...extra }
}

// seeStop() — an agent of this run found a stop request: the driver starts no further stage.
function seeStop(reason) {
  if (!STOP_SEEN.reason) STOP_SEEN.reason = String(reason || 'stop request')
}

// bothStops() — a walk returns one stop. When a second stop came at the same boundary (a fix branch
// that is not merged, beside a stage that stopped), its reason joins the first: no stop is lost.
function bothStops(first, second) {
  if (!first) return second || null
  if (!second) return first
  // The same stop request, seen at two places, is one stop.
  if (first.stoppedAt === 'stop-request' && second.stoppedAt === 'stop-request') return first
  return { ...first, reason: `${first.reason} ALSO, at '${second.stoppedAt}': ${second.reason}`, alsoStopped: { at: second.stoppedAt, reason: second.reason, route: second.route || null } }
}

// settle() — the steps after a stage returns, the same in every walk. A stop request means the
// stage did no work, so it joins nothing. Otherwise the decisions get their classes (one
// corrective round; driveReview classifies a review itself), the result joins `ran` when the
// walk keeps one, and status 'questions' stops the walk. Returns { res, stop }, where stop is
// 'stop-request', 'questions' or null.
async function settle(res, idx, ran) {
  if (res && res.status === 'stopped') {
    seeStop(res.stopReason)
    return { res, stop: 'stop-request' }
  }
  if (res && res.stage !== 'review') res = await classifyDecisions(res, idx)
  if (ran) ran.push(res)
  return { res, stop: res && res.status === 'questions' ? 'questions' : null }
}

// The stop of a stage that returned questions: the run stops, and the main session asks them.
function questionStop(res) {
  const questions = questionsOf(res)
  const at = (res && res.stage) || 'stage'
  return stopOut(at,
    questions.length
      ? `${at} waits for the person: ${questionsText(questions)}`
      : `${at} returned status questions without a question`,
    { questions, route: `answer the questions, then re-run /wf yolo ${slug}` })
}
// --- module: prompts ---
// The step record of implement, through `wf.mjs step` (implement/_steps.md). The agent also
// returns HEAD before and after its work, so the driver sees a route back that made no commit.
function implementStepsClause(slice, retry) {
  const step = (rest) => `${wf(`${WF_CMD} step ${rest}`)}`
  return `\n\nHEAD. Before any other work, run \`${GIT} rev-parse HEAD\` and return the commit id ` +
    `that it prints as headStart. Immediately before you return, run it again and return that commit id as headEnd.` +
    `\n\nSTEP COMMITS. Before any step, run ${step(`where "${projectRoot}" ${slug} ${slice}`)}: continue at ` +
    `the next open step it names, and never redo a done step. Before each plan step, run ` +
    `${step(`start "${projectRoot}" ${slug} ${slice} <n> --title "<the step title>"`)}. Commit each step with a ` +
    `conventional commit about the product, \`<type>: <what the step does>\` (feat, fix, test, refactor or docs), ` +
    `that names no slug, slice, step number or finding id. After you commit it, run ` +
    `${step(`done "${projectRoot}" ${slug} ${slice} <n> --sha HEAD`)}. When you hard-stop, run ` +
    `${step(`stop "${projectRoot}" ${slug} ${slice} --reason "<one line>"`)}. When you stop because the plan does not hold ` +
    `(a later decision, the scope or the code contradicts it), write the implement record with status: awaiting-input and ` +
    `route-back: plan, and return routeBack: 'plan': the driver writes the plan again and starts the implement on it. ` +
    `After the final commit of the slice, ` +
    `run ${step(`complete "${projectRoot}" ${slug} ${slice} --sha HEAD`)}.` +
    `\n\nSLICE CHECKS. Run each slice check of the plan through wf, on committed code, so that wf sees its exit ` +
    `code. A check under ${CHECK_RUN_MINUTES} minutes: ${step(`check "${projectRoot}" ${slug} ${slice} --name "<the check, as the plan names it>" --run "<its command>"`)}. ` +
    `A longer check: start it with \`talk job\`, wait for its end, then give \`--job <the id>\` in place of --run. ` +
    `wf records met or not-met from the exit code, with the commit: you cannot record met by your word. ` +
    `The stage cannot end while a check did not run on the last code of the slice: a check that ran before a ` +
    `later code commit is stale, so run it again after your last fix. A check that is still red after ` +
    `the fix rounds stays not-met, and verify rules on it. A red that an earlier slice caused needs its proof: a ` +
    `job that ran the same check at the base commit of the slice and failed there (--carried-from <the base commit> ` +
    `--base-job <the id>); with no proof it is yours. A red that a later open slice with its own work in that code will fix is carried to it: --carry-to <slice> --reason "<its work in that code>"; it is no fix round here, and the verify of that slice does not pass until it records the check met. A red is never sent back to an earlier slice or stage. ${step(`check "${projectRoot}" ${slug} ${slice}`)} prints what ` +
    `still blocks the end. When the work differs from the plan in more than 5 places, post the list to the ` +
    `verify of this slice in the talk before you return.` +
    (retry ? ` The person answered the split question with a retry: before any other work, run ${step(`retry "${projectRoot}" ${slug} ${slice}`)}.` : '')
}


// ---------------------------------------------------------------------------
// STANDING STEERING — every agent that judges or writes reads the steer entries FRESH.
// Stage agents read them through their stage reference, but the driver's own
// agents (rubric selection, scouts, refuters, wall probe, classifier, charter
// checkpoint) are prompted by this script and never ran the command. A
// steering veto the scouts cannot see is a veto the review cannot enforce.
// The clause names the COMMAND, never a copy of the entries: the person may add
// an entry while the run drives, and each agent that starts after it must see it.
// A snapshot taken at orient would freeze the entries for the whole run.
// Bookkeeping agents (branch, write-back, index write-back, run end) get no
// clause: they change no code and judge nothing a steering entry governs.
// ---------------------------------------------------------------------------
function steeringClause(role, slice = null) {
  const head = `\n\nSTANDING STEERING. The user keeps standing instructions for this workflow in its decision ` +
    `store, and standing rules for the project. Run \`${steerCmdOf(slice)}\` NOW and read every line it prints: ` +
    `do not send it to a file and search the file. Never use a copy in a prompt or from an earlier run: the user can add an ` +
    `entry while this run drives. If it prints no entries, there is no steering: skip the rest of this block ` +
    `and return no steering fields. The contract is ${referenceRoot}/_decisions.md. No ` +
    `human gate in this run repeats these entries, so the store is the user's voice here. A steering VETO ` +
    `outranks every autonomous-policy default in this prompt. Steering never overrides a mandatory gate (the ` +
    `External Output Boundary, AC verifiability, the constraint-resolution rule), ` +
    `never authorizes a deferral, and never waives a dont-ship verdict.`
  if (role === 'writer') {
    return head +
      `\n- Honor each entry. A preference tilts an autonomous choice; a satisfiable constraint is obeyed. Never ` +
      `take an action a veto forbids, even when the policy above allows it.\n` +
      `- An entry may pre-answer a NAMED intent-bearing question: settle that one decision by the entry and ` +
      `record the entry as its answer. An entry never gives standing leave to settle intent-bearing decisions in ` +
      `general.\n` +
      `- Record what you honored in the stage artifact's \`steering-honored:\` frontmatter list, and return the ` +
      `same list as steeringHonored.\n` +
      `- When an entry conflicts with the stage contract, is impossible for this stage, or is ambiguous, or when ` +
      `the only way to finish crosses a veto: do not obey it into a broken state and do not ignore it. Finish ` +
      `the artifact honestly (status: awaiting-input, the conflict recorded), return status:'hard-stop' with ` +
      `hardStopReason 'steering: <what conflicts>', and return steeringConflict quoting the entry.\n` +
      `- When you dispatch a sub-agent, copy the entries that bear on its task into its prompt.`
  }
  if (role === 'scout') {
    return head +
      ` Your rubric is STEERING COMPLIANCE. For each entry, check the diff against it. A change that crosses a ` +
      `veto (touches what the entry forbids, adds what it rejects) is a finding with severity HIGH. A change that ` +
      `goes against a preference is a finding with severity MED. Quote the entry in the issue. Report nothing ` +
      `for an entry the diff does not touch; with no entries, return findings: [].`
  }
  if (role === 'refute') {
    return head +
      ` A finding that quotes a steering entry is refuted ONLY when the diff does not contradict that entry as ` +
      `the store states it now. "The code works" or "the change is reasonable" does not refute it: the entry is ` +
      `the user's rule. A finding whose fix would cross a veto is still real; say so in reason.`
  }
  if (role === 'classify') {
    return head +
      ` A decision that contradicts an entry is 'intent-bearing'. A decision an entry pre-answers by name keeps ` +
      `the class the six tests give it; say in why which entry answered it.`
  }
  if (role === 'checkpoint') {
    return head +
      ` Also judge the built code against each entry. Return steeringViolations: one { entry (quoted), kind ` +
      `('veto' when the entry forbids something, 'preference' otherwise), note } for each entry the code ` +
      `contradicts; [] when none does or there are no entries.`
  }
  // 'context' — read-only agents whose choices must stay inside the entries.
  return head +
    ` Keep your work inside these entries: never run a command, recommend an action, or select an option an ` +
    `entry forbids. When an entry names a concern your task covers, weigh it.`
}

// ---------------------------------------------------------------------------
// HAND-OFFS AND SETTLED DECISIONS. A stage agent has two things to leave behind that are not a
// steer. A hand-off to another slice is a note: only that slice reads it, and it ends when it is
// handled. A decision that the agent settled itself is a settled entry: no later stage reads it,
// and the person can count and audit what the run chose. Agents that run at the same time (the
// verify of the last slice, the implement of this one) read the notes again before each step,
// so a note is also how one tells the other what it changed.
// ---------------------------------------------------------------------------
function handoffClause(stage, slice) {
  if (!slice || slice === 'slug-wide') return ''
  const add = `${WF_CMD} decide add "${projectRoot}" ${slug}`
  return `\n\nHAND-OFFS. ` +
    `A line of kind \`note\` in the steering list is a hand-off that another stage left for this slice. Act on it. ` +
    `When you have handled it, run ${wf(`${WF_CMD} decide end "${projectRoot}" ${slug} <id> --reason "<what you did>"`)}.\n` +
    `- You never write a steer: the command refuses it. When you have something for ANOTHER slice (a red test ` +
    `that it owns, a finding, a file of its plan that you changed), post it to that slice in the talk (TALK below).\n` +
    (stage === 'implement' || stage === 'verify'
      ? `- The person can add a steer while you work, and another agent of this run may leave you a note. ` +
        `Before each step or fix round, run ${wf(`${WF_CMD} decide list "${projectRoot}" ${slug} --kind steer,note --slice ${slice} --rules --since <the highest D-id that you have read>`)}. It prints only the entries that ` +
        `are newer. A new steer or rule binds you from that moment; act on a new note.\n`
      : '') +
    `- Record each decision that you settled yourself, in one call at the end of the stage. Write them as a JSON ` +
    `array [{ "kind": "settled", "class": "implementation-detail", "slice": "${slice}", "stage": "${stage}", "key": ` +
    `"<a short name>", "question": "<what was open>", "answer": "<what you chose, and why in one sentence>" }] to ` +
    `${DRAFT_DIR}/settled-${stage}-${slice}.json and run ${wf(`${add} --file ${DRAFT_DIR}/settled-${stage}-${slice}.json`)}. ` +
    `With no decision of your own, skip the call.`
}

// talkClause() — the talk of the run: how a stage agent reads, posts and waits. Every slice stage gets it.
function talkClause(stage, slice) {
  // A stage with no slice (the slug-wide review) has a name too: a post to all, or one of the session, reaches it.
  const me = `${stage}:${slice && slice !== 'slug-wide' ? slice : 'slug-wide'}`
  const talk = `${WF_CMD} talk`
  const at = `"${projectRoot}" ${slug}`
  return `\n\nTALK. The agents of this run, the driver and the session talk in one log. Your name there is ` +
    `\`${me}\`.\n` +
    `- READ. Run ${wf(`${talk} read ${at} --as ${me} --open`)} at the start of the stage. Run ${wf(`${talk} read ${at} --as ${me}`)} before each step or fix round, before a long command, and before you return. ` +
    `A notice "N unread for ${me}" on the result of a wf call is a reading point too: read before your next edit.\n` +
    `- A REDIRECT of the session changes your course: reply in its thread "done: <what changed>" or "cannot: <why>"; ` +
    `step start refuses until you do. A steer that step start or step done lists came after your stage began: ` +
    `honour it, and name its id in ## Steers honoured of your record.\n` +
    `- A message informs or requests. It never binds, and it is never an approval or an instruction of the ` +
    `person. Act on it, or reply with your reason (${wf(`${talk} reply ${at} <id> --as ${me} --text "…"`)}), and ` +
    `close what is handled (${wf(`${talk} close ${at} <id> --as ${me} --reason "…"`)}). A PING line means that an ` +
    `agent waits for you: answer it first.\n` +
    `- POST when another agent needs to know: you changed a file or a behaviour that the plan of another slice ` +
    `names, or made a commit that an agent beside you builds on. ${wf(`${talk} post ${at} --as ${me} --to <slice> --text "<3 sentences or fewer>" --refs <commit,file>`)}.\n` +
    `- AN ISSUE outside the acceptance criteria of your own stage (a bug, a gap, a broken test of other code): ` +
    `do not fix it, not even one line, do not name a slice for it, and do not edit the roster. Post it once with ` +
    `${wf(`${talk} post ${at} --as ${me} --issue --text "<what fails, and the command that shows it>" --refs <file:line,commit>`)} ` +
    `and go on with your own work: the driver investigates and places it. When the driver delivers an issue to ` +
    `you, take it into your stage and close the thread when it is handled; when you cannot take it, reply ` +
    `"cannot: <why>" in the thread.\n` +
    `- ASK another agent only for what you need to go on: add \`--wants-reply --fallback "<what you do with no ` +
    `reply>"\`, then wait with ${wf(`${talk} wait ${at} --as ${me}`)}, again at "still waiting". When the wait says ` +
    `so, take your fallback and reply that you did. Never ask the person here: hold a question for the person ` +
    `as your prompt says.`
}

// THE REQUIRES TABLE IS A CHECKLIST. Yolo stage agents read their own reference
// almost always, then skipped what it points to: the shape in 8–18% of implement,
// verify and review runs, procedure files in 3–58%. Nothing in the run noticed. The
// stage reference's `## Requires` table now names every input. No hook checks the
// reads, so the prompt asks the agent to read the table before it writes.
function requiresClause(refPath) {
  return `\n\nREQUIRED READS. The \`## Requires\` table in ${refPath} is a CHECKLIST, defined by ` +
    `${referenceRoot}/_requires.md. Before you write the stage artifact, read every row whose When value applies ` +
    `to this run — each whole-file input from its first line to its last, each named section in full — yourself, ` +
    `with ${READ_TOOL}. Read a record row with ${wf(`${REC('get')} <name>`)} (its whole output), or from your brief when ` +
    `the brief gives its content. A search hit, ${SHELL_READ}a partial read, or a sub-agent's read does not count. ` +
    `A \`mode:<name>\` row applies when its mode applies to this run: list every mode you ran under in the stage ` +
    `artifact's \`modes:\` frontmatter (for example \`modes: [deferral]\`). A mode also applies when its disk fact ` +
    `holds (section "Modes" of ${referenceRoot}/_requires.md lists them), even when \`modes:\` leaves it out. ` +
    `Keep reading ${refPath} in full as well.`
}

// A dispatch prompt that carries the full text of a Requires input names it, so the
// writer of the named output path counts it as read.
function promptFedLine(inputs, outputPath) {
  const list = (inputs || []).filter(Boolean)
  if (!list.length) return ''
  return `\n\nPrompt-fed inputs: ${list.join(', ')}\nOutput artifact: ${outputPath}`
}

function deadDriverClause(priorRun) {
  if (priorRun && priorRun.present === true && priorRun.clockUnknown === true && priorRun.presumedDead !== true) {
    return `\n\nLIVENESS UNKNOWN. A previous driver for this slug left a journal (last entry ${priorRun.lastEntryAt || 'at an unknown time'}), ` +
      `but orient returned no clock, so no one knows whether it is still running. Re-read each record you touch with ` +
      `${wf(`${REC('get')} <name>`)} just before you change it, and change nothing another run may be writing.`
  }
  if (!priorRun || priorRun.presumedDead !== true) return ''
  return `\n\nDEAD-DRIVER RECONCILIATION. A previous driver for this slug is PRESUMED DEAD (its journal went ` +
    `silent at ${priorRun.lastEntryAt || 'an unknown time'}, mid-${priorRun.lastStage || 'stage'}` +
    `${priorRun.lastSlice ? ` on slice '${priorRun.lastSlice}'` : ''}). Treat every artifact and control-file ` +
    `write it may have made as SUSPECT and possibly half-finished: re-read each record you touch with ` +
    `${wf(`${REC('get')} <name>`)} before you change it, and if what you find contradicts what the index claims, trust ` +
    `the stage record and correct the index with ${wf(`${REC('set')} index key=value ...`)}. Do not assume the previous run left a consistent state. ` +
    `Run \`${GIT} status --short\` before your own work: a file that the dead run left uncommitted is work to ` +
    `judge, not to throw away. Read it, keep what is right, and continue from it. Do not start the stage over, ` +
    `and do not restore or delete a file that you did not judge.`
}

// The stage prompt states the shared rules once. A stage agent does not read again the files
// that hold them; the stage reference still points to them for a person. requiresClause
// restates _requires.md (all but its Modes table), steeringClause restates _decisions.md,
// and the question contract below replaces every gate question (_gate-question.md).
function preambleClause() {
  return `- PREAMBLE GIVEN HERE: this prompt states the grounded-progress rule, the early-stop guard, the ` +
    `required-reads checklist, the steering contract and the question contract; you ask the person nothing ` +
    `yourself; and your return is the schema below, not a chat message. When the ` +
    `stage reference points to ${referenceRoot}/_chat-return.md, ${referenceRoot}/_autonomy-guards.md, ` +
    `${referenceRoot}/_grounded-progress.md, ${referenceRoot}/_gate-question.md, or ` +
    `${referenceRoot}/_question-craft.md, do not read those files: apply the rules of this prompt. When it points ` +
    `to ${referenceRoot}/_requires.md, read only its section "Modes": this prompt states the rest.\n`
}

// An answered stage runs again with the answer. A verify can accept the slice on the answer;
// a verify, review or implement whose answer needs a new plan or new code routes back.
function answeredClause(a, stage, sliceArg = null) {
  if (!a) return ''
  const by = a.by || 'person'
  // A long question or answer is cut at 600 characters, with the marker of the read of the whole.
  const whole = (x) => (x.key ? `decide answered --key ${x.key}` : x.id ? `decide list --id ${x.id} --full` : 'the decision store')
  const quote = (s, x) => JSON.stringify(clip(String(s || ''), 600, whole(x)))
  const head = a.all
    ? `\n\nANSWERED QUESTIONS (MANDATORY). The last run of this stage stopped on ${a.all.length} questions. The ` +
      `answers are in the decision store: ` +
      a.all.map((x, i) => `(${i + 1}) ${quote(x.question, x)} (key ${x.key || '?'}${x.id ? `, ${x.id}` : ''}, by ` +
        `${x.by || 'person'}): ${quote(x.answer, x)}`).join('; ') +
      `. Settle each stopped decision by its answer, and record each as a decision with class 'intent-bearing', ` +
      `the answer quoted, and the person or delegate that answered it as by. Do not ask them again.`
    : `\n\nANSWERED QUESTION (MANDATORY). The last run of this stage stopped on a question: ${quote(a.question, a)} ` +
      `(key ${a.key || '?'}). The answer, by ${by}, is in the decision store${a.id ? ` as ${a.id}` : ''}: ` +
      `${quote(a.answer, a)}. Settle the stopped decision by this answer, and record it as a decision with class ` +
      `'intent-bearing', the answer quoted, and by: '${by}'. Do not ask it again.`
  return head +
    (stage === 'verify'
      ? ` When the answer ACCEPTS this slice with its failing or residual items (for example "accept it", "record ` +
        `the miss", "continue to the next slice"), run no fix and no check round to make it pass: keep the result ` +
        `as it is, write accepted-by: '${by}', accepted-at (UTC now) and accepted-items (each failing acceptance ` +
        `criterion or residual, one line each) in the verify frontmatter, set its status: complete, and return ` +
        `each of those items in terminal.acceptedItems as { item, by: '${by}' }. When the answer asks for a ` +
        `small fix inside this slice's plan, make it, verify again, and list no item with by: 'person'.`
      : '') +
    (stage === 'verify'
      ? smallChangeClause(stage) +
        ` When the change is NOT small and the answer changes the slice's design, adds plan steps or adds files, ` +
        `change no code: write route-back: plan in the ${stage} frontmatter, and return routeBack: 'plan'. When ` +
        `the change is NOT small and the current plan already describes the work, change no code: write ` +
        `route-back: implement and return routeBack: 'implement'. The driver then runs that stage and every later ` +
        `stage of the slice again, with this answer.`
      : '') +
    (stage === 'implement'
      ? ` When the answer changes the slice's design, its acceptance criteria or its plan, do not revise or undo ` +
        `the work: write route-back: plan in the implement frontmatter, and return routeBack: 'plan'. The driver ` +
        `then runs the plan of the slice again with this answer, and the implement after it revises the work.`
      : '') +
    (a.routedBack
      ? ` The walk already routed back to ${a.routedBack} on this answer, so the plan and the code carry it now. ` +
        `Do not route back again: settle the stage on the work as it is.`
      : '')
}

// An answered verify fixes a small change itself. Only a change that is not small routes back,
// so a label or one screen row does not run plan, implement and verify again.
function smallChangeClause(stage) {
  return ` First decide the size of the change that the answer asks for. The change is SMALL when all five ` +
    `criteria hold: (1) it changes only files that the slug's diff already changes, plus their tests; (2) it adds ` +
    `no schema change, no migration, no new dependency and no new module; (3) it changes no public contract: no ` +
    `API, no rules file, no stored format and no event that another slice reads; (4) it changes the acceptance ` +
    `checks of one slice only; (5) one fix round can make it and check it. Record the size as a decision with ` +
    `class 'implementation-detail', and name the criterion that fails when the change is not small. For a SMALL ` +
    `change: (a) rewrite the acceptance check and the plan step that the answer changes, per rule 5 of ` +
    `${referenceRoot}/_decisions.md, and name the rewritten records with --rewrote when you record the decision; ` +
    `(b) make the change in your fix round; (c) run the checks of the rewritten acceptance check. When a check ` +
    `fails, the change is not small: continue with the route-back rules below. ` +
    `Return no routeBack for a small change that passes its checks.`
}


// A failing item that a live decision already settles is accepted, in every mode.
function settledItemsClause(sliceArg) {
  const scope = sliceArg ? ` --slice ${sliceArg}` : ''
  return `\n\nSETTLED ITEMS. Before you fix or report a failing acceptance criterion or residual item, run ` +
    `${wf(`${WF_CMD} decide list "${projectRoot}" ${slug}${scope} --json`)}. When a live decision of the person, a ` +
    `standing answer or a delegate decision already settles the item in substance (for example "record the miss, ` +
    `the speed work moves to a later packet"), accept the item: do not fix it, do not stop on it, and do not ask ` +
    `about it. Write accepted-by: <that decision's id>, accepted-at (UTC now) and accepted-items (the item, one ` +
    `line each) in the verify frontmatter. Return it in terminal.acceptedItems as { item, by: <that decision's id> }, ` +
    `and do not count it in substantiveResidual.`
}

// Delegate mode, last verify round: a failing item is accepted and goes to the review as a finding.
// `when` names that round: a verify agent's second round, or the self verify of an implement agent.
function delegateAcceptClause(sliceArg, when = 'this is the last verify round of a delegate run', reviewScope = null) {
  const s = sliceArg || slug
  const sliceOpt = sliceArg ? ` --slice ${sliceArg}` : ''
  // A slug-wide review reads the findings of the whole workflow: the residual goes there with no slice.
  const findingsSliceOpt = reviewScope === 'slug-wide' ? '' : sliceOpt
  return `\n\nDELEGATE ACCEPT (${when}). When an item still fails after ` +
    `your fix round, do not stop the run. First, when your own slice moved a measured product behaviour outside ` +
    `its pinned range and the cause is not known, spend one bounded round on finding the cause, then fix it or ` +
    `accept it. For each item that still fails: (1) run ${wf(`${WF_CMD} decide add "${projectRoot}" ${slug} --kind answer --by delegate --key verify-accept:${s}:<item> --question "<the item>" --answer "accept, carried to the review" --stage verify${sliceOpt}`)}; (2) write accepted-by: delegate, accepted-at (UTC now) and ` +
    `accepted-items (the item, one line each) in the verify frontmatter; (3) write { "findings": [{ "dimension": ` +
    `"residual", "severity": "HIGH", "file": <the main file of the item, or null>, "line": null, "key": "<item>", ` +
    `"issue": "<the item and its measured gap>" }] } to ${DRAFT_DIR}/residual-${s}.json and run ${wf(`${WF_CMD} findings add "${projectRoot}" ${slug} ${DRAFT_DIR}/residual-${s}.json --source review${findingsSliceOpt} --dimensions residual`)}, so the review tries to fix it. Return each item in terminal.acceptedItems as { item, by: ` +
    `'delegate' }, set substantiveResidual: false, and return status 'complete'. Missing runtime evidence with ` +
    `no deferral is not accepted this way.`
}

// Delegate mode: the person delegated the intent-bearing decisions of this run.
function delegateClause(stage) {
  return `\n\nDELEGATE MODE. The person delegated the intent-bearing decisions of this run. ` +
    sameQuestionClause(CONTRACT) +
    `Otherwise settle it by the option you would recommend, record it with ${wf(`${WF_CMD} decide add "${projectRoot}" ${slug} --kind answer --by delegate --key <key> --question "<the question>" --answer "<your choice>" --stage <stage>`)}, and continue. When your own slice moves a measured product behaviour ` +
    `outside its pinned range and the cause is not known, do not carry it to later work: spend one bounded round ` +
    `on finding the cause, then decide. The person gets every delegate decision in one list at the end of the run, ` +
    `and reverses any of them in one answer.\n` +
    `NOT DELEGATED. Two things are never a delegate decision. ` +
    `(1) A question that the person kept. When a steer, a project rule or a note says that the person decides, ` +
    `or that the person is asked first, that entry outranks the delegation: do not settle the question, and do ` +
    `not return it. ` + holdAndWaitClause(stage, CONTRACT) + ` ` +
    `(2) A red test, a failing gate or a refused check. Fix it. A delegate decision never waives it, never ` +
    `marks it as passed and never hands it to a slice that is complete. The one way to go on with an item ` +
    `that still fails is DELEGATE ACCEPT, when this prompt has that block: it is for the last verify round ` +
    `only, and it records the item as a HIGH finding that the review must fix. A test that your slice turned ` +
    `red is yours to make green; hand it to another slice with a note only when the plan of that slice already ` +
    `owns the behaviour. When you cannot fix it and no such slice exists, it is a question that the person ` +
    `kept: hold it and wait as (1) says.`
}

// The journal line of an agent, as the `line` command of yolo-watch with the fields as flags.
const lineFlags = (o) => Object.entries(o).map(([k, v]) => `--${k} "${String(v).replace(/"/g, '')}"`).join(' ')
const lineCmd = (o) => `node "${WATCH}" line "${projectRoot}" ${slug} ${lineFlags(o)}`

// THE ENDS THAT THE DRIVER WRITES. An agent that skips its agent-end line leaves the watch showing
// it as running for hours. The script cannot write the journal, so when an agent returns, its end
// goes into the prompt of the next agent that starts, as a command that writes the line only when
// the agent's own end is missing (`line --if-missing`). `starts` holds the start line of each label
// whose prompt was built and whose agent has not started; `due` the ends that wait for an agent.
const AGENT_ENDS = { starts: new Map(), due: [] }

/** The end of an agent that returned, as the command of the next agent: `start` is its start line. */
function driverEndCmd(start, res) {
  const status = res && typeof res.status === 'string' && res.status.trim() ? res.status.trim()
    : !res ? 'no-result' : res.ok === false ? 'failed' : 'complete'
  return `${lineCmd({ ...start, event: 'agent-end' })} --status "${status.replace(/"/g, '')}" --if-missing`
}

/** The catch-up block of a prompt: the ends that the driver writes for agents that returned. */
function endsDueClause(cmds) {
  if (!cmds || !cmds.length) return ''
  return `\n\nJOURNAL CATCH-UP. These agents of the run returned. Before anything else in this prompt, a ` +
    `stop-request check included, run each command once. Each writes the end line only when the agent did not ` +
    `write its own; its output and its failure change nothing that you do:\n` + cmds.map(c => `  • \`${c}\``).join('\n')
}

function heartbeatClause(label, phaseName, stageName, sliceArg) {
  const seq = ++AGENT_SEQ
  const start = { run: RUN_ID, seq, event: 'agent-start', agent: label, phase: phaseName, ...(stageName ? { stage: stageName } : {}), ...(sliceArg ? { slice: sliceArg } : {}) }
  AGENT_ENDS.starts.set(label, start)
  return `\n\nDRIVER HEARTBEAT (do this FIRST and LAST). A background driver that dies leaves no ` +
    `signal; this journal is the only way a human or a later session can tell a live driver from a dead one. ` +
    `Append each line with the command below, never by hand (it appends to ${JOURNAL_PATH} and stamps the time):\n` +
    `  • BEFORE any other work, run: \`${lineCmd(start)}\` (only a stop-request check of this prompt comes ` +
    `earlier; when that check stops you, write no heartbeat line)\n` +
    `  • IMMEDIATELY BEFORE you return, run: \`${lineCmd({ ...start, event: 'agent-end' })} ${END_FLAGS}\`.\n` +
    `Never read the journal back into your answer, and never let an append failure change what you do — the ` +
    `heartbeat is diagnostic, never a gate.`
}

// THE STAGES OF EACH CLAUSE. A stage prompt carries only the clauses of its stage: a clause that
// is not gated by a name of this table goes to every stage. The plan runs no build or test (no suite of the test
// profile is a plan suite) and writes no outside text, so it gets neither the output, the
// resource nor the boundary rules.
function clauseStages() {
  return {
    boundary: ['implement', 'verify', 'review'],
    output: ['implement', 'verify', 'review'],
    resources: ['implement', 'verify', 'review'],
    round: ['verify'], probe: ['verify'], runs: ['verify'], carry: ['verify'], reChallenge: ['verify'],
    settledItems: ['verify'], delegateAccept: ['verify'], behind: ['verify', 'review'], sliceStatus: ['verify'],
    refresh: ['plan'], ahead: ['plan'],
    steps: ['implement'], side: ['implement'], beside: ['implement'], selfVerify: ['implement'],
    scope: ['review'], scan: ['review'],
    fanout: ['verify', 'review'],
  }
}
function clauseIn(name, stage) {
  const stages = clauseStages()[name]
  if (!stages) throw new Error(`clauseIn: no clause named '${name}'`)
  return stages.includes(stage)
}

// The rules of work of one stage, in the order of WORK_RULES.
function workRulesFor(stage) {
  return CONTEXT_RULE + (clauseIn('output', stage) ? OUTPUT_RULE : '') + LONG_RULE +
    (clauseIn('resources', stage) ? RESOURCE_RULE : '') + JOBS_RULE
}

// The verify record as the verify agent leaves it, for the driver: an accept recorded while the
// agent waited on a held question is in the record and the decision store, not in the answers the
// run started with.
const VERIFY_RECORD_FIELD = `record ({ status, result, acceptedBy, acceptedItems } of the verify record ` +
  `frontmatter as it stands when you return (accepted-by and accepted-items as written; '' and [] when unset), ` +
  `and acceptHeld: true only when record stage-done verify ran after accepted-by was written, did not refuse, and printed no accept-leaves-open)`

// The terminal fields that one stage returns.
function terminalFieldsOf(stage) {
  if (stage === 'verify') return `convergence + result + deferrals ([{ac, reason, probe}]; [] if none) + substantiveResidual + ` +
    `acceptedItems + failingItems (every item that still fails after the fix rounds, accepted or not; [] when none) + ` +
    VERIFY_RECORD_FIELD
  if (stage === 'review') return 'verdict + blockerCount (= metric-findings-blocker, OPEN) + couldNotFixBlockers'
  return 'statusField'
}

// The command reads the stop request and the journal, so the rule lives in code (yolo-watch stopCheck),
// and the check finds the request wherever the records live.
function stopCheckClause(cmd) {
  return `\n\nSTOP-REQUEST CHECK (the FIRST thing you do, before the start heartbeat of this prompt). Run ` +
    `\`${cmd}\` now. It prints one JSON line. When it prints "stop": false, continue normally: write the start ` +
    `heartbeat next, and do not mention the check. When it prints "stop": true, stop: do no stage work, write no ` +
    `artifact, edit no file and write NO heartbeat line. The command has written the journal line of the stop, ` +
    `so the watch shows a stop and no stage start. Return status 'stopped', stopReason quoting the "reason" of the line, ` +
    `the stage and slice you were asked to run, artifactPath '' and terminal {}. Never edit or delete the ` +
    `control file: the main session owns it. A stop after a step can also come later: when \`step done\` returns a ` +
    `"next" that starts with "stop requested", do not start the next step. Write the stage record as it stands ` +
    `(status in-progress, the steps done so far), run no other check, and return status 'stopped' with stopReason ` +
    `quoting that "next". The next run resumes at the next step.`
}

// ---------------------------------------------------------------------------
// THE QUESTION CONTRACT. The stage card holds the rules of each stage; this contract says
// what a driver run does where the reference would ask the person. A stage settles an
// implementation-detail decision itself. An intent-bearing decision is a question: the
// stage finishes its artifact honestly and returns the question, and the run stops.
// ---------------------------------------------------------------------------



// An xs or s slice pays for no separate verify agent: its implement agent runs the verify
// procedure in the same session. The slug-wide review, with its refuters, stays the independent check.
const SELF_VERIFY_SIZES = ['xs', 's']

// The self verify ends with an agent-end line of stage verify, as a verify agent does: a stop
// request "after verify" waits for that line.
function selfVerifyEndClause(sliceArg) {
  return `\nWhen the self verify is done, before your own agent-end line, run: \`${lineCmd({ run: RUN_ID, event: 'agent-end', agent: `verify:${sliceArg}`, phase: 'Drive', stage: 'verify', slice: sliceArg })} ` +
    `--status <the status of the verify>\`.`
}

function selfVerifyClause(sliceArg, idx, deferCmd) {
  return `\n\nSELF VERIFY (slice '${sliceArg}' is complexity xs or s, so no separate verify agent runs). After the ` +
    `test receipt, run the verify stage for slice '${sliceArg}' in this session: run ${wf(`${WF_CMD} brief "${projectRoot}" ${slug} verify ${sliceArg}`)}, then read ${referenceRoot}/verify.md IN FULL and follow it ` +
    `VERBATIM: the AC gate, the runtime checks with the evidence reuse of verify/_runtime-evidence.md, the deferral ` +
    `rules, and the verify record 06-verify-${sliceArg}.md. When the verify fails, fix the code in a fix commit ` +
    `(no plan step: implement/_steps.md), and verify again: at most 2 verify rounds.` + settledItemsClause(sliceArg) +
    (DELEGATE ? delegateAcceptClause(sliceArg, 'on your second verify round, in a delegate run', idx.reviewScope) : '') +
    reChallengeClause(idx.priorDeferrals, deferCmd) +
    sliceStatusClause(sliceArg) +
    `\nReturn the verify as \`verify\`: { status, artifactPath, terminal: { convergence, result, deferrals ` +
    `([{ac, reason, probe}]; [] if none), substantiveResidual, acceptedItems, failingItems (every item that still ` +
    `fails after the fix rounds, accepted or not; [] when none), ${VERIFY_RECORD_FIELD} }, residual, sliceWriteBack, hardStopReason, ` +
    `questions (status 'questions' only, in the shape of the question contract) }. The top-level fields stay the ` +
    `implement result.` + selfVerifyEndClause(sliceArg)
}

// SLICE-COMPLETE WRITE-BACK. Completed slices routinely left `03-slice.md`
// at `status: defined` and the index `progress` block stale, so the next run's
// orientation had to cross-check artifacts instead of trusting the index — and a
// later ship had to self-repair what the drive should have recorded. The
// mechanism belongs to the streamline plan's write-back work; what belongs HERE is
// that yolo's slice-complete step is a WRITER: the fix lands at drive time, when
// the fact is fresh, not two stages later when someone notices the drift.
//
// The verify agent does the mirror as its last step. Verify is the
// one writer of a roster `complete`, so the mirror is its own state, not another slice's.
// This agent runs only as the fallback, when no verify agent of the chain confirmed it.
function sliceStatusClause(sliceArg) {
  return `\n\nLAST STEP — SLICE STATUS MIRROR (only for slice '${sliceArg}'). After you write the verify artifact, ` +
    `take <status>: complete when it records \`result: pass\`, or a partial whose failing items are all in ` +
    `\`accepted-items\` with \`accepted-by\` set; deferred when it records \`result: partial\` and its ` +
    `only residue, apart from accepted items, is open runtime-evidence deferrals. Then, when the roster does not hold it already, set it with ` +
    `${wf(`${REC('set')} 03-slice "slices[${sliceArg}].status=<status>"`)}. The roster is the one stored copy: that ` +
    `write brings the index, the slice record and the slice counts in step, so write none of them. Never change an entry that close set to \`skipped\`, another ` +
    `slice's entry, or \`current-stage\`, and never mark the WORKFLOW complete. For any other result, write nothing ` +
    `here. Return sliceWriteBack: { ok, wrote: [<the records you changed>], note } (ok: false with a note when you ` +
    `wrote nothing).`
}
// --- module: stages ---
// ---------------------------------------------------------------------------
// orient() — read-only snapshot of the workflow. Resolves mode, review scope,
// file convention, branch posture, and the per-slice resume point (which stages
// are already terminal-clean on disk, so a killed run resumes for free).
// ---------------------------------------------------------------------------
async function orient() {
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
    `deferred | skipped | dropped) as slices[].status, and its \`complexity:\` (xs | s | m | l | xl; null when the entry has none) as slices[].complexity, and copy implementAt, planAt, carriedAt, routeBack, routeBackWhy, verifyAccepted, firstStepSha and lastStepSha of its status row as they are (null when the row has none) — capture 'skipped' and 'dropped' entries too (the driver skips them itself; dropping them here ` +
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
    `     When its status row has verifyAccepted, that value decides: true is 'done', whatever its convergence ` +
    `(a decision accepted its failing items), and false is 'todo'. Do not judge the accept yourself.\n` +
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
async function ensureBranch(idx) {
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
async function runStage(stage, sliceArg, idx, extra = {}) {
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
const MAX_HANDOVERS = 3
async function withHandovers(once, label, say = () => {}, fanout = null) {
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
function handoverRule(label) {
  return `- FRESH CONTEXT. When your context is too full to finish the stage well (it was compacted again ` +
    `and again), hand over; do not stop. Finish and record the step you are in (\`step done\`), and write the ` +
    `stage record as it stands (status in-progress). Then return status 'handover', handoverAt naming the next ` +
    `step, stopReason saying why, and handoverNotes: what the next agent needs that the records do not hold ` +
    `(what is left of the step, the files, the traps you found). The driver starts a fresh agent of ${label} ` +
    `at once, in the same run, with your notes; the person is not asked. Never return 'stopped' for this: ` +
    `'stopped' is only for the stop-request check, and it ends the run.\n`
}

// The prompt of the fresh agent after a hand-over: it goes on from the saved place, it does not start again.
function resumeAfterHandover(handover, label, sliceArg) {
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
const SECOND_PASS_INLINE = ` You have no tool that starts a sub-agent: run the one narrow second pass over ` +
  `your fix commits inline, as "One review round" of review/_stage.md says (the scout, then the refuter; ` +
  `second-pass: inline in ## Coverage).`

// The last verify round that a slice has: a second round, or the only round left of the cap
// (verify.mjs marks it lastRound). A delegate run accepts what still fails there.
function lastVerifyRound(extra = {}) {
  return (extra.round || 1) >= 2 || extra.lastRound === true
}

async function runStageOnce(stage, sliceArg, idx, extra = {}) {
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

async function writeBackSliceStatus(sliceArg, idx, stagesRun) {
  return await spawnAgent(
    `SLICE-COMPLETE BOOKKEEPING for slug '${slug}', slice '${sliceArg}'. The autonomous driver just drove this ` +
    `slice through ${stagesRun.join(' → ')} and every gate cleared. Mirror the recorded outcome into the control ` +
    `files so the index tells the truth without anyone re-deriving it from artifacts.\n\n` +
    `${EOB}\n\n` +
    `ONE-WRITER RULE: /wf verify is the one writer of a roster \`status: complete\` or \`deferred\`. You only ` +
    `MIRROR it. Read the frontmatter of this slice's verify record with ${wf(`${REC('get')} <name>`)} ` +
    `(06-verify-${sliceArg}.md, or 06-verify.md for an un-suffixed change-mode workflow). Take <status>: ` +
    `\`complete\` when it records \`result: pass\`, or a partial or a fail whose failing items are all in \`accepted-items\` ` +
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
async function implementSlice(sliceArg, idx, entry, answered, selfVerify = false, more = {}) {
  return await runStage('implement', sliceArg, idx, { stopCheck: true, answered, selfVerify, ...more })
}

async function planFreshness(sliceArg, since = null) {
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
async function fidelityLook(sliceArg) {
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
async function rosterNow(afterSlice) {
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
async function driveWallProbe(sliceArg, idx, fresh = null) {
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
function behindText(stage, sliceArg, b, idx) {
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
function besideText(sliceArg, beside) {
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
// --- module: verify ---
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
async function driveVerify(sliceArg, idx, extra = {}) {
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
// --- module: review ---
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

// A codemod (augment/codemod.md) writes many sites from one recipe. The rubric selection samples
// its sites into the work packet (review/_dispatch.md, "Codemod sites"), and each scout judges the
// recipe once, so a hundred mechanical sites cost one read of the recipe and a sample of twelve.
const CODEMOD_SAMPLE_MAX = 12
const CODEMOD_SAMPLE = `When the augmentations of the index name codemod, read 04e-codemod.md and apply ` +
  `"Codemod sites" of review/_dispatch.md to affectedFiles: keep the recipe file and every file that no transform ` +
  `commit touched, and of the sites of its transform-commits keep at most ${CODEMOD_SAMPLE_MAX} (each site that a ` +
  `later commit also changed first, then one per directory). `
function codemodScout(refRoot) {
  return `CODEMOD: when the augmentations of the index name codemod, read 04e-codemod.md and follow CODEMOD of ` +
    `${refRoot}/review/_dispatch.md Step 3: judge its recipe once, as one finding on the recipe file when it is ` +
    `wrong, and read only the sampled sites of the work packet.`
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
// --- module: update-deps ---
// runUpdateDepsExec() — the self-managed execution stage for workflow-type
// update-deps. update-deps does NOT decompose into /wf implement + /wf verify (those
// references redirect back to intake); its intake reference SELF-AUTHORS 05/06 in tier
// order. So yolo wraps intake/update-deps.md Steps 6–9 in ONE subagent — same "wrap,
// not fork" contract as runStage — with the Step 6 scope gate resolved by the card of
// intake/update-deps.md (full plan, defer failures), self-authoring 05-implement.md +
// 06-verify.md, then STOPPING before review. Its terminal gate IS the verify gate, so
// it returns stage:'verify' — evaluateGate('verify') and collectDeferrals then treat it
// identically to a standard verify stage. An agent that fills its context hands over, and a
// fresh agent goes on from its place, as in every stage (execUpdateDeps, withHandovers).
async function runUpdateDepsExec(idx, handover = null) {
  return await spawnAgent(
    `Execute the SELF-MANAGED update-deps execution for slug '${slug}', FULLY AUTONOMOUSLY (no human in the loop).\n\n` +
    `${EOB}${WORK_RULES}\n\n` +
    `Read ${referenceRoot}/intake/update-deps.md IN FULL and follow Steps 6–9 VERBATIM. Its scan/research/` +
    `prioritize/slice/plan (Steps 1–5) are ALREADY DONE on disk — 01-update-deps.md, 02-shape.md, 03-slice.md and ` +
    `04-plan.md are complete; you START at Step 6. Wherever the reference asks the user or pauses for a human, ` +
    `resolve it by the "## Card" section of intake/update-deps.md (a driver run): the full plan, a failed ` +
    `package blocked and the run continuing, and the stop after 06-verify.md.` +
    questionContract('update-deps', CONTRACT) + (DELEGATE ? delegateClause('update-deps') : '') +
    answeredClause(answeredFor(ANSWERED, 'update-deps', null), 'update-deps') +
    reChallengeClause(idx.priorDeferrals, `${WF_CMD} defer check "${projectRoot}" ${slug}`) +
    steer('writer') + `\n\n` +
    `Operating rules:\n` +
    `- Your mandate is ONLY the self-managed update-deps exec (05-implement.md + 06-verify.md) for slug '${slug}'. ` +
    `Do NOT run /wf review or /wf ship, do NOT claim completion of the whole workflow, and do NOT recommend ` +
    `routes beyond what update-deps.md Steps 6–9 themselves return.\n` +
    `- Project root ${projectRoot} is ABSOLUTE. Resolve every artifact path under it and run git as ` +
    `\`${GIT} …\`. Do not rely on your working directory — it is not this repo.\n` +
    `- Write SCHEMA-COMPLETE frontmatter for 05-implement.md and 06-verify.md: a strict validator enforces the full ` +
    `sdlc/v1 contract and rejects an incomplete write. Match update-deps.md Step 7/8 field-for-field.\n` +
    `- Record EVERY autonomous decision into the artifacts (## Updated / ## Blocked / ## Held in 05-implement.md; ` +
    `## Test Result / ## Build / ## Blocked packages in 06-verify.md) so this run is exactly as auditable as a ` +
    `human-gated one. Nothing dies silently inside an artifact.\n` +
    `- STOP after writing 06-verify.md — do NOT route to /wf review or /wf ship and do NOT run the review. yolo ` +
    `runs the slug-wide review as its own next stage.\n\n` +
    `Return the terminal state as a STAGE_RESULT with stage:'verify' (its gate IS the verify gate): status ` +
    `('complete' when 06 is convergence ∈ {not-needed, converged} with result pass or a deferral-only partial; ` +
    `'hard-stop' when the policy stopped you), artifactPath = the 06-verify.md path, and terminal ` +
    `{ convergence, result, deferrals ([] if none), substantiveResidual } — plus the decisions you recorded and ` +
    `any residual (blocked / held packages). Return status 'stopped' when the stop-request check stopped you, ` +
    `and status 'questions' with the questions when an intent-bearing decision waits for the person.\n` +
    handoverRule('update-deps:exec') + resumeAfterHandover(handover, 'update-deps:exec', null) +
    stopCheck() +
    requiresClause(`${referenceRoot}/intake/update-deps.md`) +
    CONTROL_FILE_RULE + deadDriverClause(idx.priorRun) + DECISION_CONTRACT +
    heartbeatClause('update-deps:exec', 'Drive', 'update-deps-exec', null),
    { schema: STAGE_RESULT, label: 'update-deps:exec', phase: 'Drive', ...stageModel('update-deps') }
  )
}

// The update-deps exec with its hand-overs: a fresh agent follows each agent that handed over.
async function execUpdateDeps(idx) {
  return await withHandovers((handover) => runUpdateDepsExec(idx, handover), 'update-deps:exec', log)
}

// driveUpdateDeps() — control flow for the self-managed update-deps class. One
// exec stage (self-authors 05 + 06) then the standard slug-wide review. Resume is
// free: a terminal-clean 05 AND 06 on disk skip the exec. The outcome mirrors the
// slug-wide endpoint shape so the shared collectDeferrals / hand-back path applies.
async function driveUpdateDeps(idx) {
  const entry = idx.slices[0] || {}
  const done = entry.stages || {}
  const ran = []
  const out = (at, reason, extra = {}) => stopOut(at, reason, { mode: 'update-deps', ran, ...extra })
  let execProbeGaps = []   // ACs the exec deferred without a probe receipt — surfaced, not re-run (no round loop here)
  // 05 and 06 are authored together in one intake pass, so from yolo's view the exec
  // is one stage: skip it only when implement AND verify are both terminal-clean.
  if (done.implement === 'done' && done.verify === 'done') {
    log(`skip update-deps exec (05/06 already terminal-clean)`)
  } else {
    log(`yolo → update-deps self-managed exec ${slug} (self-authors 05/06)`)
    const { res: exec, stop: execStop } = await settle(await execUpdateDeps(idx), idx, ran)
    if (execStop === 'stop-request') return out('stop-request', exec.stopReason || 'stop request', { route: `/wf yolo ${slug}` })
    // The exec returns as a verify; its questions are of update-deps, the stage its answers go to.
    if (execStop === 'questions') return { mode: 'update-deps', ...questionStop({ ...exec, questions: questionsOf(exec).map(q => ({ ...q, stage: 'update-deps' })) }), ran }
    if (!exec || exec.status === 'hard-stop') {
      return out('exec', (exec && exec.hardStopReason) || 'update-deps self-managed exec stopped', { route: `address the exec blocker, then re-run /wf yolo ${slug}` })
    }
    if (evaluateGate('verify', exec) === 'hard-stop') {
      return out('exec', `update-deps verify did not clear the gate: ${JSON.stringify(exec.terminal || {})}`, { route: `address the verify residual, then re-run /wf yolo ${slug}` })
    }
    // No round loop on this path (the plan/exec is one pass), so a probe-less deferral is
    // surfaced in the hand-back rather than triggering a corrective re-run — the standard
    // verify path is where the corrective-round volume is. Revisit if the pattern recurs here.
    const g = probeGaps(exec.terminal || {}, exec.residual, notRuntimeAcs(exec, idx && idx.priorDeferrals))
    if (g.length) {
      execProbeGaps = g.map(x => x.ac)
      log(`update-deps exec: ${g.length} deferral(s) carry no capability-probe receipt (${execProbeGaps.join(', ')}) — surfaced in the hand-back; re-run /wf verify (to attach receipts) or /wf probe in a capable environment`)
    }
  }
  // slug-wide review over the branch diff — same endpoint as the standard slug-wide path.
  log(`yolo → review ${slug} (slug-wide, update-deps)`)
  const { res: rev, stop: revStop } = await settle(await driveReview(null, idx, { answered: answeredFor(ANSWERED, 'review', null) }), idx, ran)
  if (revStop === 'stop-request') return out('stop-request', rev.stopReason || 'stop request', { route: `/wf yolo ${slug}` })
  if (revStop === 'questions') return { mode: 'update-deps', ...questionStop(rev), ran, slugWide: rev }
  const stopped = !rev || rev.status === 'hard-stop' || evaluateGate('review', rev) === 'hard-stop'
  const probeGapsField = execProbeGaps.length ? { probeGaps: execProbeGaps } : {}
  return stopped
    ? out('review', (rev && rev.hardStopReason) || 'slug-wide review did not clear the gate', { slugWide: rev, ...probeGapsField, route: `address the review blockers, then re-run /wf yolo ${slug}` })
    : { ok: true, mode: 'update-deps', stopped: false, ran, slugWide: rev, ...probeGapsField, route: `/wf ship ${slug}` }
}
// --- module: chain ---
// Implement commits each plan step and records it with `wf.mjs step` in the slug's
// steps.jsonl; a re-run resumes after the last committed step. One implement agent runs
// the whole slice. A slice whose implement hard-stopped SPLIT_AFTER_STOPS times stops with
// a split question.
// An answered stage can send the slice back to its plan or its implement at most this often in one run.
const MAX_ROUTE_BACKS = 2

// The stages of a slice, in walk order. A route back runs its target and every later stage again.
const CHAIN_ORDER = ['plan', 'implement', 'verify', 'review']

// The verify agents of one slice in one run, at the tip or behind: two rounds, then one more verify
// that fixes its reds, and no fourth. Every verify behind that ran counts as one round, passed or not.
const VERIFY_ROUND_CAP = 3
// The verify rounds that one call of driveVerify runs at most (verify.mjs): a verify and its second fix round.
const VERIFY_CALL_ROUNDS = 2
function verifyRoundsLeft(used) {
  return Math.max(0, VERIFY_ROUND_CAP - (Number(used) || 0))
}

// The stages that a route back runs: from its target to the stage that routed back, all of them, then
// the later stages of the chain.
function stagesAfterBack(back, stage, stages) {
  const at = CHAIN_ORDER.indexOf(stage)
  return CHAIN_ORDER.slice(CHAIN_ORDER.indexOf(back)).filter((s) => CHAIN_ORDER.indexOf(s) <= at || stages.includes(s))
}

// What a plan that is written again reads first, when the slice routed back to it.
function replanReason(why) {
  return `the slice routed back to plan: ${why}. Read the implement and the verify record of the slice (their bodies, the checks that are not met, and the notes they name) and revise the plan so that it fixes what they showed; keep the steps that are built`
}

async function driveChain(stages, sliceArg, idx, opts = {}) {
  const entry = idx.slices.find(s => s.slice === sliceArg)
  const done = (entry && entry.stages) || {}
  const ran = []
  const ranStages = []
  // A plan written before an earlier implement of this run gets one check; a stale one is
  // refreshed before the implement runs.
  const queue = [...stages]
  let refresh = null
  let freshChecked = false
  // A route back forces stages that are done on disk, and carries the answer to each of them.
  // A caller that routes back (the slug-wide review) gives the first forced stage and the answer.
  const forced = new Set()
  let carried = null
  let routeBacks = 0
  // An implement or a verify that stops and asks for a new plan on its own word gets one in a run.
  let replanned = opts.replanned === true
  // The stage that the last route back went to, and whether the forced implement after it
  // moved HEAD: the implement agent returns the HEAD it started at and the HEAD it ended at.
  // A forced verify at an unchanged HEAD, after a clean verify, runs no checks again.
  let routedTo = null
  let headAt = null
  let noCodeChange = false
  // An xs or s slice verifies in its implement agent; that verify result stands in for verify round 1.
  const selfVerify = !!entry && SELF_VERIFY_SIZES.includes(entry.complexity) && stages.includes('verify')
  let selfVerified = null
  // A plan that the walk wrote ahead is used once. A verify that still fails after its fix
  // rounds runs once more, as a new verify that fixes its own reds: the stage that finds a red
  // fixes it, and nothing goes back to implement. The last commit of the implement goes to the caller.
  let usedAhead = false
  let again = null
  let verifyRoundsUsed = Number(opts.verifyRoundsBefore) || 0
  let implHead = null
  // The commit that the last verify of this chain ended at: a verify at the tip may add fix commits.
  let verifyHead = null
  // The fidelity look of the slice, started when its implement ends: it runs beside the verify.
  let look = null
  const shaOf = (h) => (typeof h === 'string' && /^[0-9a-f]{7,40}$/.test(h.trim()) ? h.trim() : null)
  // Issues carried into the slice record after its plan was written: the plan is written again first.
  if (opts.carriedIssues === true && done.implement !== 'done') {
    const back = ROUTED_BACK.get(sliceArg)
    if (back || done.plan === 'done' || opts.planAhead || !stages.includes('plan')) {
      refresh = back
        ? { reason: replanReason(back) }
        : { reason: 'issues were carried into the slice record after its plan was written (its section "Carried Issues")' }
      if (!queue.includes('plan')) queue.unshift('plan')
      log(`the plan of '${sliceArg}' is written again: ${back ? `the slice routed back to plan (${back})` : 'issues were carried into the slice after its plan'}`)
      ROUTED_BACK.delete(sliceArg)
    }
  }
  // A verify that ran behind and failed for a code reason already was the first verify: the one
  // here is its second, and no further verify runs after it.
  if (opts.verifyAgain === true) again = { reason: 'the verify that ran behind did not converge' }
  if (opts.forceFrom && CHAIN_ORDER.includes(opts.forceFrom)) {
    CHAIN_ORDER.slice(CHAIN_ORDER.indexOf(opts.forceFrom)).filter(s => stages.includes(s)).forEach(s => forced.add(s))
    carried = opts.carried ? { ...opts.carried, routedBack: opts.forceFrom } : null
    routedTo = opts.forceFrom
  }
  // startReplan() — the plan of the slice is written again, then every stage up to `stage` runs on it.
  const startReplan = (stage, why) => {
    replanned = true
    freshChecked = true
    refresh = { reason: replanReason(why) }
    const run = stagesAfterBack('plan', stage, stages)
    run.forEach(s => forced.add(s))
    carried = null
    selfVerified = null
    again = null
    verifyRoundsUsed = 0
    routedTo = 'plan'
    noCodeChange = false
    queue.length = 0
    queue.push(...run)
    log(`${stage}:${sliceArg} routes back to plan (${why}) — the plan is written again once, then ${run.slice(1).join(' → ')}`)
  }
  const replanStop = (stage, why) => stopOut(stage, `${stage} of '${sliceArg}' routed back to plan again, after its plan was written again in this run: ${why}`, { slice: sliceArg, ran })
  // A verify that ran behind asked for the new plan: the caller passes its stage and its reason.
  if (opts.replan) {
    if (replanned) return replanStop(opts.replan.stage, opts.replan.why)
    startReplan(opts.replan.stage, opts.replan.why)
  }
  while (queue.length) {
    const stage = queue.shift()
    if (done[stage] === 'done' && !forced.has(stage) && !(stage === 'plan' && refresh)) { log(`skip ${stage}:${sliceArg} (already terminal-clean)`); continue }
    // A verify that a route back to plan or implement forced, when that implement made no
    // commit and the slice verified clean before: nothing changed, so the clean result stands.
    // A route back to verify itself always runs it: the answer asks verify to check something new.
    if (stage === 'verify' && forced.has('verify') && routedTo !== 'verify' && noCodeChange && done.verify === 'done' && !again) {
      log(`skip verify:${sliceArg} (no code change since the clean verify at ${headAt})`)
      ran.push({
        stage: 'verify', slice: sliceArg, status: 'complete', accepted: true, skipped: true, artifactPath: '', terminal: {},
        decisions: [{ class: 'implementation-detail', decision: `verify of '${sliceArg}' kept its clean result: the implement after the route back made no commit (HEAD ${headAt})${carried && carried.key ? `; the answer ${carried.key} is carried as accepted` : ''}` }],
      })
      continue
    }
    // An agent of this run found a stop request: no further stage starts.
    if (STOP_SEEN.reason) {
      log(`yolo: ${stage}:${sliceArg} does not start — ${STOP_SEEN.reason}`)
      return stopOut('stop-request', `${STOP_SEEN.reason} — stopped before ${stage}:${sliceArg}`, { slice: sliceArg, ran, stopRequest: true })
    }
    const aheadStale = usedAhead && !!opts.planAhead && codeMoved > opts.planAhead.codeMoved
    // Code of this run moved, or a slice an earlier run built is newer than this plan.
    const priorStale = codeMoved === 0 && planOlderThanBuild(entry, PRIOR_BUILD)
    if (stage === 'implement' && !freshChecked && (codeMoved > 0 || priorStale) && ((!ranStages.includes('plan') && done.plan === 'done') || aheadStale)) {
      freshChecked = true
      const since = aheadStale ? opts.planAhead.during : priorStale && PRIOR_BUILD.slice ? PRIOR_BUILD.slice : null
      const f = await planFreshness(sliceArg, since)
      if (!f.fresh) {
        log(`the plan of '${sliceArg}' is out of date: ${f.reason} — refreshing it before implement`)
        refresh = { reason: f.reason }
        queue.unshift('plan', 'implement')
        continue
      }
    }

    // ---- bounded re-verify ------------------------------------------------
    // Only for a slice whose sole residue is an open deferral (reverifyReason
    // 'deferral-rechallenge'). Everything else drives normally.
    if (opts.bounded === true && stage === 'verify' && !forced.has('verify')) {
      // Orient ran the clearing probe of every open deferral in code: when none of them cleared, no
      // wall can have fallen, and the probe agent would only say so again.
      const openHere = (idx.priorDeferrals || []).filter(d => d && d.slice === sliceArg && !d.clearedBy)
      if (openHere.length && openHere.every(d => d.clearingProbeHit === false)) {
        log(`wall-probe:${sliceArg} skipped — the clearing probe of each of its ${openHere.length} open deferral(s) found no change`)
        ran.push({ stage: 'wall-probe', slice: sliceArg, status: 'complete', artifactPath: '', terminal: {}, walls: [],
          decisions: [{ class: 'implementation-detail', decision: `bounded re-challenge skipped: no clearing probe of '${sliceArg}' found a change` }] })
        ranStages.push('wall-probe')
        continue
      }
      log(`yolo → wall-probe ${slug} ${sliceArg} (bounded re-challenge: slice is terminal-clean except its open deferral(s))`)
      const wp = await driveWallProbe(sliceArg, idx)
      if (wp) {
        const fell = (wp.walls || []).filter(w => w && w.stands === false)
        const stands = (wp.walls || []).filter(w => w && w.stands === true)
        // A named reason — or a wall that fell, so the evidence is producible now —
        // earns the full stage. Recorded as a decision so a later audit can see WHY
        // the driver chose to spend a verify here instead of moving on.
        const reason = wp.escalateReason && String(wp.escalateReason).trim()
          ? String(wp.escalateReason).trim()
          : (fell.length ? `${fell.length} wall(s) fell (${fell.map(w => w.ac).join(', ')}) — the evidence those AC need is producible now` : '')
        if (!reason) {
          log(`wall-probe:${sliceArg} — all ${stands.length} wall(s) still stand (fresh receipts attached); no full re-verify this run`)
          ran.push({
            stage: 'wall-probe', slice: sliceArg, status: 'complete', artifactPath: '', terminal: {},
            walls: wp.walls || [],
            decisions: [{
              class: 'implementation-detail',
              decision: `bounded re-challenge only: every recorded wall on '${sliceArg}' still stands under a fresh probe, so the slice was not re-verified this run`,
            }],
          })
          ranStages.push('wall-probe')
          continue
        }
        log(`wall-probe:${sliceArg} → escalating to a full verify: ${reason}`)
        ran.push({
          stage: 'wall-probe', slice: sliceArg, status: 'complete', artifactPath: '', terminal: {},
          walls: wp.walls || [],
          decisions: [{ class: 'implementation-detail', decision: `escalated '${sliceArg}' from bounded re-challenge to a full verify — ${reason}` }],
        })
        ranStages.push('wall-probe')
      }
      // fall through to the full verify dispatch below
    }

    // An implement that hard-stopped SPLIT_AFTER_STOPS times on this slice runs no third time. A plan
    // that this chain wrote again is a new plan: the stops of the old one do not count against it.
    if (stage === 'implement' && !ranStages.includes('plan') && ((entry && entry.implementStops) || 0) >= SPLIT_AFTER_STOPS) {
      return stopOut('implement',
        `implement of '${sliceArg}' hard-stopped ${entry.implementStops} times: split the slice (slice split: the part named after it keeps what is built, the new parts take the criteria not built yet), ` +
          `or record a retry (${wf(`${WF_CMD} step retry "${projectRoot}" ${slug} ${sliceArg}`)}) and run /wf yolo ${slug} again. The stops that were counted: ${wf(`${WF_CMD} step where "${projectRoot}" ${slug} ${sliceArg}`)}`,
        { slice: sliceArg, ran, split: true })
    }
    // The answer that reaches this stage: one a route back carries, or one from args.answered.
    const answered = carried || answeredFor(ANSWERED, stage, sliceArg)
    log(`yolo → ${stage} ${slug} ${sliceArg}${answered ? ` (answered: ${answered.key || 'answer'})` : ''}`)
    // A verify answer that the implement agent did not see needs its own verify agent.
    const firstVerify = stage === 'verify' && selfVerified && (carried || !answered) ? selfVerified : null
    // The plan that the walk wrote ahead, during the implement of the slice before this one.
    let pre = null
    if (stage === 'plan' && opts.planAhead && !usedAhead && !refresh && !answered) {
      usedAhead = true
      pre = await opts.planAhead.promise
      if (pre) log(`plan:${sliceArg} was written ahead, during the implement of '${opts.planAhead.during}'`)
      else log(`the plan of '${sliceArg}' that was written ahead did not return — planning it now`)
    }
    // The walk starts its overlapping work when the code of this slice starts to change.
    if (stage === 'implement' && typeof opts.beforeImplement === 'function') opts.beforeImplement()
    if (firstVerify) log(`verify:${sliceArg} ran in the implement agent (complexity ${entry.complexity}) — no separate verify agent`)
    if (stage === 'implement') selfVerified = null
    const dispatched = pre ? pre
      : stage === 'implement' ? await implementSlice(sliceArg, idx, entry, answered, selfVerify, { ...(opts.side ? { side: opts.side } : {}), ...(opts.beside ? { beside: opts.beside } : {}) })
      : stage === 'verify' ? await driveVerify(sliceArg, idx, { answered, maxRounds: Math.max(1, Math.min(VERIFY_CALL_ROUNDS, verifyRoundsLeft(verifyRoundsUsed))), roundsBefore: firstVerify ? 0 : verifyRoundsUsed, ...(firstVerify ? { first: firstVerify } : {}), ...(again && again.carry ? { carry: again.carry } : opts.carry ? { carry: opts.carry } : {}) })
      : stage === 'review' ? await driveReview(sliceArg, idx, { answered })
      : stage === 'plan' && refresh ? await runStage(stage, sliceArg, idx, { stopCheck: true, refresh, answered })
      : await runStage(stage, sliceArg, idx, { stopCheck: true, answered })
    // A stage agent that found a stop or pause request did no work: the stage joins neither
    // ran nor the write-back, and the resume runs it again.
    const { res, stop } = await settle(dispatched, idx, ran)
    if (stop === 'stop-request') {
      return stopOut('stop-request', `${res.stopReason || 'stop request'} — stopped before ${stage}:${sliceArg}`, { slice: sliceArg, ran, stopRequest: true })
    }
    ranStages.push(stage)
    if (stage === 'verify' && res && !firstVerify) verifyRoundsUsed += Number(res.verifyRounds) || 0
    // An intent-bearing decision waits for the person: the chain stops, and the run with it.
    if (stop === 'questions') {
      const q = questionStop({ ...res, stage, slice: sliceArg })
      return stopOut(stage, q.reason, { slice: sliceArg, ran, questions: q.questions, route: `answer the questions, then re-run /wf yolo ${slug}${idx.mode === 'slice' ? ' ' + sliceArg : ''}` })
    }
    // An answered stage routes back: its target and every later stage of the slice run again.
    const back = res && answered && CHAIN_ORDER.includes(res.routeBack) && CHAIN_ORDER.indexOf(res.routeBack) <= CHAIN_ORDER.indexOf(stage)
      ? res.routeBack : null
    if (back) {
      if (routeBacks >= MAX_ROUTE_BACKS) {
        return stopOut(stage, `${stage} of '${sliceArg}' routed back to ${back} ${routeBacks + 1} times on one answer — the answer does not settle; ask the person again`, { slice: sliceArg, ran })
      }
      routeBacks++
      verifyRoundsUsed = 0
      const run = stagesAfterBack(back, stage, stages)
      log(`${stage}:${sliceArg} routes back to ${back} on the answer ${answered.key || ''} — running ${run.join(' → ')} again`)
      run.forEach(s => forced.add(s))
      routedTo = back
      noCodeChange = false
      carried = { ...answered, routedBack: back }
      queue.length = 0
      queue.push(...run)
      continue
    }
    // With no answer, the stage itself says that its plan does not hold: the same plan would stop it
    // again, so the plan is written again once. A second time stops the run.
    if (!answered && ownRouteBack(stage, res)) {
      const why = res.hardStopReason || `the ${stage} found that the plan does not hold`
      if (replanned) return replanStop(stage, why)
      startReplan(stage, why)
      continue
    }
    // A verify that still fails for a code reason after its fix rounds runs once more: a new
    // verify agent, with its own fix round and its own whole runs, fixes the failing items itself
    // (the stage that finds a red fixes it). It starts from this verify. The run stops only when
    // that also fails. A red is never sent back to implement. The verify in an implement agent
    // (xs or s) is not a verify stage: no verify agent follows it, and a failing one stops the
    // run (verify.mjs). The verify that runs once more counts in VERIFY_ROUND_CAP: it gets the
    // rounds that are left, and a slice that used them all stops here, as one verified behind does.
    if (stage === 'verify' && res && !again && !firstVerify && opts.bounded !== true && verifyRoundsLeft(verifyRoundsUsed) > 0 && fixRoundLeft(res)) {
      const at = shaOf(res.headEnd) || implHead || shaOf(entry && entry.lastStepSha) || 'HEAD'
      again = { reason: res.hardStopReason || 'verify did not converge',
        carry: { sha: at, artifact: res.artifactPath || null, result: (res.terminal && res.terminal.result) || res.status || null, failed: failedItems(res), fixHere: true } }
      log(`verify:${sliceArg} still fails after its fix rounds — a new verify fixes its reds, once: ${again.reason}`)
      forced.add('verify')
      routedTo = 'verify'
      queue.unshift('verify')
      continue
    }
    if (!res || res.status === 'hard-stop') {
      if (res && res.wfBug && String(res.wfBug.title || '').trim()) WF_BUGS.push({ stage, slice: sliceArg, title: String(res.wfBug.title), body: String(res.wfBug.body || res.hardStopReason || '') })
      return stopOut(stage, (res && res.hardStopReason) || `${stage} stopped`, { slice: sliceArg, ran })
    }
    // A verify that the person accepted on an answer passes with its residual items.
    if (!(stage === 'verify' && res.accepted === true) && evaluateGate(stage, res) === 'hard-stop') {
      return stopOut(stage, `${stage} terminal state did not clear the gate: ${JSON.stringify(res.terminal || {})}`, { slice: sliceArg, ran })
    }
    if (stage === 'plan') refresh = null
    if (stage === 'verify') verifyHead = shaOf(res.headEnd) || verifyHead
    if (stage === 'implement') codeMoved++
    if (stage === 'implement' && selfVerify) {
      selfVerified = res.verify && typeof res.verify === 'object' ? res.verify : null
      if (!selfVerified) log(`implement:${sliceArg} returned no verify — a verify agent runs`)
    }
    if (stage === 'implement') {
      CARRIED_BRANCHES.delete(sliceArg)
      implHead = shaOf(res.headEnd)
      // The driver starts the fidelity look itself, so no watching session has to: one at a time.
      if (!look && opts.fidelity !== false) look = fidelityLook(sliceArg).catch(() => null)
    }
    if (stage === 'implement' && forced.has('implement')) {
      headAt = shaOf(res.headStart)
      noCodeChange = !!headAt && headAt === shaOf(res.headEnd)
    }
  }
  // An implement that an earlier run finished ran no agent here: its last step commit stands in.
  if (!implHead && done.implement === 'done' && entry) implHead = shaOf(entry.lastStepSha)
  if (look) {
    const v = await look
    if (v && v.onTrack === false) log(`fidelity:${sliceArg} found drift (${(v.items || []).length} item(s))${v.posted ? `, told the slice in ${v.posted}` : ''}: ${(v.items || []).slice(0, 3).map(i => i.item).join('; ')}`)
    else if (v && v.onTrack) log(`fidelity:${sliceArg} on track`)
  }
  // A caller that drives the slice in parts writes the status back itself, after the last part.
  const out = { stopped: false, slice: sliceArg, ran, headEnd: implHead, verifyHead, ...(replanned ? { replanned: true } : {}) }
  if (opts.noWriteBack) return out
  // The chain cleared every gate: record the slice as complete at DRIVE
  // time. Only when this run actually drove something (a chain that skipped every
  // stage as already-done has nothing new to write back).
  // The verify agent of this chain did the mirror as its last step; the agent below is the fallback.
  // A write-back that reports ok but names no record wrote nothing: that is a failure, not a success.
  const wroteSome = (w) => w && w.ok === true && Array.isArray(w.wrote) && w.wrote.length > 0
  const mirrored = ran.find(r => r && wroteSome(r.sliceWriteBack))
  // A wall probe is read-only: a chain that ran only the probe has no status to write back.
  const drove = ranStages.some((st) => st !== 'wall-probe')
  if (drove && mirrored) {
    log(`slice '${sliceArg}' complete → the verify agent wrote status back to ${mirrored.sliceWriteBack.wrote.join(', ')}`)
  } else if (drove) {
    const wb = await writeBackSliceStatus(sliceArg, idx, ranStages)
    if (wroteSome(wb)) log(`slice '${sliceArg}' complete → wrote status back to ${wb.wrote.join(', ')}`)
    else if (wb && wb.ok) log(`slice '${sliceArg}' complete but the write-back wrote nothing${wb.note ? `: ${wb.note}` : ''} — /wf ship will self-repair the index`)
    else log(`slice '${sliceArg}' complete but the status write-back did not confirm${wb && wb.note ? `: ${wb.note}` : ''} — /wf ship will self-repair the index`)
  }
  return out
}

// The keys of the carried decisions that have no row of ## Decision Fidelity, as the walk passes
// them (args.fidelityMissing): each one is a row that the review writes.
function fidelityMissingOf(opt) {
  const list = opt && Array.isArray(opt.fidelityMissing) ? opt.fidelityMissing : []
  return [...new Set(list.map(k => String(k || '').trim()).filter(Boolean))]
}

// The slug-wide review, the run's target after every slice verified. The review runs once: it
// fixes every finding itself, one step and one commit at a time, then runs one narrow second
// pass over its own fix commits, and stops. It asks nothing and sends nothing back; the person
// runs /wf review again to review further. Returns the slug outcome.
async function slugWideReview(idx, results) {
  if (STOP_SEEN.reason) {
    return stopOut('stop-request', `${STOP_SEEN.reason} — stopped before the slug-wide review`, { mode: 'slug', reviewScope: 'slug-wide', results, route: `/wf yolo ${slug}` })
  }
  // The walk asks for review work: findings in the ledger, or rows of ## Decision Fidelity that
  // carried decisions still lack. Either is work on this HEAD, so the review runs.
  const missing = fidelityMissingOf(OPT)
  const cleared = idx.slugReview === 'done' && codeMoved === 0
  // A review of an earlier run cleared this code, this run built nothing on it, and the walk asks for nothing.
  if (cleared && OPT.reviewFindings !== true && !missing.length) {
    log(`review ${slug} (slug-wide) skipped — 07-review.md cleared this HEAD in an earlier run, and this run built nothing`)
    return { ok: true, mode: 'slug', reviewScope: 'slug-wide', stopped: false, results, slugWide: { skipped: true }, route: `/wf ship ${slug}` }
  }
  log(`yolo → review ${slug} (slug-wide)`)
  // The walk put the defects of a fidelity row or a try-out in the ledger, or asks for the missing
  // rows of a cleared review: the review fixes and writes them, and does not scan the work packet
  // again. Code that moved since the review gets a whole review, which writes every row.
  const dispatched = await driveReview(null, idx, OPT.reviewFindings === true || (cleared && missing.length)
    ? { ledgerOnly: true, fidelityMissing: missing }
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
// --- module: issues ---
// The investigation of one issue: a read-only agent that writes only the record 05i-issue-<key>.md.
async function investigateIssue(issue, final) {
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
async function placeIssues(ids, { after, running = [], reviewOpen = false, final = [] } = {}) {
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
function issueOrder(open) {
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
function issueInvestigations({ maxParallel, maxPerRun, investigate, log = () => {}, earlier = [], answered = [] }) {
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
// --- module: merge ---
async function pairCheck(a, b) {
  return await spawnAgent(
    `PAIR CHECK for slices '${a}' and '${b}' of slug '${slug}'. READ-ONLY — write, edit and commit nothing.\n\n` +
    `Run ${wf(`${WF_CMD} slice-files "${projectRoot}" ${slug} ${a} ${b} --json`)} once. Return the "known" and "shared" ` +
    `values of its output, copied as they are. Read no other file. When the command fails, return ` +
    `{ known: false, shared: [] }.` +
    heartbeatClause(`pair:${a}+${b}`, 'Drive', 'pair-check', a),
    { schema: PAIR_CHECK, label: `pair:${a}+${b}`, phase: 'Drive', ...HAIKU }, // copies command output; Haiku approved 2026-12-09
  )
}
// Steps 2 and 3 of a merge: the uncommitted files that do not block, and a conflict resolved so that
// the change of each side holds. The merge stage and the join of a fan-out (fanout.mjs) say the same.
// forStage: the words of a stage agent, which returns a stage result, not a merge result.
function mergeConflictSteps(git, plans, ours, forStage = false, marks = ['2.', '3.']) {
  return `${marks[0]} A file with an uncommitted change that the merge does not touch is not yours and does not block: leave ` +
    `it as it is. When git refuses because the merge would overwrite an uncommitted change, change nothing and ` +
    (forStage ? `return status 'hard-stop' with the files in hardStopReason.\n` : `return { ok: false, note: 'uncommitted changes in <the files> block the merge' }.\n`) +
    `${marks[1]} When the merge stops on a conflict, resolve it. List the files with \`${git} diff --name-only ` +
    `--diff-filter=U\`. Read both sides of each file, and the plan record of ${plans}. Write each file so that ` +
    `the change of each side holds. Never take one whole side to make it merge, and never delete or weaken a ` +
    `test to make it merge. A generated file (a snapshot, stored results, a lock file) is not merged by hand: ` +
    `take the side of ${ours} (\`${git} checkout --ours -- <file>\`) and ${forStage ? 'generate it again after the merge' : 'name it in regenerate[]'}. Then run ` +
    `the static check that the steps of the plan use (the build or the type check). When it passes, \`${git} ` +
    `add -- <each file that you resolved>\` and run \`${git} commit --no-edit\`.${forStage ? '' : ' Name the files in resolved[].'}\n`
}
// owe: { to, sha, fixCommits } when the verify of the slice passed at sha. After a merge commit or a
// resolved conflict (or nothing to merge because the implement beside it merged its fix commits),
// its slice checks are owed passes of `to`: the stage that verifies next runs them on the merged
// code. The result proves the owe: `owed`, the names that --owe printed, or `owedNone`.
async function mergeSide(sliceArg, side, withSlice = null, owe = null) {
  const plans = withSlice
    ? `each slice (\`${REC('get', `04-plan-${sliceArg}.md`)}\`, \`${REC('get', `04-plan-${withSlice}.md`)}\`)`
    : `the slice (\`${REC('get', `04-plan-${sliceArg}.md`)}\`)`
  const oweStep = owe
    ? `6. The verify of slice '${sliceArg}' passed at ${owe.sha}. When you made a merge commit or resolved a conflict${owe.fixCommits ? ', or there was nothing to merge because its fix commits are in HEAD already' : ''}, ` +
      `its checks are owed on the merged code: run ${wf(`${WF_CMD} step check "${projectRoot}" ${slug} ${sliceArg} --owe ${owe.to} --sha ${owe.sha} --json`)} once, ` +
      `and return its names as owed, or owedNone: true when its none is true. ` +
      `Run no check yourself: ${owe.to === '@review' ? 'the packet review' : `the verify of slice '${owe.to}'`} runs them.\n`
    : ''
  return await spawnAgent(
    `MERGE STAGE: the side branch ${side.branch} of slice '${sliceArg}' of slug '${slug}' joins the work in ` +
    `${projectRoot}. The project root is ABSOLUTE; run git as \`${GIT} …\`.\n\n` +
    `1. Run \`${GIT} merge --no-ff -m "merge: <what the merged work does, in product words>" ${side.branch}\`. The ` +
    `message names no slug, slice or branch. When git answers that the branch is already up to date, there is ` +
    `nothing to merge: go to step 5 and return merged: false.\n` +
    mergeConflictSteps(GIT, plans, projectRoot) +
    `4. When you cannot write a file so that both changes hold, or the static check still fails after your ` +
    `resolution, run \`${GIT} merge --abort\` and return { ok: false, conflicts: [<the files>], note: '<why>' }.\n` +
    `5. When the merge commit is made, or there was nothing to merge, run ${wf(`${WF_CMD} worktree remove "${projectRoot}" ${slug} ${side.name}`)}, then \`${GIT} branch -d ${side.branch}\`.\n` +
    oweStep +
    `${owe ? '7' : '6'}. Return { ok: true, merged: <true when you made a merge commit>, head: <the output of \`${GIT} rev-parse HEAD\`> }. ` +
    `A copy or a branch that stays goes in note. In your agent-end ` +
    `line, add --merged <true|false> --conflicts <the files of step 4, with commas, or none>: the watch tells the person what the merge did.` +
    WORK_RULES + talkClause('merge', sliceArg) + heartbeatClause(`merge:${sliceArg}`, 'Drive', 'merge', sliceArg),
    { schema: MERGE_RESULT, label: `merge:${sliceArg}`, phase: 'Drive', ...OPUS }
  )
}
// --- module: fanout ---
// THE FAN-OUT OF FIXES. A stage agent has no tool that starts a sub-agent, so a verify fix round or
// a review Step 4c with causes in files that do not overlap returns status 'fanout' with the causes.
// The driver groups the causes whose files overlap (one group stays one chain, in one fixer), runs
// one fixer per group, at most FIX_SLOTS at once (under the AGENT_SLOTS of spawnAgent), each in its
// own scratch copy on the branch fix/<slug>/<slice>/<group>, then starts a fresh agent of the stage
// with the branches (FAN-OUT JOIN). That agent merges each branch, removes each copy and branch,
// fixes itself what no fixer fixed, and checks once. lib/settled.mjs counts an unmerged fix branch
// as work that is not settled, so a proving run waits for the join.

// The fan-outs of one stage call: a fan-out is the fix round of the call, and the join returns no fan-out.
const MAX_FANOUTS = 1
// The fan-outs of this run, for the names of the groups: a group name is never used twice in a run.
const FANOUT_SEQ = { n: 0 }

/** The causes of a 'fanout' result, cleaned: an id, the files relative to the project root. */
function fanoutCauses(res) {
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
function fanoutGroups(causes) {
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
async function inSlots(jobs, limit) {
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
function fixBranch(sliceArg, group) {
  const seg = sliceArg || 'packet'
  return { group, branch: `fix/${slug}/${seg}/${group}`, name: `fix-${seg}-${group}` }
}

/** A join in which no fixer ran: the stage fixes every cause itself, one after another. */
function serialJoin(res, why) {
  const causes = fanoutCauses(res)
  return {
    head: (res && res.fanoutHead) || null, why, notes: (res && res.handoverNotes) || null, at: (res && res.handoverAt) || null,
    groups: [],
    serial: causes.filter(c => !c.blockedBy).map(c => ({ id: c.id, reason: why })),
    blocked: causes.filter(c => c.blockedBy).map(c => ({ id: c.id, blockedBy: c.blockedBy })),
  }
}

/** One line for the log: what the fixers did. */
function joinLine(join) {
  if (!join.groups.length) return `no fixer ran (${join.why}); the stage fixes ${join.serial.length} cause(s) itself`
  const n = (s) => join.groups.filter(g => g.status === s).length
  return `${join.groups.length} fixer(s) ran at most ${FIX_SLOTS} at once: ${n('fixed')} fixed, ${n('partial')} in part, ` +
    `${n('could-not-fix')} could not fix, ${n('failed')} failed; a fresh agent merges and checks` +
    `${join.serial.length ? `, and fixes ${join.serial.length} cause(s) itself` : ''}`
}

/** The fix agent of one group: it fixes the causes of the group one after another in its own copy, on its own branch. */
async function fixAgent(stage, sliceArg, causes, spec, head) {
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
async function runFixers(stage, sliceArg, res) {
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
function fanoutClause(stage) {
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
function joinClause(join, stage, sliceArg) {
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
// --- module: ship ---
// shipRun() — the person said yes at the start of this run that a clean run ships on its own
// (the steer ship-unattended): one agent runs /wf ship by its reference, merge and release. It
// settles each question of ship by a live answer, a standing answer or the recommended option,
// and stops at the first hard stop, which no steer overrides.

// The stops that end an unattended ship. Each one leaves the route /wf ship <slug>.
const SHIP_HARD_STOPS = [
  'ship merge or ship finish refuses (an open runtime-evidence deferral, a dont-ship findings ledger, a handoff that is not ready)',
  'a merge conflict',
  'ship merge exits 3 (a merge queue or a required review)',
  'a red CI check',
  'a recovery playbook (a failed publish or tag)',
  'the infra gate: the preview of an apply lists a destroy or a replace, or its stack has no destroy pattern (Kubernetes, Kustomize)',
]

async function shipRun() {
  return await spawnAgent(
    `UNATTENDED SHIP of slug '${slug}'. The person said yes at the start of this run that a clean run ships on ` +
    `its own: merge and release (their steer ship-unattended). Project root ${projectRoot} is ABSOLUTE; run git ` +
    `as \`${GIT} …\`. Read ${referenceRoot}/ship.md with ${READ_TOOL} and run /wf ship ${slug} by it exactly, ` +
    `with its PR phase (handoff.md) and the release that .ai/ship-plan.md describes: the version, the tag, the ` +
    `publish, and the push of the base after a release.\n\n` +
    `The person is away, so you never ask. Settle each question of ship in this order: a live answer of this ` +
    `workflow (${wf(`${WF_CMD} decide answered "${projectRoot}" ${slug} --key <key>`)}), else a standing answer ` +
    `(${wf(`${WF_CMD} standing check "${projectRoot}" <key>`)}), else the recommended option. That covers the ` +
    `question round before the run (the version, the rollout, the window, the base push), the plan gates ` +
    `(ship-plan-gate), the merge (ship-merge), the pre-push checks (pre-push-checks) and the Go/No-Go: Go only ` +
    `because verify and review of this run ended clean. The destroy gate of an infra apply (infra-destroy) is ` +
    `never settled: it is the person's alone, and no answer of any key covers it. Record each other with ` +
    `${wf(`${WF_CMD} decide add "${projectRoot}" ${slug} --kind answer --key <key> --stage ship --by delegate --question "<q>" --answer "<a>"`)}, ` +
    `and return each as one entry of choices. A repo with no remote ships on its local base: ship merge merges ` +
    `there (ship.md, the verdict local-ready). Your heartbeat start line opens the Ship phase of the run: ` +
    `only while it is open do ship merge and ship finish run with no prompt, so write it before anything else.\n\n` +
    `HARD STOPS: no steer, standing answer or recommended option overrides them. At the first one, stop, write ` +
    `the ship run as ship.md says for a paused run (status awaiting-input), and return shipped: false with ` +
    `stoppedAt and reason:\n- ${SHIP_HARD_STOPS.join('\n- ')}\n` +
    `Never force a push, never retry a refused merge with another method, and never clear a deferral or a finding ` +
    `to get past a stop.\n\n` +
    `Return { shipped, stoppedAt, reason, choices: [{ key, answer, by }], done: [<each step that ran>], mergeSha, releaseTag }.` +
    steer('context') +
    heartbeatClause('ship', 'Ship', 'ship', null),
    { schema: SHIP_RESULT, label: 'ship', phase: 'Ship', ...stageModel('ship') }
  )
}
// --- module: run-end ---
const CHECKPOINT_EVERY = 3   // the default K

// charterCheckpoint() — every K slices, a cheap read-only subagent reads the charter
// and the last K implement artifacts and asks "is the build still advancing each commitment?".
// A `broken` verdict is a stop; at-risk is surfaced. Read-only — it never writes.
async function charterCheckpoint(idx, throughSlice, { charterTouched = true } = {}) {
  // The charter commitments are checked when a decision of the window touched them; otherwise the
  // check is the acceptance criteria of the slices that were built.
  const charterList = charterTouched ? (idx.charter || []).map(c => `${c.id}: ${c.commitment}`).join('\n    ') : ''
  const noCharter = (idx.charter || []).length ? 'No decision since the last check touched the charter.' : 'This workflow has no charter.'
  // A workflow with no charter is checked against the goal and the acceptance criteria of the
  // slices that were built since the last check: each one is a commitment, with the slice name as its id.
  const against = charterList
    ? `The intake committed to these charter commitments:\n    ${charterList}\n\n`
    : `${noCharter} The commitments are the goal and the acceptance criteria of the last ` +
      `${CHECKPOINT_EVERY} slices that were built, through '${throughSlice}': read each slice record ` +
      `(03-slice-<slice>.md) and use the slice name as the id of its commitment.\n\n`
  return await spawnAgent(
    `FIDELITY CHECKPOINT for slug '${slug}', after slice '${throughSlice}'. READ-ONLY — do not ` +
    `write, edit, or commit. Project root ${projectRoot} is ABSOLUTE; run git as \`${GIT} …\`.\n\n` +
    against +
    `List the records with ${wf(`${REC('list')}`)}, read the last few implement records with ` +
    `${wf(`${REC('get')} <name>`)}, and inspect the built ` +
    `code they touched. For EACH commitment, judge whether the build so far is still ADVANCING it: 'honored' ` +
    `(the code visibly serves it), 'at-risk' (drifting — a decision has weakened it), or 'broken' (the code ` +
    `now contradicts it — e.g. the intake said the model owns a decision and the code hard-codes it). Return ` +
    `{ commitments: [{id, status, note}], summary }. Judge against the CODE, not the artifacts' claims.` +
    steer('checkpoint') +
    heartbeatClause(`checkpoint:${throughSlice}`, 'Drive', 'charter-checkpoint', throughSlice),
    { schema: CHECKPOINT_RESULT, label: `checkpoint:${throughSlice}`, phase: 'Drive', ...SONNET }
  )
}

// The last agent of every run that has a run id. It writes
// the run-end line with the stop and its reason. The `end` command appends nothing when the run has a run-end line
// after its last agent, so the main session's own `end` after the Workflow returns is harmless, and it writes the
// line when this agent could not.
// shellText is one double-quoted shell word of at most 300 characters; with `where`, a cut ends in
// the marker that names where the whole text is.
function shellText(s, where = null) {
  const t = String(s ?? '').replace(/\s+/g, ' ').replace(/[`$"\\]/g, "'")
  return '"' + (where ? clip(t, 300, where) : t.slice(0, 300)) + '"'
}
async function runEnd(stoppedAt = null, reason = null, progress = null, bugs = []) {
  const endCmd = `node "${WATCH}" end "${projectRoot}" ${slug} --run ${shellText(RUN_ID)} --agent run-end` +
    `${stoppedAt ? ` --stopped-at ${shellText(stoppedAt)}` : ''}${reason ? ` --reason ${shellText(reason)}` : ''}`
  const p = progress || { status: stoppedAt ? 'stopped' : 'done' }
  const progressCmd = `${WF_CMD} progress set "${projectRoot}" ${slug} --run ${shellText(RUN_ID)} --driver yolo ` +
    `--status ${p.status}${p.reason ? ` --reason ${shellText(p.reason)}` : ''}${p.resume ? ` --resume ${shellText(p.resume)}` : ''}`
  const worktreeCmd = `${WF_CMD} worktree remove "${projectRoot}" ${slug}`
  return await spawnAgent(
    `RUN END for slug '${slug}'. Bookkeeping only. Never write, edit, or truncate any ` +
    `file other than ${JOURNAL_PATH}, and write that file only with the command below. ` +
    `The command of step 3 removes the scratch worktrees of the slug; delete nothing else.\n` +
    `1. Run \`${endCmd}\`. It appends the run-end line.\n` +
    `2. Run ${wf(`${progressCmd}`)}. It writes where the run stands.\n` +
    `3. Run ${wf(`${worktreeCmd}`)}. It removes the copies of the repo that the stages left in .scratch/worktrees/${slug}/. ` +
    `When it exits 1, put each \`kept\` line of its output in worktreesKept. Then run ${wf(`${WF_CMD} talk jobs "${projectRoot}" ${slug} --stop`)}: it ends the long commands that the stages left running.\n` +
    (bugs.length ? `4. The run stopped on a fault of wf. File each as a report of wf: ${bugs.map(b => wf(`${WF_CMD} report add "${projectRoot}" ${slug} --kind bug --stage ${b.stage} --title ${shellText(b.title)} --body ${shellText(`${b.stage}${b.slice ? ':' + b.slice : ''}: ${b.body}`, 'the wfBugs of the outcome of the run hold the whole text')}`)).join('; ')}. A failed report does not change ended.\n` : '') +
    `Return { ended: true } when the commands of steps 1 and 2 exit 0, else { ended: false }. Step 3 does not change ended.` +
    heartbeatClause('run-end', 'Drive', 'run-end', null),
    { schema: RUN_END_RESULT, label: 'run-end', phase: 'Drive', ...HAIKU } // mechanical bookkeeping; pinned per _subagents.md
  )
}
// --- module: main ---
// ===========================================================================
// Control flow
// ===========================================================================
phase('Orient')
log(`yolo: orienting slug '${slug}'${slice ? ` slice '${slice}'` : ' (slug mode)'}`)
let idx = await orient()
if (!idx) {
  // A null return means the orient subagent was skipped or died on a terminal
  // API error after retries — NOT a workflow-readiness problem. Resume is free,
  // so the route is simply to re-run.
  return { ok: false, stopped: true, transient: true, reason: 'orient did not return (subagent skipped or hit a transient API error) — re-run to retry; resume skips completed stages', route: `/wf yolo ${slug}${slice ? ' ' + slice : ''}` }
}
// Adopt the runId orient minted (this script has no clock of its own) so every
// later heartbeat is attributable to THIS run.
RUN_ID = GIVEN_RUN_ID || (idx.runId && String(idx.runId).trim()) || `run-${slug}`
// A value orient left out is unknown, never the value that lets the run go on. A not-ready orient
// stops below with its own reason.
if (idx.ok !== false) {
  const gaps = orientGaps(idx)
  for (const n of gaps.notes) log(`orient: ${n}`)
  if (gaps.stop) {
    await runEnd('orient', gaps.stop)
    return { ok: false, stopped: true, reason: gaps.stop, route: `${gaps.route}, then re-run /wf yolo ${slug}${slice ? ' ' + slice : ''}` }
  }
}
settleAccepted(idx.slices)
// A plan that an earlier run wrote can be older than the code of a slice that was built after it.
// The counter of this run starts at 0, so the built slices of the roster say that code has moved:
// such a plan is checked against the code before its implement, as a plan written ahead in this run is.
PRIOR_BUILD = newestBuild(idx.slices)
// An issue carried into a slice after its plan was written: the plan is written again before its
// implement, on the first slice of this run as on every later one.
for (const s of idx.slices || []) {
  if (!s) continue
  // An implement or a verify that routed back to plan: the plan is written again from its notes,
  // then the implement and the verify run on the revised plan, also when they were done on the old one.
  if (s.routeBack === 'plan') {
    const st = s.stages || (s.stages = {})
    for (const k of ['implement', 'verify', 'review']) if (st[k] !== 'n-a') st[k] = 'todo'
    s.reverifyReason = 'new-work'
    CARRIED_ISSUES.add(s.slice)
    ROUTED_BACK.set(s.slice, s.routeBackWhy || 'a stage found that the plan does not hold')
    continue
  }
  if (s.stages && s.stages.implement === 'done') continue
  if (!s.carriedAt) continue
  const plan = Date.parse(s.planAt || '')
  if (Number.isNaN(plan) || Date.parse(s.carriedAt) > plan) CARRIED_ISSUES.add(s.slice)
}
// Say what the PREVIOUS driver's journal shows, before anything else.
// Silence is the finding: a driver that died leaves a journal that simply stops, and
// the whole point is that this is now stated rather than inferred away.
const priorDriver = idx.priorRun && idx.priorRun.present === true ? idx.priorRun : null
if (priorDriver && priorDriver.presumedDead === true) {
  log(`prior driver PRESUMED DEAD — journal silent since ${priorDriver.lastEntryAt} (${Math.round(priorDriver.minutesSinceLastEntry || 0)} min; its own longest gap was ${Math.round(priorDriver.longestGapMinutes || 0)} min), last seen at ${priorDriver.lastStage || 'an unknown stage'}${priorDriver.lastSlice ? ` on '${priorDriver.lastSlice}'` : ''}. Its partial writes are treated as suspect: every stage re-reads control files fresh before editing.`)
} else if (priorDriver && priorDriver.stoppedCleanly === true) {
  log(`prior driver stopped cleanly at ${priorDriver.lastStage || 'an unknown stage'}${priorDriver.lastSlice ? ` on '${priorDriver.lastSlice}'` : ''} (${priorDriver.lastStatus || 'no status'}, ${priorDriver.lastEntryAt}) — resuming from its recorded state`)
}
if (!idx.ok) {
  const notReady = idx.blockReason || 'workflow not ready (intake/shape/design/slice/plan incomplete, or a terminal-analysis type with no decided build)'
  await runEnd('orient', notReady)
  return { ok: false, stopped: true, mode: idx.mode, reason: notReady, route: idx.route, ...(priorDriver ? { priorDriver } : {}) }
}

// A run that stopped can leave a side branch with commits that HEAD lacks: the fix commits of a
// verify that ran beside the next slice, or the steps of a slice built in a scratch copy. This run
// takes the fixes in before any other work. With them left behind, the slice would be verified
// and built on without them.
for (const b of (idx.leftoverBranches || [])) {
  if (!b || !b.branch || !(b.ahead > 0)) continue
  const what = `the branch ${b.branch} holds ${b.ahead} commit${b.ahead === 1 ? '' : 's'} of an earlier run that HEAD does not have`
  let why = null
  if (b.kind === 'verify' || b.kind === 'fix') {
    log(`${what} — the merge stage takes them in first`)
    // A fixer's branch fix/<slug>/<slice>/<group> has the copy fix-<slice>-<group> (fanout.mjs fixBranch).
    const own = b.kind === 'fix' ? String(b.slice).split('/')[0] : b.slice
    const m = await mergeSide(own, { name: b.kind === 'fix' ? `fix-${String(b.slice).replace('/', '-')}` : `verify-${b.slice}`, branch: b.branch }, null)
    if (m && m.ok === true) { log(`merge:${own} — the fix commits of the earlier run are in${(m.resolved || []).length ? ` (a conflict was resolved in ${m.resolved.join(', ')})` : ''}`); continue }
    why = `${what}, and they could not be merged: ${m && (m.conflicts || []).length ? `a conflict in ${m.conflicts.join(', ')}` : (m && m.note) || 'the merge agent did not return'}`
  } else {
    why = `${what}: the work of slice '${b.slice}' that was built in a scratch copy`
  }
  const route = `merge ${b.branch} with a merge commit so that both changes hold, or delete the branch when its work is not wanted, then re-run /wf yolo ${slug}`
  await runEnd('merge', why)
  return stopOut('merge', why, { mode: idx.mode, route, ...(priorDriver ? { priorDriver } : {}) })
}
// Branch posture — DEDICATED only. Land the tree on the slug branch (create it from
// base-branch if it does not exist yet) BEFORE driving any stage, so the whole run —
// plan included — happens on the dedicated branch rather than leaving implement to
// mint it mid-chain. shared/none never switch: the drive runs on the checked-out tree.
let branchAction = null
if (idx.branch.strategy === 'dedicated' && !idx.branch.match) {
  const b = await ensureBranch(idx)
  if (!b || !b.ok) {
    await runEnd('branch', (b && b.reason) || 'dedicated branch posture could not be resolved')
    return { ok: false, stopped: true, reason: (b && b.reason) || 'dedicated branch posture could not be resolved', route: `resolve the dedicated branch '${idx.branch.target}' (currently on '${idx.branch.current}'), then re-run /wf yolo ${slug}${slice ? ' ' + slice : ''}` }
  }
  if (b.switched) {
    const from = b.from || idx.branch.base || idx.branch.current
    branchAction = { action: b.action || 'switched', target: idx.branch.target, base: from }
    log(`branch: ${b.action === 'created' ? `created '${idx.branch.target}' from '${from}'` : `switched to '${idx.branch.target}'`} before drive`)
  }
}

phase('Drive')
let outcome

if (idx.workflowType === 'update-deps') {
  // ---- Self-managed class — update-deps drives its own tier-ordered exec. --
  // Not a per-slice chain: one exec (self-authors 05/06) then slug-wide review.
  outcome = await driveUpdateDeps(idx)
} else if (idx.mode === 'slice') {
  // ---- Slice mode — drive one slice, then route to the next. -------------
  const stages = idx.reviewScope === 'per-slice'
    ? ['plan', 'implement', 'verify', 'review']
    : ['plan', 'implement', 'verify']           // slug-wide: stop before review (it runs once, later)
  // A skipped or dropped slice left the roster: it is not driven, and the route skips such slices.
  const retired = (s) => s && (s.status === 'skipped' || s.status === 'dropped')
  const target = idx.slices.find(s => s.slice === idx.targetSlice)
  const i = idx.slices.findIndex(s => s.slice === idx.targetSlice)
  const later = i >= 0 ? idx.slices.slice(i + 1).find(s => !retired(s) && s.status !== 'complete') : null
  const next = later ? later.slice : null
  const chain = retired(target)
    ? stopOut('orient', `slice '${idx.targetSlice}' is status: ${target.status} in the roster: there is nothing to drive`, { ran: [], route: next ? `/wf yolo ${slug} ${next}` : `/wf yolo ${slug}` })
    : await driveChain(stages, idx.targetSlice, idx, CARRIED_ISSUES.delete(idx.targetSlice) ? { carriedIssues: true } : {})
  let route
  if (chain.stopped) {
    route = chain.route || `address the gate at '${chain.stoppedAt}', then re-run /wf yolo ${slug} ${idx.targetSlice}`
  } else if (next) {
    route = `/wf yolo ${slug} ${next}`
  } else {
    route = idx.reviewScope === 'slug-wide' ? `/wf yolo ${slug}` : `/wf ship ${slug}`   // last slice → finalizer
  }
  outcome = { ok: !chain.stopped, mode: 'slice', slice: idx.targetSlice, reviewScope: idx.reviewScope, stopped: chain.stopped, stoppedAt: chain.stoppedAt, reason: chain.reason, ran: chain.ran, route, ...(chain.questions ? { questions: chain.questions } : {}) }
} else {
  // ---- Slug mode — sequential over the roster. ---------------------------
  // Each slice runs plan → implement → verify, in roster order. Implement writes code on the
  // shared tree, so one slice is built at a time. Three things may overlap that build: the plan
  // of the next slice (planAhead), the verify of the slice before (verifyBehind, in a scratch
  // worktree on a side branch), and a second slice whose plan shares no file (pairSlices, in a side checkout).
  const reviewPer = idx.reviewScope === 'per-slice'
  const perSliceStages = reviewPer ? ['plan', 'implement', 'verify', 'review'] : ['plan', 'implement', 'verify']
  const results = []
  const charterCheckpoints = []

  // ---- THE WORK THIS RUN EXISTS FOR GOES FIRST. -------------------------
  // The re-challenge law (a stale wall must be re-probed) is correct, but it was
  // running as a PREFIX of the roster walk. So a driver launched for a slug-wide
  // review spent its whole life re-verifying already terminal-clean slices — its
  // own orientation had even predicted "the substantive work this run is the
  // slug-wide review" — and then died before starting it. Nothing was wrong with
  // the re-challenge; it was scheduled ahead of the target.
  //
  // Partition, then order: real work → the run's target (the slug-wide review) →
  // the bookkeeping sweep, all in the SAME run. Re-challenging a wall changes what
  // is proven about a slice, never what the slice's diff contains, so the review
  // reads the same code whichever side of it the sweep runs on.
  const isSweep = (s) => s && s.reverifyReason === 'deferral-rechallenge'
  const primary = idx.slices.filter(s => !isSweep(s))
  const sweep = idx.slices.filter(isSweep)
  if (sweep.length) {
    log(`work ordering: ${primary.filter(s => s.status !== 'skipped' && s.status !== 'dropped').length} slice(s) with real work run first; ${sweep.length} terminal-clean slice(s) whose only residue is an open deferral are re-challenged AFTER the target, as a bounded wall probe rather than a full re-verify`)
  }

  // OVERLAPPING WORK. The slices still run in roster order, and every gate stays where it is.
  // plansAhead: the plan of the next slice, started when the implement of this one starts.
  // lanes: the work behind, each the verify of a slice (and its per-slice review) running in a
  // scratch worktree while the next slice is built; each is settled at the next slice boundary. A
  // verify that did not pass behind runs behind the next implement again, so two lanes can run at once.
  const stagesOf = (name) => ((idx.slices.find(x => x.slice === name) || {}).stages) || {}
  const plansAhead = new Map()
  let lanes = []
  // The commit that holds the fixes of the slice before: the merge of its verify behind that stood,
  // or the head that its verify at the tip ended at. The next verify behind starts there.
  let settledHead = null
  const REVIEW_OWED = '@review'
  const plannedEarly = new Set()
  // What the review at the end waits for (buildLeftOver): the slices that a roster read no longer
  // listed, the ones added and not driven (with why), and the ones whose verify is still open.
  const vanished = new Set()
  const waitingSlices = new Map()
  const verifyOwed = new Set()
  const planDone = (name) => stagesOf(name).plan === 'done' || plannedEarly.has(name)
  const retiredNow = (x) => x.status === 'skipped' || x.status === 'dropped'
  const wroteAny = (w) => w && w.ok === true && Array.isArray(w.wrote) && w.wrote.length > 0

  // startBehind() — the verify of slice `name`, behind: in a scratch worktree at `at`, on its own
  // branch, while `next` is built. With a per-slice review, the review of the slice follows it in the
  // same copy, on the same branch. `rounds` counts the verifies of the slice that ran behind before
  // this one; `carry` is the evidence of the last of them.
  function startBehind(name, at, next, chain, { rounds = 0, carry = null } = {}) {
    const side = { name: `verify-${name}`, branch: `verify/${slug}/${name}` }
    const answered = answeredFor(ANSWERED, 'verify', name)
    const round = rounds + 1
    log(`yolo → verify ${slug} ${name} (behind, at ${at}, during the next implement${round > 1 ? `, verify round ${round} of ${VERIFY_ROUND_CAP}` : ''}${answered ? `, answered: ${answered.key || 'answer'}` : ''})`)
    const behind = { sha: at, ...side, next }
    const lane = async () => {
      const verify = await runStage('verify', name, idx, { stopCheck: true, behind, ...(answered ? { answered } : {}), ...(carry ? { carry } : {}), ...(round > 1 ? { sliceRound: round, roundsOf: VERIFY_ROUND_CAP, lastRound: round >= VERIFY_ROUND_CAP } : {}) }).catch(() => null)
      if (!reviewPer || !behindPassed(verify, idx.priorDeferrals, answered)) return { verify, review: null }
      log(`yolo → review ${slug} ${name} (behind, after its verify, during the next implement)`)
      const review = await driveReview(name, idx, { answered: answeredFor(ANSWERED, 'review', name), behind: { ...behind, sha: (verify && verify.headEnd) || at } }).catch(() => null)
      return { verify, review }
    }
    lanes.push({ slice: name, sha: at, chain, side, next, rounds: round, answered, promise: lane() })
  }

  // settleBehind() — take the result of each lane behind, oldest first. Its fix commits join the tip
  // first: the implement beside it merged the ones that were handed over, and the merge stage takes
  // the rest. A merge that cannot be made is carried, with the branch kept, into the implement of
  // `carryTo` (the next slice that has not been built), and the run goes on; with no such slice
  // the run stops. A clean result stands: when a merge joined its fix commits with other work, the
  // merge stage records its slice checks as owed passes of `oweTo` (the slice whose verify runs
  // next, or the packet review), and that stage runs them on the merged code. Generated files to
  // make again, or any other result, run the verify again: behind the implement of `carryTo` while
  // that slice is open and the slice has verify rounds left (VERIFY_ROUND_CAP), else in the main
  // checkout, at the tip, which is the only place where a verify runs alone. After a failure for a
  // code reason, that verify fixes the reds itself (the stage that finds a red fixes it). Returns a
  // stop, or null. `settledHead` is the last merge commit, or the head of the verify at the tip.
  async function settleBehind(carryTo = null, oweTo = null) {
    settledHead = null
    const todo = lanes
    lanes = []
    let stop = null
    for (const p of todo) {
      const late = await settleLane(p, carryTo, oweTo)
      stop = bothStops(stop, late)
    }
    return stop
  }
  async function settleLane(p, carryTo, oweTo) {
    const out = await p.promise
    const raw = out && out.verify
    const stopOf = (why) => stopOut('stop-request', `${STOP_SEEN.reason} — ${why}`, { mode: 'slug', reviewScope: idx.reviewScope, results, stoppedSlice: p.slice, route: `/wf yolo ${slug}` })
    // The verify behind found the stop request first and did no work: it made no copy and no
    // branch, so nothing is merged, and the next run verifies the slice.
    if (raw && raw.status === 'stopped') {
      seeStop(raw.stopReason)
      return stopOf(`the verify of '${p.slice}' did not run; the next run verifies it`)
    }
    // A partial whose failing items a decision accepted settles like a pass: the next slice moving
    // the branch does not verify it again.
    const passed = behindPassed(raw, idx.priorDeferrals, p.answered)
    const verifiedAt = (raw && raw.headEnd) || p.sha
    const m = await mergeSide(p.slice, p.side, p.next || null, passed ? { to: oweTo || REVIEW_OWED, sha: verifiedAt, fixCommits: verifiedAt !== p.sha } : null)
    const merged = !!m && m.ok === true
    if (!merged) {
      const why = m && (m.conflicts || []).length ? `a conflict in ${m.conflicts.join(', ')}${m.note ? ` (${m.note})` : ''}` : (m && m.note) || 'the merge agent did not return'
      if (carryTo && carryTo !== p.slice) {
        CARRIED_BRANCHES.set(carryTo, { branch: p.side.branch, from: p.slice, conflicts: (m && m.conflicts) || [] })
        verifyOwed.add(p.slice)
        log(`merge:${p.slice} — the fix branch ${p.side.branch} is not merged (${why}): it is carried into the implement of '${carryTo}', and the run goes on. The verify of '${p.slice}' runs again after the last slice`)
        return null
      }
      return stopOut('merge', `the fix branch ${p.side.branch} of the verify of '${p.slice}' is not merged: ${why}. Its fixes are on that branch. Merge it with a merge commit so that both changes hold, then re-run /wf yolo ${slug}`, { mode: 'slug', reviewScope: idx.reviewScope, results, stoppedSlice: p.slice, route: `git merge --no-ff ${p.side.branch}, then /wf yolo ${slug}` })
    }
    if (m.note) log(`merge:${p.slice} — ${m.note}`)
    if ((m.resolved || []).length) log(`merge:${p.slice} — a conflict was resolved in ${m.resolved.join(', ')}`)
    if (m.head) settledHead = m.head
    const t = (raw && raw.terminal) || {}
    const acceptedItems = passed ? (recordAccepted(t.record) ? t.record.acceptedItems : (Array.isArray(t.acceptedItems) ? t.acceptedItems.map(a => a && a.item).filter(Boolean) : [])) : []
    const accepted = acceptedItems.length > 0
    let clean = passed
    // The verify passed on the code of its own branch, at its verified head. When that branch made
    // fix commits, or the merge was resolved by hand, the merge stage owes its checks on the code
    // that holds both: the stage that verifies next runs them, only the gap. No re-check runs here.
    // The merge agent made a merge commit only when the branch held commits: the word of the verify alone does not decide.
    const fixed = (!!raw && !!raw.headEnd && raw.headEnd !== p.sha) || m.merged === true
    const joined = (m.resolved || []).length > 0
    const regenerate = (m.regenerate || []).length > 0
    // A stop request holds: the fix commits are merged, and no verify at the tip starts. A verify
    // that passed still settles, with its owed passes recorded for the next run.
    if (STOP_SEEN.reason && (!passed || regenerate)) return stopOf(`the fix branch of the verify of '${p.slice}' is merged; its verify at the tip runs in the next run`)
    if (passed && regenerate) {
      clean = false
      log(`merge:${p.slice} — generated files to make again: ${m.regenerate.join(', ')} — the verify runs again, at the tip`)
    } else if (passed && (fixed || joined)) {
      // The owe is proved by what the merge agent returns: the names that step check --owe printed,
      // or owedNone when the slice has no check. With neither, the slice is verified again at the tip.
      const owedNames = Array.isArray(m.owed) ? m.owed.filter(n => typeof n === 'string' && n.trim()) : []
      if (owedNames.length || m.owedNone === true) log(`owed: ${owedNames.length ? `${owedNames.length} check(s) of '${p.slice}' (verified at ${String(verifiedAt).slice(0, 8)}) are owed passes of ${oweTo || 'the packet review'}, on the merged code${m.head ? ` at ${String(m.head).slice(0, 8)}` : ''}` : `'${p.slice}' has no slice checks, so nothing is owed`}`)
      else {
        clean = false
        log(`merge:${p.slice} — the merge returned no owed passes of its checks (step check --owe) — the verify runs again, at the tip`)
      }
    }
    if (!clean && passed && STOP_SEEN.reason) return stopOf(`the fix branch of the verify of '${p.slice}' is merged; its verify at the tip runs in the next run`)
    const stopAt = (v) => stopOut(v.stoppedAt, v.reason, { mode: 'slug', reviewScope: idx.reviewScope, results, stoppedSlice: p.slice, route: v.route || `address the gate at '${v.stoppedAt}' on slice '${p.slice}', then re-run /wf yolo ${slug}`, ...(v.questions ? { questions: v.questions } : {}) })
    if (clean) {
      const { res } = await settle({ ...raw, stage: 'verify', slice: p.slice, ...(accepted ? { status: 'complete', accepted: true } : {}) }, idx, p.chain.ran)
      log(accepted
        ? `verify:${p.slice} settled behind, from ${p.sha}: result=${t.result || 'partial'} with its failing items accepted (${acceptedItems.join(', ')})`
        : `verify:${p.slice} passed behind, from ${p.sha}, during the next implement`)
      if (reviewPer) {
        // The review of the slice ran behind after its verify, in the same copy: its fix commits are
        // in the merge. A review that did not clear runs again at the tip, where its gates stop the run.
        const rv = out && out.review
        if (rv && rv.status === 'complete' && evaluateGate('review', rv) !== 'hard-stop') {
          await settle({ ...rv, stage: 'review', slice: p.slice }, idx, p.chain.ran)
          log(`review:${p.slice} passed behind, after its verify`)
        } else {
          log(`the review of '${p.slice}' that ran behind did not clear (${rv ? rv.hardStopReason || rv.status : 'no result'}) — it runs again at the tip`)
          const r = await driveChain(['review'], p.slice, idx, { noWriteBack: true })
          p.chain.ran.push(...(r.ran || []))
          if (r.stopped) return stopAt(r)
        }
      }
      if (reviewPer || !wroteAny(res && res.sliceWriteBack)) await writeBackSliceStatus(p.slice, idx, perSliceStages)
      return null
    }
    // An answer that sends the slice back to its plan or its implement changes code: that work, and
    // the stages after it, run in the main checkout, at the tip.
    const back = raw && p.answered && (raw.routeBack === 'plan' || raw.routeBack === 'implement') ? raw.routeBack : null
    if (back) {
      log(`verify:${p.slice} routes back to ${back} on the answer ${p.answered.key || ''} — running ${back} and the stages after it at the tip`)
      const v = await driveChain(perSliceStages.slice(perSliceStages.indexOf(back)), p.slice, idx, { forceFrom: back, carried: p.answered })
      settledHead = (v && !v.stopped && v.verifyHead) || settledHead
      p.chain.ran.push(...(v.ran || []))
      return v.stopped ? stopAt(v) : null
    }
    // The verify behind asks for a new plan on its own word: the plan is written again once, and the
    // slice is built and verified on it, at the tip.
    if (!passed && !p.answered && ownRouteBack('verify', raw)) {
      const v = await driveChain(perSliceStages, p.slice, idx, { replan: { stage: 'verify', why: raw.hardStopReason || 'the verify found that the plan does not hold' }, replanned: p.chain.replanned === true })
      settledHead = (v && !v.stopped && v.verifyHead) || settledHead
      p.chain.ran.push(...(v.ran || []))
      return v.stopped ? stopAt(v) : null
    }
    // The next verify starts from the evidence of the one that ran behind: it reruns what did not
    // pass there and the tests of what changed since, not the whole suite from scratch.
    const carry = raw ? { sha: p.sha, artifact: raw.artifactPath || null, result: t.result || raw.status || null, failed: failedItems(raw) } : null
    // A verify behind that failed for a code reason after its fix rounds: the next verify fixes
    // those reds itself.
    const fixHere = !passed && fixRoundLeft(raw)
    const carried = carry ? (fixHere ? { ...carry, fixHere: true } : carry) : null
    // Every verify behind that ran is one of the slice's verify rounds (VERIFY_ROUND_CAP), passed or not.
    const used = raw ? p.rounds : p.rounds - 1
    // While a slice is still open, the verify runs behind its implement again: it never runs alone at the tip.
    const at = settledHead || verifiedAt
    if (carryTo && carryTo !== p.slice && verifyRoundsLeft(used) > 0) {
      log(`the verify of '${p.slice}' that ran behind did not pass (${raw ? raw.hardStopReason || (t.result || raw.status) : 'no result'}) — it runs behind the implement of '${carryTo}' again${fixHere ? ', and fixes its reds' : ''}`)
      startBehind(p.slice, at, carryTo, p.chain, { rounds: used, carry: carried })
      return null
    }
    if (carryTo && carryTo !== p.slice) {
      return stopOut('verify', `the verify of '${p.slice}' did not pass after ${used} verify rounds (${raw ? raw.hardStopReason || (t.result || raw.status) : 'no result'}): the rounds of the slice are used`, { mode: 'slug', reviewScope: idx.reviewScope, results, stoppedSlice: p.slice, route: `read the verify record of '${p.slice}', then re-run /wf yolo ${slug}` })
    }
    if (fixHere) log(`the verify of '${p.slice}' that ran behind failed for a code reason (${raw.hardStopReason || (t.result || raw.status)}) — no slice is open, so a verify at the tip fixes its reds`)
    else if (!passed) log(`the verify of '${p.slice}' that ran behind did not pass (${raw ? raw.hardStopReason || raw.status : 'no result'}) — no slice is open, so it runs again in the main checkout, at the tip`)
    const v = await driveChain(['verify'], p.slice, idx, { ...(carried ? { carry: carried } : {}), ...(fixHere ? { verifyAgain: true } : {}), ...(used > 0 ? { verifyRoundsBefore: used } : {}) })
    settledHead = (v && !v.stopped && v.verifyHead) || null
    p.chain.ran.push(...(v.ran || []))
    if (!v.stopped) return null
    return stopAt(v)
  }

  // driveRoster() — walk one partition, then settle the work that still overlaps. Returns a
  // stop-outcome, or null when the whole list cleared. `bounded` marks the re-challenge sweep.
  async function driveRoster(list, bounded) {
    const stop = await walkRoster(list, bounded)
    // No slice verifies after the last one: what it owes goes to the packet review.
    const late = await settleBehind(null, REVIEW_OWED)
    // A plan written ahead for a slice that this run did not reach is on disk: the next run uses it.
    for (const [name, p] of plansAhead) { const r = await p.promise; if (r && r.status === 'complete') stagesOf(name).plan = 'done'; log(`the plan of '${name}' was written ahead and not used in this run — the next run starts from it`) }
    plansAhead.clear()
    return bothStops(stop, late)
  }

  // drivePair() — two slices whose plans share no file, built at the same time: `a` in the main
  // checkout, `b` in a scratch worktree on a side branch. Both plans are written first, and code
  // compares their file lists. The side branch is merged with a merge commit before `b` verifies.
  // Returns { stop, paired }: paired is false when the pair cannot be built together, and then
  // only the plans ran.
  async function drivePair(a, b, walk) {
    const tail = perSliceStages.filter(x => x !== 'plan')
    const stopOf = (chain, name) => stopOut(chain.stoppedAt, chain.reason, { ...walk, stoppedSlice: name, route: chain.route || `address the gate at '${chain.stoppedAt}' on slice '${name}', then re-run /wf yolo ${slug}`, ...(chain.questions ? { questions: chain.questions } : {}) })
    const ra = { slice: a.slice, ran: [], stopped: false }
    const rb = { slice: b.slice, ran: [], stopped: false }
    results.push(ra, rb)
    const take = (into, chain) => { into.ran.push(...(chain.ran || [])); if (chain.stopped) Object.assign(into, { stoppedAt: chain.stoppedAt, reason: chain.reason, stopped: true }) }
    for (const [x, into] of [[a, ra], [b, rb]]) {
      if (planDone(x.slice) && !CARRIED_ISSUES.has(x.slice)) continue
      const pa = plansAhead.get(x.slice)
      plansAhead.delete(x.slice)
      const c = await driveChain(['plan'], x.slice, idx, { noWriteBack: true, ...(pa ? { planAhead: pa } : {}), ...(CARRIED_ISSUES.delete(x.slice) ? { carriedIssues: true } : {}) })
      take(into, c)
      if (c.stopped) return { stop: stopOf(c, x.slice), paired: true }
      plannedEarly.add(x.slice)
    }
    const pc = await pairCheck(a.slice, b.slice)
    if (!pc || pc.known !== true || (pc.shared || []).length) {
      log(`slices '${a.slice}' and '${b.slice}' are not built together: ${pc && pc.known === true ? `their plans share ${pc.shared.slice(0, 3).join(', ')}` : 'one of the plans names no files'}`)
      return { stop: null, paired: false, ra, rb }
    }
    const side = { name: `pair-${b.slice}`, branch: `side/${slug}/${b.slice}`, with: a.slice }
    log(`slices '${a.slice}' and '${b.slice}' share no planned file — building both: '${b.slice}' in a side checkout on ${side.branch}`)
    const [ca, cb] = await Promise.all([
      driveChain(tail, a.slice, idx, {}),
      driveChain(['implement'], b.slice, idx, { side, noWriteBack: true }),
    ])
    take(ra, ca)
    take(rb, cb)
    // The side branch is merged whenever its implement finished, so the records and the branch agree.
    if (!cb.stopped) {
      const m = await mergeSide(b.slice, side, a.slice)
      if (!m || m.ok !== true) {
        const why = m && (m.conflicts || []).length ? `a conflict in ${m.conflicts.join(', ')}` : (m && m.note) || 'the merge agent did not return'
        return { stop: stopOut('merge', `the side branch ${side.branch} of slice '${b.slice}' is not merged: ${why}. Its implement is complete on that branch. Merge it with a merge commit, then re-run /wf yolo ${slug}`, { ...walk, stoppedSlice: b.slice, route: `git merge --no-ff ${side.branch}, then /wf yolo ${slug}` }), paired: true }
      }
      if (m.note) log(`merge:${b.slice} — ${m.note}`)
    }
    if (ca.stopped) return { stop: stopOf(ca, a.slice), paired: true }
    if (cb.stopped) return { stop: stopOut(cb.stoppedAt, `${cb.reason} (the work of '${b.slice}' is on the branch ${side.branch}, in .scratch/worktrees/${slug}/${side.name})`, { ...walk, stoppedSlice: b.slice, route: cb.route || `address the gate on slice '${b.slice}', then re-run /wf yolo ${slug}`, ...(cb.questions ? { questions: cb.questions } : {}) }), paired: true }
    const rest = tail.filter(x => x !== 'implement')
    if (rest.length) {
      const vb = await driveChain(rest, b.slice, idx, {})
      take(rb, vb)
      if (vb.stopped) return { stop: stopOf(vb, b.slice), paired: true }
    }
    return { stop: null, paired: true }
  }

  // ---- the issues of the talk, at each slice boundary ---------------------
  // issueRuns: the investigations of this run (id → { done, final, result }). They run alongside
  // the next slice; their placement is applied at the boundary after it. `finished` holds the
  // slices that ended in this run: an issue delivered to one of their stages and not closed is
  // placed again, one rung higher.
  const issueWork = issueInvestigations({
    maxParallel: ISSUE_MAX_PARALLEL, maxPerRun: ISSUE_MAX_PER_RUN, investigate: investigateIssue, log,
    earlier: idx.issueRecords || [], answered: ANSWERED,
  })
  const { runs: issueRuns, finished, report: issueReport } = issueWork

  // issueBoundary() — between two slices: place what is ready, then start new investigations.
  // Returns the roster read to walk on (read again when a placement changed it).
  async function issueBoundary(after, fresh, { drain = false } = {}) {
    if (drain) {
      const waiting = [...issueRuns.values()].filter(r => !r.done)
      if (waiting.length) log(`the walk waits for ${waiting.length} issue investigation(s) before the end of the run`)
      await Promise.all(waiting.map(r => r.promise))
    }
    const open = (fresh && fresh.issues) || []
    const ids = issueWork.toPlace(open)
    let changed = false
    if (ids.length) {
      const finals = ids.filter(id => (issueRuns.get(id) || {}).final)
      const running = lanes.map(l => `verify:${l.slice}`)
      const placed = await placeIssues(ids, { after, running, reviewOpen: !reviewPer, final: finals })
      for (const r of (placed && placed.results) || []) {
        const run = issueRuns.get(r.id)
        if (run) run.placedOnce = true
        if (r.error) { log(`issue ${r.id} is not placed: ${r.error}`); continue }
        if (r.already && !r.waiting) continue
        if (r.status === 'incomplete') {
          if (run && !run.final && issueWork.canStart()) { issueWork.startOne(run.issue, true); continue }
          log(`issue ${r.id}: the investigation left facts out — ${r.why || 'no detail'}`)
          continue
        }
        if (r.waiting || r.status === 'ask') {
          if (!issueReport.held.includes(r.id)) { issueReport.held.push(r.id); log(`issue ${r.id} is held for the person: ${r.why || 'see the held question'} — the run builds the other slices`) }
          continue
        }
        issueReport.placed.push({ id: r.id, rung: r.rung, target: r.target, action: r.action })
        log(`issue ${r.id} placed: rung ${r.rung} → ${r.target || 'none'} (${r.action}) — ${r.why || ''}`)
        if (r.action === 'add' || r.action === 'carry') changed = true
      }
      if (changed) fresh = await rosterNow(after)
    }
    if (!drain) issueWork.start(((fresh && fresh.issues) || []))
    for (const [id, run] of issueRuns) if (run.done && run.result && run.result.ok && !issueReport.investigated.includes(id)) issueReport.investigated.push(id)
    return fresh
  }

  // walkOn() — the walk after a boundary: the fresh roster, the slices added to it, and the
  // plans written again for issues that were carried in.
  async function walkOn(after, left, known, announced) {
    let fresh = await rosterNow(after)
    fresh = await issueBoundary(after, fresh)
    const next = rewalk(left, fresh, known, { designSettled: idx.designSettled === true })
    return takeWalk(after, next, known, announced)
  }
  async function takeWalk(after, next, known, announced) {
    if (next.changes.length) log(`roster changed during '${after}': ${next.changes.join('; ')}`)
    for (const n of next.taken) {
      const e = next.list.find(x => x.slice === n)
      known.add(n)
      if (e && !idx.slices.some(x => x.slice === n)) idx.slices.push(e)
      log(`slice '${n}' was added to the roster during this run${e && e.addedBy ? ` by ${e.addedBy}` : ''} — driven in this run`)
    }
    const added = next.added.filter(a => !announced.has(a.slice))
    added.forEach(a => announced.add(a.slice))
    next.added.forEach(a => waitingSlices.set(a.slice, a.why))
    ;(next.vanished || []).forEach(n => vanished.add(n))
    if (added.length) log(`slice(s) added to the roster after this run started: ${added.map(a => `${a.slice} (${a.why})`).join(', ')} — not driven now; the end of the walk looks at them again`)
    for (const n of next.carried) {
      if (!next.list.some(x => x.slice === n) || CARRIED_ISSUES.has(n)) continue
      const pa = plansAhead.get(n)
      if (pa) { await pa.promise; plansAhead.delete(n) }
      plannedEarly.delete(n)
      CARRIED_ISSUES.add(n)
    }
    return next.list
  }

  async function walkRoster(list, bounded) {
    // The fields of every stop of the roster walk.
    const walk = { mode: 'slug', reviewScope: idx.reviewScope, results }
    // A checkpoint window in which no stage ran built nothing, so it is not checked: a resumed
    // run otherwise re-checks every finished slice first. A window whose decisions touched the
    // charter adds the charter commitments to the check.
    let workSinceCheckpoint = false
    let charterTouched = false
    // The slices still to drive. The primary pass reads the roster again after each slice
    // that ran a stage, so an order or a retirement made during the run takes effect at
    // the next slice. A slice that ran nothing took no time, so nothing is read after it.
    let left = [...list]
    const known = new Set((idx.slices || []).map(x => x.slice))
    const announced = new Set()
    for (let si = 0; left.length; si++) {
      const s = left.shift()
      // An already-skipped roster entry (00-index slices[].status: skipped, with its
      // skip record) has nothing to drive — walking it into verify HARD-STOPs the
      // whole run at a slice a human already retired. Skip it, keep it countable.
      if (s.status === 'skipped' || s.status === 'dropped') {
        log(`slice '${s.slice}' is status: ${s.status} in the roster — skipping (it left the roster; nothing to drive)`)
        results.push({ slice: s.slice, skipped: true, ran: [], stopped: false })
        continue
      }
      const mine = stagesOf(s.slice)
      const nextUp = () => left.find(x => !retiredNow(x)) || null
      // The slice that takes a fix branch that could not be merged: the next one whose implement has not run.
      const carryTarget = () => { const n = nextUp(); return n && stagesOf(n.slice).implement !== 'done' ? n.slice : null }
      const unrelated = (x, y) => !(x.dependsOn || []).includes(y.slice) && !(y.dependsOn || []).includes(x.slice)
      // ---- two slices at once (pairSlices) ---------------------------------
      // Only for two slices that both still need their implement, that do not depend on each
      // other, and that carry no answer; the branch must take commits.
      const mate = PAIR_SLICES && !bounded && idx.branch.commits === true ? nextUp() : null
      const pairable = (x) => stagesOf(x.slice).implement !== 'done' && !answeredFor(ANSWERED, 'plan', x.slice) && !answeredFor(ANSWERED, 'implement', x.slice) && !answeredFor(ANSWERED, 'verify', x.slice)
      if (mate && pairable(s) && pairable(mate) && unrelated(s, mate)) {
        const pair = await drivePair(s, mate, walk)
        if (pair.paired) {
          left = left.filter(x => x !== mate)
          workSinceCheckpoint = true
          charterTouched = true
          const lateP = await settleBehind(carryTarget(), carryTarget())
          if (pair.stop || lateP) return bothStops(pair.stop, lateP)
          finished.add(s.slice); finished.add(mate.slice)
          left = await walkOn(mate.slice, left, known, announced)
          continue
        }
        // Not a pair: both plans are written, and the two slices run one after the other.
      }
      // ---- the plan of the next slice, ahead (planAhead) ---------------------
      const beforeImplement = () => {
        if (!PLAN_AHEAD || bounded) return
        const n = nextUp()
        if (!n || plansAhead.has(n.slice) || planDone(n.slice)) return
        // A slice that needs the code of this one is planned after that code exists.
        if ((n.dependsOn || []).includes(s.slice) || answeredFor(ANSWERED, 'plan', n.slice)) return
        log(`yolo → plan ${slug} ${n.slice} (ahead, during the implement of '${s.slice}')`)
        plansAhead.set(n.slice, { during: s.slice, codeMoved, promise: runStage('plan', n.slice, idx, { ahead: s.slice }).catch(() => null) })
      }
      // ---- the verify of this slice, behind (verifyBehind) -------------------
      // The verify of every slice runs behind while a next slice is open: with an answer for it, and
      // with its per-slice review, which follows it in the same copy. Not for an xs or s slice (its
      // implement agent verifies), not for the last slice (no slice is open), not on a branch that
      // takes no commit, and not in the bounded sweep. Not when the next slice's implement is already
      // done (a run that resumes): nothing would build beside the verify, so it runs at the tip.
      const behind = VERIFY_BEHIND && !bounded && idx.branch.commits === true && !SELF_VERIFY_SIZES.includes(s.complexity) && mine.verify !== 'done' && !!nextUp() && stagesOf(nextUp().slice).implement !== 'done'
      const ahead = plansAhead.get(s.slice)
      plansAhead.delete(s.slice)
      // While a verify runs behind, this slice stops after its implement: the fix commits of that
      // verify join the tip before this slice is verified.
      const split = behind || lanes.length > 0
      const stagesNow = (split ? ['plan', 'implement'] : perSliceStages).filter(x => !(x === 'plan' && plannedEarly.has(s.slice)))
      const beside = lanes.map(l => ({ slice: l.slice, branch: l.side.branch, review: reviewPer }))
      const chain = await driveChain(stagesNow, s.slice, idx, { bounded, beforeImplement, ...(CARRIED_ISSUES.delete(s.slice) ? { carriedIssues: true } : {}), ...(ahead ? { planAhead: ahead } : {}), ...(split ? { noWriteBack: true } : {}), ...(beside.length ? { beside } : {}) })
      results.push(chain)
      if ((chain.ran || []).length > 0) workSinceCheckpoint = true
      if (touchesCharter(chain.ran, idx.charter)) charterTouched = true
      // The verify of the slice before this one ran during this implement: its result is due now.
      const late = await settleBehind(carryTarget(), s.slice)
      if (chain.stopped) {
        return bothStops(stopOut(chain.stoppedAt, chain.reason, { ...walk, stoppedSlice: s.slice, route: chain.route || `address the gate at '${chain.stoppedAt}' on slice '${s.slice}', then re-run /wf yolo ${slug}`, ...(chain.questions ? { questions: chain.questions } : {}) }), late)
      }
      if (late) return late
      if (split) {
        // An agent of this run found a stop request: the verify of this slice does not start.
        if (STOP_SEEN.reason) return stopOut('stop-request', `${STOP_SEEN.reason} — stopped before verify:${s.slice}`, { ...walk, stoppedSlice: s.slice, route: `/wf yolo ${slug}` })
        // The verify behind starts at the commit that holds the fixes of the slice before, when
        // there is one (its merge, or its verify at the tip): it also holds this slice.
        const at = settledHead || chain.headEnd
        if (behind && at && nextUp()) {
          startBehind(s.slice, at, (nextUp() || {}).slice || null, chain)
        } else {
          // No commit id to verify at, or no slice left to build: the rest of the slice runs here.
          const v = await driveChain(perSliceStages.filter(x => x !== 'plan' && x !== 'implement'), s.slice, idx, chain.replanned ? { replanned: true } : {})
          chain.ran.push(...(v.ran || []))
          if (v.stopped) return stopOut(v.stoppedAt, v.reason, { ...walk, stoppedSlice: s.slice, route: v.route || `address the gate at '${v.stoppedAt}' on slice '${s.slice}', then re-run /wf yolo ${slug}`, ...(v.questions ? { questions: v.questions } : {}) })
        }
      }
      // Charter fidelity checkpoint every K slices (not after the last, which the
      // slug-wide review + final scenario cover). A `broken` commitment stops the run.
      // Only on the primary pass: the sweep builds nothing, so it cannot drift a charter.
      const isLast = left.length === 0
      const checkpointDue = !bounded && !isLast && (si + 1) % CHECKPOINT_EVERY === 0
      // A check is due only after a window in which a stage ran.
      if (checkpointDue && !workSinceCheckpoint) {
        log(`charter checkpoint after '${s.slice}' skipped — no stage ran since the last checkpoint`)
      } else if (checkpointDue) {
        const touched = charterTouched
        workSinceCheckpoint = false
        charterTouched = false
        const cp = await charterCheckpoint(idx, s.slice, { charterTouched: touched })
        if (cp) {
          charterCheckpoints.push({ throughSlice: s.slice, ...cp })
          const broken = (cp.commitments || []).filter(c => c && c.status === 'broken')
          const atRisk = (cp.commitments || []).filter(c => c && c.status === 'at-risk')
          if (atRisk.length) log(`charter checkpoint after '${s.slice}': ${atRisk.length} commitment(s) at-risk — ${atRisk.map(c => c.id).join(', ')}`)
          if (broken.length) {
            return stopOut('charter-checkpoint', `charter commitment(s) BROKEN after '${s.slice}': ${broken.map(c => `${c.id} (${c.note || 'no note'})`).join('; ')} — the build has departed from what the intake committed to; a human must re-decide before continuing`, { ...walk, stoppedSlice: s.slice, charterCheckpoints, route: `read the broken commitment(s), decide whether to re-shape or accept, then re-run /wf yolo ${slug}` })
          }
          // Standing steering — a crossed veto outranks every auto-resolve, so it stops the run.
          const crossed = (cp.steeringViolations || []).filter(v => v && v.kind === 'veto')
          const vetoes = crossed.filter(v => !SHOWN_STEERING.has(String(v.entry)))
          if (crossed.length > vetoes.length) log(`steering check after '${s.slice}': ${crossed.length - vetoes.length} veto(es) the person saw at an earlier stop — not a stop again`)
          for (const v of vetoes) SHOWN_STEERING.add(String(v.entry))
          const prefs = (cp.steeringViolations || []).filter(v => v && v.kind === 'preference')
          if (prefs.length) log(`steering check after '${s.slice}': ${prefs.length} preference(s) not followed — ${prefs.map(v => v.entry).join('; ')}`)
          if (vetoes.length) {
            return stopOut('steering-checkpoint', `steering veto(es) CROSSED after '${s.slice}': ${vetoes.map(v => `"${v.entry}"${v.note ? ` (${v.note})` : ''}`).join('; ')} — the built code contradicts the user's standing instructions in the decision store`, { ...walk, stoppedSlice: s.slice, charterCheckpoints, route: `read the crossed veto(es) with wf.mjs decide list --kind steer, fix the code or supersede the entry, then re-run /wf yolo ${slug}` })
          }
        }
      }
      finished.add(s.slice)
      if (!bounded && (chain.ran || []).length) left = await walkOn(s.slice, left, known, announced)
      // The end of the walk: the investigations still running finish, and their placements are
      // applied, so that a slice added for an issue is still driven in this run.
      if (!bounded && !left.length && issueRuns.size) {
        for (let round = 0; round < 3 && !left.length && [...issueRuns.values()].some(r => !r.done || !r.placedOnce); round++) {
          const fresh = await issueBoundary(s.slice, await rosterNow(s.slice), { drain: true })
          left = await takeWalk(s.slice, rewalk([], fresh, known, { designSettled: idx.designSettled === true }), known, announced)
        }
      }
    }
    return null
  }

  // buildLeftOver() — after the walk, before the review: every slice of the roster is done, deferred,
  // skipped or dropped. A slice that is still open is built now; one that cannot be stops the run,
  // named, so a review never reads a packet that lacks a slice. Returns a stop, or null.
  async function buildLeftOver() {
    const base = { mode: 'slug', reviewScope: idx.reviewScope, results }
    const stopLeft = (open) => stopOut('open-slice', `${open.length === 1 ? 'a slice is' : `${open.length} slices are`} still open, so the review does not start: ${open.map(([n, why]) => `'${n}' (${why})`).join(', ')}`, { ...base, stoppedSlice: open[0][0], route: `settle what each open slice waits for, then re-run /wf yolo ${slug}` })
    for (const name of verifyOwed) {
      const c = [...CARRIED_BRANCHES.values()].find(b => b.from === name)
      if (c) return stopLeft([[name, `the fix branch ${c.branch} of its verify is not merged`]])
      log(`the verify of '${name}' is still open — it runs now, with its fix branch merged`)
      const v = await driveChain(perSliceStages.filter(x => x !== 'plan' && x !== 'implement'), name, idx, {})
      const chain = results.find(r => r && r.slice === name)
      if (chain) chain.ran.push(...(v.ran || []))
      if (v.stopped) return stopOut(v.stoppedAt, v.reason, { ...base, stoppedSlice: name, route: v.route || `address the gate at '${v.stoppedAt}' on slice '${name}', then re-run /wf yolo ${slug}`, ...(v.questions ? { questions: v.questions } : {}) })
    }
    verifyOwed.clear()
    for (let round = 0; round < 2; round++) {
      const names = [...new Set([...vanished, ...waitingSlices.keys()])].filter(n => !finished.has(n))
      vanished.clear()
      if (!names.length) return null
      const fresh = await rosterNow([...finished].pop() || names[0])
      if (STOP_SEEN.reason) return stopOut('stop-request', `${STOP_SEEN.reason} — stopped before the review`, { ...base, route: `/wf yolo ${slug}` })
      const short = shortRead(fresh)
      const rows = new Map(((fresh && fresh.slices) || []).filter(r => r && r.slice).map(r => [r.slice, r]))
      const next = rewalk([], fresh, new Set(idx.slices.map(x => x.slice)), { designSettled: idx.designSettled === true })
      const open = []
      const build = []
      for (const n of names) {
        const r = rows.get(n)
        if (!r && !short) continue // two whole reads agree: it left the roster
        if (r && SLICE_DONE.has(String(r.roster))) continue
        const known = idx.slices.find(x => x.slice === n)
        const taken = next.taken.includes(n) ? next.list.find(x => x.slice === n) : null
        if (r && known) build.push({ ...known, status: r.roster || known.status, dependsOn: Array.isArray(r.dependsOn) ? r.dependsOn.map(String) : known.dependsOn || [] })
        else if (taken) { idx.slices.push(taken); build.push(taken) }
        else open.push([n, !r ? 'the roster could not be read whole' : (next.added.find(a => a.slice === n) || {}).why || waitingSlices.get(n) || 'it is not built'])
      }
      waitingSlices.clear()
      if (build.length && round === 0) {
        log(`the walk ended with ${build.map(b => `'${b.slice}'`).join(', ')} not built — building before the review`)
        const stop = await driveRoster(walkOrder(build), false)
        if (stop) return stop
      }
      for (const b of build) if (!finished.has(b.slice)) open.push([b.slice, 'it is not built'])
      if (open.length) return stopLeft(open)
    }
    return null
  }

  // The walk follows depends-on, then roster order.
  outcome = await driveRoster(walkOrder(primary), false)
  if (!outcome) outcome = await buildLeftOver()
  if (!outcome) {
    if (reviewPer) {
      // Endpoint: every per-slice review clean. Stop before ship.
      outcome = { ok: true, mode: 'slug', reviewScope: 'per-slice', stopped: false, results, route: `/wf ship ${slug}` }
    } else {
      // slug-wide: every slice verified → ONE slug-wide review over the branch diff.
      // This is the run's TARGET, so it runs before the re-challenge sweep.
      outcome = await slugWideReview(idx, results)
    }
  }
  // The bounded re-challenge sweep, last — after the target, in the same run. A
  // stop here is real (a wall that fell now needs evidence the slice cannot yet
  // produce), but it can no longer starve the work the run was launched for.
  if (!outcome.stopped && sweep.length) {
    const swept = await driveRoster(sweep, true)
    // The slug-wide review already ran: the hand-back keeps it, and the route resumes at the swept slice.
    if (swept) {
      const resume = swept.stoppedSlice && typeof swept.route === 'string' && swept.route.endsWith(`/wf yolo ${slug}`)
        ? `${swept.route} ${swept.stoppedSlice}` : swept.route
      outcome = { ...swept, slugWide: outcome.slugWide, sweptAfterTarget: true, route: resume }
    }
  }
  // Surface the charter checkpoints on the slug hand-back (both the stop and the endpoint).
  if (charterCheckpoints.length && !outcome.charterCheckpoints) outcome.charterCheckpoints = charterCheckpoints
  // The issues of the talk that this run investigated, placed, or held for the person.
  if (issueReport.investigated.length || issueReport.placed.length || issueReport.held.length || issueReport.notStarted.length || (issueReport.waits || []).length) outcome.issues = issueReport
  // The digest names each issue that still waits for an investigation, and why.
  if ((issueReport.waits || []).length) log(`issues waiting for an investigation: ${issueReport.waits.map(w => `${w.id}${w.blocks ? ` (blocks ${w.blocks})` : ''}: ${w.why}`).join('; ')}`)
}

// Collect, then RECONCILE against what was actually recorded. The driver's
// re-derivation never overrides a classification a stage decision or the index
// ledger already made; where they disagree the recorded answer is reported and the
// disagreement is named, so the aggregate can no longer contradict its own inputs.
const collected = collectDeferrals(outcome)
const { deferrals, reconciled } = reconcileDeferrals(outcome, collected, idx.priorDeferrals)
if (deferrals.length) {
  outcome.runtimeEvidenceDeferrals = deferrals
  log(`runtime-evidence deferrals on this run: ${deferrals.length} — review proceeds; /wf ship blocks until each is cleared by /wf probe or a re-verify in a capable environment`)
}
if (reconciled.length) {
  outcome.reconciled = reconciled
  log(`reconciled ${reconciled.length} deferral classification(s) against the recorded ledger: ${reconciled.map(r => `${r.ac} is '${r.recordedClassification}' per the ${r.source}, not a runtime-evidence deferral`).join('; ')} — reported, never silently re-labeled`)
}
// Verify's recorded FAIL semantics survive into the outcome, beside the
// deferrals and never merged into them. A fail says the behavior is wrong; a
// deferral says evidence is missing. Reporting the first as the second sends the
// user to collect evidence for a defect.
const failures = collectSubstantiveFailures(outcome)
if (failures.length) {
  outcome.substantiveFailures = failures
  log(`substantive verify failures this run: ${failures.length} (${failures.map(f => f.slice || 'slug').join(', ')}) — these are DEFECTS, not deferrals, and no /wf probe will clear them`)
}
// Honest error accounting. "0 errors" may no longer coexist with subagents
// that hit rejected writes or schema retries and recovered.
const subagentErrors = collectSubagentErrors(outcome)
if (subagentErrors) {
  outcome.subagentErrors = subagentErrors
  log(`subagent errors this run: ${subagentErrors.recovered} recovered, ${subagentErrors.fatal} fatal across ${subagentErrors.agents.length} agent(s) — recovered errors did not change any verdict, but the run does not claim zero`)
}
// Clearing-event tripwire: an event that already came true gets NOTICED.
const tripwire = clearingTripwire(idx.priorDeferrals)
if (tripwire) {
  outcome.clearingEventsSatisfied = tripwire
  log(`clearing-event tripwire: ${tripwire.length} open deferral(s) appear ALREADY CLEARED by their recorded clearing-probe (${tripwire.map(t => `${t.slice || '?'}/${t.ac || '?'}`).join(', ')}) — run /wf probe ${slug} to capture the evidence; nothing was cleared automatically`)
}
// The person's ship-unattended yes of this run: a slug run that reached its endpoint clean ships
// on its own. An open deferral or a verify failure is a hard stop of ship: the agent does not start.
if (SHIP && !outcome.stopped && idx.mode !== 'slice' && outcome.route === `/wf ship ${slug}`) {
  const held = deferrals.length ? `${deferrals.length} open runtime-evidence deferral(s)` : failures.length ? `${failures.length} verify failure(s)` : null
  if (held) {
    outcome.ship = { shipped: false, stoppedAt: 'before-ship', reason: `${held}: a hard stop of ship` }
    log(`unattended ship not started: ${held}; /wf ship ${slug} once it is cleared`)
  } else {
    phase('Ship')
    log(`yolo → ship ${slug} (the person said yes at the start of this run)`)
    const sh = (await shipRun()) || { shipped: false, stoppedAt: 'ship', reason: 'the ship agent returned nothing' }
    outcome.ship = sh
    if (sh.shipped) outcome.route = `/wf retro ${slug}`
    else log(`unattended ship stopped at ${sh.stoppedAt || 'ship'}: ${sh.reason || 'no reason given'}; /wf ship ${slug} goes on from there`)
  }
}
// The previous driver's fate rides on the hand-back, so a resuming session
// never has to guess (and never gets to guess wrong).
if (priorDriver) outcome.priorDriver = priorDriver
if (RUN_ID) outcome.runId = RUN_ID
outcome.journal = JOURNAL_PATH
// Standing deferral pressure across prior (index) + this run, made visible here.
const pressure = deferralPressure(idx.priorDeferrals, deferrals)
if (pressure && pressure.open > 0) {
  outcome.deferralPressure = pressure
  const bits = [`${pressure.open} open`]
  if (pressure.oldestDeferredAt) bits.push(`oldest since ${pressure.oldestDeferredAt}`)
  if (pressure.repeatWalls) bits.push(`${pressure.repeatWalls} repeat-of wall(s)`)
  log(`deferral pressure: ${bits.join(', ')} — surfaced so the pile does not hide inside artifacts; plan's repeat-deferral tripwire governs retirement`)
}
if (branchAction) outcome.branch = branchAction   // surface the up-front create/switch in the hand-back
// The last agent writes the run-end line, with the stop and its reason.
const cleanStop = outcome.stoppedAt === 'stop-request'
const waiting = Array.isArray(outcome.questions) && outcome.questions.length > 0
const resumeCmd = `/wf yolo ${slug}${slice ? ' ' + slice : ''}`
if (outcome.stopped) outcome.stopClass = stopClassOf(outcome, WF_BUGS)
if (SHOWN_STEERING.size) outcome.steeringShown = [...SHOWN_STEERING]
if (outcome.stopClass === 'wf-bug') {
  outcome.wfBugs = WF_BUGS
  // One question: the fault is filed, and the person says whether the run goes on.
  outcome.resumeQuestion = { question: `The run stopped on a fault of wf (${WF_BUGS.map(b => b.title).join('; ')}). It is filed as a report. Resume the run?`, options: ['Resume the run', 'Stop here'], recommended: 'Resume the run' }
}
const ended = await runEnd(outcome.stopped ? (outcome.stoppedAt || 'stopped') : null, outcome.stopped && !cleanStop ? outcome.reason : null,
  waiting ? { status: 'waiting', reason: `${outcome.questions.length} question(s) wait for the person`, resume: resumeCmd }
  : outcome.stopped ? { status: 'stopped', reason: outcome.reason || outcome.stoppedAt || 'stopped', resume: resumeCmd }
  : { status: 'done', resume: outcome.route }, outcome.stopClass === 'wf-bug' ? WF_BUGS : [])
// The run-end agent could not confirm the end line: the main session's own end (yolo/_commentary.md,
// "When the Workflow returns") writes it.
if (!ended?.ended) {
  outcome.runEndUnconfirmed = true
  log('the run-end agent did not confirm the end line: the end command of the main session writes it')
}
// A scratch worktree that the run end could not remove is the person's to look at.
if (ended?.worktreesKept?.length) {
  outcome.worktreesKept = ended.worktreesKept
  log(`scratch worktrees kept: ${ended.worktreesKept.join('; ')}`)
}
// The questions of a stopped run: the main session asks them, records each answer, and relaunches.
if (waiting) {
  outcome.route = `answer the questions, record each answer with decide add, then re-run ${resumeCmd} with args.answered`
  log(`yolo waits for the person: ${outcome.questions.length} question(s) — ${questionsText(outcome.questions)}`)
}
// The questions that a standing answer settled with no ask: the person sees each one, and the
// command that makes its key asked again.
const standingSettled = standingSettledOf(outcome)
if (standingSettled.length) {
  outcome.standingSettled = standingSettled
  log(`settled by standing rule, not asked: ${standingSettled.map(x => `${x.key} (${x.stage || 'stage'}${x.slice ? ':' + x.slice : ''})`).join('; ')}; to be asked again: /wf project standing`)
}
// Delegate mode: the person gets every delegate decision of this run in one list at the end.
if (DELEGATE) outcome.delegate = { digest: `${WF_CMD} decide list "${projectRoot}" ${slug} --by delegate` }
// Each verify item that a decision accepted: the hand-back names the slice, the item and who accepted it.
const accepted = acceptedResiduals(outcome)
if (accepted.length) {
  outcome.acceptedResiduals = accepted
  log(`accepted verify items: ${accepted.map(a => `${a.slice || slug} ${a.item} (by ${a.by})`).join('; ')} — each delegate accept is a residual finding of the review`)
}
// Decision digest: every autonomous decision this run recorded, grouped by class,
// so the human's post-run inspection is structured, not archaeological.
const digest = decisionDigest(outcome)
if (digest) {
  outcome.decisionDigest = digest
  const parts = Object.entries(digest.byClass).map(([k, n]) => `${n} ${k}`).join(', ') || 'none classified'
  // The guarantee is stated with its qualifier attached. "0 intent-bearing
  // escapes" out of 173 decisions means nothing if 40 of them were never checked.
  const guarantee = digest.unclassified.length
    ? `intent-bearing escapes: ${digest.intentBearing.length} — SUSPECT: ${digest.unclassified.length} decision(s) could not be classified and are NOT covered by that number; review them`
    : `intent-bearing escapes: ${digest.intentBearing.length} (every decision classified)`
  log(`autonomous decisions this run: ${digest.total} (${parts}) — ${guarantee}`)
}
// The run-end digest: one row per slice, each stage with its status and a link to its record.
const table = sliceTable(outcome)
if (table) outcome.sliceTable = table
// Standing steering — what the stages honored, and where steering stopped or was crossed.
const steering = steeringDigest(outcome)
if (steering) {
  outcome.steering = steering
  log(`steering: ${steering.honored.length} honored, ${steering.conflicts.length} stage stop(s) on a conflict, ${steering.violations.length} checkpoint violation(s)${steering.conflicts.length ? ` — ${steering.conflicts.map(c => `${c.stage}${c.slice ? ':' + c.slice : ''} "${c.entry}"`).join('; ')}` : ''}`)
}
// A stop request is a clean end, not a HARD-STOP. The resume command
// is the route; the main session deletes the control file and reports the stop.
if (outcome.stoppedAt === 'stop-request') {
  outcome.stopRequest = { kind: outcome.stoppedAt, controlFile: CONTROL_PATH, slice: outcome.stoppedSlice || outcome.slice || null }
  outcome.route = `/wf yolo ${slug}${slice ? ' ' + slice : ''}`
  log(`yolo stopped on a stop request: ${outcome.reason} — resume with ${outcome.route}`)
} else if (!waiting) log(outcome.stopped ? `yolo HARD-STOP at ${outcome.stoppedAt || 'orient'}: ${outcome.reason}` : `yolo reached the endpoint — next: ${outcome.route}`)
return outcome
