#!/usr/bin/env node
/**
 * scripts/orchestrate.mjs — the disk side of /wf orchestrate.
 * skills/wf/scripts/orchestrate.mjs runs this script.
 *
 * The lead agent owns the loop of a run (skills/wf/reference/orchestrate.md). This script holds
 * the state of the run and refuses each change that breaks a rule:
 *
 *   contract put <root> <slug> <file>              write the draft contract from a JSON file (format: reference/orchestrate/_contract.md; each error is named at once)
 *   contract get <root> <slug>                     the contract
 *   contract design <root> <slug> <id> --checklist <file> --words <w>   the approved design of a design outcome
 *   contract approve <root> <slug> --words <w> [--one-unit yes|no --reason r] [--path full|light]
 *   change propose <root> <slug> <file> --why <w>  propose changes of the approved contract (the changes file: reference/orchestrate/_changes.md)
 *   change approve|refuse <root> <slug> --words <w>
 *   path <root> <slug> up --reason <r>             move a light-path contract to the full path
 *   hold <root> <slug> <id> --question <q> [--evidence e]
 *   answer <root> <slug> <id> --words <w> [--drop]
 *   unproven <root> <slug> <id> --command <c> --output <o> --why <w>
 *   limit <root> <slug> <target> --words <w> [--units n] [--reviews n] [--budget name=n]   the person raises a limit
 *   live <root> <slug> --checkout <path> --words <w>   the builders work in another checkout: the root runs the live product
 *   waive <root> <slug> --effect <e> --words <w>   the person allows a run without the guard of one effect
 *   milestones <root> <slug> <file>                write the milestones from a JSON file: { milestones: [{ key (lower-case, digits, -), title, outcomes, units }] }; each open outcome that is not standing is in one
 *   unit <root> <slug> <file> [--dispatch --agent <id> --host h] [--dry-run] [--reason r] [--session-link l]   add one unit and write its task (shape and rules: reference/orchestrate.md, Dispatch: a role of the roles, serves or harness for a builder, resources of the listed forms, findings for a fix of a review, --reason for a later milestone)
 *   unit amend <root> <slug> <n> --files <paths> --reason <r>   widen the files of a unit
 *   unit drop <root> <slug> <n> --reason <r>       remove a unit that never started
 *   dispatch <root> <slug> <n> --agent <id> [--task <file>] [--effort e] [--continue <n>] [--in-place]
 *   started <root> <slug> <n> --agent-ref <id> [--output <file>]   record the agent of a host-subagent unit
 *   resumed <root> <slug> <n>                      record that a host subagent was resumed after an error
 *   recover <root> <slug> <n>                      close a lost unit: stopped, commits kept
 *   wait <root> <slug> <n>                         wait for the agent of a unit (hc wait, or its result file)
 *   screen <root> <slug> <n>                       the last lines of the screen of the agent
 *   send <root> <slug> <n> --text <t>              answer or tell the agent of a unit; the text also goes to the talk
 *   keys <root> <slug> <n> <key>...                answer a start dialog of an agent that has not started
 *   end <root> <slug> <n> [--abandon]              end and remove the terminal of a unit
 *   result <root> <slug> <n> <file> [--check]      record the result file of a unit
 *   measure <root> <slug> [<id>] [--wait-idle] [--here]   run the measure outcomes
 *   baseline <root> <slug>                         record the failures that the base commit has already
 *   scenario-wrong <root> <slug> <id> --commit <c> --reason <r>
 *   state <root> <slug> [--live] [--brief] [--role r]   the whole state of the run, compact
 *   outcome <root> <slug> <id>                     one outcome: says, proof, rounds, verdicts, units
 *   pause <root> <slug> --reason <r>               stop dispatch, and list the live agents
 *   resume <root> <slug>                           check each unit and go on
 *   reap <root> <slug>                             end idle Gradle daemons and the terminals of ended units
 *   roster <root> <slug> [--host h]                the agents that this machine can run
 *   agents <root> <slug> allow --ids a,b --words <w>   the agents that the person allows for this run
 *   agents <root> <slug> get                       the allowed agents
 *   holdout <root> <slug> init|path --role <r>     the folder of the hidden scenarios
 *   helpers <root> <slug>                          the terminals of the run that no unit owns
 *   evidence <root> <slug>                         write the evidence page
 *   scrub <root> <slug> <file>                     remove the secrets of a log, in place
 *   take-over <root> <slug> <source>               take a list from the campaign walk
 *   hand-back <root> <slug> start|finish           give the list back to the walk
 *
 * Every command prints one JSON object.
 */
import { progressOf } from '../lib/progress.mjs';
import { isMainModule, runShell } from '../lib/proc.mjs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { basename, isAbsolute, join, resolve } from 'node:path';
import { freemem, totalmem } from 'node:os';
import { fileURLToPath } from 'node:url';

import { appendRecord, writeFileAtomic } from '../lib/atomic-write.mjs';
import { addDecision, answeredBy, decisionsOf, isLive, liveDecisions } from '../lib/decisions.mjs';
import { personOnly } from '../lib/actor.mjs';
import { withFileLock } from '../lib/file-lock.mjs';
import { OPEN_STATUSES, mergeRun, readLedger, updateLedger, writeLedger } from '../lib/findings.mjs';
import { agentFix, failureOf, fixLines, personFix, refuse, withFix } from '../lib/fix.mjs';
import { safeParseFrontmatter } from '../lib/frontmatter.mjs';
import { sdlcHomeDir } from '../lib/home.mjs';
import { STALE_FLOOR_MS, parseJsonLines } from '../lib/live-events.mjs';
import {
  ROLES, SCENARIO_KINDS, answerHeld, approveContract, checkDispatch, designApproved, draftContract, holdOutcome, isStanding, markUnproven,
  openProposal, packetsView, pathUp, proposeChanges, renderEvidence, runView, scrubSecrets, settleProposal, startBlock, stateAfterVerdicts,
  verdictView, voidRound, REFUSED_MODEL_RE, VERDICTS, SETS, UNJUDGED_WHY, modelEntry, MAX_BUILDERS, UNITS_PER_OUTCOME, REVIEWS_PER_MILESTONE,
  RESOURCE_RE, budgetBlock, budgetQuestion, unvalidatedBefore, findingClass, outcomeWarnings, measureJudge, barCheck, ranNoTest, knownRunner,
  failingItems, endJudged, choreTooLarge, outcomeUnits, milestoneOf, vendorView, standInOnly, resourceMax, filesMeet, repoOfUnit,
  headOfOutcome, headText, shortCommit,
} from '../lib/orchestrate.mjs';
import { renderTask } from '../lib/orchestrate-tasks.mjs';
import { endTerminal, launch, rosterOf, screenOf, sendText, sendTurn, terminalOf, terminalsOf, waitFor, exec } from '../lib/orchestrate-runner.mjs';
import { readRules } from '../lib/project-rules.mjs';
import { projectConfigPath } from '../lib/records-root.mjs';
import { sessionOf } from '../lib/person-proof.mjs';
import { startJob } from '../lib/jobs.mjs';
import { writeDoc } from '../lib/records.mjs';
import { SKILL_DIR } from '../lib/skill-dir.mjs';
import { readWorkFiles } from '../lib/packets.mjs';
import { runDir, workflowDir } from '../lib/records-root.mjs';
import { post as talkPost } from '../lib/talk.mjs';
import { issueKeyOf, issueQuestionKey, issueRecordOf } from '../lib/issue-place.mjs';
import { frontmatterOfDoc } from '../lib/records.mjs';
import { commitRecords } from '../lib/records-sync.mjs';
import { ensureRunDir } from '../lib/run-files.mjs';
import { parse, stringify } from '../lib/yaml.mjs';

/** The commands of this script, in the order of USAGE. */
export const COMMANDS = Object.freeze(['contract', 'change', 'path', 'hold', 'answer', 'unproven', 'limit', 'live', 'waive', 'milestones', 'unit', 'dispatch', 'started', 'resumed', 'recover', 'wait', 'screen', 'send', 'keys', 'end', 'result', 'measure', 'baseline', 'scenario-wrong', 'state', 'outcome', 'pause', 'resume', 'reap', 'roster', 'agents', 'holdout', 'helpers', 'evidence', 'scrub', 'take-over', 'hand-back']);
const USAGE = `Usage: orchestrate.mjs <${COMMANDS.join('|')}> <projectRoot> <slug> ...`;
const USAGE_FIX = fixLines(agentFix('Run the command again with a sub-command and the arguments that the usage line names.')).join('\n');
// scripts/ sits one level under the plugin root.
const PLUGIN_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const WRAPPER = join(PLUGIN_ROOT, 'skills', 'wf', 'scripts', 'orchestrate.mjs');
const WF_WRAPPER = join(PLUGIN_ROOT, 'skills', 'wf', 'scripts', 'wf.mjs');
const TIERS_FILE = join(PLUGIN_ROOT, 'skills', 'wf', 'reference', 'orchestrate', 'tiers.json');
/** The file in the folder of a list that names the run that owns the list. The walk refuses a list that has it. */
export const OWNER_FILE = 'orchestrate-owner.json';
const MEASURE_TIMEOUT_MS = 60 * 60_000;

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const str = (v) => String(v ?? '').trim();
const list = (v) => (Array.isArray(v) ? v : []);
const posix = (p) => String(p).split('\\').join('/');
/** One command line of this script, for the fix of a failure. */
const line = (root, slug, sub, rest = '') => `node "${WRAPPER}" ${sub} "${root}" ${slug}${rest ? ` ${rest}` : ''}`;
const PLUGIN_VERSION = (() => { try { return JSON.parse(readFileSync(join(PLUGIN_ROOT, 'package.json'), 'utf8')).version ?? null; } catch { return null; } })();
/** A process with no stdin: a command of this script never waits on input. */
const sh = (program, args, opts = {}) => spawnSync(program, args, { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024, ...opts });
const git = (cwd, ...a) => sh('git', ['-C', cwd, ...a]);

/** The settings of orchestrate in .ai/sdlc-config.json of the project: { maxBuilders, unitsPerOutcome, reviewsPerMilestone }. */
function settingsOf(root) {
  try { return JSON.parse(readFileSync(projectConfigPath(root), 'utf8')).orchestrate ?? {}; } catch { return {}; }
}
const limitsOf = (root) => {
  const s = settingsOf(root);
  const n = (v, d) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : d);
  return { maxBuilders: n(s.maxBuilders, MAX_BUILDERS), unitsPerOutcome: n(s.unitsPerOutcome, UNITS_PER_OUTCOME), reviewsPerMilestone: n(s.reviewsPerMilestone, REVIEWS_PER_MILESTONE) };
};

/** The checkout where the builders write: the root, or the checkout of a live-system run. */
const codeRoot = (root, run) => run?.checkout?.path ?? root;
/**
 * The checkouts of a run, each git check runs in each: one per repo of a contract over several
 * repos ({ name, cwd }), or the one checkout of the run ({ name: null, cwd }).
 */
const checkoutsOf = (root, contract, run) => {
  const rs = list(contract?.repos);
  return rs.length ? rs.map((r) => ({ name: str(r.name), cwd: resolve(root, str(r.root)) })) : [{ name: null, cwd: codeRoot(root, run) }];
};
/** The checkout where an outcome is built: the root of its repo, or the checkout of the run. */
const codeOfOutcome = (root, contract, run, o) => {
  const repo = str(o?.repo) ? list(contract?.repos).find((r) => r.name === str(o.repo)) : null;
  return repo ? resolve(root, repo.root) : codeRoot(root, run);
};
/** The checkout where a unit works: the root of the one repo of its outcomes, or the checkout of the run. */
const codeOfUnit = (root, contract, run, u) => {
  const repo = repoOfUnit(contract, u?.serves);
  return repo ? resolve(root, repo.root) : codeRoot(root, run);
};
/**
 * The commit of the run: a sha for one checkout; for a contract over several repos,
 * { <repo>: sha, '': <the checkout of the run> } (lib/orchestrate.mjs headOfOutcome reads it).
 */
const headsOf = (root, contract, run) => {
  const cs = checkoutsOf(root, contract, run);
  if (cs[0].name == null) return headOf(cs[0].cwd);
  return { '': headOf(codeRoot(root, run)), ...Object.fromEntries(cs.map((c) => [c.name, headOf(c.cwd)])) };
};
const branchOf = (cwd) => { const r = git(cwd, 'rev-parse', '--abbrev-ref', 'HEAD'); return r.status === 0 ? r.stdout.trim() : null; };
const dirtyOf = (cwd, paths) => (paths.length ? git(cwd, 'status', '--porcelain', '--', ...paths).stdout.split(/\r?\n/).filter(Boolean).map((l) => posix(l.slice(3).replace(/^"|"$/g, ''))) : []);

// ---------------------------------------------------------------- the files

const odir = (root, slug) => join(workflowDir(root, slug), 'orchestrate');
const contractPath = (root, slug) => join(odir(root, slug), 'contract.yaml');
const runPath = (root, slug) => join(odir(root, slug), 'run.yaml');
const evidencePath = (root, slug) => join(odir(root, slug), 'evidence.html');
/** The task files and the result files of a run: local to this machine, never a record. */
const workDir = (root, slug) => {
  const dir = join(ensureRunDir(root, slug), 'orchestrate');
  mkdirSync(dir, { recursive: true });
  return dir;
};

function readYaml(file) {
  if (!existsSync(file)) return null;
  try { return parse(readFileSync(file, 'utf8')) ?? null; } catch (e) {
    throw refuse(`${file} does not parse: ${String(e?.message ?? e).split('\n')[0]}`, personFix(`Repair the file ${file} so that it parses. A script writes it; an edit by hand broke it.`));
  }
}
const writeYaml = (file, value) => writeFileAtomic(file, `${stringify(value)}\n`);

function readJsonFile(file, what) {
  const p = resolve(file ?? '');
  if (!file || !existsSync(p)) throw refuse(`${what}: no file ${file ?? ''}`, agentFix(`Write the ${what} as JSON to a file under the .draft folder of the workflow, then run the command again with its path.`));
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch (e) {
    throw refuse(`${what}: ${p} is not JSON: ${String(e.message).split('\n')[0]}`, agentFix(`Correct the JSON of ${p}, then run the command again.`));
  }
}

const loadContract = (root, slug) => readYaml(contractPath(root, slug));
function needContract(root, slug, { approved = false } = {}) {
  const c = loadContract(root, slug);
  if (!c) throw refuse(`${slug} has no contract`, agentFix('Write the outcomes of the interview to a JSON file, then run contract put.', line(root, slug, 'contract put', '<file>')));
  if (approved && c.status !== 'approved') throw refuse('the contract is not approved', agentFix('Show the contract to the person in chat, then record the approval.', line(root, slug, 'contract approve', '--words "<the person\'s words>"')));
  return c;
}
const emptyRun = () => ({ schema: 'sdlc/v1', type: 'orchestrate-run', milestones: [], units: [], verdicts: [], measures: [] });
const loadRun = (root, slug) => ({ ...emptyRun(), ...(readYaml(runPath(root, slug)) ?? {}) });

/** One read-modify-write of the contract and the run, under the lock of the contract file. */
function update(root, slug, fn) {
  mkdirSync(odir(root, slug), { recursive: true });
  return withFileLock(contractPath(root, slug), () => {
    const state = { contract: loadContract(root, slug), run: loadRun(root, slug) };
    const out = fn(state);
    if (state.contract) writeYaml(contractPath(root, slug), state.contract);
    writeYaml(runPath(root, slug), state.run);
    return out;
  });
}

/** The commit of a checkout. A caller passes codeRoot(root, run): the checkout where the builders write. */
function headOf(cwd) {
  const r = git(cwd, 'rev-parse', 'HEAD');
  return r.status === 0 ? r.stdout.trim() : null;
}
const headOfRun = (root, slug) => headsOf(root, loadContract(root, slug), loadRun(root, slug));

function journal(root, slug, entry) {
  try {
    const file = join(workflowDir(root, slug), '.driver-journal.jsonl');
    let seq = 1;
    try { seq = (parseJsonLines(readFileSync(file, 'utf8')).lines.at(-1)?.seq ?? 0) + 1; } catch { /* the first line */ }
    appendRecord(file, `${JSON.stringify({ at: nowIso(), run: `orchestrate-${slug}`, seq, phase: 'Orchestrate', ...entry })}\n`);
  } catch { /* the journal is a diagnostic, not a gate */ }
}

/** The tier data: the file of the plugin, with the models that the machine file names replaced. */
export function loadTiers() {
  const base = JSON.parse(readFileSync(TIERS_FILE, 'utf8'));
  const machine = join(sdlcHomeDir(), 'orchestrate-tiers.json');
  if (!existsSync(machine)) return base;
  try {
    const over = JSON.parse(readFileSync(machine, 'utf8'));
    return { ...base, models: { ...base.models, ...(over.models ?? {}) }, from: machine };
  } catch (e) {
    throw refuse(`${machine} is not JSON: ${String(e.message).split('\n')[0]}`, personFix(`Correct the JSON of ${machine}, or delete the file to use the tier data of the plugin.`));
  }
}

// ---------------------------------------------------------------- the holdout

/** The folder of the hidden scenarios of a run: under the machine folder of the plugin, outside the repo and the records. */
export function holdoutDir(root, slug) {
  const key = `${basename(resolve(root)).replace(/[^A-Za-z0-9._-]/g, '-')}-${createHash('sha1').update(posix(resolve(root)).toLowerCase()).digest('hex').slice(0, 8)}`;
  return join(sdlcHomeDir(), 'holdout', key, slug);
}
const mentionsHoldout = (text, root, slug) => posix(text).toLowerCase().includes(posix(holdoutDir(root, slug)).toLowerCase());

function holdoutCmd(root, slug, [action], f) {
  const c = needContract(root, slug, { approved: true });
  if (c.path === 'light') throw refuse('a light-path contract has no holdout', agentFix('Run the one validator of each outcome with no scenario. When the work is larger than one unit, move the contract up first.', line(root, slug, 'path', 'up --reason "<why>"')));
  const dir = holdoutDir(root, slug);
  if (action === 'init') {
    for (const set of ['working', 'reserve']) mkdirSync(join(dir, set), { recursive: true });
    return { ok: true, made: true, sets: ['working', 'reserve'], note: 'The path is given only by holdout path, to a role that may read the holdout.' };
  }
  if (action === 'path') {
    const role = str(f.role);
    if (!ROLES[role]?.holdout) throw refuse(`the role ${role || '(none)'} does not get the path of the holdout`, agentFix('Only the scenario agent and the product validator read the holdout. Write the task of any other role with no scenario in it.'));
    return { ok: true, role, path: posix(dir), working: posix(join(dir, 'working')), reserve: posix(join(dir, 'reserve')) };
  }
  return null;
}

// ---------------------------------------------------------------- the contract

