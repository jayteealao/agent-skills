// The registry: which tool of the wf MCP server runs each operation of wf.mjs, and what the
// operation does. Tools follow the effect, because a permission applies to a whole tool:
//
//   wf_context  where the work stands, and what to do next (read)
//   wf_read     records, decisions, findings and messages (read)
//   wf_query    every other read, and read-only code
//   wf_run      writes of the records of this computer, and code that writes them
//   wf_step     the steps of a slice
//   wf_decide   answers, holds and the decisions of a stage
//   wf_wait     a wait for an answer, a message, a job or the next event of a run
//   wf_job      a long run: a suite, a check, a drive, a job
//   wf_act      effects outside the records: git, GitHub, servers, the records repo, setup
//   wf_person   what only the person does: consent, approvals, rules, standing answers
//
// `read` names the flag with which a writing operation only reads (`index --check`): a read tool
// runs it only with that flag. A test holds every operation of wf.mjs to one row.
import { allOps } from './forms.mjs';

const ROWS = {
  wf_context: 'dispatch | brief | requires | status',
  wf_read: 'record get | record list | record where | decide list | decide answered | findings list | findings table | findings metrics | talk read | talk list | msg list | msg read | inbox | design comments | step where',
  wf_query: `help | describe | skill-dir | target | cost | stamp | doctor | base check | slice-files | ship facts | defer check | progress show | progress evidence
    | profile show | profile timebox | profile hooks | profile covered | profile affected | consent check | standing suggest | standing list | standing check
    | rule list | rule candidates | rule audit | carried list | records status | records images | records rewrite list | records rewrite check | records rewrite verify | records parked | records parked show | board digest | page brief | page check | gh status | talk resources | talk jobs
    | design next | design status | design doctor | design list | design tokens import | design components | design versions | design approved
    | design state | design refs check | design capture-path | design server status | design server url | record evidence | report list | report show
    | packet scope | solutions match | docs-drift check | obligation list | flaky list | change show`,
  wf_run: `record put | record draft | record edit | record set | record stage-done | record migrate | findings add | findings set | findings place | packet fold
    | board add | board apply | board set | board prose | board render | board adopt | board move | board regroup | board remove
    | slice drop | slice move | slice add | slice carry | slice split | slice merge | change propose | issue place | carried import | report add | report built | progress set | talk post | talk reply | talk close | talk ping | talk claim | talk release | msg post
    | page put | profile set | profile record | profile budget | index
    | design init | design foundation | design component add | design component link | design component remove | design component spec
    | design components scan | design components none | design components verify | design screen add | design screen remove | design screen rename
    | design explore add | design tokens | design track | design review-done | design round | design restore | design rounds drop
    | design viewports | design areas | design refs add | design comments reply | design comments add | design migrate
    | obligation add | obligation link | obligation satisfy | obligation extend | obligation trigger | flaky quarantine`,
  wf_step: 'step start | step done | step check | step stop | step retry | step complete',
  wf_decide: 'decide add | decide hold | decide drop | decide end | decide tidy | decide import',
  wf_wait: 'decide wait | talk wait | progress watch',
  wf_job: 'drive | watch start | profile run | receipt | talk job | design check | design captures | design review-pack',
  wf_act: `records link | records sync | records push | records flush | records close | records retry | records dismiss | records migrate
    | records claim | records release | records decline | records parked take | gh flush | gh backfill | setup | modernize | close | ship ready | ship merge | ship finish
    | control stop | control clear | control show | control redirect | worktree add | worktree remove | design publish | design server start | design server stop | design server install | design server uninstall`,
  wf_person: 'report decide | records join | records take | records parked drop | records rewrite backup | records rewrite export | records rewrite mirror | consent grant | consent revoke | rule add | rule end | rule adopt | carried place | carried drop | standing set | standing clear | standing decline | design approve | design waive | findings approve | obligation cancel | change approve | change refuse | change undo',
};

