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