function contractCmd(root, slug, [action, a], f) {
  if (action === 'get') {
    const c = loadContract(root, slug);
    return c ? { ok: true, contract: c } : { ok: false, error: `${slug} has no contract`, fix: agentFix('Write the outcomes of the interview to a JSON file, then run contract put.', line(root, slug, 'contract put', '<file>')) };
  }
  if (action === 'put') {
    const input = readJsonFile(a, 'contract');
    return update(root, slug, (s) => {
      if (s.contract?.status === 'approved') throw refuse('the contract is approved: no agent edits an approved outcome', agentFix('Propose the change, and let the person approve it.', line(root, slug, 'change propose', '<file> --why "<why>"')));
      const source = input.source ?? { kind: 'instruction' };
      const outcomes = list(input.outcomes).map((o) => ({ ...o }));
      // An outcome is passed at the start only when it comes from a done work packet of the list.
      if (outcomes.some((o) => o.state === 'passed')) {
        const done = new Set(source.kind === 'list' && source.slug ? readPackets(root, source.slug).packets.filter((p) => p.state === 'done').map((p) => p.key) : []);
        const bad = outcomes.filter((o) => o.state === 'passed' && !done.has(str(o.packet)));
        if (bad.length) throw refuse(`${bad.map((o) => o.id).join(', ')}: an outcome starts as passed only when its packet is a done work packet of the list`, agentFix('Leave state out of each outcome that the error names, then run contract put again.'));
      }
      const draft = draftContract({ slug, source, outcomes, commands: input.commands ?? {}, repos: input.repos ?? [], mergeOrder: input['merge-order'] ?? [], now: nowIso() });
      draft.outcomes = draft.outcomes.map((o) => (o.state === 'passed' ? { ...o, 'passed-by': 'walk' } : o));
      // A design approval survives a new put of the same outcome.
      for (const o of draft.outcomes) {
        const old = s.contract?.outcomes?.find((x) => x.id === o.id);
        if (o.kind === 'design' && old?.proof?.['design-approved'] && old.proof.record === o.proof.record) o.proof = { ...o.proof, checklist: old.proof.checklist, 'design-approved': true, 'design-words': old.proof['design-words'] };
      }
      // Real or paid resources that the run may spend, counted by the script: { "<name>": <n> }.
      const budgets = input.budgets && typeof input.budgets === 'object' ? Object.fromEntries(Object.entries(input.budgets).filter(([, v]) => Number.isFinite(Number(v))).map(([k, v]) => [str(k), Number(v)])) : null;
      if (budgets && Object.keys(budgets).length) draft.budgets = budgets;
      s.contract = draft;
      s.run['plugin-version'] = PLUGIN_VERSION;
      const warnings = draft.outcomes.flatMap(outcomeWarnings);
      // A measure whose runner the script does not know can pass with no test run: say so.
      for (const o of draft.outcomes) if (o.kind === 'measure' && !o.proof?.expect && !o.proof?.field && !knownRunner(o.proof?.command)) warnings.push(`${o.id}: the script does not know the runner of \`${o.proof?.command}\`, so a run of no test can pass it; give "expect", the line that a real run prints`);
      return {
        ok: true, status: 'draft', outcomes: draft.outcomes.length, design: draft.outcomes.filter((o) => o.kind === 'design' && !o.proof['design-approved']).map((o) => o.id),
        ...(warnings.length ? { warnings, do: 'Split each outcome that a warning names into one outcome for each result, or keep it with "keep": "<why>" in the outcome. Then put the contract again.' } : {}),
        ...(draft.budgets ? { budgets: draft.budgets } : {}),
        ...(draft.repos ? { repos: draft.repos.map((r) => r.name), 'merge-order': draft['merge-order'] } : {}),
        next: 'Run the design phase for each outcome of `design`, then show the contract to the person (with its budgets) and record the approval.',
      };
    });
  }
  if (action === 'design') {
    // The approval of a design is the person's: the proof comes before any change of the state.
    personOnly('record an approval');
    const checklist = readJsonFile(f.checklist, 'match checklist');
    return update(root, slug, (s) => {
      if (!s.contract) throw refuse(`${slug} has no contract`, agentFix('Run contract put first.'));
      if (s.contract.status === 'approved') throw refuse('the contract is approved: a design changes through a contract change', agentFix('Propose a rewrite of the design outcome.', line(root, slug, 'change propose', '<file> --why "<why>"')));
      s.contract = designApproved(s.contract, a, { checklist: list(checklist.checklist ?? checklist), words: f.words });
      return { ok: true, id: a, 'design-approved': true };
    });
  }
  if (action === 'approve') {
    personOnly('record an approval');
    const oneUnit = f['one-unit'] == null ? null : /^(yes|true)$/i.test(str(f['one-unit']));
    const out = update(root, slug, (s) => {
      if (!s.contract) throw refuse(`${slug} has no contract`, agentFix('Run contract put first.'));
      s.contract = approveContract(s.contract, { words: f.words, oneUnit, oneUnitReason: f.reason, choice: f.path ?? null, now: nowIso() });
      // The base of the run: a commit on the run branch after it that no unit recorded was made by the lead.
      if (!s.run.base) s.run.base = headOf(codeRoot(root, s.run));
      // A contract over several repos: each repo has its own base.
      for (const c of checkoutsOf(root, s.contract, s.run)) if (c.name && !s.run.bases?.[c.name]) s.run.bases = { ...(s.run.bases ?? {}), [c.name]: headOf(c.cwd) };
      return { ok: true, status: 'approved', path: s.contract.path, why: s.contract['path-why'], outcomes: s.contract.outcomes.length, standing: s.contract.outcomes.filter(isStanding).map((o) => o.id), ...(s.contract.budgets ? { budgets: s.contract.budgets } : {}) };
    });
    addDecision(workflowDir(root, slug), { kind: 'approval', key: 'orchestrate-contract', by: 'person', question: 'Approve the vision contract of this run?', answer: str(f.words), stage: 'orchestrate' });
    return out;
  }
  return null;
}

function changeCmd(root, slug, [action, a], f) {
  if (action === 'propose') {
    const input = readJsonFile(a, 'changes');
    return update(root, slug, (s) => {
      if (!s.contract) throw refuse(`${slug} has no contract`, agentFix('Run contract put first.'));
      if (openProposal(s.contract)) throw refuse('the contract has an open proposal already', agentFix('Ask the person about the open proposal first, then record the answer.', line(root, slug, 'change approve', '--words "<the person\'s words>"')));
      s.contract = proposeChanges(s.contract, list(input.changes ?? input), { why: f.why, now: nowIso() });
      if (input['list-revision'] != null) s.contract['pending-list-revision'] = input['list-revision'];
      const p = openProposal(s.contract);
      return { ok: true, proposal: p.n, changes: p.changes.length, ask: 'Show these changes to the person in chat as one numbered list, and ask one question. Until the person answers, the contract stays as it is.' };
    });
  }
  if (action === 'approve' || action === 'refuse') {
    personOnly('record an approval');
    const accept = action === 'approve';
    const out = update(root, slug, (s) => {
      if (!s.contract) throw refuse(`${slug} has no contract`, agentFix('Run contract put first.'));
      const before = s.contract.path;
      s.contract = settleProposal(s.contract, { accept, words: f.words, now: nowIso() });
      if (accept && s.contract['pending-list-revision'] != null) s.contract.source = { ...s.contract.source, 'list-revision': s.contract['pending-list-revision'] };
      delete s.contract['pending-list-revision'];
      const rewritten = s.contract.outcomes.filter((o) => o.state === 'open' && o.rewritten).map((o) => o.id);
      return { ok: true, accepted: accept, revision: s.contract.revision, path: s.contract.path, ...(before !== s.contract.path ? { moved: 'the contract moved to the full path' } : {}), ...(accept ? { holdout: 'The scenario agent writes scenarios for each new or rewritten outcome, and retires the scenarios of each dropped outcome.', rewritten } : {}) };
    });
    addDecision(workflowDir(root, slug), { kind: 'approval', key: `orchestrate-change-${out.revision}-${accept ? 'approved' : 'refused'}`, by: 'person', question: 'Approve the proposed changes of the vision contract?', answer: str(f.words), stage: 'orchestrate' });
    return out;
  }
  return null;
}

function pathCmd(root, slug, [action], f) {
  if (action !== 'up') return null;
  return update(root, slug, (s) => {
    needApproved(s, root, slug);
    s.contract = pathUp(s.contract, { reason: f.reason });
    return { ok: true, path: s.contract.path, next: 'Tell the person in one chat line. Then start the scenario agent and write the milestones.' };
  });
}

function needApproved(s, root, slug) {
  if (!s.contract || s.contract.status !== 'approved') throw refuse('the contract is not approved', agentFix('Show the contract to the person in chat, then record the approval.', line(root, slug, 'contract approve', '--words "<the person\'s words>"')));
}

function holdCmd(root, slug, [id], f) {
  return update(root, slug, (s) => {
    needApproved(s, root, slug);
    s.contract = holdOutcome(s.contract, id, { question: f.question, evidence: f.evidence, now: nowIso() });
    // A hold at a limit of the script: the person's answer is a new limit, recorded with limit.
    if (f['at-limit']) s.contract.outcomes = s.contract.outcomes.map((o) => (o.id === id ? { ...o, held: { ...o.held, budget: true } } : o));
    return { ok: true, id, state: 'held', next: `Publish the question for the person: ${heldCommand(root, slug, id, f.question)}. Go on with each outcome that does not depend on this one.` };
  });
}
const heldCommand = (root, slug, id, question) => `node "${WF_WRAPPER}" decide hold "${root}" ${slug} --key ${id} --question "${str(question).replace(/"/g, '\\"')}" --stage orchestrate --class intent`;

function answerCmd(root, slug, [id], f) {
  personOnly('record an entry by the person');
  const out = update(root, slug, (s) => {
    needApproved(s, root, slug);
    s.contract = answerHeld(s.contract, id, { words: f.words, drop: Boolean(f.drop), now: nowIso() });
    return { ok: true, id, state: s.contract.outcomes.find((o) => o.id === id).state };
  });
  addDecision(workflowDir(root, slug), { kind: 'answer', key: id, by: 'person', question: `The held outcome ${id}`, answer: str(f.words), stage: 'orchestrate' });
  return out;
}

function unprovenCmd(root, slug, [id], f) {
  return update(root, slug, (s) => {
    needApproved(s, root, slug);
    s.contract = markUnproven(s.contract, id, { command: f.command, output: f.output, why: f.why, now: nowIso() });
    return { ok: true, id, state: 'unproven', next: `Record it as a runtime-evidence deferral of the workflow, so that ship waits for the person: node "${WF_WRAPPER}" record set "${root}" ${slug} index 'runtime-evidence-deferrals+={ac: ${id}, reason: "${str(f.why).replace(/"/g, '\\"')}"}'` };
  });
}

/**
 * The person raises a limit: the units of an outcome or a milestone, the code reviews of a
 * milestone or of the end proof, or a budget. The history stays: the count goes on from where it is.
 */
function limitCmd(root, slug, [target], f) {
  personOnly('record an entry by the person');
  if (!str(f.words)) throw refuse('the answer has no words of the person', agentFix('Ask the person the question of the limit, then run limit again with the person\'s words in --words.'));
  const units = f.units != null ? Number(f.units) : null;
  const reviews = f.reviews != null ? Number(f.reviews) : null;
  const budget = f.budget ? /^([^=]+)=(\d+)$/.exec(str(f.budget)) : null;
  if (units == null && reviews == null && !budget) throw refuse('limit needs --units, --reviews or --budget name=n', agentFix('Run limit again with the new limit that the person gave.'));
  const out = update(root, slug, (s) => {
    needApproved(s, root, slug);
    s.run.limits = s.run.limits ?? {};
    const L = s.run.limits;
    const t = str(target);
    const o = s.contract.outcomes.find((x) => x.id === t);
    const m = s.run.milestones.find((x) => x.key === t);
    const set = {};
    if (units != null) {
      if (o) { L.outcomes = { ...(L.outcomes ?? {}), [t]: outcomeUnits(o, s.run.units, s.run.verdicts) + units }; set.units = L.outcomes[t]; }
      else if (m) { const n = s.run.units.filter((u) => ROLES[u.role]?.builds && u.milestone === t).length; L.milestones = { ...(L.milestones ?? {}), [t]: { ...(L.milestones?.[t] ?? {}), units: n + units } }; set.units = L.milestones[t].units; }
      else throw refuse(`${t || '(none)'} is not an outcome or a milestone of the run`, agentFix('Name the outcome or the milestone of the question: state lists them.'));
    }
    if (reviews != null) {
      if (m) { const n = s.run.units.filter((u) => u.role === 'code-validator' && !u.end && u.milestone === t).length; L.milestones = { ...(L.milestones ?? {}), [t]: { ...(L.milestones?.[t] ?? {}), reviews: n + reviews } }; set.reviews = L.milestones[t].reviews; }
      else if (t === 'OUT-STAND-RULES' || t === 'end') { const n = s.run.units.filter((u) => u.role === 'code-validator' && u.end).length; L['end-reviews'] = n + reviews; set.reviews = L['end-reviews']; }
      else throw refuse(`${t} is not a milestone or the end proof`, agentFix('Name the milestone of the review question, or OUT-STAND-RULES for the end proof.'));
    }
    if (budget) {
      s.contract.budgets = { ...(s.contract.budgets ?? {}), [budget[1].trim()]: Number(budget[2]) };
      set.budget = { [budget[1].trim()]: Number(budget[2]) };
    }
    // An outcome that the script held at its limit goes back to open; its rounds and its units stay counted.
    if (o && o.state === 'held' && o.held?.budget) s.contract.outcomes = s.contract.outcomes.map((x) => (x.id === t ? { ...x, state: 'open', held: { ...x.held, answer: str(f.words), 'answered-at': nowIso() } } : x));
    return { ok: true, target: t, ...set };
  });
  addDecision(workflowDir(root, slug), { kind: 'answer', key: `orchestrate-limit-${str(target)}`, by: 'person', question: `A new limit for ${str(target)}`, answer: `${JSON.stringify(out)}: ${str(f.words)}`, stage: 'orchestrate' });
  return out;
}

/**
 * A live-system run: the root runs the product of the person, so the builders work in another
 * checkout of the same repo, which the person approved. The records stay in the root.
 */
function liveCmd(root, slug, _pos, f) {
  personOnly('record an approval');
  const p = resolve(str(f.checkout));
  if (!f.checkout || !existsSync(p)) throw refuse(`live: no checkout ${f.checkout ?? ''}`, agentFix('Make a worktree of the repo for the run (wf_act worktree add), then run live again with its path in --checkout.'));
  if (!str(f.words)) throw refuse('the approval has no words of the person', agentFix('Ask the person whether the builders may work in a separate checkout, then run live again with the person\'s words.'));
  const common = (cwd) => { const r = git(cwd, 'rev-parse', '--path-format=absolute', '--git-common-dir'); return r.status === 0 ? posix(r.stdout.trim()).toLowerCase() : null; };
  if (!common(p) || common(p) !== common(root)) throw refuse(`${p} is not a checkout of the repo of ${root}`, agentFix('Give the path of a worktree of this repo.'));
  const out = update(root, slug, (s) => {
    needApproved(s, root, slug);
    s.run.checkout = { path: posix(p), words: str(f.words), at: nowIso() };
    s.contract.live = true;
    return { ok: true, live: true, checkout: posix(p), next: 'Every builder now works in this checkout, and the product of the person keeps running from the root. The guards of the run are allow-lists: name each process and terminal that an agent may touch.' };
  });
  addDecision(workflowDir(root, slug), { kind: 'approval', key: 'orchestrate-live-checkout', by: 'person', question: 'May the builders of this run work in a separate checkout, while the root runs the live product?', answer: str(f.words), stage: 'orchestrate' });
  return out;
}

/** The person allows the run to go on without the guard of one effect: the words are kept. */
function waiveCmd(root, slug, _pos, f) {
  personOnly('record an approval');
  if (!str(f.effect) || !str(f.words)) throw refuse('waive needs --effect and --words', agentFix('Ask the person whether the run may go on without the guard of that effect, then run waive with the effect and the person\'s words.'));
  const out = update(root, slug, (s) => {
    s.run.waived = [...list(s.run.waived).filter((w) => w.effect !== str(f.effect)), { effect: str(f.effect), words: str(f.words), at: nowIso() }];
    return { ok: true, waived: str(f.effect) };
  });
  addDecision(workflowDir(root, slug), { kind: 'approval', key: `orchestrate-waive-${str(f.effect).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`, by: 'person', question: `May the run go on without the guard of: ${str(f.effect)}?`, answer: str(f.words), stage: 'orchestrate' });
  return out;
}

// ---------------------------------------------------------------- milestones and units

