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