// The sibling scripts (lib/ops/forms.mjs SIBLINGS), by the same rule: long runs to wf_job, state
// to wf_run, the person's choices to wf_person, git and terminal effects to wf_act.
const SIBLING_ROWS = {
  wf_query: `campaign check | campaign status | campaign plan | campaign scope-report | campaign place | campaign change show
    | orchestrate contract get | orchestrate screen | orchestrate state | orchestrate roster | orchestrate holdout | orchestrate helpers | orchestrate outcome
    | optimize status | optimize propose-context | optimize report | goal status | goal lifecycle | prototype status | prototype check
    | ideate-sources args | ideate-sources check | design-boards check
    | artifact list | artifact show | artifact guide | artifact comments | artifact data | artifact check`,
  wf_run: `campaign write | campaign archive | campaign next | campaign open | campaign reopen | campaign close | campaign slice-order
    | campaign ci-findings | campaign fidelity-fix | campaign propose | campaign fold | campaign change propose
    | orchestrate contract put | orchestrate change propose | orchestrate path | orchestrate hold | orchestrate unproven | orchestrate milestones
    | orchestrate unit | orchestrate unit amend | orchestrate unit drop | orchestrate result | orchestrate scenario-wrong | orchestrate evidence | orchestrate scrub
    | orchestrate started | orchestrate resumed | orchestrate recover | orchestrate pause | orchestrate resume
    | optimize merge-consider | optimize idea-claim | optimize profile-record | optimize resume
    | goal arm | goal park | goal clear | prototype report | ideate-sources reference | ideate-sources pick
    | artifact put | artifact edit | artifact reply | artifact change | artifact restore | artifact keep | artifact style`,
  wf_job: `orchestrate dispatch | orchestrate measure | orchestrate baseline | goal check | artifact export
    | optimize metric-check | optimize baseline | optimize trial | optimize merge-trial | optimize checkpoint | optimize profile | optimize probe | optimize ablate`,
  wf_wait: 'orchestrate wait | artifact wait',
  wf_act: `campaign land | campaign start | campaign built | campaign done | campaign merge | campaign migrate | campaign remove-worktree
    | orchestrate send | orchestrate keys | orchestrate end | orchestrate take-over | orchestrate hand-back | orchestrate reap
    | optimize round-open | optimize round-close | optimize merge-close | optimize finish | optimize cleanup | optimize probe-open | optimize prune
    | prototype start | prototype decide | prototype cleanup | ideate-sources issues | design-boards ansi | artifact url`,
  wf_person: `campaign skip | campaign unskip | campaign ahead | campaign digest | campaign reshape | campaign confirm | campaign move | campaign split
    | campaign change approve | campaign change refuse | campaign change undo
    | orchestrate contract design | orchestrate contract approve | orchestrate change approve | orchestrate change refuse | orchestrate answer | orchestrate agents
    | orchestrate limit | orchestrate live | orchestrate waive | prototype exit | campaign scope-migrate`,
};
for (const [tool, list] of Object.entries(SIBLING_ROWS)) ROWS[tool] = `${ROWS[tool]} | ${list}`;

// The flag with which an operation that writes only reads. The operation is listed once, in the
// tool that writes; that tool's description names the flag (readFlagsOf). wf_query still runs it
// with the flag, for the calls written before.
const READ_WITH = { 'campaign write': 'dry-run', 'campaign archive': 'dry-run', 'campaign migrate': 'dry-run', index: 'check', 'record evidence': null, 'design track': 'check', 'design migrate': 'check', 'board render': 'check', receipt: 'check', modernize: 'check', 'decide tidy': null, 'carried import': 'check' };