function milestonesCmd(root, slug, [file]) {
  const input = readJsonFile(file, 'milestones');
  return update(root, slug, (s) => {
    needApproved(s, root, slug);
    if (s.contract.path === 'light') throw refuse('a light-path contract has no milestones', agentFix('Add the one unit of the contract with unit.', line(root, slug, 'unit', '<file>')));
    const ids = new Set(s.contract.outcomes.map((o) => o.id));
    const ms = list(input.milestones ?? input).map((m) => ({ key: str(m.key), title: str(m.title), outcomes: list(m.outcomes).map(str), ...(Number(m.units) > 0 ? { 'planned-units': Number(m.units) } : {}) }));
    const errors = [];
    for (const m of ms) {
      if (!/^[a-z0-9][a-z0-9-]*$/.test(m.key)) errors.push(`a milestone has the key "${m.key}": a key is lower-case letters, digits and hyphens`);
      for (const id of m.outcomes) if (!ids.has(id)) errors.push(`${m.key}: ${id} is not an outcome of the contract`);
    }
    const placed = ms.flatMap((m) => m.outcomes);
    const missing = s.contract.outcomes.filter((o) => !isStanding(o) && o.state !== 'dropped' && !placed.includes(o.id)).map((o) => o.id);
    if (missing.length) errors.push(`no milestone holds ${missing.join(', ')}`);
    if (errors.length) throw refuse(`the milestones have ${errors.length} error(s):\n${errors.join('\n')}`, agentFix('Correct the milestones file, then run milestones again.'));
    s.run.milestones = ms;
    const says = new Map(s.contract.outcomes.map((o) => [o.id, o.says]));
    const rec = writeRunRecord(root, slug, '03-slice.md', { type: 'slice', status: 'in-progress', 'stage-number': 3, slices: ms.map((m) => ({ slug: m.key, title: m.title, status: 'defined', acceptance: m.outcomes })) },
      `# Milestones\n\n${ms.map((m) => `## ${m.key}: ${m.title}\n\n${m.outcomes.map((id) => `- ${id}: ${says.get(id) ?? ''}`).join('\n')}`).join('\n\n')}\n`);
    return { ok: true, milestones: ms.map((m) => m.key), ...rec, next: 'Write the units of the first milestone only. Write the units of a later milestone when it starts. Give each milestone its planned units ("units") so that the script can see a milestone that runs long.' };
  });
}

/** Write one record of the run through the record layout; a failure is reported, never thrown. */
function writeRunRecord(root, slug, name, frontmatter, body) {
  const now = nowIso();
  try {
    const dir = workflowDir(root, slug);
    let created = now;
    try { created = frontmatterOfDoc(dir, name)?.['created-at'] ?? now; } catch { /* a new record */ }
    writeDoc(dir, name, { frontmatter: { schema: 'sdlc/v1', slug, 'created-at': created, 'updated-at': now, tags: [], refs: {}, ...frontmatter }, body });
    return { record: name };
  } catch (e) {
    return { 'record-error': `${name}: ${String(e?.message ?? e).split('\n')[0]}` };
  }
}

/** The live steers and the project rules, as one text for a task. */
function steersText(root, slug) {
  const lines = [];
  try { for (const r of readRules(root)) lines.push(`rule ${r.id ?? ''}: ${str(r.text ?? r.rule ?? r.answer ?? JSON.stringify(r))}`.trim()); } catch { /* no rules */ }
  try { for (const e of liveDecisions(decisionsOf(workflowDir(root, slug)), {}, { kind: 'steer' })) lines.push(`${e.id}: ${str(e.answer)}`); } catch { /* no store */ }
  return lines.length ? `\n${lines.map((l) => `  - ${l}`).join('\n')}` : 'none';
}

/** The trailer line of a commit of this run, from the session link that the lead gave once. */
const trailerOf = (run) => (str(run?.['session-link']) ? (/^[A-Za-z-]+:\s/.test(str(run['session-link'])) ? str(run['session-link']) : `Session: ${str(run['session-link'])}`) : '');

const taskPath = (root, slug, n) => posix(join(workDir(root, slug), `task-${n}.md`));
const resultPath = (root, slug, n) => posix(join(workDir(root, slug), `result-${n}.json`));

/** The device of a unit: the serial of its `device:<serial>` resource, or null. */
const deviceOf = (u) => list(u.resources).map(str).find((r) => r.startsWith('device:'))?.slice('device:'.length) ?? null;

/** The rendered task of a unit, as the script writes it into the task file. */
function taskOf(root, slug, s, u) {
  const r = ROLES[u.role];
  const hd = holdoutDir(root, slug);
  const set = SETS.includes(u.set) && u.set !== 'none' ? u.set : 'working';
  const serial = deviceOf(u);
  const ok = serial ? deviceApproval(root, slug, serial) : null;
  // A contract over several repos: a unit whose outcomes are all of one repo works in that repo.
  const repo = repoOfUnit(s.contract, u.serves);
  const code = repo ? resolve(root, repo.root) : codeRoot(root, s.run);
  return renderTask(u, {
    skillDir: posix(SKILL_DIR), root: posix(root), checkout: u.checkout ? posix(u.checkout) : r.builds || r.measures ? posix(code) : null, slug,
    branch: repo?.branch ?? branchOf(code), resultFile: resultPath(root, slug, u.n), checkCommand: line(root, slug, 'result', `${u.n} "${resultPath(root, slug, u.n)}" --check`),
    steers: steersText(root, slug), outcomes: list(u.serves).map((id) => s.contract.outcomes.find((o) => o.id === id)).filter(Boolean),
    contractPath: posix(contractPath(root, slug)), evidenceDir: posix(join(odir(root, slug), 'evidence')), trailer: trailerOf(s.run), base: s.run.base ?? null,
    holdout: r.holdout ? posix(join(hd, set)) : null, holdoutSets: u.role === 'scenario' ? { working: posix(join(hd, 'working')), reserve: posix(join(hd, 'reserve')) } : null,
    effects: list(s.run.effects).map((e) => ({ effect: e.effect, guard: e.guard })), device: serial && ok ? { serial, decision: ok.id } : null,
  });
}

/** True at the end proof: each outcome that is not standing is passed, held or unproven. */
const endReady = (contract) => contract.outcomes.filter((o) => !isStanding(o) && o.state !== 'dropped').every((o) => ['passed', 'held', 'unproven'].includes(o.state));

/** The checks of a new unit, with no write. Returns the stored shape of the unit. Throws on a refusal. */
function checkUnit(root, slug, s, input, f) {
  const role = str(input.role);
  if (!ROLES[role]) throw refuse(`${role || '(no role)'} is not a role: the roles are ${Object.keys(ROLES).join(', ')}`, agentFix('Correct role in the unit file, then run unit again.'));
  // The design phase and a study run before the approval; every other unit needs the approved contract.
  if (!['design', 'study'].includes(role)) needApproved(s, root, slug);
  else if (!s.contract) throw refuse(`${slug} has no contract`, agentFix('Run contract put first.'));
  if (s.run.paused) throw refuse(`the run is paused: ${s.run.paused.reason}`, agentFix('Resume the run first.', line(root, slug, 'resume')));
  const ids = new Set(s.contract.outcomes.map((o) => o.id));
  const serves = list(input.serves).map(str);
  const bad = serves.filter((id) => !ids.has(id));
  if (bad.length) throw refuse(`the unit serves ${bad.join(', ')}, which the contract does not hold`, agentFix('Correct serves in the unit file, then run unit again.'));
  const R = ROLES[role];
  if (R.builds && !R.small && !serves.length && !input.harness) throw refuse('a unit of a builder serves at least one outcome, or is a harness unit', agentFix('Name the outcomes in serves, or set harness to true for a unit that builds the means to run and observe the product.'));
  if (s.contract.path === 'light' && role === 'scenario') throw refuse('a light-path contract has no scenario agent', agentFix('Run the one validator of each outcome with no scenario.'));
  const files = list(input.files).map(posix);
  if (R.small) { const why = choreTooLarge({ files }); if (why) throw refuse(why, agentFix('Give the work to a builder unit, or split the chore.')); }
  const resources = list(input.resources).map(str);
  const badRes = resources.filter((r) => !RESOURCE_RE.test(r));
  if (badRes.length) throw refuse(`${badRes.join(', ')}: a resource is check, gradle, browser, emulator:<avd>, device:<serial>, quota:<name> or port:<n>`, agentFix('Correct resources in the unit file, then run unit again.'));
  if (s.contract['hand-back']) {
    const untouched = new Set(packetsView(s.contract, s.run.units).filter((p) => p.state === 'untouched').map((p) => p.packet));
    const hit = s.contract.outcomes.filter((o) => serves.includes(o.id) && untouched.has(o.packet)).map((o) => o.id);
    if (hit.length && R.builds) throw refuse(`a hand-back is in progress: ${hit.join(', ')} belongs to a work packet that is not started, and nothing new starts`, agentFix('Write units only for the work packets that are started: state lists them.', line(root, slug, 'state')));
  }
  const fixOf = input['fix-of'] == null ? null : Number(input['fix-of']);
  // A unit for an issue that the run found is placed first: by issue place, or by an answer of the person.
  const issue = str(input.issue);
  if (issue) {
    const key = issueKeyOf(issue);
    const placement = frontmatterOfDoc(workflowDir(root, slug), issueRecordOf(key))?.placement;
    const answer = answeredBy(decisionsOf(workflowDir(root, slug)), issueQuestionKey(key));
    if (!(placement && placement.status === 'placed') && !answer) {
      throw refuse(`the unit is for the issue ${issue}, which is not placed`, agentFix(`Investigate the issue, run issue place for it, and add the unit only when the placement says so (orchestrate.md, Issues).`, `node "${WF_WRAPPER}" issue place "${root}" ${slug} ${issue} --as session`));
    }
  }
  const reasons = [];
  // A fix unit for review findings names them, and takes only what the run fixes: a rule break at MED or higher, or one that names an outcome.
  const findingIds = list(input.findings).map(str);
  const fromReview = fixOf != null && s.run.units.find((u) => u.n === fixOf)?.role === 'code-validator';
  if (fromReview && !findingIds.length) throw refuse(`the unit fixes the review of unit ${fixOf}: name the findings that it fixes, in findings`, agentFix('Put the ids of the findings (the result of the review printed them) into findings of the unit file.'));
  if (findingIds.length) {
    let ledger = [];
    try { ledger = list(readLedger(workflowDir(root, slug))?.findings); } catch { /* no ledger */ }
    const low = findingIds.filter((id) => { const x = ledger.find((y) => y.id === id); return !x || !['rule-break', 'outcome-fail'].includes(x.class ?? findingClass({ ...x, rule: Boolean(x.rule) })); });
    if (low.length && !str(f.reason)) throw refuse(`${low.join(', ')}: below the bar of a fix (no rule break at MED or higher, no outcome named); it stays open as a known issue`, agentFix('Leave those findings out of the unit, or run unit again with --reason "<why it is worth a fix>"; the reason is recorded as a choice of the run.'));
    if (low.length) reasons.push({ key: `orchestrate-fix-below-bar-${low.join('-')}`, question: `Fix the findings ${low.join(', ')}, below the bar?`, answer: str(f.reason) });
  }
  if (role === 'code-validator' && input.end && !endReady(s.contract)) throw refuse('the end review runs at the end proof: an outcome that is not standing is still open', agentFix('Review the milestone with end left out, or finish the open outcomes first.', line(root, slug, 'state', '--brief')));
  const draft = { role, milestone: str(input.milestone) || null, serves, end: Boolean(input.end) };
  const budget = budgetBlock({ contract: s.contract, run: s.run, unit: draft, ...limitsOf(root) });
  if (budget) {
    const q = budgetQuestion(budget).replace(/"/g, '\\"');
    const hold = budget.kind === 'outcome'
      ? line(root, slug, 'hold', `${budget.id} --question "${q}" --evidence "${budget.count} units" --at-limit`)
      : `node "${WF_WRAPPER}" decide hold "${root}" ${slug} --key orchestrate-limit-${budget.id} --question "${q}" --stage orchestrate --class intent`;
    throw refuse(`${budget.why}: the next one is a question for the person`, agentFix(`Hold it as a question, and go on with the rest: ${hold}. Record the person's answer with limit.`));
  }
  // A milestone is validated before the next one builds.
  if (R.builds && draft.milestone) {
    const waiting = unvalidatedBefore(s.run, draft.milestone);
    if (waiting && !str(f.reason)) throw refuse(`the milestone ${waiting} has built units and no validation since: a later milestone does not build yet`, agentFix(`Add and dispatch the validator unit of ${waiting} first (a product-validator for its outcomes, and measure), or run unit again with --reason "<why the milestones may overlap>".`));
    if (waiting) reasons.push({ key: `orchestrate-overlap-${waiting}-${draft.milestone}`, question: `Build ${draft.milestone} before ${waiting} is validated?`, answer: str(f.reason) });
  }
  const range = input.range && (str(input.range.from) || str(input.range.to)) ? { from: str(input.range.from) || s.run.base || 'HEAD~1', to: str(input.range.to) || 'HEAD' } : null;
  const body = str(input['body-text'] ?? input.body);
  return {
    stored: {
      role, title: str(input.title), milestone: draft.milestone, serves, files,
      ...(input.harness ? { harness: true } : {}), ...(fixOf ? { 'fix-of': fixOf } : {}), ...(issue ? { issue } : {}),
      ...(findingIds.length ? { findings: findingIds } : {}), ...(resources.length ? { resources } : {}),
      ...(input.uses && typeof input.uses === 'object' ? { uses: input.uses } : {}), ...(list(input.needs).length ? { needs: list(input.needs).map(str) } : {}),
      ...(SETS.includes(input.set) ? { set: input.set } : {}), ...(input.end ? { end: true } : {}), ...(range ? { range } : {}),
      ...(body ? { body } : {}), ...(str(input.extra) ? { extra: str(input.extra) } : {}),
    },
    reasons,
  };
}

function unitCmd(root, slug, args, f) {
  if (args[0] === 'amend') return unitAmendCmd(root, slug, args.slice(1), f);
  if (args[0] === 'drop') return unitDropCmd(root, slug, args.slice(1), f);
  const [file] = args;
  const input = readJsonFile(file, 'unit');
  // A body given as a path: the text of the file is the body.
  if (str(input.body) && !str(input['body-text']) && /\.(md|txt)$/i.test(str(input.body)) && existsSync(resolve(str(input.body)))) input['body-text'] = readFileSync(resolve(str(input.body)), 'utf8');
  if (f['dry-run']) {
    const s = { contract: loadContract(root, slug), run: loadRun(root, slug) };
    const { stored } = checkUnit(root, slug, s, input, f);
    const n = nextN(s.run);
    const block = startBlock(s.run.units, { ...stored, n }, { ...limitsOf(root), resources: s.run.resources ?? {}, frozen: Boolean(ROLES[stored.role].frozen && !f['in-place']) });
    const clashes = s.run.units.filter((u) => u.state === 'running' && ROLES[u.role]?.builds && stored.files.length && filesMeet(u.files, stored.files)).map((u) => u.n);
    return { ok: true, 'dry-run': true, role: stored.role, block: block ?? null, clashes };
  }
  const added = update(root, slug, (s) => {
    const { stored, reasons } = checkUnit(root, slug, s, input, f);
    if (str(f['session-link'])) s.run['session-link'] = str(f['session-link']);
    const n = nextN(s.run);
    const u = { n, ...stored, state: 'planned', 'added-at': nowIso() };
    s.run.units.push(u);
    writeFileAtomic(taskPath(root, slug, n), taskOf(root, slug, s, u));
    // The plan of a milestone: written with its first builder, and again with each one after.
    let rec = {};
    if (ROLES[u.role].builds && u.milestone) {
      const mine = s.run.units.filter((x) => x.milestone === u.milestone && ROLES[x.role]?.builds);
      rec = writeRunRecord(root, slug, `04-plan-${u.milestone}.md`, { type: 'plan', 'slice-slug': u.milestone, status: 'complete', 'stage-number': 4, 'metric-step-count': mine.length, 'metric-files-to-touch': new Set(mine.flatMap((x) => x.files)).size, 'has-blockers': false, 'revision-count': 0 },
        `# Plan of ${u.milestone}\n\n${mine.map((x) => `## Unit ${x.n}: ${x.title || x.role}\n\n- Serves: ${x.serves.join(', ') || 'none'}\n- Files: ${x.files.join(', ') || 'none'}${x.body ? `\n\n${x.body}` : ''}`).join('\n\n')}\n`);
    }
    return { n, role: u.role, reasons, rec };
  });
  for (const r of added.reasons) addDecision(workflowDir(root, slug), { kind: 'delegate', key: r.key, by: 'delegate', question: r.question, answer: r.answer, stage: 'orchestrate' });
  const out = { ok: true, unit: added.n, role: added.role, task: taskPath(root, slug, added.n), result: resultPath(root, slug, added.n), check: line(root, slug, 'result', `${added.n} "${resultPath(root, slug, added.n)}" --check`), ...added.rec, dirs: { task: taskPath(root, slug, added.n), result: resultPath(root, slug, added.n) } };
  if (!f.dispatch) return out;
  // Add and dispatch in one call: a refused dispatch takes the unit out again, so no number is spent.
  try {
    return { ...dispatchCmd(root, slug, [String(added.n)], f), added: true, task: out.task, check: out.check };
  } catch (e) {
    update(root, slug, (s) => { s.run.units = s.run.units.filter((u) => !(u.n === added.n && u.state === 'planned')); });
    rmSync(taskPath(root, slug, added.n), { force: true });
    throw e;
  }
}

/** Widen the files of a planned, running or stopped unit, with the checks of a dispatch. */
function unitAmendCmd(root, slug, [n], f) {
  if (!str(f.reason)) throw refuse('unit amend needs --reason', agentFix('Run unit amend again with why the unit needs the files, in --reason.'));
  const add = str(f.files).split(',').map((x) => posix(x.trim())).filter(Boolean);
  if (!add.length) throw refuse('unit amend needs --files', agentFix('Run unit amend again with the paths, with commas between them, in --files.'));
  const out = update(root, slug, (s) => {
    const u = unitOf(s.run, n);
    if (!['running', 'stopped', 'planned'].includes(u.state)) throw refuse(`the unit ${u.n} is ${u.state}: only a planned, running or stopped unit is widened`, agentFix('Add a new unit for the rest of the work.'));
    const files = [...new Set([...list(u.files), ...add])];
    if (ROLES[u.role].small) { const why = choreTooLarge({ files }); if (why) throw refuse(why, agentFix('Give the work to a builder unit.')); }
    const clash = s.run.units.find((x) => x.n !== u.n && x.state === 'running' && ROLES[x.role]?.builds && filesMeet(x.files, add));
    if (clash) throw refuse(`the files meet the files of the running unit ${clash.n}`, agentFix('Wait for that unit, then amend again.', line(root, slug, 'wait', String(clash.n))));
    u.files = files;
    u.amended = [...list(u.amended), { files: add, reason: str(f.reason), at: nowIso() }];
    if (u.state === 'stopped') u.state = 'planned';
    writeFileAtomic(taskPath(root, slug, u.n), taskOf(root, slug, s, u));
    return { n: u.n, files, state: u.state, launch: u.agent?.launch ?? null, terminal: u.agent?.terminal ?? null };
  });
  addDecision(workflowDir(root, slug), { kind: 'delegate', key: `orchestrate-amend-${out.n}-${add.join('-').replace(/[^A-Za-z0-9-]+/g, '-').slice(0, 40)}`, by: 'delegate', question: `Widen unit ${out.n} with ${add.join(', ')}?`, answer: str(f.reason), stage: 'orchestrate' });
  const tell = `You may now also change: ${add.join(', ')}. Go on with your task.`;
  return {
    ok: true, unit: out.n, files: out.files, state: out.state,
    tell: out.state === 'planned' ? 'Dispatch the unit again: its task names the new files.' : out.launch === 'host-subagent' ? `Send this to the subagent with SendMessage: "${tell}"` : out.terminal ? line(root, slug, 'send', `${out.n} --text "${tell}"`) : tell,
  };
}

/** Remove a unit that never started. */
function unitDropCmd(root, slug, [n], f) {
  if (!str(f.reason)) throw refuse('unit drop needs --reason', agentFix('Run unit drop again with why the unit is not needed, in --reason.'));
  return update(root, slug, (s) => {
    const u = unitOf(s.run, n);
    if (u.state !== 'planned' || u['started-at']) throw refuse(`the unit ${u.n} has started: only a planned unit that never started is dropped`, agentFix('Record its result, or recover it.'));
    s.run.units = s.run.units.filter((x) => x.n !== u.n);
    s.run.dropped = [...list(s.run.dropped), { n: u.n, role: u.role, title: u.title, reason: str(f.reason), at: nowIso() }];
    rmSync(taskPath(root, slug, u.n), { force: true });
    return { ok: true, dropped: u.n };
  });
}

/** The number of the next unit: a dropped number is not given again. */
const nextN = (run) => Math.max(0, ...run.units.map((u) => u.n), ...list(run.dropped).map((d) => d.n)) + 1;

const unitOf = (run, n) => {
  const u = run.units.find((x) => x.n === Number(n));
  if (!u) throw refuse(`${n} is not a unit of the run`, agentFix('Name a unit by its number: state lists the units.'));
  return u;
};

/** The person's approval of a device for this run window: a live decision `device:<serial>` by the person, young enough. */
function deviceApproval(root, slug, serial) {
  let e = null;
  try { e = liveDecisions(decisionsOf(workflowDir(root, slug)), {}).filter((d) => d.key === `device:${serial}` && d.by === 'person').at(-1) ?? null; } catch { /* no store */ }
  if (!e) return null;
  const hours = Number(loadRun(root, slug).devices?.[serial]?.['approval-hours']) || 12;
  return Date.now() - Date.parse(e.at) <= hours * 3600_000 ? e : null;
}

/**
 * The preflight of a device unit, before any build: the device is there, its battery is at its
 * minimum, its screen is on, and the person allowed it for this run window. Returns the reason
 * that it fails, or null. adb: the Android CLI has no read of the battery or the power state.
 */
function devicePreflight(root, slug, serial, run) {
  if (!deviceApproval(root, slug, serial)) return `the person has not allowed the device ${serial} for this run window (a decision device:${serial} by the person, at most ${Number(run.devices?.[serial]?.['approval-hours']) || 12} hours old)`;
  if (process.env.SDLC_ORCH_NO_DEVICE_PROBE === '1') return null;
  const adb = (...a) => sh('adb', ['-s', serial, ...a], { timeout: 20_000 });
  const state = adb('get-state');
  if (state.status !== 0 || state.stdout.trim() !== 'device') return `the device ${serial} is not there (adb get-state: ${(state.stdout || state.stderr).trim().slice(0, 120) || 'no answer'})`;
  const min = Number(run.devices?.[serial]?.['min-battery']) || 20;
  const level = Number(/level:\s*(\d+)/.exec(adb('shell', 'dumpsys', 'battery').stdout)?.[1]);
  if (Number.isFinite(level) && level < min) return `the battery of ${serial} is at ${level}%, under its minimum of ${min}%`;
  const power = adb('shell', 'dumpsys', 'power').stdout;
  if (/mWakefulness=(Asleep|Dozing)/.test(power)) return `the screen of ${serial} is off`;
  return null;
}

/** The effects that a dispatch must see guarded first: every effect has a passed probe, or the person waived it. */
function effectsBlock(s) {
  if (s.contract.path !== 'full') return null;
  if (!Array.isArray(s.run.effects)) return 'readiness has not recorded the effects in reach of an agent (the things that it must not touch, with a guard and a probe each)';
  const waived = new Set(list(s.run.waived).map((w) => w.effect));
  const open = s.run.effects.filter((e) => !e.probe?.passed && !waived.has(e.effect));
  return open.length ? `${open.map((e) => e.effect).join(', ')}: no probe shows that its guard holds` : null;
}

/** What is left of each budget of the contract: the budget minus what the units used. */
function budgetsLeft(s) {
  const b = s.contract?.budgets ?? {};
  const used = {};
  for (const u of s.run.units) for (const [k, v] of Object.entries(u.used ?? {})) used[k] = (used[k] ?? 0) + (Number(v) || 0);
  return Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Number(v) - (used[k] ?? 0)]));
}

/** A frozen copy of one commit for one validator: a detached worktree, set up by the commands of readiness. */
function frozenCheckout(root, slug, run, n, head, code = codeRoot(root, run)) {
  const dir = join(code, '.scratch', 'orchestrate', slug, `v${n}`);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(dir, '..'), { recursive: true });
  const add = git(code, 'worktree', 'add', '--detach', dir, head);
  if (add.status !== 0) throw refuse(`the frozen checkout of the validator could not be made: ${(add.stderr || add.stdout).trim().split('\n')[0]}`, agentFix('Read the git error, or dispatch the validator with --in-place, where it blocks the builders while it runs.'));
  git(dir, 'config', 'core.longpaths', 'true');
  // Never a link to the node_modules of the main checkout: a forced remove deletes through it.
  for (const cmd of list(run.setup).map(str).filter(Boolean)) {
    const r = runShell(cmd, { cwd: dir, timeoutMs: 30 * 60_000 });
    if (r.error || r.status !== 0) {
      removeFrozen(root, run, dir, code);
      throw refuse(`the setup of the frozen checkout failed: \`${cmd}\` exited ${r.status}`, agentFix('Correct the setup commands of readiness, or dispatch the validator with --in-place.'));
    }
  }
  return posix(dir);
}
/** Remove a frozen copy. `code` is the checkout that made it: the checkout of its unit. */
function removeFrozen(root, run, dir, code = codeRoot(root, run)) {
  if (!dir) return;
  git(code, 'worktree', 'remove', '--force', dir);
  rmSync(dir, { recursive: true, force: true });
  git(code, 'worktree', 'prune');
}

/** The paths that git shows changed in a checkout: the snapshot of a dispatch, against which a result names what is outside. */
const dirtyAll = (cwd) => git(cwd, 'status', '--porcelain').stdout.split(/\r?\n/).filter(Boolean).map((l) => posix(l.slice(3).replace(/^"|"$/g, '').split(' -> ').at(-1)));

function dispatchCmd(root, slug, [n], f) {
  const tiers = loadTiers();
  const roster = rosterOf(tiers, { host: f.host ?? null, only: [str(f.agent).split(':')[0]] });
  const agent = roster.agents.find((a) => a.id === str(f.agent));
  // The model rule is checked first, so a model outside the roster is refused by its own reason.
  const modelName = agent?.model ?? str(f.agent).split(':').slice(1).join(':');
  const given = f.task ? resolve(str(f.task)) : null;
  if (given && !existsSync(given)) throw refuse(`dispatch: no task file ${f.task}`, agentFix('Leave --task out: the script writes the task of the unit.'));
  const plan = update(root, slug, (s) => {
    const u = unitOf(s.run, n);
    if (!['design', 'study'].includes(u.role)) needApproved(s, root, slug);
    if (s.run.paused) throw refuse(`the run is paused: ${s.run.paused.reason}`, agentFix('Resume the run first.', line(root, slug, 'resume')));
    if (u.state === 'running') throw refuse(`the unit ${u.n} has a live agent`, agentFix('Wait for it. Never start a second agent for one unit.', line(root, slug, 'wait', String(u.n))));
    const model = checkDispatch(tiers, { role: u.role, model: modelName });
    if (!agent) throw refuse(`${f.agent || '(no agent)'} is not an agent of the roster of this machine`, agentFix('Pick an agent id that roster lists.', line(root, slug, 'roster')));
    if (!s.run.agents) throw refuse('the person has not said which agents this run may use', agentFix('Show the roster to the person and ask which agents the run may use, with the host question tool. Then record the answer.', line(root, slug, 'agents allow', '--ids <id,id> --words "<the person\'s words>"')));
    if (!s.run.agents.allowed.includes(agent.id)) throw refuse(`${agent.id} is not an agent that the person allowed for this run: ${s.run.agents.allowed.join(', ')}`, agentFix('Pick an allowed agent. To use another one, ask the person, and record the new answer with agents allow.'));
    const R = ROLES[u.role];
    // What the agent can reach, as readiness found it: a unit that needs adb never goes to an agent whose sandbox has none.
    const caps = s.run.capabilities?.[agent.id];
    const lacks = Array.isArray(caps) ? list(u.needs).filter((x) => !caps.includes(x)) : [];
    if (lacks.length) throw refuse(`${agent.id} cannot reach ${lacks.join(', ')} (readiness found ${caps.join(', ') || 'nothing'})`, agentFix('Pick an agent that readiness found with these capabilities.'));
    if (R.builds || R.validator || R.measures) {
      const eb = effectsBlock(s);
      if (eb) throw refuse(`the unit ${u.n} cannot start: ${eb}`, agentFix('Run the readiness unit and record its result: it lists the effects with a guard and a probe each. When the person allows a run without a guard, record it with waive.', line(root, slug, 'state', '--brief')));
    }
    const left = budgetsLeft(s);
    for (const [k, v] of Object.entries(u.uses ?? {})) {
      if (!(k in left)) throw refuse(`the unit uses ${k}, which the contract does not budget`, agentFix('Add the budget to the contract (a contract change), or take the use out of the unit.'));
      if (left[k] < (Number(v) || 0) || left[k] <= 0) throw refuse(`the budget ${k} has ${left[k]} left, and the unit uses ${v}`, agentFix(`Ask the person for more of ${k}, and record the answer with limit --budget ${k}=<n>.`));
    }
    // A bare folder in the files of a builder cannot run beside another builder: name the files.
    if (R.builds && s.run.units.some((x) => x.n !== u.n && x.state === 'running' && ROLES[x.role]?.builds)) {
      const bare = list(u.files).filter((p) => p.endsWith('/') || (!/[*?]/.test(p) && (() => { try { return statSync(join(codeOfUnit(root, s.contract, s.run, u), p)).isDirectory(); } catch { return false; } })()));
      if (bare.length) throw refuse(`${bare.join(', ')}: a folder, not files, while another builder runs`, agentFix('Name the files of the unit, or a glob of them, with unit amend.'));
    }
    // The whole check runs when no builder writes: no builder starts while it runs.
    if (R.builds && s.run.measuring && pidAlive(s.run.measuring.pid)) throw refuse(`a measure runs (since ${s.run.measuring.at}): no builder starts while the check runs`, agentFix('Wait for the measure to end, then dispatch again.'));
    const frozen = Boolean(R.frozen && !f['in-place']);
    const block = startBlock(s.run.units, u, { ...limitsOf(root), resources: s.run.resources ?? {}, frozen });
    if (block) throw refuse(`the unit ${u.n} cannot start now: ${block}`, agentFix('Wait for the unit that the error names, then run dispatch again.'));
    let cont = null;
    if (f.continue != null) {
      cont = unitOf(s.run, f.continue);
      if (R.validator || R.judge) throw refuse('a validator or a scenario agent always gets a fresh agent', agentFix('Run dispatch again with no --continue.'));
      if (!ROLES[cont.role].builds || !cont.agent?.terminal) throw refuse(`the unit ${cont.n} has no live builder to continue`, agentFix('Run dispatch again with no --continue: the unit gets a fresh agent.'));
    }
    const serial = deviceOf(u);
    if (serial) {
      const why = devicePreflight(root, slug, serial, s.run);
      if (why) {
        Object.assign(u, { state: 'stopped', 'ended-at': nowIso(), result: { status: 'blocked', why: `preflight: ${why}`, left: 'the whole unit: no build ran' } });
        return { stopped: why, n: u.n };
      }
    }
    // The commit that the agent starts on: a verdict holds for this code and no other.
    // A contract over several repos: the commit, the frozen copy and the dirty files are of the repo of the unit.
    const code = codeOfUnit(root, s.contract, s.run, u);
    const head = headOf(code);
    const checkout = frozen ? frozenCheckout(root, slug, s.run, u.n, head, code) : null;
    Object.assign(u, {
      'head-at-start': head, state: 'running', 'started-at': nowIso(), ...(checkout ? { checkout } : {}),
      'dirty-at-start': R.builds ? dirtyAll(code) : [],
      agent: { id: agent.id, program: agent.program, model: model.model, tier: model.tier, vendor: model.vendor, launch: agent.launch, ...(cont ? { terminal: cont.agent.terminal, continues: cont.n } : {}) },
    });
    delete u.result;
    let text;
    if (given) text = readFileSync(given, 'utf8');
    else { text = taskOf(root, slug, s, u); writeFileAtomic(taskPath(root, slug, u.n), text); }
    if (mentionsHoldout(text, root, slug) && !R.holdout) {
      if (checkout) removeFrozen(root, s.run, checkout, code);
      throw refuse(`the task of a ${u.role} names the folder of the hidden scenarios`, agentFix('Remove the path of the holdout and every step of a scenario from the body of the unit. A fix unit is written from the outcome and from what the validator observed.'));
    }
    u.task = given ? posix(given) : taskPath(root, slug, u.n);
    const lead = sessionOf();
    if (lead) s.run.lead = { session: lead, at: nowIso() };
    return { n: u.n, role: u.role, model, cont, task: u.task, cwd: checkout ?? code, ...(checkout ? { checkout: posix(checkout) } : {}) };
  });
  if (plan.stopped) throw refuse(`the unit ${plan.n} stopped before any build: ${plan.stopped}`, personFix('Prepare the device, or allow it for this run window: the lead asks once, and records the answer as a decision device:<serial> by the person. Then the lead adds the unit again.'));
  journal(root, slug, { event: 'agent-start', agent: `${plan.role}:${plan.n}`, stage: plan.role, model: plan.model.model });
  const resultFile = resultPath(root, slug, plan.n);
  if (agent.launch === 'host-subagent') {
    return {
      ok: true, unit: plan.n, launch: 'host-subagent', model: agent.alias ?? plan.model.model, task: plan.task, ...(plan.checkout ? { checkout: plan.checkout } : {}),
      do: `Start one subagent of your host on the model ${agent.alias ?? plan.model.model}, in the background, with this prompt: "Read the file ${plan.task} now and do exactly what it says. It is your whole task." It writes ${resultFile}.`,
      then: [line(root, slug, 'started', `${plan.n} --agent-ref <the id that the host gives the subagent> --output <its output file, when the host gives one>`), line(root, slug, 'wait', String(plan.n))],
      note: 'Do other work while it runs. An interim notice of the subagent is not its end: do not answer it. On its end notice, run wait once.',
    };
  }
  let launched;
  try {
    launched = plan.cont
      ? { launch: 'hc', ...sendTurn(plan.cont.agent.terminal, plan.task) }
      : launch({ hc: roster.hc, slug, role: plan.role, n: plan.n, cwd: plan.cwd, program: agent.program, bin: agent.bin ?? null, model: agent['run-as'] ?? plan.model.model, provider: agent.provider, effort: str(f.effort) || 'high', taskFile: plan.task, dirs: ROLES[plan.role].holdout ? [posix(holdoutDir(root, slug))] : [] });
  } catch (e) {
    update(root, slug, (s) => { const u = unitOf(s.run, plan.n); if (u.checkout) removeFrozen(root, s.run, u.checkout, codeOfUnit(root, s.contract, s.run, u)); Object.assign(u, { state: 'planned', agent: null, checkout: undefined }); });
    throw e;
  }
  if (launched.terminal) update(root, slug, (s) => { unitOf(s.run, plan.n).agent.terminal = launched.terminal; });
  if (launched.launch === 'direct') return { ok: true, unit: plan.n, ...launched, then: line(root, slug, 'result', `${plan.n} "${resultFile}"`) };
  return { ok: true, unit: plan.n, ...launched, then: line(root, slug, 'wait', String(plan.n)), note: 'The agent works in a terminal that outlives this session. Do other work that does not depend on it, then wait.' };
}

const pidAlive = (pid) => { try { process.kill(Number(pid), 0); return true; } catch (e) { return e.code === 'EPERM'; } };

/** Record the agent of a host-subagent unit: the id that the host gave it, and its output file. */
function startedCmd(root, slug, [n], f) {
  if (!str(f['agent-ref'])) throw refuse('started needs --agent-ref', agentFix('Run started again with the id that the host gave the subagent.'));
  return update(root, slug, (s) => {
    const u = unitOf(s.run, n);
    if (u.state !== 'running' || u.agent?.launch !== 'host-subagent') throw refuse(`the unit ${u.n} has no running host subagent`, agentFix('Run started only after the dispatch of a host-subagent unit.'));
    u.agent = { ...u.agent, ref: str(f['agent-ref']), ...(f.output ? { output: posix(resolve(str(f.output))) } : {}) };
    return { ok: true, unit: u.n, ref: u.agent.ref, then: line(root, slug, 'wait', String(u.n)) };
  });
}

/** Record that a host subagent that ended on an API or network error was resumed on the same agent. */
function resumedCmd(root, slug, [n]) {
  return update(root, slug, (s) => {
    const u = unitOf(s.run, n);
    u.resumed = [...list(u.resumed), nowIso()];
    return { ok: true, unit: u.n, resumed: u.resumed.length, tell: 'Send the same agent one message with SendMessage: "Check your files first, then go on with your task."' };
  });
}

/** The liveness of a host-subagent unit: live when its output file grew lately, ended when its result is there, lost otherwise. */
function hostLiveness(root, slug, u) {
  if (existsSync(resultPath(root, slug, u.n))) return { status: 'ended' };
  const out = u.agent?.output;
  if (!out) return { status: u.agent?.ref ? 'live' : 'unknown', note: u.agent?.ref ? 'no output file: the host notifies the end' : 'no agent id: run started with the id that the host gave' };
  try {
    const age = Math.round((Date.now() - statSync(out).mtimeMs) / 1000);
    return { status: age < 15 * 60 ? 'live' : 'quiet', 'last-write-s': age };
  } catch { return { status: 'lost', note: 'its output file is gone' }; }
}

/** Close a lost unit: it is stopped, its commits stay, and the dirty files are listed. */
function recoverCmd(root, slug, [n]) {
  return update(root, slug, (s) => {
    const u = unitOf(s.run, n);
    if (u.state !== 'running') throw refuse(`the unit ${u.n} is ${u.state}, not running`, agentFix('Only a running unit with no live agent is recovered.'));
    if (existsSync(resultPath(root, slug, u.n))) throw refuse(`the unit ${u.n} has a result file`, agentFix('Record it with result.', line(root, slug, 'result', `${u.n} "${resultPath(root, slug, u.n)}"`)));
    const cwd = codeOfUnit(root, s.contract, s.run, u);
    const commits = u['head-at-start'] ? git(cwd, 'log', '--format=%H', `${u['head-at-start']}..HEAD`, '--', ...(list(u.files).length ? u.files : ['.'])).stdout.split(/\r?\n/).filter(Boolean) : [];
    const dirty = dirtyOf(cwd, list(u.files));
    if (u.checkout) removeFrozen(root, s.run, u.checkout, cwd);
    Object.assign(u, { state: 'stopped', 'ended-at': nowIso(), commits, result: { status: 'blocked', why: 'recovered: the agent was lost', left: 'unknown: read the commits and the dirty files' } });
    return { ok: true, unit: u.n, state: 'stopped', commits, ...(dirty.length ? { uncommitted: dirty, do: 'The lost agent left changes in these files. Read the diff. Keep it for the next unit and say so in its body, or restore each file with git restore.' } : {}), next: 'Add a unit for the rest of the work, or widen this one with unit amend and dispatch it again.' };
  });
}

function terminalOfUnit(root, slug, n) {
  const u = unitOf(loadRun(root, slug), n);
  if (!u.agent?.terminal) throw refuse(`the unit ${u.n} has no terminal`, agentFix('A host subagent and a direct launch have no terminal: read the result file of the unit.', line(root, slug, 'result', `${u.n} <file>`)));
  return { u, name: u.agent.terminal };
}

function waitCmd(root, slug, [n], f) {
  const hu = unitOf(loadRun(root, slug), n);
  // A host subagent has no terminal: its result file, checked, says that it is done.
  if (hu.agent?.launch === 'host-subagent' || (!hu.agent?.terminal && hu.state === 'running')) {
    const file = resultPath(root, slug, hu.n);
    if (existsSync(file)) {
      const c = checkResult(root, slug, hu.n, file);
      return c.ok
        ? { ok: true, unit: hu.n, status: 'done', result: file, then: line(root, slug, 'result', `${hu.n} "${file}"`) }
        : { ok: true, unit: hu.n, status: 'result-invalid', errors: c.errors, do: 'Send the errors to the agent once with SendMessage, and ask it to correct its result file and check it again. After 2 tries, record the unit with result and no file.' };
    }
    const live = hostLiveness(root, slug, hu);
    if (live.status === 'lost') return { ok: true, unit: hu.n, status: 'lost', ...live, do: 'The agent is gone with no result file. Close the unit with recover, then add a unit for the rest.', then: line(root, slug, 'recover', String(hu.n)) };
    return { ok: true, unit: hu.n, status: 'working', ...live, do: 'The subagent still works, or the host has not told its end yet. Do other work, and run wait again on its end notice. An interim notice is not its end.' };
  }
  const { u, name } = terminalOfUnit(root, slug, n);
  const w = waitFor(name, { seconds: Number(f.timeout) || undefined });
  const resultFile = posix(join(workDir(root, slug), `result-${u.n}.json`));
  const has = existsSync(resultFile);
  if (w.status === 'blocked') {
    return { ok: true, unit: u.n, status: 'blocked', screen: scrubSecrets(screenOf(name)).text, do: 'The agent asks a person. Read the screen. A plain question that the contract or the decision store answers: answer it with send, and record the answer with --by delegate. A permission prompt: never pass it; end the agent with --abandon, and the unit fails. A question about the contract: hold the outcome.' };
  }
  // Some agent programs report no status at all, and an idle agent can show no counted turn:
  // for those, the result file says that the agent is done.
  if ((w.status === 'starting' || w.idle) && has) return { ok: true, unit: u.n, status: 'done', result: resultFile, then: line(root, slug, 'result', `${u.n} "${resultFile}"`) };
  if (w.status === 'starting') {
    return { ok: true, unit: u.n, status: 'starting', screen: scrubSecrets(screenOf(name)).text, do: 'The agent reports no status: it has not started its task, or its program reports none. Read the screen. When the agent works, wait again. A start dialog of the program about this checkout (trust this folder, an update notice) is answered with keys: read which option is selected first, since the first option can be the one that exits (then the keys are: down enter). Any other dialog: end the agent with --abandon, and the unit fails. With no dialog on the screen, wait again.', then: line(root, slug, 'keys', `${u.n} <the keys>`) };
  }
  if (['done', 'idle', 'exited', 'gone'].includes(w.status) && has) return { ok: true, unit: u.n, status: w.status, result: resultFile, then: line(root, slug, 'result', `${u.n} "${resultFile}"`) };
  if (['exited', 'gone', 'error'].includes(w.status)) return { ok: true, unit: u.n, status: w.status, result: null, screen: w.status === 'gone' ? '' : scrubSecrets(screenOf(name)).text, do: 'The agent ended with no result file. Read the screen. On a usage limit, give the unit to an agent of the same tier from another vendor, or wait for the reset. Else the unit failed: record it with result and no file.' };
  if (['done', 'idle'].includes(w.status)) return { ok: true, unit: u.n, status: w.status, result: null, do: 'The agent stopped with no result file. Read its screen, then send it one line that asks for the result file.', then: line(root, slug, 'screen', String(u.n)) };
  return { ok: true, unit: u.n, status: 'working', ...(w.note ? { note: w.note } : {}), do: 'The agent still works. This is a check-in, not a failure. Wait again.', then: line(root, slug, 'wait', String(u.n)) };
}

function screenCmd(root, slug, [n]) {
  const { u, name } = terminalOfUnit(root, slug, n);
  return { ok: true, unit: u.n, terminal: name, state: terminalOf(name), screen: scrubSecrets(screenOf(name)).text };
}

/**
 * Tell the agent of a unit: the text goes to the talk of the run, to `<role>:<n>`, so an agent in
 * a terminal and a host subagent read one channel at their reading points. An agent in a terminal
 * also gets it on its screen.
 */