// The operations that no agent calls by hand, each with its reason. Every other operation is
// named in a reference or a driver (lib/ops/named.mjs, held by lint:drift).
const RECORDS_FIX = 'a records-repo step that records status or the records line prints as its fix';
const SIBLING_NEXT = 'a step of its driver script, which prints it as the next call';
const PRINTED = 'printed as the next call or the fix of another operation, which says when to run it';
export const INTERNAL = {
  'records push': RECORDS_FIX, 'records dismiss': RECORDS_FIX, 'records migrate': RECORDS_FIX,
  'records parked show': RECORDS_FIX, 'records parked take': RECORDS_FIX, 'records parked drop': RECORDS_FIX,
  'records rewrite list': RECORDS_FIX, 'records rewrite check': RECORDS_FIX, 'records rewrite verify': RECORDS_FIX,
  'records rewrite backup': RECORDS_FIX, 'records rewrite export': RECORDS_FIX, 'records rewrite mirror': RECORDS_FIX,
  'gh flush': 'the GitHub layer runs it after a write; gh status prints it when a flush is due',
  'gh backfill': 'a one-time fill of the GitHub layer that gh status prints when items are missing',
  'orchestrate contract get': SIBLING_NEXT, 'campaign reopen': SIBLING_NEXT, 'campaign ci-findings': SIBLING_NEXT, 'campaign fidelity-fix': SIBLING_NEXT, 'campaign merge': SIBLING_NEXT, 'optimize checkpoint': SIBLING_NEXT,
  'optimize merge-close': SIBLING_NEXT, 'ideate-sources reference': SIBLING_NEXT, 'ideate-sources issues': SIBLING_NEXT,
  'profile timebox': PRINTED, 'profile record': PRINTED, 'page check': PRINTED, 'record evidence': PRINTED,
  'talk claim': PRINTED, 'design comments add': PRINTED, 'rule list': PRINTED,
  'consent grant': 'the yes of the person, which the consent question records; the refusal of a consented run prints it',
  'rule end': 'a choice of the person; the write guard that refuses a rule edit prints it',
};

export const TOOLS = Object.keys(ROWS);
export const READ_TOOLS = new Set(['wf_context', 'wf_read', 'wf_query']);

let table = null;
/** The row of each operation: `{ op, tool, readWith }`. */
export function registry() {
  if (table) return table;
  table = new Map();
  for (const [tool, list] of Object.entries(ROWS)) {
    for (const name of list.split('|').map((x) => x.trim()).filter(Boolean)) {
      if (table.has(name)) throw new Error(`the operation ${name} has two tools`);
      table.set(name, { op: name, tool, readWith: READ_WITH[name] ?? null });
    }
  }
  return table;
}

/** The operations of wf.mjs that have no row, and the rows that name no operation. Both must be empty. */
export function coverage() {
  const ops = allOps();
  const rows = registry();
  return {
    missing: [...ops.keys()].filter((n) => !rows.has(n)),
    unknown: [...rows.keys()].filter((n) => !ops.has(n)),
  };
}

/** The operations of one tool. Each operation is listed in one tool only. */
export function opsOfTool(tool) {
  return [...registry().values()].filter((r) => r.tool === tool).map((r) => r.op);
}

/** The operations of a writing tool that only read with a flag: `[{ flag, ops }]`, by flag. */
export function readFlagsOf(tool) {
  const by = new Map();
  for (const r of registry().values()) if (r.tool === tool && r.readWith) by.set(r.readWith, [...(by.get(r.readWith) ?? []), r.op]);
  return [...by].map(([flag, ops]) => ({ flag, ops }));
}

/**
 * Why `tool` may not run `op` with `fields`, or null. A read tool runs a writing operation only
 * with its read flag (`index` with `check: true`).
 */
export function refusal(tool, op, fields = {}) {
  const row = registry().get(op);
  if (!row) return `${op} is no operation of wf; the operations of ${tool} are: ${opsOfTool(tool).join(', ')}`;
  if (row.tool === tool) return null;
  // A batch of reads takes any operation that only reads (one of wf_query), not only its own.
  if (tool === 'wf_read' && row.tool === 'wf_query') return null;
  if (tool === 'wf_query' && row.readWith && fields[row.readWith]) return null;
  if (tool === 'wf_query' && row.readWith) return `${op} writes; ${tool} runs it only with ${row.readWith}: true, else call ${row.tool}`;
  return `${op} belongs to ${row.tool}: call that tool`;
}