function sendCmd(root, slug, [n], f) {
  if (!str(f.text)) throw refuse('send needs --text', agentFix('Run send again with the answer in --text.'));
  const u = unitOf(loadRun(root, slug), n);
  let posted = null;
  try { posted = talkPost(workflowDir(root, slug), { by: 'session', to: [`${u.role}:${u.n}`], text: str(f.text) }).entry.id; } catch { posted = null; }
  if (!u.agent?.terminal) {
    if (!posted) throw refuse(`the unit ${u.n} has no terminal, and the talk of the run could not be written`, agentFix('A host subagent takes the text with SendMessage. Read the result file of the unit.', line(root, slug, 'result', `${u.n} <file>`)));
    return { ok: true, unit: u.n, posted, do: 'The agent reads the message at its next reading point. A host subagent of this session also takes it at once with SendMessage.' };
  }
  const r = sendText(u.agent.terminal, str(f.text));
  return { ok: true, unit: u.n, ...r, ...(posted ? { posted } : {}), then: line(root, slug, 'wait', String(u.n)) };
}

/**
 * Press keys in the terminal of an agent that has not started: the answer to a start dialog.
 * Refused once the agent runs, so it is never the way past a permission prompt.
 */
function keysCmd(root, slug, [n, ...keys]) {
  const { u, name } = terminalOfUnit(root, slug, n);
  if (!keys.length) throw refuse('keys needs at least one key name', agentFix('Run keys again with the key names, for example: enter, or: down enter.'));
  const t = terminalOf(name);
  if (!t) throw refuse(`the terminal of the unit ${u.n} is gone`, agentFix('Record the unit as failed: run result with no file.', line(root, slug, 'result', String(u.n))));
  if (t.status != null) throw refuse(`the agent of the unit ${u.n} has started (${t.status}): keys answers a start dialog only`, agentFix('Answer a plain question of a blocked agent with send. Never pass a permission prompt: end the agent, and the unit fails.', line(root, slug, 'wait', String(u.n))));
  const r = exec('hc', ['keys', name, ...keys, '--json'], { timeoutMs: 30_000 });
  if (r.status !== 0) throw refuse(`hc keys did not reach the unit ${u.n}: ${(r.stderr || r.stdout).trim().slice(0, 300)}`, agentFix('Read the screen of the unit, then decide again.', line(root, slug, 'screen', String(u.n))));
  return { ok: true, unit: u.n, pressed: keys, then: line(root, slug, 'wait', String(u.n)) };
}

function endCmd(root, slug, [n], f = {}) {
  const u0 = unitOf(loadRun(root, slug), n);
  // The agent of a unit with no result is not ended by mistake. The result file is the test,
  // not the status: an agent that is idle before its first turn has not started yet.
  if (u0.state === 'running' && !f.abandon && !existsSync(resultPath(root, slug, u0.n))) {
    throw refuse(`the unit ${u0.n} has no result file yet`, agentFix('Wait for the agent. To give the unit up, run end again with --abandon: the unit fails in the same call.', line(root, slug, 'wait', String(u0.n))));
  }
  const r = u0.agent?.terminal ? endTerminal(slug, u0.agent.terminal) : { ended: false, note: 'the unit has no terminal: stop a host subagent with the stop tool of the host' };
  if (!f.abandon || u0.state !== 'running') {
    // A unit that is done: its task file goes with its terminal, since a task of a validator names the holdout.
    if (u0.state !== 'running') rmSync(taskPath(root, slug, u0.n), { force: true });
    return { ok: true, unit: u0.n, ...r };
  }
  // --abandon: the unit fails here, in one call, and what it left in the tree is listed.
  const out = update(root, slug, (s) => {
    const u = unitOf(s.run, n);
    const code = codeOfUnit(root, s.contract, s.run, u);
    const dirty = ROLES[u.role]?.builds ? dirtyOf(code, list(u.files)) : [];
    if (u.checkout) removeFrozen(root, s.run, u.checkout, code);
    Object.assign(u, { state: 'failed', 'ended-at': nowIso(), result: { status: 'failed', why: 'abandoned' } });
    return { dirty };
  });
  journal(root, slug, { event: 'agent-end', agent: `${u0.role}:${u0.n}`, status: 'failed', errors: 0 });
  return { ok: true, unit: u0.n, state: 'failed', why: 'abandoned', ...r, ...(out.dirty.length ? { uncommitted: out.dirty, do: 'The agent left changes in these files. Read the diff. Keep it for the next unit and say so in its body, or restore each file with git restore.' } : {}), next: 'Add a new unit for the same work, in a shape that does not need what stopped it.' };
}

// ---------------------------------------------------------------- results

function recordVerdicts(s, entries, { head, unit = null, now }) {
  for (const v of entries) {
    const o = s.contract.outcomes.find((x) => x.id === v.outcome);
    s.run.verdicts.push({ ...v, unit, commit: headOfOutcome(head, o), at: now, epoch: (o['rounds-reset'] ?? 0) + (o.rewritten ?? 0) });
  }
  const touched = new Set(entries.map((v) => v.outcome));
  s.contract.outcomes = s.contract.outcomes.map((o) => (touched.has(o.id) ? stateAfterVerdicts(o, s.run.verdicts, { head, now }) : o));
  return s.contract.outcomes.filter((o) => touched.has(o.id)).map((o) => {
    const view = verdictView(o, s.run.verdicts);
    const mine = entries.filter((v) => v.outcome === o.id);
    return {
      id: o.id, state: o.state, rounds: view.rounds, ...(mine.every((v) => v.verdict === 'unjudged') ? { unjudged: true, why: mine[0]?.why ?? null } : {}),
      ...(view.last && !view.last.decision ? { need: view.last.need } : {}), ...(view.flaky ? { flaky: true } : {}), ...(o.state === 'held' ? { question: o.held.question } : {}),
    };
  });
}

/**
 * Commit the files of one unit, by path. Some agent programs may not write to .git, so their
 * builder leaves its change in the working tree and lists the files. Only the listed paths are
 * staged: a commit of one unit never takes the work of another.
 */
function commitUnit(cwd, files, message) {
  const paths = files.map(posix).filter(Boolean);
  const changed = git(cwd, 'status', '--porcelain', '--', ...paths).stdout.trim();
  if (!changed) return null;
  const add = git(cwd, 'add', '--', ...paths);
  const commit = add.status === 0 ? git(cwd, 'commit', '-m', message, '--', ...paths) : add;
  if (commit.status !== 0) {
    throw refuse(`the files of the unit could not be committed: ${(commit.stderr || commit.stdout).trim().split('\n')[0]}`, agentFix('Read the git error and remove its cause. Then run result again. Never stage with a sweep.'));
  }
  return headOf(cwd);
}

/** The words that an agent writes for a field, with the name that the result uses. */
const RENAMES = { found: 'findings', outcomes: 'verdicts', result: 'status', state: 'status', summary: 'did', cmds: 'commands' };

/**
 * The checks of a result file, with no change of state: the errors, and the result as read.
 * The secrets of the file are removed first, in place.
 */
function checkResult(root, slug, n, file) {
  const s = { contract: loadContract(root, slug), run: loadRun(root, slug) };
  const u = unitOf(s.run, n);
  const role = ROLES[u.role];
  const p = resolve(String(file ?? '').replace(/\\/g, '/'));
  if (!file || !existsSync(p)) return { ok: false, errors: [`no result file ${file ?? ''}`] };
  const raw = readFileSync(p, 'utf8');
  const clean = scrubSecrets(raw);
  if (clean.removed) writeFileAtomic(p, clean.text);
  let r;
  try { r = JSON.parse(clean.text); } catch (e) { return { ok: false, errors: [`the file is not JSON: ${String(e.message).split('\n')[0]}`] }; }
  const errors = [];
  const want = role.review ? 'findings' : role.validator ? 'verdicts' : null;
  for (const [from, to] of Object.entries(RENAMES)) {
    if (r[from] !== undefined && r[to] === undefined && (to === want || ['status', 'did', 'commands'].includes(to)) && !(from === 'found' && !role.review)) errors.push(`rename "${from}" to "${to}"`);
  }
  const ids = new Set(s.contract.outcomes.map((o) => o.id));
  if (role.validator && !role.review) {
    const blocked = r.status === 'blocked';
    if (!list(r.verdicts).length && !blocked) errors.push('a validator result has verdicts: a list of { outcome, verdict, set, observed, evidence }; when the machine stopped you before any verdict, give status "blocked" and say why in "did"');
    if (blocked && !list(r.verdicts).length && !str(r.did) && !str(r.why)) errors.push('a blocked validator says why in "did"');
    for (const v of list(r.verdicts)) {
      if (!ids.has(str(v.outcome))) errors.push(`${v.outcome}: not an outcome of the contract`);
      if (!VERDICTS.includes(v.verdict)) errors.push(`${v.outcome}: verdict "${v.verdict}" is not a word of the result: write pass, fail or unjudged, and put the rest into observed`);
      if (v.verdict === 'unjudged' && !UNJUDGED_WHY.some((w) => str(v.why).toLowerCase().startsWith(w))) errors.push(`${v.outcome}: an unjudged verdict says why: harness, environment or plan, then the detail`);
      if (v.verdict !== 'unjudged' && !str(v.observed)) errors.push(`${v.outcome}: observed is empty; say what was observed, in general words`);
      if (v.set != null && !SETS.includes(v.set)) errors.push(`${v.outcome}: set is working, reserve or none`);
      const o = s.contract.outcomes.find((x) => x.id === str(v.outcome));
      if (o && endJudged(o) && !u.end) errors.push(`${o.id} is judged once, at the end proof, from the open findings of the code reviews: leave it out`);
    }
    // A unit never validates its own work: a verdict by the terminal of a builder is refused.
    const builders = new Set(s.run.units.filter((x) => ROLES[x.role]?.builds && x.agent?.terminal).map((x) => x.agent.terminal));
    if (u.agent?.terminal && builders.has(u.agent.terminal)) errors.push('this agent also built: an agent never validates its own work');
  } else if (role.review) {
    if (!Array.isArray(r.findings)) errors.push('a code validator result has findings: a list of { key, dimension, severity, file, issue, fix, rule }');
    for (const x of list(r.findings)) {
      if (!['BLOCKER', 'HIGH', 'MED', 'LOW', 'NIT'].includes(str(x.severity).toUpperCase())) errors.push(`${x.key ?? x.issue ?? 'a finding'}: severity is BLOCKER, HIGH, MED, LOW or NIT`);
      if (!str(x.dimension)) errors.push(`${x.key ?? x.issue ?? 'a finding'}: dimension is empty; name the rubric`);
      if (x.outcome != null && !ids.has(str(x.outcome))) errors.push(`${x.key}: ${x.outcome} is not an outcome of the contract`);
    }
  } else if (role.builds) {
    if (!['done', 'blocked'].includes(r.status)) errors.push('a builder result has status: done or blocked');
    if (!str(r.did)) errors.push('a builder result says what it did, in did');
    if (!Array.isArray(r.commands)) errors.push('a builder result lists the commands that it ran, each with its exit code, in commands');
  } else if (role.measures) {
    if (!['done', 'blocked', 'ready-for-device'].includes(r.status)) errors.push('a measure result has status: done or blocked');
    for (const m of list(r.measures)) if (!ids.has(str(m.outcome)) || !Number.isFinite(Number(m.value))) errors.push(`${m.outcome}: a measure is { outcome, field, value } with a number`);
  } else if (!str(r.did) && r.status !== 'blocked') errors.push('a result says what it did, in did');
  if (r.used && typeof r.used !== 'object') errors.push('used is { "<budget>": <n> }');
  return { ok: errors.length === 0, errors, r, u };
}

/** The commits on the run branch since its base that no unit recorded and that change more than the records. */
/**
 * A contract over several repos: each repo is read since its own base, and a commit is named
 * `<repo>@<sha>`. `contract` is null when the caller has none: the run then reads its one checkout.
 */
function unrecordedCommits(root, run, contract = null) {
  const recorded = run.units.flatMap((u) => list(u.commits)).map(str).filter(Boolean);
  const out = [];
  for (const c of checkoutsOf(root, contract, run)) {
    const base = c.name ? run.bases?.[c.name] : run.base;
    if (!base) continue;
    const r = git(c.cwd, 'log', '--format=%H', `${base}..HEAD`, '--', '.', ':(exclude).ai');
    if (r.status !== 0) continue;
    for (const h of r.stdout.split(/\r?\n/).filter(Boolean)) {
      if (!recorded.some((x) => h.startsWith(x) || x.startsWith(h.slice(0, 7)))) out.push(c.name ? `${c.name}@${h}` : h);
    }
  }
  return out;
}

/** The paths that a builder changed outside its files: changed since its dispatch, and not in the files of the unit. */
function outsidePaths(root, run, u, contract = null) {
  const cwd = codeOfUnit(root, contract, run, u);
  const before = new Set(list(u['dirty-at-start']));
  const now = dirtyAll(cwd).filter((p) => !before.has(p));
  const committed = u['head-at-start'] ? git(cwd, 'diff', '--name-only', `${u['head-at-start']}..HEAD`).stdout.split(/\r?\n/).filter(Boolean).map(posix) : [];
  const mineOrRecords = (p) => filesMeet([p], u.files) || p.startsWith('.ai/') || p.startsWith('.scratch/');
  // A path of another unit that ran at the same time is that unit's, not this one's.
  const others = run.units.filter((x) => x.n !== u.n && codeOfUnit(root, contract, run, x) === cwd && ROLES[x.role]?.builds && ['running', 'done', 'stopped'].includes(x.state) && str(x['started-at']) <= str(u['ended-at'] ?? nowIso()) && str(x['ended-at'] ?? '9') >= str(u['started-at']));
  return [...new Set([...now, ...committed])].filter((p) => !mineOrRecords(p) && !others.some((x) => filesMeet([p], x.files)));
}

/** The lines that a unit changed in its commits. */
function linesOf(cwd, commits) {
  let total = 0;
  for (const c of commits) {
    for (const l of git(cwd, 'show', '--numstat', '--format=', c).stdout.split(/\r?\n/)) {
      const m = /^(\d+)\s+(\d+)\s/.exec(l);
      if (m) total += Number(m[1]) + Number(m[2]);
    }
  }
  return total;
}

/**
 * The findings that a review of fix commits re-checks, or null for a review that reads its whole scope.
 * A review with a range that holds the commits of fix units checks those fixes only: it may resolve
 * the findings that they named, and no other.
 */
function fixesReviewed(root, run, u, contract = null) {
  if (!u.range?.from) return null;
  const to = !u.range.to || u.range.to === 'HEAD' ? u['head-at-start'] || 'HEAD' : u.range.to;
  const r = git(codeOfUnit(root, contract, run, u), 'rev-list', `${u.range.from}..${to}`);
  if (r.status !== 0) return null;
  const inRange = r.stdout.split(/\r?\n/).filter(Boolean);
  const fixes = run.units.filter((x) => x.n !== u.n && list(x.findings).length && list(x.commits).map(str).some((c) => c && inRange.some((h) => h.startsWith(c) || c.startsWith(h))));
  return fixes.length ? new Set(fixes.flatMap((x) => list(x.findings).map(str))) : null;
}

/** The findings of a review into the ledger, in this process: each with its class. */
function ledgerFindings(root, slug, u, found, resolvable = null) {
  const dir = workflowDir(root, slug);
  const slice = u.end ? 'end' : u.milestone ?? null;
  const m = updateLedger(dir, (ledger) => {
    const mine = list(ledger?.findings).filter((e) => e.source === 'review' && (e.slice ?? null) === slice);
    const byId = new Map(mine.map((e) => [e.id, e]));
    // A finding with a rule is stored with the name of the rule; the ledger keeps no class, so the class is read from what it keeps.
    // A reviewer that reports a finding by its ledger id (COR-4) reports that entry again, not a new one.
    const rows = found.map(({ rule, key, ...x }) => {
      const entry = byId.get(str(key));
      const row = { ...x, severity: str(x.severity).toUpperCase() === 'MEDIUM' ? 'MED' : str(x.severity).toUpperCase(), ...(entry ? { id: entry.id } : key !== undefined ? { key } : {}) };
      if (rule === true && !entry?.rule) row.rule = (!entry && str(key)) || 'written-rule';
      else if (typeof rule === 'string' && rule) row.rule = rule;
      return row;
    });
    // A review of fix commits checks the dimensions of the findings that the fixes named, also when it finds nothing.
    const dims = [...new Set([...rows.map((x) => str(x.dimension)), ...(resolvable ? mine.filter((e) => resolvable.has(e.id)).map((e) => str(e.dimension)) : [])].filter(Boolean))];
    const r = mergeRun(ledger, rows, { source: 'review', dimensions: dims, slice, run: `orchestrate-${u.n}`, ...(resolvable ? { resolvable } : {}) });
    writeLedger(dir, r.ledger);
    return r;
  });
  const ids = (xs) => list(xs).map((x) => (typeof x === 'string' ? x : x.id)).filter(Boolean);
  const all = list(readLedger(dir)?.findings).filter((x) => x.slice === slice && OPEN_STATUSES.has(x.status));
  const byClass = (c) => all.filter((x) => findingClass({ ...x, rule: Boolean(x.rule) }) === c).map((x) => x.id);
  return { added: ids(m.added), 'seen-again': ids(m.resurfaced), resolved: ids(m.resolved), slice, 'rule-break': byClass('rule-break'), 'outcome-fail': byClass('outcome-fail'), other: byClass('other') };
}

/** The probe of each effect that readiness found: exit 0 says that its guard holds. */
function probeEffects(cwd, effects) {
  return list(effects).map((e) => {
    const command = str(e.probe?.command);
    if (!command) return { effect: str(e.effect), guard: str(e.guard), probe: { command: '', passed: false, why: 'no probe command' } };
    const r = runShell(command, { cwd, timeoutMs: 60_000 });
    return { effect: str(e.effect), guard: str(e.guard), probe: { command, passed: !r.error && r.status === 0, code: r.status, tail: scrubSecrets(`${r.stdout ?? ''}${r.stderr ?? ''}`.slice(-300)).text } };
  });
}

function resultCmd(root, slug, [n, file], f = {}) {
  if (f.check) {
    const c = checkResult(root, slug, n, file);
    return c.ok ? { ok: true, unit: Number(n), check: 'passed', note: 'The file is valid. Nothing was recorded.' } : { ok: false, unit: Number(n), check: 'failed', errors: c.errors, error: `the result file has ${c.errors.length} error(s)`, fix: agentFix(`Correct each error in ${file}, then run the check again: ${c.errors.join('; ')}`) };
  }
  const checked = file ? checkResult(root, slug, n, file) : null;
  if (checked && !checked.ok) throw refuse(`the result of the unit ${n} has ${checked.errors.length} error(s):\n${checked.errors.join('\n')}`, agentFix(`Never edit a result file yourself. Send the errors back to the agent of the unit (SendMessage for a host subagent, send for an hc agent) and ask it to correct its file and run its check: ${line(root, slug, 'result', `${n} "<file>" --check`)}. After 2 tries, record the unit with result and no file.`));
  const after = [];
  const out = update(root, slug, (s) => {
    const u = unitOf(s.run, n);
    // The checkout of the unit: the root of its repo in a contract over several repos.
    const cwd = codeOfUnit(root, s.contract, s.run, u);
    const head = headOf(cwd);
    const role = ROLES[u.role];
    const now = nowIso();
    if (!file) {
      Object.assign(u, { state: 'failed', 'ended-at': now, result: { status: 'failed', why: 'no result file' } });
      if (u.checkout) { removeFrozen(root, s.run, u.checkout, cwd); delete u.checkout; }
      // A builder that failed can leave a change in the working tree: the next builder must not get it unseen.
      const dirty = role.builds ? dirtyOf(cwd, list(u.files)) : [];
      return {
        ok: true, unit: u.n, state: 'failed', next: 'Write a new unit for the same work, for another agent.',
        ...(dirty.length ? { uncommitted: dirty, do: 'The failed agent left changes in these files. Read the diff. Keep it for the next unit and say so in its body, or restore each file with git restore.' } : {}),
      };
    }
    const r = checked.r;
    let commits = list(r.commits).map(str);
    let committed = null;
    const answer = { ok: true, unit: u.n, role: u.role };
    if (role.builds && r.status === 'done' && !commits.length && list(r.files).length) {
      const paths = list(r.files).map(posix);
      // A listed path that another running builder also edits, or that was already changed when this unit started, holds work that is not this unit's.
      const other = s.run.units.find((x) => x.n !== u.n && x.state === 'running' && ROLES[x.role]?.builds && filesMeet(x.files, paths));
      if (other) throw refuse(`the files of the unit ${u.n} meet the files of the running unit ${other.n}: a commit now would take its work`, agentFix(`Wait for the unit ${other.n} to end, then run result again.`, line(root, slug, 'wait', String(other.n))));
      const before = new Set(list(u['dirty-at-start']));
      const stale = paths.filter((p) => before.has(p));
      if (stale.length) throw refuse(`${stale.join(', ')}: changed already when the unit ${u.n} started, so a commit would take work that is not this unit's`, agentFix('Read the diff of each file that the error names. Commit the hunks of this unit by hand with git add -p and git commit -- <path>, then record the unit with its commits in the result file.'));
      const trailer = trailerOf(s.run);
      committed = commitUnit(cwd, paths, `${str(r['commit-message']) || u.title || `unit ${u.n}`}${trailer ? `\n\n${trailer}` : ''}`);
      if (committed) commits = [committed];
    }
    const blocked = r.status === 'blocked';
    Object.assign(u, {
      state: role.builds || role.measures ? (blocked ? 'stopped' : 'done') : 'done', 'ended-at': now, commits,
      result: { status: r.status ?? 'done', did: str(r.did), left: str(r.left), found: list(r.found), commands: list(r.commands), ...(str(r.why) ? { why: str(r.why) } : {}) },
      ...(r.used && typeof r.used === 'object' ? { used: r.used } : {}),
    });
    if (role.builds) {
      const outside = outsidePaths(root, s.run, u, s.contract);
      if (outside.length) { u.outside = outside; answer.outside = outside; answer['outside-do'] = 'The unit changed these paths outside its files. Read each one: keep it with unit amend for the next unit, or restore it.'; }
      if (role.small) { const why = choreTooLarge({ files: u.files, lines: linesOf(cwd, commits) }); if (why) answer.warning = `${why}: give a change of this size to a builder next time`; }
    }
    // A builder that stopped can leave a change in the working tree: the next builder must not get it unseen.
    const left = role.builds && blocked ? dirtyOf(cwd, [...new Set([...list(u.files), ...list(r.files)].map(posix).filter(Boolean))]) : [];
    if (left.length) { answer.uncommitted = left; answer.do = 'The blocked agent left changes in these files. Read the diff. Keep it for the next unit and say so in its body, or restore each file with git restore.'; }
    if (role.builds && blocked) answer.next = `The unit is stopped: its commits stay. When it stopped at a file outside its list, widen it: ${line(root, slug, 'unit amend', `${u.n} --files <paths> --reason "<why>"`)}; else add a new unit for what is left: ${str(r.left) || 'see did'}.`;
    // A found line that starts with "issue:" is an issue outside the unit: it goes on the talk to the lead.
    const issues = [];
    for (const x of list(r.found).map(str).filter((t) => /^issue:/i.test(t))) {
      try { const p = talkPost(workflowDir(root, slug), { by: `${u.role}:${u.n}`, to: ['session'], issue: true, text: x.replace(/^issue:\s*/i, '') }); issues.push(p.joined ?? p.entry.id); } catch { /* a talk that cannot be written leaves the line in found */ }
    }
    if (issues.length) { answer.issues = issues; answer.place = 'Investigate each issue and place it (orchestrate.md, Issues).'; }
    if (committed) { answer.committed = committed; answer.note = 'The builder left its change uncommitted, and the script committed the files that it listed.'; }
    if (role.validator && !role.review) {
      if (!head) throw refuse('the checkout has no commit: a verdict is recorded for a commit', personFix('Make the first commit of the repo, then run the validation again.'));
      // The validator saw the code of its start. On its own frozen copy that commit is the one it judged; in the
      // checkout, a commit that landed while it ran was not validated.
      const at = u.checkout ? u['head-at-start'] : head;
      if (!u.checkout && u['head-at-start'] && u['head-at-start'] !== head) {
        throw refuse(`the code moved while the validator of the unit ${u.n} ran (${String(u['head-at-start']).slice(0, 8)} to ${head.slice(0, 8)}): its verdicts are of older code`, agentFix('Start a new validator unit for the same outcomes on the code as it is now. A validator in the checkout needs no builder to commit while it runs: dispatch it with no --in-place, on its own frozen copy.'));
      }
      let entries = list(r.verdicts).map((v) => ({ outcome: str(v.outcome), verdict: v.verdict, set: v.set ?? u.set ?? 'none', observed: scrubSecrets(str(v.observed)).text, evidence: list(v.evidence).map(posix), ...(v.verdict === 'unjudged' ? { why: str(v.why) } : {}), ...(v['stand-in'] === true ? { 'stand-in': true } : {}) }));
      // A validator that the machine stopped before any verdict: each outcome of the unit is unjudged, never a round.
      if (!entries.length && blocked) entries = list(u.serves).map((id) => ({ outcome: id, verdict: 'unjudged', set: u.set ?? 'none', observed: '', evidence: [], why: `environment: ${str(r.why) || str(r.did)}`.slice(0, 400) }));
      answer.outcomes = recordVerdicts(s, entries, { head: at, unit: u.n, now });
      if (u.checkout) { removeFrozen(root, s.run, u.checkout, cwd); answer['checkout-removed'] = u.checkout; delete u.checkout; }
    }
    if (role.review) {
      const found = list(r.findings);
      const resolvable = fixesReviewed(root, s.run, u, s.contract);
      if (found.length || resolvable) answer.findings = ledgerFindings(root, slug, u, found, resolvable);
      // The standing rules are judged once, at the end proof: its review fails them with each rule break at MED or higher that is open.
      const stand = s.contract.outcomes.find((o) => o.id === 'OUT-STAND-RULES' && endJudged(o));
      if (u.end && stand && head) {
        const breaks = answer.findings?.['rule-break'] ?? [];
        answer.outcomes = recordVerdicts(s, [{ outcome: stand.id, verdict: breaks.length ? 'fail' : 'pass', ...(breaks.length ? { confirmed: true } : {}), set: 'none', observed: breaks.length ? `${breaks.length} rule break(s) at MED or higher: ${breaks.join(', ')}` : 'no rule break at MED or higher is open', evidence: [] }], { head: u['head-at-start'] ?? head, unit: u.n, now });
        if (breaks.length) answer.next = `Add one fix unit for the rule breaks (findings: ${breaks.join(', ')}), then one more end review of the fix commits only (range from ${String(head).slice(0, 9)}).`;
      } else if (answer.findings) {
        const fix = [...answer.findings['rule-break'], ...answer.findings['outcome-fail']];
        answer.next = fix.length ? `Fix only these, in fix units with their ids in findings: ${fix.join(', ')}. The other ${answer.findings.other.length} stay open as known issues.` : `No finding is above the bar of a fix: the ${answer.findings.other.length} open findings are known issues.`;
      }
    }
    if (role.measures && list(r.measures).length) {
      const entries = [];
      for (const m of list(r.measures)) {
        const o = s.contract.outcomes.find((x) => x.id === str(m.outcome));
        const field = str(m.field) || str(o?.proof?.field);
        const check = o?.proof?.bar ? barCheck(`${field}: ${m.value}`, field, o.proof.bar) : { pass: null, why: 'the outcome has no bar' };
        entries.push({ outcome: o.id, verdict: check.pass == null ? 'unjudged' : check.pass ? 'pass' : 'fail', set: 'none', observed: `${field} = ${m.value} (bar ${o?.proof?.bar ?? 'none'})`, evidence: list(m.evidence).map(posix), ...(check.pass == null ? { why: `plan: ${check.why}` } : {}) });
      }
      answer.outcomes = recordVerdicts(s, entries, { head: u['head-at-start'] ?? head, unit: u.n, now });
    }
    if (u.role === 'readiness') {
      if (r.resources && typeof r.resources === 'object') s.run.resources = r.resources;
      if (Array.isArray(r.effects)) { s.run.effects = probeEffects(cwd, r.effects); answer.effects = s.run.effects.map((e) => ({ effect: e.effect, guard: e.probe.passed ? 'holds' : 'NOT proved' })); }
      if (Array.isArray(r.setup)) s.run.setup = r.setup.map(str).filter(Boolean);
      if (r.capabilities && typeof r.capabilities === 'object') s.run.capabilities = r.capabilities;
      if (r.devices && typeof r.devices === 'object') s.run.devices = r.devices;
      const notProved = list(s.run.effects).filter((e) => !e.probe?.passed);
      if (notProved.length) answer['effects-do'] = `No builder or validator starts until each effect is guarded: ${notProved.map((e) => e.effect).join(', ')}. Build the guard (a harness unit), or ask the person and record waive.`;
    }
    // The records follow the units: what a milestone built, and its verify record when it passed.
    if (role.builds && u.milestone && !s.run.units.some((x) => x.milestone === u.milestone && ROLES[x.role]?.builds && ['planned', 'running'].includes(x.state))) after.push(['implement', u.milestone]);
    for (const m of s.run.milestones) {
      if (m.outcomes.length && m.outcomes.every((id) => s.contract.outcomes.find((o) => o.id === id)?.state === 'passed') && !m.verified) { m.verified = now; after.push(['verify', m.key]); }
    }
    const unrec = unrecordedCommits(root, s.run, s.contract);
    if (unrec.length) answer.unrecorded = { commits: unrec.map(shortCommit), rule: 'A commit on the run branch that no unit recorded: the lead writes no tracked file. Tell the person.' };
    answer.state = u.state;
    return answer;
  });
  for (const [kind, key] of after) out[kind === 'implement' ? 'implement-record' : 'verify-record'] = milestoneRecord(root, slug, kind, key);
  const u = unitOf(loadRun(root, slug), n);
  // The task file stays until the unit's agent ends: a fix with --continue, or a retry, reads it again.
  journal(root, slug, { event: 'agent-end', agent: `${u.role}:${u.n}`, status: u.state === 'done' ? 'complete' : 'failed', errors: 0 });
  return out;
}

/** The implement record of a milestone from its builders' results, or its verify record from its verdicts. */
function milestoneRecord(root, slug, kind, key) {
  const c = loadContract(root, slug);
  const run = loadRun(root, slug);
  const m = run.milestones.find((x) => x.key === key);
  if (kind === 'implement') {
    const us = run.units.filter((u) => u.milestone === key && ROLES[u.role]?.builds);
    const commits = us.flatMap((u) => list(u.commits));
    return writeRunRecord(root, slug, `05-implement-${key}.md`, { type: 'implement', 'slice-slug': key, status: 'complete', 'stage-number': 5, 'commit-sha': commits.at(-1) ?? '', 'metric-deviations-from-plan': us.filter((u) => u.state !== 'done').length },
      `# What ${key} built\n\n${us.map((u) => `## Unit ${u.n}: ${u.title || u.role} (${u.state})\n\n${u.result?.did ?? ''}${u.result?.left ? `\n\nLeft: ${u.result.left}` : ''}\n\nCommits: ${list(u.commits).map((x) => `\`${String(x).slice(0, 9)}\``).join(' ') || 'none'}`).join('\n\n')}\n`);
  }
  const outs = (m?.outcomes ?? []).map((id) => c.outcomes.find((o) => o.id === id)).filter(Boolean);
  return writeRunRecord(root, slug, `06-verify-${key}.md`, { type: 'verify', 'slice-slug': key, status: 'complete', 'stage-number': 6, result: 'pass', 'metric-acceptance-met': outs.length, 'metric-acceptance-total': outs.length, 'evidence-dir': posix(join(odir(root, slug), 'evidence')) },
    `# Verify of ${key}\n\n${outs.map((o) => { const v = run.verdicts.filter((x) => x.outcome === o.id && x.verdict === 'pass' && !x.void).at(-1); return `- ${o.id}: passed at \`${String(o['passed-at'] ?? '').slice(0, 9)}\`${v ? ` — ${v.observed}` : ''}`; }).join('\n')}\n`);
}

/** The run of one measure command: its pass by the judge of the outcome, or unjudged when no test ran. */
function measureOnce(cwd, o, baseline) {
  const command = str(o.proof?.command);
  const t0 = Date.now();
  const r = runShell(command, { cwd, timeoutMs: MEASURE_TIMEOUT_MS });
  const text = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  const ms = Date.now() - t0;
  const p = o.proof ?? {};
  const tail = scrubSecrets(text.slice(-1500)).text;
  if (ranNoTest(text) && !p.expect && !p.field) return { verdict: 'unjudged', why: 'no test ran: the command matched no test', code: r.status, tail, ms };
  if (str(p.field) && str(p.bar)) {
    const b = barCheck(text, p.field, p.bar);
    if (b.pass == null) return { verdict: 'unjudged', why: `plan: ${b.why}`, code: r.status, tail, ms };
    return { verdict: b.pass ? 'pass' : 'fail', value: b.value, code: r.status, tail, ms };
  }
  let pass = !r.error && r.status === 0 && (!str(p.expect) || text.includes(str(p.expect)));
  // A check that fails only on what failed already at the base commit passes: the run does not fix old failures.
  let beyond = null;
  if (!pass && baseline?.failing?.length && !r.error) {
    const items = failingItems(text);
    beyond = items.filter((x) => !baseline.failing.includes(x));
    if (items.length && !beyond.length) pass = true;
  }
  return { verdict: pass ? 'pass' : 'fail', code: r.status, tail, ms, ...(pass ? {} : { items: failingItems(text) }), ...(beyond ? { 'beyond-baseline': beyond } : {}) };
}

/** True while a builder of the run writes. */
const buildersRunning = (run) => run.units.filter((u) => u.state === 'running' && ROLES[u.role]?.builds);

function measureCmd(root, slug, [id], f = {}) {
  const c = needContract(root, slug, { approved: true });
  let run = loadRun(root, slug);
  const head = headsOf(root, c, run);
  const targets = c.outcomes.filter((o) => o.kind === 'measure' && !['dropped', 'held', 'unproven'].includes(o.state) && (!id || o.id === id));
  if (targets.some((o) => !headOfOutcome(head, o))) throw refuse('the checkout has no commit: a verdict is recorded for a commit', personFix('Make the first commit of the repo, then run the measure again.'));
  if (id && !targets.length) throw refuse(`${id} is not a measure outcome that can run now`, agentFix('Name a measure outcome that is open or passed: state lists them.', line(root, slug, 'state')));
  // The whole check runs when no builder writes: a builder's half-made file breaks it, and it slows each builder.
  if (buildersRunning(run).length) {
    if (!f['wait-idle']) throw refuse(`builder units ${buildersRunning(run).map((u) => u.n).join(', ')} run: the measure runs when no builder writes`, agentFix('Run the measure again with --wait-idle: it starts as a job, which waits for the builders to end and then runs.', line(root, slug, 'measure', `${id ?? ''} --wait-idle`.trim())));
    if (!f.here) return measureJob(root, slug, id, f);
    const until = Date.now() + 4 * 3600_000;
    while (buildersRunning(run).length && Date.now() < until) { sh(process.execPath, ['-e', 'setTimeout(() => {}, 15000)']); run = loadRun(root, slug); }
    if (buildersRunning(run).length) throw refuse('the builders did not end in 4 hours', agentFix('Read the state of the builders, then run the measure again.', line(root, slug, 'state', '--brief')));
  }
  // A measure that ran longer than 8 minutes before runs as a job, so no shell call waits on it.
  const slow = targets.some((o) => (run.durations?.[str(o.proof?.command)] ?? 0) > 8 * 60_000);
  if (slow && !f.here) return measureJob(root, slug, id, f);
  update(root, slug, (s) => { s.run.measuring = { pid: process.pid, at: nowIso(), ...(id ? { id } : {}) }; });
  const runs = [];
  const entries = [];
  const durations = {};
  try {
    for (const o of targets) {
      const command = str(o.proof?.command);
      if (!command) { runs.push({ id: o.id, skipped: 'the outcome names no command' }); continue; }
      const base = run.baseline?.[o.id] ?? null;
      // A failure is confirmed: a second run, and a third when the first two do not agree.
      const cwd = codeOfOutcome(root, c, run, o);
      const tries = [measureOnce(cwd, o, base)];
      if (tries[0].verdict === 'fail') tries.push(measureOnce(cwd, o, base));
      if (tries.length === 2 && tries[0].verdict !== tries[1].verdict) tries.push(measureOnce(cwd, o, base));
      durations[command] = Math.max(...tries.map((t) => t.ms));
      for (const t of tries) entries.push({ outcome: o.id, verdict: t.verdict, set: 'none', observed: `\`${command}\` exited ${t.code}${t.value != null ? `, ${o.proof.field} = ${t.value} (bar ${o.proof.bar})` : ''}${t.verdict === 'fail' ? `: ${t.tail.slice(-400)}` : ''}`, evidence: [], ...(t.why ? { why: t.why } : {}) });
      runs.push({ id: o.id, command, runs: tries.map((t) => ({ verdict: t.verdict, pass: t.verdict === 'pass', code: t.code, ...(t.why ? { why: t.why } : {}), ...(t['beyond-baseline'] ? { 'beyond-baseline': t['beyond-baseline'].slice(0, 20) } : {}) })), tail: tries.at(-1).tail.slice(-600) });
    }
  } finally {
    update(root, slug, (s) => { delete s.run.measuring; s.run.durations = { ...(s.run.durations ?? {}), ...durations }; });
  }
  const outcomes = update(root, slug, (s) => recordVerdicts(s, entries, { head, now: nowIso() }));
  return { ok: true, commit: head, measured: runs, outcomes };
}

/** The measure as a job of the run: it waits for the builders and runs; talk wait ends the wait. */
function measureJob(root, slug, id, f) {
  const argv = [process.execPath, WRAPPER, 'measure', root, slug, ...(id ? [id] : []), '--here', ...(f['wait-idle'] ? ['--wait-idle'] : [])];
  const job = startJob(root, slug, { argv, by: 'session', name: `measure-${id ? id.toLowerCase() : 'all'}`, key: `orchestrate-measure-${id ?? 'all'}` });
  return { ok: true, job: job.id, ...(job.existing ? { existing: true } : {}), log: posix(job.log), then: `node "${WF_WRAPPER}" talk wait "${root}" ${slug} --as session --job ${job.id}`, note: 'The measure runs as a job of the run. Wait for it with talk wait, and run the wait again at "still waiting".' };
}

/**
 * The failures that the base commit has already: each measure command runs once on the commit of
 * now, before any builder, and its failing items are kept. A check that fails only on them passes.
 */
function baselineCmd(root, slug) {
  const c = needContract(root, slug, { approved: true });
  const run = loadRun(root, slug);
  if (run.units.some((u) => ROLES[u.role]?.builds && u['started-at'])) throw refuse('a builder has started: the baseline is of the base commit, before any build', agentFix('The baseline is taken once, at the start of the run. Without it, a check passes only with no failure.'));
  const head = headsOf(root, c, run);
  const baseline = {};
  const already = [];
  for (const o of c.outcomes.filter((x) => x.kind === 'measure' && str(x.proof?.command))) {
    const t = measureOnce(codeOfOutcome(root, c, run, o), o, null);
    baseline[o.id] = { commit: headOfOutcome(head, o), verdict: t.verdict, failing: list(t.items), code: t.code };
    if (t.verdict === 'pass' && !isStanding(o) && !/\bkeeps?\b/i.test(str(o.says))) already.push(o.id);
  }
  update(root, slug, (s) => { s.run.baseline = baseline; });
  const failing = Object.values(baseline).reduce((m, b) => m + b.failing.length, 0);
  return {
    ok: true, commit: head, baseline: Object.fromEntries(Object.entries(baseline).map(([k, v]) => [k, { verdict: v.verdict, failing: v.failing.length }])),
    say: `${failing} check item(s) already fail on the base commit; the run does not fix them unless an outcome says so.`,
    ...(already.length ? { 'already-passes': already, do: `${already.join(', ')}: passes on the base commit already, so it proves nothing about the run. Rewrite it (a contract change) so that it fails now, or say that it keeps a behaviour.` } : {}),
  };
}

function scenarioWrongCmd(root, slug, [id], f) {
  const head = headOfRun(root, slug);
  const out = update(root, slug, (s) => {
    needApproved(s, root, slug);
    const commit = str(f.commit) || headOfOutcome(head, s.contract.outcomes.find((o) => o.id === id));
    s.run.verdicts = voidRound(s.run.verdicts, id, commit, { reason: f.reason, now: nowIso() });
    s.contract.outcomes = s.contract.outcomes.map((o) => (o.id === id && o.state === 'held' && o.held?.auto ? { ...o, state: 'open', held: undefined } : o));
    return { ok: true, id, voided: commit, next: 'The scenario agent rewrites the scenario. The round does not count. Never put the text of the scenario into a builder task.' };
  });
  addDecision(workflowDir(root, slug), { kind: 'delegate', key: `scenario-wrong:${id}`, by: 'delegate', question: `Is the failed scenario of ${id} wrong?`, answer: `Yes: ${str(f.reason)}`, stage: 'orchestrate' });
  return out;
}

// ---------------------------------------------------------------- the list of a source

function readPackets(root, src) {
  const wd = join(workflowDir(root, src), 'work');
  const idxFile = join(wd, 'index.md');
  const index = existsSync(idxFile) ? (safeParseFrontmatter(readFileSync(idxFile, 'utf8')).data ?? {}) : null;
  if (index?.type !== 'list') throw refuse(`${src} has no list of work packets`, agentFix('Name a brainstorm or an ideate workflow whose work/index.md is a list. A brainstorm done writes it.'));
  const { packets } = readWorkFiles(wd);
  const all = [...packets.values()].map((p) => ({ ...p.data, file: p.file, path: join(wd, p.file) })).sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9));
  return { index, packets: all, dir: workflowDir(root, src) };
}

function sectionList(text, heading) {
  const m = new RegExp(`^## ${heading}\\s*$`, 'm').exec(text);
  if (!m) return [];
  return text.slice(m.index + m[0].length).split(/\n## /)[0].split(/\r?\n/).map((l) => l.trim()).filter((l) => l.startsWith('- ') && l !== '- None.').map((l) => l.slice(2));
}

function driverLive(root, slug) {
  const file = join(workflowDir(root, slug), '.driver-journal.jsonl');
  try {
    const last = parseJsonLines(readFileSync(file, 'utf8')).lines.at(-1);
    if (!last || last.event === 'run-end' || String(last.run ?? '').startsWith('orchestrate-')) return false;
    // The host process of the run decides when the record names one: a run that sits in a long suite
    // writes no journal line and is still live. Silence decides only with no such record.
    let alive = null;
    try { const p = progressOf(workflowDir(root, slug), slug); alive = p && p.status === 'running' ? p.hostAlive ?? null : null; } catch { /* no record */ }
    if (alive !== null) return alive;
    return Date.now() - statSync(file).mtimeMs < STALE_FLOOR_MS;
  } catch { return false; }
}

const ownerPath = (root, src) => join(workflowDir(root, src), OWNER_FILE);
/** The run that owns a list, or null. scripts/campaign.mjs reads it: the walk refuses a list that has an owner. */
export function ownerOf(root, src) {
  try { return JSON.parse(readFileSync(ownerPath(root, src), 'utf8')); } catch { return null; }
}

function takeOverCmd(root, slug, [src]) {
  if (!src) return null;
  const { index, packets } = readPackets(root, src);
  const owner = ownerOf(root, src);
  if (owner && owner.owner !== slug) throw refuse(`the list ${src} is owned by the run ${owner.owner}`, personFix(`Decide which run owns the list ${src}. The run ${owner.owner} gives it back with a hand-back.`));
  const live = packets.find((p) => driverLive(root, p['packet-slug']));
  if (live) throw refuse(`a driver of the walk is live on ${live['packet-slug']}`, personFix(`Stop the run of ${live['packet-slug']} first, or wait for it to end. Then take the list over.`));
  const proposed = [];
  for (const p of packets) {
    if (p.state === 'dropped') continue;
    const acs = sectionList(readFileSync(p.path, 'utf8'), 'Acceptance criteria');
    const area = str(p.key).toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');
    acs.forEach((text, i) => {
      // A criterion of a packet file reads `**AC-1** — text`: the label goes into the source.
      const m = /^\*\*([A-Za-z]+-\d+)\*\*\s*[—-]\s*(.*)$/.exec(text);
      proposed.push({
        id: `OUT-${area}-${String(i + 1).padStart(3, '0')}`, says: m ? m[2] : text, kind: null, proof: null, needs: [], packet: p.key, area: p.title ?? p.key,
        source: `${src}/work/${p.file}#${m ? m[1] : `acceptance-criteria-${i + 1}`}`, ...(p.state === 'done' ? { state: 'passed' } : {}),
      });
    });
  }
  writeFileAtomic(ownerPath(root, src), `${JSON.stringify({ owner: slug, at: nowIso() }, null, 2)}\n`);
  return {
    ok: true, source: { kind: 'list', slug: src, 'list-revision': index['list-revision'] ?? null },
    packets: packets.map((p) => ({ key: p.key, slug: p['packet-slug'], state: p.state, form: p.form, skipped: Boolean(p.skipped) })),
    outcomes: proposed,
    next: 'Give each outcome its kind and its proof, interview the person on what the list left open, and write the contract file with this source. An outcome of a done work packet keeps state passed; the end proof runs it again.',
    owner: `The walk now refuses the list ${src} and names this run. A hand-back gives the list back.`,
  };
}

function handBackCmd(root, slug, [action]) {
  const c = needContract(root, slug, { approved: true });
  const src = c.source?.kind === 'list' ? c.source.slug : null;
  if (!src) throw refuse('this contract does not come from a list', agentFix('A hand-back gives a list back to the campaign walk. A contract from an instruction or an intake has no walk.'));
  if (action === 'start') {
    return update(root, slug, (s) => {
      s.contract['hand-back'] = { at: nowIso() };
      const view = packetsView(s.contract, s.run.units);
      return { ok: true, 'hand-back': 'started', packets: view, do: 'Start nothing new. Finish the build, the validation and the fix work of each started work packet until each of its outcomes is passed. Show the person each work packet that blocks, with its question. Then run the end proof over the passed work packets, and finish.', then: line(root, slug, 'hand-back', 'finish') };
    });
  }
  if (action === 'finish') {
    const run = loadRun(root, slug);
    if (!c['hand-back']) throw refuse('no hand-back is in progress', agentFix('Start the hand-back first.', line(root, slug, 'hand-back', 'start')));
    const view = packetsView(c, run.units);
    const started = view.filter((p) => p.state === 'started');
    if (started.length) throw refuse(`${started.map((p) => p.packet).join(', ')}: started and not passed, so the boundary is not clean`, agentFix('Finish each work packet that the error names, or ask the person to answer its held question or to have its commits reverted. state shows what blocks.', line(root, slug, 'state')));
    const head = headOfRun(root, slug);
    const rv = runView({ ...c, outcomes: c.outcomes.filter((o) => view.some((p) => p.state === 'passed' && p.packet === o.packet)) }, run.verdicts, { head });
    if (rv['passed-at-an-older-commit'].length || rv['no-reserve-pass'].length) throw refuse(`the boundary is not proved: ${[...rv['passed-at-an-older-commit'], ...rv['no-reserve-pass']].join(', ')} has no pass of the end proof at the current commit`, agentFix('Run the end proof over the outcomes of the passed work packets, with the reserve set, then finish again.'));
    const passed = view.filter((p) => p.state === 'passed').map((p) => p.packet);
    writeFileAtomic(ownerPath(root, src), `${JSON.stringify({ ...ownerOf(root, src), owner: slug, 'handing-back': true, accept: passed, evidence: posix(evidencePath(root, slug)), at: nowIso() }, null, 2)}\n`);
    return { ok: true, 'hand-back': 'ready', passed, untouched: view.filter((p) => p.state === 'untouched').map((p) => p.packet), do: 'Run the accept command of the walk. It sets each passed work packet to done with the validation records as its proof, and takes the owner mark off.', command: `node "${join(PLUGIN_ROOT, 'skills', 'wf', 'scripts', 'campaign.mjs')}" accept "${root}" ${src}`, then: `/wf campaign ${src}` };
  }
  return null;
}

// ---------------------------------------------------------------- state, roster, evidence

function sourceChange(root, c) {
  if (c?.source?.kind !== 'list' || !c.source.slug) return null;
  try {
    const { index } = readPackets(root, c.source.slug);
    const now = index['list-revision'] ?? null;
    if (now == null || now === c.source['list-revision']) return null;
    return { from: c.source['list-revision'] ?? null, to: now, changes: posix(join(workflowDir(root, c.source.slug), 'work', 'changes.md')), do: 'The list changed. Read the new entries of the changes file, write each one as a proposed contract change with this list-revision, and ask the person once. The run does not stop: go on with the outcomes that the change does not touch.' };
  } catch { return null; }
}

/** The call that comes next, from the state: one line for the lead. */
function nextOf(root, slug, c, run, view) {
  if (c.status !== 'approved') return { do: 'Show the contract to the person and record the approval.', call: line(root, slug, 'contract approve', '--words "<the person\'s words>"') };
  if (!run.agents) return { do: 'Ask the person which agents the run may use.', call: line(root, slug, 'roster') };
  if (run.paused) return { do: `The run is paused: ${run.paused.reason}`, call: line(root, slug, 'resume') };
  if (openProposal(c)) return { do: 'Ask the person about the open contract proposal.', call: line(root, slug, 'change approve', '--words "<the person\'s words>"') };
  const running = run.units.filter((u) => u.state === 'running');
  const stopped = run.units.filter((u) => u.state === 'stopped');
  if (view.finished) return { do: 'Every outcome is proved: write the evidence page and hand back.', call: line(root, slug, 'evidence') };
  if (stopped.length && !running.length) return { do: `The unit ${stopped[0].n} stopped: ${stopped[0].result?.left || stopped[0].result?.why || 'see its result'}. Widen it, or add a new unit.`, call: line(root, slug, 'unit amend', `${stopped[0].n} --files <paths> --reason "<why>"`) };
  if (running.length) return { do: `Units ${running.map((u) => u.n).join(', ')} run. Do other work that does not depend on them; wait on the end of each.`, call: line(root, slug, 'wait', String(running[0].n)) };
  const planned = run.units.filter((u) => u.state === 'planned');
  if (planned.length) return { do: `The unit ${planned[0].n} is planned: dispatch it.`, call: line(root, slug, 'dispatch', `${planned[0].n} --agent <id> --host <host>`) };
  const m = run.milestones.find((x) => x.outcomes.some((id) => c.outcomes.find((o) => o.id === id)?.state === 'open'));
  if (m) return { do: `The milestone ${m.key} has open outcomes: add its units, or its validator when its builders are done.`, call: line(root, slug, 'unit', '<file> --dispatch --agent <id> --host <host>') };
  if (view.held.length) return { do: 'Only held questions are left: ask the person, at most four at once.', call: line(root, slug, 'answer', `${view.held[0].id} --words "<the person's words>"`) };
  return { do: 'Run the end proof: the reserve set, the measures, and the end review.', call: line(root, slug, 'measure') };
}

/** When the run became idle: no unit runs, nothing is planned, and the run is not finished or paused. */
function idleSince(c, run, view) {
  if (c.status !== 'approved' || view.finished || run.paused) return null;
  if (run.units.some((u) => ['running', 'planned'].includes(u.state))) return null;
  // A held question that blocks everything is a wait for the person, not an idle run.
  if (view.held.length && !view.open.length) return null;
  return run.units.map((u) => str(u['ended-at'])).filter(Boolean).sort().at(-1) ?? c['approved-at'] ?? null;
}

/**
 * The pressure of the machine: memory in use, the Gradle and Kotlin daemons, the emulators, and
 * the terminals of this run. On Windows the commit charge is read, since a full commit charge
 * crashes the processes of the machine.
 */
/** The commit limit of Windows and what of it is free, in KB. */
const COMMIT_PS = '$o = Get-CimInstance Win32_OperatingSystem; "$($o.TotalVirtualMemorySize) $($o.FreeVirtualMemory)"';

function pressureOf(slug) {
  if (process.env.SDLC_ORCH_NO_PRESSURE === '1') return { skipped: true };
  const out = { 'memory-used': `${Math.round((1 - freemem() / totalmem()) * 100)}%` };
  if (process.platform === 'win32') {
    // tasklist is fast where a query of the command lines is not: Gradle and Kotlin daemons are java processes.
    const names = sh('tasklist', ['/FO', 'CSV', '/NH'], { timeout: 10_000 }).stdout.split(/\r?\n/).map((l) => l.split('","')[0].replace(/^"/, '').toLowerCase());
    Object.assign(out, { java: names.filter((x) => x === 'java.exe').length, emulators: names.filter((x) => x.startsWith('qemu-system')).length });
    const os = sh('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', COMMIT_PS], { timeout: 15_000 });
    const [total, free] = os.stdout.trim().split(/\s+/).map(Number);
    if (total > 0) out.committed = `${Math.round((1 - free / total) * 100)}%`;
  } else {
    const ps = sh('ps', ['-eo', 'args'], { timeout: 10_000 }).stdout;
    Object.assign(out, { gradle: (ps.match(/GradleDaemon/g) ?? []).length, kotlin: (ps.match(/KotlinCompileDaemon/g) ?? []).length, emulators: (ps.match(/qemu-system/g) ?? []).length });
  }
  try { out.terminals = terminalsOf(slug).length; } catch { /* no hc */ }
  const high = Number.parseInt(out.committed ?? out['memory-used'], 10) >= 90;
  return { ...out, ...(high ? { warning: 'Memory is at 90% or more: dispatch no heavy unit. Run reap, or hold the unit.' } : {}) };
}

function stateCmd(root, slug, _pos, f) {
  const c = loadContract(root, slug);
  if (!c) return { ok: true, contract: null, next: 'Interview the person, then write the contract.', command: line(root, slug, 'contract put', '<file>') };
  const run = loadRun(root, slug);
  const head = headsOf(root, c, run);
  const view = runView(c, run.verdicts, { head });
  const proposal = openProposal(c);
  const next = nextOf(root, slug, c, run, view);
  const idle = idleSince(c, run, view);
  const unrec = unrecordedCommits(root, run, c);
  const vendors = vendorView(run.units);
  const left = c.budgets ? budgetsLeft({ contract: c, run }) : null;
  const liveOf = (u) => (u.state === 'running' && u.agent?.launch === 'host-subagent' ? hostLiveness(root, slug, u).status : null);
  if (f.brief) {
    const age = (t) => (t ? `${Math.round((Date.now() - Date.parse(t)) / 60_000)}m` : '');
    const msLine = (m) => {
      const os = m.outcomes.map((id) => c.outcomes.find((o) => o.id === id)).filter(Boolean);
      const n = (st) => os.filter((o) => o.state === st).length;
      return `${m.key}: ${n('passed')}/${os.length} passed${n('open') ? `, ${n('open')} open` : ''}${n('held') ? `, ${n('held')} held` : ''}${n('unproven') ? `, ${n('unproven')} unproven` : ''}`;
    };
    const standing = c.outcomes.filter(isStanding).map((o) => `${o.id.replace('OUT-STAND-', '')}:${o.state}`).join(' ');
    const last = (() => { try { return parseJsonLines(readFileSync(join(workflowDir(root, slug), '.driver-journal.jsonl'), 'utf8')).lines.at(-1) ?? null; } catch { return null; } })();
    return {
      ok: true, slug, path: c.path, commit: head ? headText(head) : null, finished: view.finished,
      counts: view.counts, milestones: run.milestones.map(msLine), standing,
      running: run.units.filter((u) => u.state === 'running').map((u) => `${u.n} ${u.role} ${u.agent?.id ?? ''} ${age(u['started-at'])}${liveOf(u) ? ` ${liveOf(u)}` : ''}`.trim()),
      ...(run.units.some((u) => u.state === 'stopped') ? { stopped: run.units.filter((u) => u.state === 'stopped').map((u) => `${u.n}: ${String(u.result?.left || u.result?.why || '').slice(0, 100)}`) } : {}),
      held: view.held.map((h) => `${h.id}: ${h.question.slice(0, 140)}`),
      ...(left ? { budgets: left } : {}), ...(idle ? { 'idle-since': idle } : {}), ...(run.paused ? { paused: run.paused.reason } : {}),
      ...(unrec.length ? { unrecorded: unrec.map(shortCommit) } : {}),
      validators: vendors.validators, builders: vendors.builders, ...(vendors.note ? { 'one-vendor': vendors.note } : {}),
      ...(last ? { last: `${last.event ?? ''} ${last.agent ?? ''} ${last.at ?? ''}`.trim() } : {}),
      pressure: pressureOf(slug), next,
    };
  }
  const role = str(f.role);
  const out = {
    ok: true, slug, status: c.status, path: c.path, revision: c.revision, commit: head, ...view,
    outcomes: c.outcomes.map((o) => {
      const v = verdictView(o, run.verdicts);
      return {
        id: o.id, kind: o.kind, state: o.state, says: o.says, ...(o.packet ? { packet: o.packet } : {}), ...(v.rounds ? { rounds: v.rounds } : {}), ...(v.unjudged ? { unjudged: v.unjudged } : {}),
        ...(v.last && !v.last.decision ? { need: v.last.need } : {}), ...(v.flaky ? { flaky: true } : {}), ...(SCENARIO_KINDS.includes(o.kind) && !isStanding(o) ? { reserve: v.reserveRan } : {}),
        ...(endJudged(o) ? { judge: 'end' } : {}), ...(o.state === 'passed' && standInOnly(o, run.verdicts) ? { 'stand-in-only': true } : {}), ...(list(o.prerequisites).length ? { needs: o.prerequisites } : {}),
      };
    }),
    milestones: run.milestones.map((m) => ({ key: m.key, outcomes: m.outcomes.length, passed: m.outcomes.filter((id) => c.outcomes.find((o) => o.id === id)?.state === 'passed').length })),
    units: run.units.map((u) => ({ n: u.n, role: u.role, state: u.state, milestone: u.milestone, serves: u.serves, ...(u['fix-of'] ? { 'fix-of': u['fix-of'] } : {}), ...(u.agent ? { agent: u.agent.id, terminal: u.agent.terminal ?? null } : {}), ...(liveOf(u) ? { live: liveOf(u) } : {}), ...(u.state === 'stopped' ? { left: u.result?.left || u.result?.why || '' } : {}) })),
    ...(proposal ? { proposal: { n: proposal.n, why: proposal.why, changes: proposal.changes } } : {}),
    ...(c.source?.kind === 'list' ? { packets: packetsView(c, run.units) } : {}),
    ...(c['hand-back'] ? { 'hand-back': c['hand-back'] } : {}),
    ...(left ? { budgets: left } : {}), ...(idle ? { 'idle-since': idle } : {}), ...(unrec.length ? { unrecorded: unrec } : {}),
    agents: run.agents?.allowed ?? null,
    // The path of the holdout, only for a role that reads it.
    ...(ROLES[role]?.holdout && c.path === 'full' ? { holdout: { path: posix(holdoutDir(root, slug)) } } : {}),
    next,
  };
  const changed = sourceChange(root, c);
  if (changed) out['source-changed'] = changed;
  if (f.live) out.terminals = terminalsOf(slug);
  return out;
}

/** One outcome: what it says, its proof, its state and rounds, its last verdicts, and the units that served it. */
function outcomeCmd(root, slug, [id]) {
  const c = needContract(root, slug);
  const o = c.outcomes.find((x) => x.id === str(id));
  if (!o) throw refuse(`${id || '(none)'} is not an outcome of the contract`, agentFix('Name an outcome by its id: state --brief lists the milestones, and state lists the outcomes.'));
  const run = loadRun(root, slug);
  const v = verdictView(o, run.verdicts);
  return {
    ok: true, id: o.id, says: o.says, kind: o.kind, proof: o.proof, state: o.state, milestone: milestoneOf(run.milestones, o.id)?.key ?? null,
    rounds: v.rounds, ...(v.unjudged ? { unjudged: v.unjudged } : {}), ...(v.flaky ? { flaky: true } : {}), ...(o.held ? { held: o.held } : {}),
    'units-since-pass': outcomeUnits(o, run.units, run.verdicts),
    verdicts: run.verdicts.filter((x) => x.outcome === o.id && !x.void).slice(-5).map((x) => ({ verdict: x.verdict, set: x.set, commit: String(x.commit ?? '').slice(0, 9), unit: x.unit, observed: String(x.observed ?? '').slice(0, 300), ...(x.why ? { why: x.why } : {}) })),
    units: run.units.filter((u) => list(u.serves).includes(o.id)).map((u) => `${u.n} ${u.role} ${u.state}`),
  };
}

/** Stop dispatch for a pause of the person's machine: the live agents are listed, for the lead to stop. */
function pauseCmd(root, slug, _pos, f) {
  if (!str(f.reason)) throw refuse('pause needs --reason', agentFix('Run pause again with why, in --reason.'));
  return update(root, slug, (s) => {
    s.run.paused = { reason: str(f.reason), at: nowIso() };
    const live = s.run.units.filter((u) => u.state === 'running').map((u) => ({ n: u.n, role: u.role, launch: u.agent?.launch ?? null, terminal: u.agent?.terminal ?? null, ref: u.agent?.ref ?? null }));
    return { ok: true, paused: true, live, do: 'No unit starts until resume. Stop each live agent that the pause needs stopped: an hc agent with end --abandon, a host subagent with the stop tool of the host. A unit that is stopped this way is closed with recover after the resume.' };
  });
}

/** Go on after a pause: each running unit is checked, and the next call is printed. */
function resumeCmd(root, slug) {
  const out = update(root, slug, (s) => {
    if (!s.run.paused) throw refuse('the run is not paused', agentFix('Nothing to resume.', line(root, slug, 'state', '--brief')));
    const was = s.run.paused;
    delete s.run.paused;
    return { was };
  });
  const run = loadRun(root, slug);
  const units = run.units.filter((u) => u.state === 'running').map((u) => {
    if (u.agent?.launch === 'host-subagent' || !u.agent?.terminal) return { n: u.n, status: hostLiveness(root, slug, u).status };
    const t = (() => { try { return terminalOf(u.agent.terminal); } catch { return null; } })();
    return { n: u.n, status: t ? t.status ?? t.state ?? 'live' : existsSync(resultPath(root, slug, u.n)) ? 'ended' : 'lost' };
  });
  return { ok: true, resumed: true, paused: out.was, units, do: 'Record each ended unit with result, close each lost one with recover, and wait on each live one.', next: stateCmd(root, slug, [], {}).next };
}

/** End the idle Gradle daemons of the checkout and the terminals of ended units of this run. Nothing else. */
function reapCmd(root, slug) {
  const run = loadRun(root, slug);
  const cwd = codeRoot(root, run);
  const ended = [];
  const ownTerminals = new Set(run.units.filter((u) => !['running', 'planned'].includes(u.state) && u.agent?.terminal).map((u) => u.agent.terminal));
  try { for (const t of terminalsOf(slug)) if (ownTerminals.has(t.name)) { endTerminal(slug, t.name); ended.push(t.name); } } catch { /* no hc */ }
  let gradle = null;
  if (!buildersRunning(run).length) {
    const wrapper = process.platform === 'win32' ? join(cwd, 'gradlew.bat') : join(cwd, 'gradlew');
    if (existsSync(wrapper)) { const r = sh(process.platform === 'win32' ? 'cmd.exe' : wrapper, process.platform === 'win32' ? ['/d', '/s', '/c', wrapper, '--stop'] : ['--stop'], { cwd, timeout: 120_000 }); gradle = r.status === 0 ? 'stopped' : `exit ${r.status}`; }
  }
  return { ok: true, terminals: ended, gradle: gradle ?? (buildersRunning(run).length ? 'left running: a builder runs' : 'no gradlew'), pressure: pressureOf(slug) };
}

function rosterCmd(_root, _slug, _pos, f) {
  const tiers = loadTiers();
  const r = rosterOf(tiers, { host: f.host ?? null, check: true });
  return {
    ok: true, ...r, tiers: tiers.from ?? posix(TIERS_FILE),
    roles: Object.fromEntries(Object.entries(ROLES).map(([k, v]) => [k, { tier: v.tier, ...(v.judge ? { judge: true } : {}) }])),
    rules: ['No agent of a run is a Fable-class or Mythos-class model.', 'A judge-only model writes scenarios and validates, and never builds.', 'A validator from another vendor than the builders is preferred, not required.', 'An agent with not-ready has no working sign-in: do not pick it. A ready sign-in can still have no balance; then the first dispatch fails, and the unit goes to another agent.'],
  };
}

/**
 * The agents that the person allows for this run. Only the person chooses them: the lead asks
 * once, with the roster, and records the answer here. A dispatch to any other agent is refused.
 */
function agentsCmd(root, slug, [action], f) {
  if (action === 'get') {
    const a = loadRun(root, slug).agents ?? null;
    return a ? { ok: true, ...a } : { ok: true, allowed: null, next: 'Ask the person which agents of the roster the run may use, then record the answer.', command: line(root, slug, 'agents allow', '--ids <id,id> --words "<the person\'s words>"') };
  }
  if (action !== 'allow') return null;
  const ids = str(f.ids).split(',').map((s) => s.trim()).filter(Boolean);
  if (!ids.length) throw refuse('agents allow needs --ids', agentFix('Run agents allow again with the roster ids that the person chose, with commas between them.', line(root, slug, 'roster')));
  if (!str(f.words)) throw refuse('the answer has no words of the person', agentFix('Ask the person which agents the run may use, with the host question tool. Then run agents allow again with the person\'s words in --words.'));
  const tiers = loadTiers();
  const errors = [];
  for (const id of ids) {
    const [program, ...rest] = id.split(':');
    const model = rest.join(':');
    if (REFUSED_MODEL_RE.test(model)) errors.push(`${id}: a Fable-class or Mythos-class model is never an agent of a run`);
    else if (!['host', 'claude', 'codex', 'pi'].includes(program) || !modelEntry(tiers, model)) errors.push(`${id}: not an id of the roster`);
  }
  personOnly('record an entry by the person');
  if (errors.length) throw refuse(`agents allow has ${errors.length} error(s):\n${errors.join('\n')}`, agentFix('Use the ids that roster prints, then run agents allow again.', line(root, slug, 'roster')));
  const out = update(root, slug, (s) => {
    s.run.agents = { allowed: ids, words: str(f.words), at: nowIso() };
    const tierOf = (id) => modelEntry(tiers, id.split(':').slice(1).join(':')).tier;
    const have = new Set(ids.map(tierOf));
    return { ok: true, allowed: ids, ...(have.has('A') ? {} : { warning: 'No allowed agent is tier A: the scenario, validator and design roles cannot start. Tell the person.' }) };
  });
  addDecision(workflowDir(root, slug), { kind: 'answer', key: 'orchestrate-agents', by: 'person', question: 'Which agents may this run use?', answer: `${ids.join(', ')}: ${str(f.words)}`, stage: 'orchestrate' });
  return out;
}

function helpersCmd(root, slug) {
  const run = loadRun(root, slug);
  const tiers = loadTiers();
  const mine = new Set(run.units.map((u) => u.agent?.terminal).filter(Boolean));
  const helpers = terminalsOf(slug).filter((t) => !mine.has(t.name)).map((t) => {
    const full = exec('hc', ['get', t.name, '--json'], { timeoutMs: 30_000 });
    let argv = [];
    try { argv = JSON.parse(full.stdout).argv ?? []; } catch { /* no argv */ }
    const i = argv.findIndex((a) => a === '--model' || a === '-m');
    const model = i >= 0 ? str(argv[i + 1]) : null;
    const refused = argv.some((a) => REFUSED_MODEL_RE.test(String(a))) || (model && !modelEntry(tiers, model.split('/').pop()));
    return { ...t, model, ...(refused ? { refused: true } : {}) };
  });
  const bad = helpers.filter((h) => h.refused);
  // A frozen copy of a validator that no running unit owns is left over: remove it.
  const owned = new Set(run.units.filter((u) => u.state === 'running' && u.checkout).map((u) => posix(u.checkout)));
  const leftover = [];
  for (const c of checkoutsOf(root, loadContract(root, slug), run)) {
    const frozenDir = join(c.cwd, '.scratch', 'orchestrate', slug);
    if (existsSync(frozenDir)) leftover.push(...readdirSync(frozenDir).map((d) => posix(join(frozenDir, d))).filter((d) => !owned.has(d)));
  }
  return { ok: bad.length === 0, helpers, ...(leftover.length ? { 'leftover-checkouts': leftover, do: `Remove each left-over frozen checkout: git worktree remove --force <dir>, then git worktree prune.` } : {}), ...(bad.length ? { error: `${bad.map((h) => h.name).join(', ')}: a helper of the run uses a model that the tier data does not allow`, fix: agentFix('End each helper that the error names, and count the unit of its parent agent as failed. A harness\'s own subagents are not seen by this check.') } : {}) };
}

function evidenceCmd(root, slug) {
  const c = needContract(root, slug);
  const run = loadRun(root, slug);
  const dir = workflowDir(root, slug);
  let decisions = [];
  try { decisions = decisionsOf(dir).filter((d) => isLive(d) && d.by === 'delegate').map((d) => ({ key: d.key, answer: d.answer })); } catch { /* no store */ }
  let open = [];
  try { open = list(readLedger(dir)?.findings).filter((x) => OPEN_STATUSES.has(x.status)).map((x) => ({ id: x.id, severity: x.severity, issue: x.issue, file: x.file, class: findingClass({ ...x, rule: Boolean(x.rule) }) })); } catch { /* no ledger */ }
  const findings = open.filter((x) => x.class !== 'other');
  const known = open.filter((x) => x.class === 'other');
  const head = headOfRun(root, slug);
  const evDir = join(odir(root, slug), 'evidence');
  mkdirSync(evDir, { recursive: true });
  // Every text file of the evidence folder is scrubbed of secrets, unasked.
  let scrubbed = 0;
  for (const name of readdirSync(evDir)) {
    const p = join(evDir, name);
    if (!/\.(txt|log|json|md|ya?ml|xml|csv|html?)$/i.test(name)) continue;
    try { const r = scrubSecrets(readFileSync(p, 'utf8')); if (r.removed) { writeFileAtomic(p, r.text); scrubbed += r.removed; } } catch { /* not text */ }
  }
  const vendors = vendorView(run.units);
  const unrecorded = unrecordedCommits(root, run, c);
  // At the end of the run, the task files of the ended units go: a task of a validator names the holdout.
  const view0 = runView(c, run.verdicts, { head });
  const tasksRemoved = [];
  if (view0.finished) for (const u of run.units.filter((x) => x.state !== 'running')) { const t = taskPath(root, slug, u.n); if (existsSync(t)) { rmSync(t, { force: true }); tasksRemoved.push(u.n); } }
  const knownFile = join(odir(root, slug), 'known-issues.md');
  const knownLines = known.map((x) => `- ${x.id} ${x.severity}: ${x.issue}${x.file ? ` (${x.file})` : ''}`).join('\n') || '- None.';
  writeFileAtomic(knownFile, `# Known issues of ${slug}\n\nFindings of the code reviews below the bar of a fix: no rule break at MED or higher, and no outcome named. They stay open in the findings ledger.\n\n${knownLines}\n`);
  writeFileAtomic(evidencePath(root, slug), renderEvidence({ contract: c, verdicts: run.verdicts, units: run.units, decisions, findings, known, vendors, unrecorded, head, at: nowIso() }));
  const view = runView(c, run.verdicts, { head });
  return {
    ok: true, page: posix(evidencePath(root, slug)), evidence: posix(evDir), ...view, choices: decisions, 'open-findings': findings.length,
    'known-issues': { count: known.length, path: posix(knownFile) }, ...(scrubbed ? { scrubbed } : {}),
    ...(vendors.note ? { 'one-vendor': vendors.note } : {}), ...(unrecorded.length ? { unrecorded: unrecorded.map(shortCommit) } : {}),
    ...(tasksRemoved.length ? { 'tasks-removed': tasksRemoved.length } : {}),
    'stand-in-only': c.outcomes.filter((o) => o.state === 'passed' && standInOnly(o, run.verdicts)).map((o) => o.id),
  };
}

function scrubCmd(_root, _slug, [file]) {
  const p = resolve(file ?? '');
  if (!file || !existsSync(p)) throw refuse(`scrub: no file ${file ?? ''}`, agentFix('Run scrub again with the path of the log.'));
  const r = scrubSecrets(readFileSync(p, 'utf8'));
  if (r.removed) writeFileAtomic(p, r.text);
  return { ok: true, file: posix(p), removed: r.removed };
}

// ---------------------------------------------------------------- the commands

function flags(args) {
  const BOOLEAN = new Set(['drop', 'live', 'json', 'abandon', 'check', 'brief', 'dispatch', 'dry-run', 'wait-idle', 'in-place', 'here', 'at-limit']);
  const pos = [];
  const f = {};
  for (let i = 0; i < args.length; i++) {
    const name = args[i].startsWith('--') ? args[i].slice(2) : null;
    if (name && BOOLEAN.has(name)) f[name] = true;
    else if (name) { f[name] = args[i + 1]; i++; } else pos.push(args[i]);
  }
  return { pos, f };
}

/** The commands that write no record: they make no commit in a records clone. */
const READ_ONLY = new Set(['state', 'outcome', 'roster', 'helpers', 'wait', 'screen', 'scrub', 'keys', 'reap']);
/** The commands whose action word is optional: `unit <root> <slug> <file>` and `unit amend <root> <slug> <n>`. */
const OPTIONAL_ACTIONS = { unit: ['amend', 'drop'] };
/**
 * The commands that take an action word, with their actions. The word is accepted before the
 * root or after the slug: `contract put <root> <slug>` and `contract <root> <slug> put` are one command.
 */
const ACTIONS = { agents: ['allow', 'get'], contract: ['put', 'get', 'design', 'approve'], change: ['propose', 'approve', 'refuse'], holdout: ['init', 'path'], 'hand-back': ['start', 'finish'], path: ['up'] };

function dispatch(cmd, argv) {
  const { pos, f } = flags(argv);
  let action = null;
  if (ACTIONS[cmd]) {
    const at = ACTIONS[cmd].includes(pos[0]) ? 0 : ACTIONS[cmd].includes(pos[2]) ? 2 : -1;
    if (at < 0) return null;
    [action] = pos.splice(at, 1);
  } else if (OPTIONAL_ACTIONS[cmd]) {
    const at = OPTIONAL_ACTIONS[cmd].includes(pos[0]) ? 0 : OPTIONAL_ACTIONS[cmd].includes(pos[2]) ? 2 : -1;
    if (at >= 0) [action] = pos.splice(at, 1);
  }
  const [rootArg, slug, ...rest] = pos;
  if (!rootArg || !slug) return null;
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(slug)) throw refuse(`"${slug}" is not a slug`, agentFix('Run the command again with the slug of the workflow: lower-case letters, digits and hyphens.'));
  const root = isAbsolute(rootArg) ? rootArg : resolve(rootArg);
  const args = action ? [action, ...rest] : rest;
  const out = (() => {
    switch (cmd) {
      case 'contract': return contractCmd(root, slug, args, f);
      case 'change': return changeCmd(root, slug, args, f);
      case 'path': return pathCmd(root, slug, args, f);
      case 'hold': return holdCmd(root, slug, args, f);
      case 'answer': return answerCmd(root, slug, args, f);
      case 'unproven': return unprovenCmd(root, slug, args, f);
      case 'limit': return limitCmd(root, slug, args, f);
      case 'live': return liveCmd(root, slug, args, f);
      case 'waive': return waiveCmd(root, slug, args, f);
      case 'milestones': return milestonesCmd(root, slug, args);
      case 'unit': return unitCmd(root, slug, args, f);
      case 'started': return startedCmd(root, slug, args, f);
      case 'resumed': return resumedCmd(root, slug, args);
      case 'recover': return recoverCmd(root, slug, args);
      case 'dispatch': return dispatchCmd(root, slug, args, f);
      case 'wait': return waitCmd(root, slug, args, f);
      case 'screen': return screenCmd(root, slug, args);
      case 'send': return sendCmd(root, slug, args, f);
      case 'keys': return keysCmd(root, slug, args);
      case 'end': return endCmd(root, slug, args, f);
      case 'result': return resultCmd(root, slug, args, f);
      case 'measure': return measureCmd(root, slug, args, f);
      case 'baseline': return baselineCmd(root, slug);
      case 'scenario-wrong': return scenarioWrongCmd(root, slug, args, f);
      case 'state': return stateCmd(root, slug, args, f);
      case 'outcome': return outcomeCmd(root, slug, args);
      case 'pause': return pauseCmd(root, slug, args, f);
      case 'resume': return resumeCmd(root, slug);
      case 'reap': return reapCmd(root, slug);
      case 'roster': return rosterCmd(root, slug, args, f);
      case 'agents': return agentsCmd(root, slug, args, f);
      case 'holdout': return holdoutCmd(root, slug, args, f);
      case 'helpers': return helpersCmd(root, slug);
      case 'evidence': return evidenceCmd(root, slug);
      case 'scrub': return scrubCmd(root, slug, args);
      case 'take-over': return takeOverCmd(root, slug, args);
      case 'hand-back': return handBackCmd(root, slug, args);
      default: return null;
    }
  })();
  if (out) versionWarning(root, slug, out);
  if (out && !READ_ONLY.has(cmd)) {
    try { const committed = commitRecords({ root, label: `orchestrate ${cmd}` }); if (committed?.length) out.committed = committed; } catch { /* the next records commit takes the files */ }
  }
  return out;
}

/**
 * The run pins the version of the plugin that put its contract. A command of another version
 * warns once, with the place of the migration notes.
 */
function versionWarning(root, slug, out) {
  try {
    const file = runPath(root, slug);
    if (!existsSync(file)) return;
    const run = loadRun(root, slug);
    const pinned = run['plugin-version'];
    if (!pinned || !PLUGIN_VERSION || pinned === PLUGIN_VERSION || run['version-warned'] === PLUGIN_VERSION) return;
    update(root, slug, (s) => { s.run['version-warned'] = PLUGIN_VERSION; });
    out.warning = [out.warning, `this run was started on the plugin ${pinned}, and this command is ${PLUGIN_VERSION}: read the release notes of the versions between them (CHANGELOG.md of the plugin) before you go on`].filter(Boolean).join('; ');
  } catch { /* a warning is no gate */ }
}

/** One command in this process: its JSON result, or null for a usage error. */
export function run(argv) {
  const [cmd, ...rest] = argv;
  try {
    const out = cmd ? dispatch(cmd, rest) : null;
    return out === null ? null : withFix(out, 'orchestrate.mjs');
  } catch (e) {
    return failureOf(e, 'orchestrate.mjs');
  }
}

export function main(argv = process.argv.slice(2)) {
  const out = run(argv);
  if (out === null) { process.stderr.write(`${USAGE}\n${USAGE_FIX}\n`); return 2; }
  process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
  return out.ok ? 0 : 1;
}

if (isMainModule(import.meta.url)) {
  process.exitCode = main();
}
