// lib/orchestrate.mjs — the rules of /wf orchestrate, with no disk and no process in them.
//
// The lead agent owns the loop of a run. This module holds what the lead must not decide alone:
// the states of the vision contract, the model rules of a dispatch, how verdicts of validators
// become the state of an outcome, the size check, and the changes of an approved contract.
// scripts/orchestrate.mjs reads and writes the files, and calls these functions.

import { agentFix, personFix, refuse } from './fix.mjs';

const str = (v) => String(v ?? '').trim();
const list = (v) => (Array.isArray(v) ? v : []);

// ---------------------------------------------------------------- the contract

export const KINDS = Object.freeze(['behaviour', 'measure', 'design', 'artifact']);
export const STATES = Object.freeze(['open', 'passed', 'held', 'unproven', 'dropped']);
export const PATHS = Object.freeze(['full', 'light']);
/** The kinds that a hidden scenario can prove: a product runs. */
export const SCENARIO_KINDS = Object.freeze(['behaviour', 'design']);
/** The failed validation rounds after which an outcome becomes a contract question. */
export const ROUND_LIMIT = 3;
/** The outcomes of a small contract, the standing ones left out. */
export const LIGHT_MAX = 2;
export const ID_RE = /^OUT-[A-Z0-9]+(?:-[A-Z0-9]+)*$/;
const STAND = 'OUT-STAND-';
/** The measure of CI when the contract names none: the checks of the PR of the checked-out branch. */
export const DEFAULT_CI = 'gh pr checks --watch --fail-fast';

/** True for a standing outcome: the script adds it, the interview does not. */
export const isStanding = (o) => str(o?.id).startsWith(STAND);

/**
 * The standing outcomes of a contract. `commands` gives the measure commands of the project:
 * { tests, rules, ci }. A light-path contract gets the tests, the rules and CI only.
 */
export function standingOutcomes({ commands = {}, path = 'full' } = {}) {
  const measure = (cmd) => (str(cmd) && str(cmd).toLowerCase() !== 'none' ? { kind: 'measure', proof: { command: str(cmd) } } : null);
  const all = [
    { id: `${STAND}TESTS`, says: 'The build and the test suite of the repo pass.', ...(measure(commands.tests) ?? { kind: 'measure', proof: { command: '' } }), checked: 'each milestone, and the end proof' },
    { id: `${STAND}CHARTER`, says: 'Each charter commitment and each live steer holds in the running product.', kind: 'behaviour', proof: { surface: 'the product', evidence: 'one observation for each commitment and each steer' }, checked: 'each milestone', full: true },
    { id: `${STAND}RULES`, says: 'The rules of the instruction files of the repo hold, and the design system check passes where the repo has one.', ...(measure(commands.rules) ?? { kind: 'behaviour', proof: { surface: 'the diff of the run', evidence: 'the findings of the code validator about a written project rule' } }), checked: 'each milestone' },
    { id: `${STAND}REST`, says: 'The main paths of the product that the contract does not name work as before the run.', kind: 'behaviour', proof: { surface: 'the main paths of the product', evidence: 'the same observation before the run and at the end proof' }, checked: 'the first milestone records the paths; the end proof walks them again', full: true },
    { id: `${STAND}CI`, says: 'CI passes on the PR of the run.', ...(measure(commands.ci) ?? { kind: 'measure', proof: { command: '' } }), checked: 'after each push' },
  ];
  // `none` for the tests or for CI means that the repo has none: the outcome is left out.
  const none = (v) => str(v).toLowerCase() === 'none';
  return all.filter((o) => path !== 'light' || !o.full)
    .filter((o) => !(o.id === `${STAND}TESTS` && none(commands.tests)) && !(o.id === `${STAND}CI` && none(commands.ci)))
    // The light path has no code validator, so the rules outcome needs a command there.
    .filter((o) => !(o.id === `${STAND}RULES` && path === 'light' && o.kind !== 'measure'))
    // The rules outcome with no command is judged once, at the end proof, from the findings that are left.
    .map(({ full, ...o }) => ({ ...o, ...(o.id === `${STAND}RULES` && o.kind === 'behaviour' ? { judge: 'end', checked: 'the end proof, from the open findings of the code reviews' } : {}), ...(o.id === `${STAND}TESTS` || o.id === `${STAND}CI` ? { proof: { ...o.proof, judge: 'exit' } } : {}), needs: [], source: 'standing', state: 'open' }));
}

/** The errors of one outcome as the lead wrote it. An empty list means that it is well-formed. */
export function outcomeErrors(o) {
  const errors = [];
  const id = str(o?.id);
  if (!ID_RE.test(id)) errors.push(`${id || '(no id)'}: an id is OUT-<AREA>-<n> in capitals, for example OUT-AUTH-001`);
  errors.push(...shapeErrors(o));
  if (!str(o?.source)) errors.push(`${id}: source is empty; name the answer, the acceptance criterion or the carried decision that it comes from`);
  return errors;
}

/**
 * The errors of what an outcome says and of its proof, by its kind: the part that an outcome of a
 * contract and a shared measure of a list or a workflow (lib/measures.mjs) have in common.
 * `judged`: the judge of a measure is given beside the proof (the band of a shared measure).
 */
export function shapeErrors(o, { judged = false } = {}) {
  const errors = [];
  const id = str(o?.id);
  if (!str(o?.says)) errors.push(`${id}: says is empty; write one sentence that is true when the outcome is met`);
  if (!KINDS.includes(o?.kind)) errors.push(`${id}: kind is one of ${KINDS.join(', ')}`);
  const p = o?.proof ?? {};
  if (o?.kind === 'behaviour' && (!str(p.surface) || !str(p.evidence))) errors.push(`${id}: a behaviour proof names surface and evidence`);
  if (o?.kind === 'measure' && !isStanding(o) && !str(p.command)) errors.push(`${id}: a measure proof names command`);
  if (o?.kind === 'measure' && !isStanding(o) && !judged && str(p.command) && !measureJudge(p)) errors.push(`${id}: a measure proof names its judge: "expect" (a text that the output holds), "field" with "bar" (such as "<= 1"), or "judge": "exit" when the exit code alone decides`);
  if (o?.kind === 'measure' && str(p.bar) && !BAR_RE.test(str(p.bar))) errors.push(`${id}: the bar "${p.bar}" is a comparison with a number, such as "<= 1" or ">= 60"`);
  if (o?.kind === 'design' && (!str(p.record) || !list(p.screens).length)) errors.push(`${id}: a design proof names record and screens`);
  if (o?.kind === 'artifact' && (!str(p.deliverable) || !list(p['must-answer']).length || !list(p.sources).length)) errors.push(`${id}: an artifact proof names deliverable, must-answer and sources`);
  return errors;
}

/** One outcome in its stored shape. */
export function normalizeOutcome(o) {
  return {
    id: str(o.id), says: str(o.says), kind: o.kind, proof: o.proof ?? {}, needs: list(o.needs).map(str).filter(Boolean),
    source: str(o.source), ...(str(o.packet) ? { packet: str(o.packet) } : {}), ...(str(o.area) ? { area: str(o.area) } : {}), ...(str(o.repo) ? { repo: str(o.repo) } : {}),
    ...(o.checked ? { checked: o.checked } : {}), ...(str(o.keep) ? { keep: str(o.keep) } : {}),
    ...(list(o.prerequisites).length ? { prerequisites: list(o.prerequisites).map(str).filter(Boolean) } : {}),
    state: STATES.includes(o.state) ? o.state : 'open',
  };
}

/** True for an outcome that is judged only at the end proof. */
export const endJudged = (o) => o?.judge === 'end';

/** The errors of a set of outcomes: each outcome, the ids, and the needs. */
export function contractErrors(outcomes) {
  const errors = outcomes.flatMap(outcomeErrors);
  const ids = outcomes.map((o) => str(o.id));
  for (const id of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) errors.push(`${id}: two outcomes have this id`);
  for (const o of outcomes) for (const n of list(o.needs)) if (!ids.includes(str(n))) errors.push(`${o.id}: needs ${n}, which is not an outcome of the contract`);
  return errors;
}

export const REPO_NAME_RE = /^[a-z0-9][a-z0-9-]*$/;

/** The repos of a contract in their stored shape: [{ name, root, branch?, base? }]. */
export const normalizeRepos = (repos) => list(repos).map((r) => ({
  name: str(r?.name), root: str(r?.root), ...(str(r?.branch) ? { branch: str(r.branch) } : {}), ...(str(r?.base) ? { base: str(r.base) } : {}),
}));

/**
 * The errors of the repos of a contract that spans several repos. Each repo has a name and a
 * root; the merge order names each repo once; an outcome's `repo` names a repo of the list.
 * A contract with no repos works in the repo of the run, and an outcome then names no repo.
 */
export function reposErrors(repos, mergeOrder, outcomes) {
  const rs = normalizeRepos(repos);
  const names = rs.map((r) => r.name);
  const errors = [];
  if (!rs.length) {
    if (list(mergeOrder).length) errors.push('merge-order names repos, and the contract has no repos');
    for (const o of outcomes) if (str(o?.repo)) errors.push(`${str(o.id) || '(no id)'}: repo ${o.repo}, and the contract has no repos`);
    return errors;
  }
  for (const r of rs) {
    if (!REPO_NAME_RE.test(r.name)) errors.push(`repos: the name "${r.name}" is lowercase letters, digits and dashes`);
    if (!r.root) errors.push(`repos: ${r.name || '(no name)'} has no root; write the path of its checkout`);
  }
  for (const n of new Set(names.filter((x, i) => x && names.indexOf(x) !== i))) errors.push(`repos: two repos are named ${n}`);
  const order = list(mergeOrder).map(str);
  const missing = names.filter((n) => !order.includes(n));
  const unknown = order.filter((n) => !names.includes(n));
  if (missing.length) errors.push(`merge-order: it leaves out ${missing.join(', ')}; name each repo once, in the order its PR merges`);
  if (unknown.length) errors.push(`merge-order: ${unknown.join(', ')} is not a repo of the contract`);
  if (new Set(order).size !== order.length) errors.push('merge-order: a repo is named twice');
  for (const o of outcomes) {
    if (isStanding(o)) continue;
    if (!str(o?.repo)) errors.push(`${str(o?.id) || '(no id)'}: name the repo that the outcome is built in, one of ${names.join(', ')}`);
    else if (!names.includes(str(o.repo))) errors.push(`${o.id}: repo ${o.repo} is not a repo of the contract (${names.join(', ')})`);
  }
  return errors;
}

/** The repo of a unit: the one repo of the outcomes that it serves, or null (the repo of the run). */
export function repoOfUnit(contract, serves) {
  const rs = list(contract?.repos);
  if (!rs.length) return null;
  const names = [...new Set(list(serves).map((id) => list(contract.outcomes).find((o) => o.id === id)?.repo).filter(Boolean))];
  return names.length === 1 ? rs.find((r) => r.name === names[0]) ?? null : null;
}

/**
 * The commit that an outcome is judged at. `head` is the commit of the one checkout of a run, or,
 * for a contract over several repos, { <repo>: sha, '': <the checkout of the run> }: an outcome
 * takes the commit of its repo, and an outcome with no repo (a standing one) that of the run.
 */
export function headOfOutcome(head, outcome) {
  if (!head || typeof head !== 'object') return head ?? null;
  return head[str(outcome?.repo)] ?? head[''] ?? null;
}

/** A commit, or the commits of several repos, as a short text: `abc123456`, or `api abc123456 · web def456789`. */
export function headText(head) {
  if (!head || typeof head !== 'object') return String(head ?? '').slice(0, 9);
  return Object.entries(head).filter(([k]) => k).map(([k, v]) => `${k} ${String(v ?? '').slice(0, 9)}`).join(' · ');
}

/** A commit as a short text; a commit of one repo of several is `<repo>@<sha>`, and keeps its repo. */
export function shortCommit(c) {
  const [repo, sha] = String(c ?? '').includes('@') ? String(c).split('@') : [null, String(c ?? '')];
  return repo ? `${repo}@${sha.slice(0, 9)}` : sha.slice(0, 9);
}

/** A draft contract from the outcomes of the interview. The standing outcomes are added at the approval. */
export function draftContract({ slug, source, outcomes, commands = {}, repos = [], mergeOrder = [], now }) {
  const own = outcomes.filter((o) => !isStanding(o));
  const errors = [...contractErrors(own), ...reposErrors(repos, mergeOrder, own)];
  if (errors.length) throw refuse(`the contract has ${errors.length} error(s):\n${errors.join('\n')}`, agentFix('Correct each outcome that the error names in the contract file, then run contract put again.'));
  if (!str(commands.tests)) throw refuse('the contract names no test command', agentFix('Write the command that builds and tests the repo into commands.tests of the contract file, or the word none when the repo has no tests, then run contract put again.'));
  if (!own.length) throw refuse('the contract has no outcome', agentFix('Write at least one outcome from the interview into the contract file, then run contract put again.'));
  return {
    schema: 'sdlc/v1', type: 'contract', slug, status: 'draft', path: null, revision: 0,
    source: { kind: source?.kind ?? 'instruction', ...(source?.slug ? { slug: source.slug } : {}), ...(source?.['list-revision'] != null ? { 'list-revision': source['list-revision'] } : {}) },
    commands: { tests: str(commands.tests), rules: str(commands.rules), ci: str(commands.ci) || DEFAULT_CI },
    ...(normalizeRepos(repos).length ? { repos: normalizeRepos(repos), 'merge-order': list(mergeOrder).map(str) } : {}),
    'created-at': now, 'approved-at': null, outcomes: own.map(normalizeOutcome), changes: [],
  };
}

/** The outcomes of a contract that the interview wrote, with no standing outcome and no dropped one. */
export const ownOutcomes = (c) => list(c?.outcomes).filter((o) => !isStanding(o) && o.state !== 'dropped');

/**
 * The size of a contract: `light` when it has at most LIGHT_MAX own outcomes, none of kind
 * design, and the lead says that one builder can do the work in one unit. The person's word
 * (`choice`) outranks the check.
 */
export function sizeOf(contract, { oneUnit = null, choice = null } = {}) {
  if (PATHS.includes(choice)) return { path: choice, why: `the person chose ${choice}` };
  const own = ownOutcomes(contract);
  if (own.length > LIGHT_MAX) return { path: 'full', why: `${own.length} outcomes, more than ${LIGHT_MAX}` };
  if (own.some((o) => o.kind === 'design')) return { path: 'full', why: 'an outcome of kind design' };
  if (oneUnit !== true) return { path: 'full', why: 'the lead did not say that one builder can do the work in one unit' };
  return { path: 'light', why: `${own.length} outcome(s), no design, one unit` };
}

/**
 * Approve a draft contract. A design outcome needs its approved design and its match checklist
 * first. The standing outcomes are added for the path.
 */
export function approveContract(contract, { words, oneUnit = null, oneUnitReason = '', choice = null, now }) {
  if (contract.status === 'approved') throw refuse('the contract is approved already', agentFix('Propose a change of the approved contract with change propose; do not approve it again.'));
  if (!str(words)) throw refuse('the approval has no words of the person', agentFix('Show the contract to the person in chat, then run contract approve again with the person\'s words in --words.'));
  const noDesign = contract.outcomes.filter((o) => o.kind === 'design' && (!o.proof?.['design-approved'] || !list(o.proof?.checklist).length));
  if (noDesign.length) {
    throw refuse(`${noDesign.map((o) => o.id).join(', ')}: a design outcome needs an approved design and a match checklist before the contract is approved`,
      agentFix('Run the design phase for each outcome that the error names, then record the approval of the person with contract design.'));
  }
  if (oneUnit === true && !str(oneUnitReason)) throw refuse('--one-unit yes needs --reason', agentFix('Run contract approve again with the reason that one builder can do the work in one unit, in --reason.'));
  const size = sizeOf(contract, { oneUnit, choice });
  const standing = standingOutcomes({ commands: contract.commands, path: size.path });
  return {
    ...contract, status: 'approved', path: size.path, 'path-why': oneUnit === true ? `${size.why}: ${str(oneUnitReason)}` : size.why, revision: 1,
    'approved-at': now, 'approved-words': str(words), outcomes: [...contract.outcomes.filter((o) => !isStanding(o)), ...standing],
  };
}

/** The contract moved from the light path to the full path. It never goes down. */
export function pathUp(contract, { reason }) {
  if (contract.path === 'full') return contract;
  if (!str(reason)) throw refuse('path up needs --reason', agentFix('Run path up again with the reason that the work is larger than one unit, in --reason.'));
  const have = new Set(contract.outcomes.map((o) => o.id));
  const added = standingOutcomes({ commands: contract.commands, path: 'full' }).filter((o) => !have.has(o.id));
  return { ...contract, path: 'full', 'path-why': `moved up: ${str(reason)}`, outcomes: [...contract.outcomes, ...added] };
}

const outcomeOf = (contract, id) => {
  const o = contract.outcomes.find((x) => x.id === id);
  if (!o) throw refuse(`${id} is not an outcome of the contract`, agentFix('Name an outcome of the contract by its id: state lists them.'));
  return o;
};
const withOutcome = (contract, id, fn) => ({ ...contract, outcomes: contract.outcomes.map((o) => (o.id === id ? fn(o) : o)) });

/** Record the approved design and the match checklist of a design outcome. */
export function designApproved(contract, id, { checklist, words }) {
  const o = outcomeOf(contract, id);
  if (o.kind !== 'design') throw refuse(`${id} is not an outcome of kind design`, agentFix('Name an outcome of kind design.'));
  if (!list(checklist).length) throw refuse('the match checklist is empty', agentFix('Write what must match for each screen (the layout, the tokens, the states, the copy) into the checklist file, then run contract design again.'));
  if (!str(words)) throw refuse('the design approval has no words of the person', agentFix('Show the design to the person, then run contract design again with the person\'s words in --words.'));
  return withOutcome(contract, id, (x) => ({ ...x, proof: { ...x.proof, checklist: list(checklist).map(str).filter(Boolean), 'design-approved': true, 'design-words': str(words) } }));
}

// ---------------------------------------------------------------- changes of an approved contract

export const CHANGE_KINDS = Object.freeze(['add', 'rewrite', 'drop']);

/**
 * Propose changes of an approved contract. Nothing changes until the person approves them.
 * A change is { kind: add|rewrite, outcome } or { kind: drop, id }.
 */
export function proposeChanges(contract, changes, { why, now }) {
  if (contract.status !== 'approved') throw refuse('the contract is not approved yet: put it again', agentFix('Change the draft with contract put; a change proposal is for an approved contract.'));
  if (!str(why)) throw refuse('change propose needs --why', agentFix('Run change propose again with the reason of the change in --why. The person reads it.'));
  if (!list(changes).length) throw refuse('the proposal has no change', agentFix('Write at least one change into the changes file.'));
  const ids = new Set(contract.outcomes.map((o) => o.id));
  const errors = [];
  for (const ch of changes) {
    if (!CHANGE_KINDS.includes(ch?.kind)) { errors.push(`a change has kind ${ch?.kind}: the kinds are ${CHANGE_KINDS.join(', ')}`); continue; }
    if (ch.kind === 'drop') { if (!ids.has(str(ch.id))) errors.push(`drop ${ch.id}: not an outcome of the contract`); continue; }
    errors.push(...outcomeErrors(ch.outcome ?? {}));
    const id = str(ch.outcome?.id);
    if (isStanding(ch.outcome)) errors.push(`${id}: a standing outcome does not change`);
    if (ch.kind === 'add' && ids.has(id)) errors.push(`add ${id}: the contract has this id already; use rewrite`);
    if (ch.kind === 'rewrite' && !ids.has(id)) errors.push(`rewrite ${id}: not an outcome of the contract; use add`);
    if (list(contract.repos).length) errors.push(...reposErrors(contract.repos, contract['merge-order'], [ch.outcome ?? {}]));
  }
  if (errors.length) throw refuse(`the proposal has ${errors.length} error(s):\n${errors.join('\n')}`, agentFix('Correct each change that the error names in the changes file, then run change propose again.'));
  const n = list(contract.changes).length + 1;
  return { ...contract, changes: [...list(contract.changes), { n, at: now, why: str(why), state: 'proposed', changes }] };
}

/** The open proposal of a contract, or null. */
export const openProposal = (contract) => list(contract.changes).find((c) => c.state === 'proposed') ?? null;

/** Apply or refuse the open proposal with the person's words. A rewritten outcome goes back to open. */
export function settleProposal(contract, { accept, words, now }) {
  const p = openProposal(contract);
  if (!p) throw refuse('the contract has no open proposal', agentFix('Run state to see the proposals of the contract.'));
  if (!str(words)) throw refuse('the answer has no words of the person', agentFix('Show the proposed changes to the person in chat, then run the command again with the person\'s words in --words.'));
  let outcomes = contract.outcomes;
  if (accept) {
    for (const ch of p.changes) {
      if (ch.kind === 'drop') outcomes = outcomes.map((o) => (o.id === str(ch.id) ? { ...o, state: 'dropped' } : o));
      else if (ch.kind === 'add') outcomes = [...outcomes, { ...normalizeOutcome(ch.outcome), state: 'open' }];
      else outcomes = outcomes.map((o) => (o.id === str(ch.outcome.id) ? { ...normalizeOutcome(ch.outcome), state: 'open', rewritten: (o.rewritten ?? 0) + 1 } : o));
    }
  }
  const settled = { ...p, state: accept ? 'approved' : 'refused', words: str(words), 'settled-at': now };
  let next = { ...contract, revision: contract.revision + (accept ? 1 : 0), outcomes, changes: contract.changes.map((c) => (c.n === p.n ? settled : c)) };
  if (accept && next.path === 'light' && ownOutcomes(next).length > LIGHT_MAX) next = pathUp(next, { reason: 'a contract change made the contract larger than the light path' });
  return next;
}

/** Hold an outcome as a contract question for the person. */
export function holdOutcome(contract, id, { question, evidence = '', now }) {
  outcomeOf(contract, id);
  if (!str(question)) throw refuse('hold needs --question', agentFix('Run hold again with the question for the person in --question.'));
  return withOutcome(contract, id, (o) => ({ ...o, state: 'held', held: { question: str(question), evidence: str(evidence), at: now } }));
}

/** The answer of the person to a held outcome: it goes back to open, or it is dropped. */
export function answerHeld(contract, id, { words, drop = false, now }) {
  const o = outcomeOf(contract, id);
  if (o.state !== 'held') throw refuse(`${id} is not held`, agentFix('Name a held outcome: state lists them.'));
  if (!str(words)) throw refuse('the answer has no words of the person', agentFix('Ask the person the held question, then run answer again with the person\'s words in --words.'));
  if (isStanding(o) && drop) throw refuse(`${id} is a standing outcome and is never dropped`, personFix('Decide how the standing outcome can hold, or stop the run.'));
  return withOutcome(contract, id, (x) => ({ ...x, state: drop ? 'dropped' : 'open', held: { ...x.held, answer: str(words), 'answered-at': now }, 'rounds-reset': (x['rounds-reset'] ?? 0) + 1 }));
}

/** Mark an outcome unproven: the work is built, and this machine cannot produce the evidence. */
export function markUnproven(contract, id, { command, output, why, now }) {
  outcomeOf(contract, id);
  if (!str(command) || !str(output) || !str(why)) throw refuse('unproven needs the probe: --command, --output and --why', agentFix('Run the command that shows that this machine cannot produce the evidence, then run unproven again with the command, the tail of its output and the reason.'));
  return withOutcome(contract, id, (o) => ({ ...o, state: 'unproven', probe: { command: str(command), output: str(output).slice(-2000), why: str(why), at: now } }));
}

// ---------------------------------------------------------------- models, tiers and roles

/** A Fable-class or Mythos-class model name. No agent of a run uses one. */
export const REFUSED_MODEL_RE = /(fable|mythos)/i;
export const TIER_ORDER = Object.freeze({ A: 3, B: 2, C: 1 });

/**
 * The roles of a run. `tier` is the lowest tier that may do the role. `judge` roles decide or
 * write what decides; `builds` roles change the product; `validator` roles get a fresh agent.
 */
export const ROLES = Object.freeze({
  scenario: { tier: 'A', judge: true, holdout: true },
  // `frozen`: the validator runs on a frozen copy of one commit, so builders go on writing.
  'product-validator': { tier: 'A', judge: true, validator: true, holdout: true, frozen: true },
  'artifact-validator': { tier: 'A', judge: true, validator: true },
  design: { tier: 'A', builds: true },
  'builder-hard': { tier: 'A', builds: true },
  builder: { tier: 'B', builds: true },
  author: { tier: 'B', builds: true },
  // A code review reads a diff of a commit range: it needs no frozen tree, and blocks no builder.
  'code-validator': { tier: 'B', judge: true, validator: true, review: true },
  readiness: { tier: 'B' },
  // A measurement: it builds and runs, writes numbers and files of evidence, and no source.
  'measure-runner': { tier: 'B', measures: true },
  // Read-only roles: a diagnosis before a fix, and a study of a reference source.
  investigate: { tier: 'B', readOnly: true },
  study: { tier: 'B', readOnly: true },
  // One small edit: a doc line, a changelog line. CHORE_MAX bounds it.
  chore: { tier: 'B', builds: true, small: true },
});
/** The size of a chore unit: its files and the lines that it may change. */
export const CHORE_MAX = Object.freeze({ files: 3, lines: 40 });

/** The entry of a model in the tier data, by its id or by an alias. */
export function modelEntry(tiers, model) {
  const id = str(model);
  const models = tiers?.models ?? {};
  if (models[id]) return { id, ...models[id] };
  const byAlias = Object.entries(models).find(([, m]) => list(m.aliases).includes(id));
  return byAlias ? { id: byAlias[0], ...byAlias[1] } : null;
}

/**
 * Check one dispatch against the model rules. Throws a refusal, or returns
 * { model, tier, vendor } of the model that the role may use.
 */
export function checkDispatch(tiers, { role, model }) {
  const r = ROLES[role];
  if (!r) throw refuse(`${role} is not a role of a run: the roles are ${Object.keys(ROLES).join(', ')}`, agentFix('Run dispatch again with a role of the list.'));
  if (REFUSED_MODEL_RE.test(str(model))) {
    throw refuse(`${model} is a Fable-class or Mythos-class model: no agent of a run uses one`, agentFix('Pick another model of the roster for this role: roster lists each model with its tier.'));
  }
  const m = modelEntry(tiers, model);
  if (!m || !TIER_ORDER[m.tier]) throw refuse(`${model || '(no model)'} has no tier in the tier data`, agentFix('Pick a model that roster lists with a tier. Only the person adds a model to the tier data.'));
  if (TIER_ORDER[m.tier] < TIER_ORDER[r.tier]) throw refuse(`${m.id} is tier ${m.tier}, and the role ${role} needs tier ${r.tier}`, agentFix(`Pick a model of tier ${r.tier} or higher for this role: roster lists them.`));
  if (m['judge-only'] && !r.judge && !r.readOnly) throw refuse(`${m.id} may judge and never builds: it cannot take the role ${role}`, agentFix('Pick another model of the roster for this role. This model takes the scenario, validator, code review and read-only roles only.'));
  return { model: m.id, tier: m.tier, vendor: m.vendor ?? null };
}

// ---------------------------------------------------------------- units

/** `stopped`: the agent ended blocked, its commits stay, and the work goes on in a widened or a new unit. */
export const UNIT_STATES = Object.freeze(['planned', 'running', 'done', 'stopped', 'failed']);
/** The builders that run at once, at most, unless the config of the project says other. */
export const MAX_BUILDERS = 3;
/** The units of one outcome since its last pass, and the code reviews of one milestone, before a question. */
export const UNITS_PER_OUTCOME = 6;
export const REVIEWS_PER_MILESTONE = 2;
export const END_REVIEWS = 2;
/** The resources that a project has one of, unless readiness says other. */
export const RESOURCE_DEFAULT_MAX = 1;
export const RESOURCE_RE = /^(check|gradle|browser|emulator:[^\s]+|device:[^\s]+|quota:[^\s]+|port:\d+)$/;
const posix = (p) => str(p).split('\\').join('/').replace(/^\.\//, '');

// A folder entry may end in a slash (`cmd/fleet/`): the slash is not part of the path.
const entryOf = (p) => posix(p).replace(/\/+$/, '');
const isGlob = (p) => /[*?]/.test(p);
const nests = (x, y) => x === y || x === '' || y === '' || x.startsWith(`${y}/`) || y.startsWith(`${x}/`);
/** The regex of a glob: `**` crosses folders, `*` and `?` stay in one. */
function globRe(g) {
  let re = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*' && g[i + 1] === '*') {
      i++;
      if (g[i + 1] === '/') { i++; re += '(?:.*/)?'; } else re += '.*';
    } else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}
/** The folder of a glob before its first wildcard: `src/ui/*.ts` gives `src/ui`, `*.go` gives ''. */
const globHead = (g) => { const head = g.slice(0, g.search(/[*?]/)); return head.slice(0, Math.max(0, head.lastIndexOf('/'))); };
function entriesMeet(x, y) {
  const gx = isGlob(x);
  const gy = isGlob(y);
  if (!gx && !gy) return nests(x, y);
  // Two globs: they may meet whenever their folders nest. A wrong yes only makes a builder wait.
  if (gx && gy) return nests(globHead(x), globHead(y));
  const [g, p] = gx ? [x, y] : [y, x];
  const re = globRe(g);
  // The path, or a folder that holds it, matches the glob; or the path is a folder that holds what the
  // glob matches; or the glob crosses folders (`**`) from a folder that holds the path.
  const parts = p.split('/');
  for (let i = parts.length; i > 0; i--) if (re.test(parts.slice(0, i).join('/'))) return true;
  const head = globHead(g);
  return head === p || head.startsWith(`${p}/`) || (g.includes('**') && nests(head, p));
}

/** True when two file sets meet: an equal path, one path is a folder of the other, or a path matches a glob. */
export function filesMeet(a, b) {
  const A = list(a).map(entryOf).filter(Boolean);
  const B = list(b).map(entryOf).filter(Boolean);
  return A.some((x) => B.some((y) => entriesMeet(x, y)));
}

/** The limit of a resource: `max` of run.yaml for its key or its kind (`emulator`), else 1. */
export function resourceMax(resources, key) {
  const r = resources ?? {};
  const kind = str(key).split(':')[0];
  const v = r[key]?.max ?? r[key] ?? r[kind]?.max ?? r[kind];
  return Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : RESOURCE_DEFAULT_MAX;
}

/** True when a unit writes in the checkout that builders write in: a builder, or a validator that runs in place. */
const writesOrReadsMain = (u) => ROLES[u.role]?.builds;
const inPlaceValidator = (u) => ROLES[u.role]?.validator && !ROLES[u.role]?.review && !u.checkout;

/**
 * The reason that a unit may not start now, or null. A builder never writes while a validator
 * runs in the main checkout, or while another builder holds a file that it changes; a validator
 * in the main checkout never runs while a builder writes. A code review reads a commit range and
 * a frozen validator reads its own copy of one commit: neither blocks a builder. A unit never
 * takes a resource that running units hold at its limit. `frozen` says that this unit, a
 * validator, gets its own copy.
 */
export function startBlock(units, unit, { maxBuilders = MAX_BUILDERS, resources = {}, frozen = false } = {}) {
  const running = units.filter((u) => u.state === 'running' && u.n !== unit.n);
  const role = ROLES[unit.role] ?? {};
  for (const key of list(unit.resources).map(str)) {
    const holders = running.filter((u) => list(u.resources).map(str).includes(key));
    if (holders.length >= resourceMax(resources, key)) return `the unit ${holders[0].n} holds ${key}, and the run has ${resourceMax(resources, key)} of it`;
  }
  if (role.builds) {
    const v = running.find(inPlaceValidator);
    if (v) return `the validator unit ${v.n} runs in the checkout: a builder does not write while it runs`;
    const builders = running.filter(writesOrReadsMain);
    if (builders.length >= maxBuilders) return `${builders.length} builders run, and a run has at most ${maxBuilders} at once`;
    if (!list(unit.files).length && builders.length) return 'the unit names no files, so it cannot run beside another builder';
    const b = builders.find((u) => !list(u.files).length || filesMeet(u.files, unit.files));
    if (b) return `the builder unit ${b.n} runs and its files meet the files of this unit`;
  }
  if (role.validator && !role.review && !frozen) {
    const b = running.find(writesOrReadsMain);
    if (b) return `the builder unit ${b.n} runs: a validator in the checkout runs only when no builder writes`;
  }
  return null;
}

/** The size of a chore: refused over CHORE_MAX files or lines. `lines` is the count of changed lines. */
export function choreTooLarge({ files = [], lines = 0 } = {}) {
  if (list(files).length > CHORE_MAX.files) return `a chore changes at most ${CHORE_MAX.files} files, and this one names ${list(files).length}`;
  if (Number(lines) > CHORE_MAX.lines) return `a chore changes at most ${CHORE_MAX.lines} lines, and this one changed ${lines}`;
  return null;
}

// ---------------------------------------------------------------- budgets and convergence

/**
 * The units of an outcome since its last decided pass: the builder units that serve it and were
 * added after that pass. `limit` is the limit of the outcome (the person can raise it).
 */
export function outcomeUnits(outcome, units, verdicts) {
  const passAt = verdicts.filter((v) => v.outcome === outcome.id && v.verdict === 'pass' && !v.void).map((v) => v.at).sort().at(-1) ?? '';
  return list(units).filter((u) => ROLES[u.role]?.builds && list(u.serves).includes(outcome.id) && str(u['added-at']) > passAt && u.state !== 'dropped').length;
}

/** The milestone that holds an outcome, or null. */
export const milestoneOf = (milestones, id) => list(milestones).find((m) => list(m.outcomes).includes(id)) ?? null;

/**
 * Why a new unit of an outcome or a milestone makes a question first, or null. `limits` gives the
 * limits that the person set: { outcomes: { id: n }, milestones: { key: { units, reviews } } }.
 */
export function budgetBlock({ contract, run, unit, unitsPerOutcome = UNITS_PER_OUTCOME, reviewsPerMilestone = REVIEWS_PER_MILESTONE }) {
  const limits = run?.limits ?? {};
  const role = ROLES[unit.role] ?? {};
  if (role.builds) {
    for (const id of list(unit.serves)) {
      const o = list(contract?.outcomes).find((x) => x.id === id);
      if (!o || isStanding(o)) continue;
      const limit = Number(limits.outcomes?.[id]) || unitsPerOutcome;
      const n = outcomeUnits(o, run.units, run.verdicts);
      if (n >= limit) return { kind: 'outcome', id, count: n, limit, why: `${id} has had ${n} builder units since its last pass, and its limit is ${limit}` };
    }
    const m = str(unit.milestone) && list(run.milestones).find((x) => x.key === str(unit.milestone));
    if (m) {
      const planned = Number(m['planned-units']) || 0;
      const limit = Number(limits.milestones?.[m.key]?.units) || (planned ? planned * 3 : 0);
      const n = list(run.units).filter((u) => ROLES[u.role]?.builds && u.milestone === m.key && u.state !== 'dropped').length;
      if (limit && n >= limit) return { kind: 'milestone', id: m.key, count: n, limit, why: `the milestone ${m.key} has had ${n} builder units, 3 times the ${planned} of its plan` };
    }
  }
  if (unit.role === 'code-validator' && !unit.end && str(unit.milestone)) {
    const limit = Number(limits.milestones?.[unit.milestone]?.reviews) || reviewsPerMilestone;
    const n = list(run.units).filter((u) => u.role === 'code-validator' && !u.end && u.milestone === unit.milestone && u.state !== 'dropped').length;
    if (n >= limit) return { kind: 'reviews', id: unit.milestone, count: n, limit, why: `the milestone ${unit.milestone} has had ${n} code reviews, and its limit is ${limit}` };
  }
  if (unit.role === 'code-validator' && unit.end) {
    const n = list(run.units).filter((u) => u.role === 'code-validator' && u.end && u.state !== 'dropped').length;
    const limit = Number(limits['end-reviews']) || END_REVIEWS;
    if (n >= limit) return { kind: 'end-reviews', id: `${STAND}RULES`, count: n, limit, why: `the end proof has had ${n} code reviews, and its limit is ${limit}` };
  }
  return null;
}

/** The question of a budget at its limit, for the person. */
export const budgetQuestion = (b) => (b.kind === 'outcome'
  ? `${b.id} has had ${b.count} builder units with no pass. Accept it as it stands with its known issues, split the outcome, or go on with more units (how many)?`
  : b.kind === 'milestone' ? `The milestone ${b.id} has had ${b.count} builder units, 3 times its plan. Accept what it has, split it, or go on with more units (how many)?`
    : b.kind === 'reviews' ? `The milestone ${b.id} has had ${b.count} code reviews. Leave the rest of the findings for the end review, or review it again?`
      : `The end proof has had ${b.count} code reviews of the standing rules. Accept the run with the rule breaks that are left as known issues, or review again?`);

/**
 * The previous milestone that has built units and no validation since: a builder of a later
 * milestone waits for it. Returns the key, or null.
 */
export function unvalidatedBefore(run, milestoneKey) {
  const ms = list(run?.milestones);
  const at = ms.findIndex((m) => m.key === milestoneKey);
  if (at <= 0) return null;
  for (const m of ms.slice(0, at).reverse()) {
    const built = list(run.units).filter((u) => ROLES[u.role]?.builds && u.milestone === m.key && ['done', 'stopped'].includes(u.state));
    if (!built.length) continue;
    const lastEnd = built.map((u) => str(u['ended-at'])).sort().at(-1);
    const validated = list(run.verdicts).some((v) => list(m.outcomes).includes(v.outcome) && v.unit != null && str(v.at) >= lastEnd);
    return validated ? null : m.key;
  }
  return null;
}

// ---------------------------------------------------------------- findings

const SEVERITY_ORDER = Object.freeze({ BLOCKER: 5, HIGH: 4, MED: 3, MEDIUM: 3, LOW: 2, NIT: 1 });
/** A finding at MED or higher. */
export const atLeastMed = (f) => (SEVERITY_ORDER[str(f?.severity).toUpperCase()] ?? 0) >= 3;
/** The class of a finding: a rule break at MED or higher, a finding that names an outcome, or other. */
export function findingClass(f) {
  if (f?.rule === true && atLeastMed(f)) return 'rule-break';
  if (str(f?.outcome)) return 'outcome-fail';
  return 'other';
}

// ---------------------------------------------------------------- the lint of a contract

/** Words that join several products, surfaces or modes into one outcome. */
const CATCH_ALL_RE = /\b(every|all (?:two|three|four|five|\d+)|all of|each of|both)\b/i;
const SAME_RE = /\b(behaves? the same|same as (?:before|today|now)|works the same)\b/i;
const LIST_OF_THREE_RE = /\b[A-Z][\w-]*,\s+[A-Z][\w-]*,?\s+and\s+[A-Z][\w-]*\b/;
/** The most items of a behaviour proof before the outcome is one for each. */
export const PROOF_ITEMS_MAX = 8;

/**
 * The warnings of one outcome: one that joins several results (ovis OUT-ABI-002 failed 9 rounds,
 * each on a new defect), and a measure proof with no judge. An outcome with `keep` and a reason
 * keeps its form.
 */
export function outcomeWarnings(o) {
  const w = [];
  if (isStanding(o) || str(o?.keep)) return w;
  const says = str(o?.says);
  if (CATCH_ALL_RE.test(says) || LIST_OF_THREE_RE.test(says)) w.push(`${o.id}: it joins several results ("${says.slice(0, 80)}"); split it into one outcome for each, or keep it with "keep": "<why>"`);
  const items = [o?.proof?.checklist, o?.proof?.evidence, o?.proof?.items].find(Array.isArray) ?? [];
  if (o?.kind === 'behaviour' && items.length > PROOF_ITEMS_MAX) w.push(`${o.id}: its proof has ${items.length} items, more than ${PROOF_ITEMS_MAX}; split it, or keep it with "keep": "<why>"`);
  if (SAME_RE.test(says) && !items.length) w.push(`${o.id}: it says "the same" with no list of what stays the same; list the paths, or keep it with "keep": "<why>"`);
  return w;
}

/** The judge of a measure proof: `expect` (a text of the output), `field` with `bar`, or `judge: "exit"`. */
export function measureJudge(proof) {
  const p = proof ?? {};
  if (str(p.field) && str(p.bar)) return 'bar';
  if (str(p.expect)) return 'expect';
  if (str(p.judge) === 'exit') return 'exit';
  return null;
}

const BAR_RE = /^\s*(<=|>=|<|>|==|=)\s*(-?\d+(?:\.\d+)?)\s*(%?)\s*$/;
/**
 * Judge the output of a measure against its bar. The field is read as `"<field>": <n>` (JSON) or
 * `<field>: <n>` / `<field>=<n>` on a line. Returns { pass, value } or { pass: null, why }.
 */
export function barCheck(text, field, bar) {
  const m = BAR_RE.exec(str(bar));
  if (!m) return { pass: null, why: `the bar "${bar}" is not a comparison with a number, such as "<= 1" or ">= 60"` };
  const esc = str(field).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hits = [...String(text ?? '').matchAll(new RegExp(`["']?${esc}["']?\\s*[:=]\\s*(-?\\d+(?:\\.\\d+)?)`, 'g'))];
  if (!hits.length) return { pass: null, why: `the output has no value of ${field}` };
  const value = Number(hits.at(-1)[1]);
  const n = Number(m[2]);
  const pass = { '<=': value <= n, '>=': value >= n, '<': value < n, '>': value > n, '==': value === n, '=': value === n }[m[1]];
  return { pass, value };
}

/** The zero-test lines of the known runners: a command that ran no test proves nothing. */
const NO_TEST_RES = [
  /(^|\n)\s*0 pass\b[\s\S]*?(^|\n)\s*0 fail\b/m, /\bNo tests found\b/i, /\bNo tests found for given includes\b/i,
  /\bno tests ran\b/i, /\bRan 0 tests\b/, /\btests?\s+0\s+(?:passed|total)\b/i, /\b0 tests?,? 0 (?:assertions|passed)/i, /\b# tests 0\b/, /(^|\n)\s*ℹ tests 0\b/,
];
export const ranNoTest = (text) => NO_TEST_RES.some((re) => re.test(String(text ?? '')));
/** True when a command is run by a runner whose zero-test line the script knows. */
export const knownRunner = (command) => /\b(bun test|jest|vitest|gradlew?|pytest|node --test|npm (?:run )?test|cargo test|go test)\b/.test(str(command));

/** The failing items of a check output: the lines that a known runner prints for each failure. */
export function failingItems(text) {
  const items = new Set();
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const m = /^\s*(?:not ok \d+ - |FAIL[:\s]+|✗\s+|×\s+|\(fail\)\s+|✖\s+|FAILED\s+)(.+?)\s*(?:\(\d+(?:\.\d+)?\s*m?s\))?$/.exec(line)
      ?? /^\s*(.+?) FAILED$/.exec(line) ?? /^\s*● (.+)$/.exec(line);
    if (m) items.add(m[1].trim());
  }
  return [...items];
}

/** A steer that changes the bar of a measure outcome: the outcome id, or null. A bar changes only through the contract. */
export function steerTouchesBar(contract, text) {
  const t = str(text);
  if (!/(<=|>=|≤|≥|<|>|\d\s*%|\bat (?:most|least)\b)/.test(t)) return null;
  const hit = list(contract?.outcomes).find((o) => o.kind === 'measure' && !isStanding(o) && t.includes(o.id));
  return hit ? hit.id : null;
}

// ---------------------------------------------------------------- verdicts

/** `unjudged`: the validator could not judge (a harness, the environment or the plan); never a round. */
export const VERDICTS = Object.freeze(['pass', 'fail', 'unjudged']);
export const UNJUDGED_WHY = Object.freeze(['harness', 'environment', 'plan', 'no test ran']);
export const SETS = Object.freeze(['working', 'reserve', 'none']);

/**
 * The decision of the verdicts of one outcome at one commit. One pass with no fail decides
 * pass. A fail needs a second run: two fails decide fail, and a fail with a pass needs a third
 * run, where two of three decide. A fail that is `confirmed` at its source decides alone: a
 * breach of a written rule quotes the rule, so a second validator adds nothing.
 */
export function decide(verdicts) {
  // An unjudged verdict says nothing about the code: it is not a pass, not a fail, and not a round.
  const live = verdicts.filter((v) => !v.void && v.verdict !== 'unjudged');
  const pass = live.filter((v) => v.verdict === 'pass').length;
  const fail = live.filter((v) => v.verdict === 'fail').length;
  const flaky = pass > 0 && fail > 0;
  if (!live.length) return { decision: null, flaky: false, need: 'a validation' };
  if (fail === 0) return { decision: 'pass', flaky: false, need: null };
  if (live.some((v) => v.verdict === 'fail' && v.confirmed)) return { decision: 'fail', flaky: false, need: null };
  if (fail >= 2 && fail > pass) return { decision: 'fail', flaky, need: null };
  if (pass >= 2 && pass > fail) return { decision: 'pass', flaky, need: null };
  return { decision: null, flaky, need: fail === 1 && pass === 0 ? 'a second validation by a fresh validator, to confirm the failure' : 'a third validation by a fresh validator: two of three decide' };
}

/**
 * The view of one outcome from all its verdicts, in the order that they were recorded:
 * the decision at the newest commit, the failed rounds, and whether a run was flaky.
 */
export function verdictView(outcome, verdicts) {
  const all = verdicts.filter((v) => v.outcome === outcome.id && (v.epoch ?? 0) === (outcome['rounds-reset'] ?? 0) + (outcome.rewritten ?? 0));
  const unjudged = all.filter((v) => v.verdict === 'unjudged' && !v.void).length;
  const mine = all.filter((v) => v.verdict !== 'unjudged');
  const commits = [];
  for (const v of mine) if (!commits.includes(v.commit)) commits.push(v.commit);
  const perCommit = commits.map((c) => ({ commit: c, ...decide(mine.filter((v) => v.commit === c)) }));
  const last = perCommit.at(-1) ?? null;
  const needsReserve = SCENARIO_KINDS.includes(outcome.kind);
  // The reserve set runs once: a reserve pass of this epoch, at any commit, counts while the newest decision is a pass.
  const reserveRan = mine.some((v) => v.set === 'reserve' && v.verdict === 'pass' && !v.void);
  return {
    rounds: perCommit.filter((c) => c.decision === 'fail').length,
    flaky: perCommit.some((c) => c.flaky),
    last,
    unjudged,
    reserveRan,
    reservePassed: Boolean(last && last.decision === 'pass' && (!needsReserve || reserveRan)),
  };
}

/**
 * The state of an outcome after its verdicts changed. `head` is the commit of the checkout.
 * `passed` needs a decided pass at the current commit. A decided fail puts it back to open,
 * and ROUND_LIMIT failed rounds hold it as a contract question.
 */
export function stateAfterVerdicts(outcome, verdicts, { head, now }) {
  if (['dropped', 'held', 'unproven'].includes(outcome.state)) return outcome;
  const view = verdictView(outcome, verdicts);
  if (!view.last) return outcome;
  // A failure that is not confirmed yet still takes a pass back: an outcome is never shown
  // as passed, and a run is never finished, while a failure of the newest commit waits for its confirmation.
  if (!view.last.decision) {
    const pendingFail = verdicts.some((v) => v.outcome === outcome.id && v.commit === view.last.commit && v.verdict === 'fail' && !v.void);
    return pendingFail && outcome.state === 'passed' ? { ...outcome, state: 'open' } : outcome;
  }
  if (view.last.decision === 'pass') return view.last.commit === headOfOutcome(head, outcome) ? { ...outcome, state: 'passed', 'passed-at': view.last.commit } : outcome;
  if (view.rounds >= ROUND_LIMIT) {
    return {
      ...outcome, state: 'held',
      held: { question: `${outcome.id} failed ${view.rounds} validation rounds. Should the outcome change, be dropped, or should the run try again?`, evidence: `rounds: ${view.rounds}`, at: now, auto: true },
    };
  }
  return { ...outcome, state: 'open' };
}

/** Void the verdicts of one failed round of an outcome: the scenario was wrong, so the round does not count. */
export function voidRound(verdicts, id, commit, { reason, now }) {
  if (!str(reason)) throw refuse('scenario-wrong needs --reason', agentFix('Run scenario-wrong again with what the scenario asked that the contract does not say, in --reason.'));
  const hit = verdicts.filter((v) => v.outcome === id && v.commit === commit && v.verdict === 'fail' && !v.void);
  if (!hit.length) throw refuse(`${id} has no failed verdict at ${commit}`, agentFix('Name the outcome and the commit of a failed round: state lists the verdicts.'));
  return verdicts.map((v) => (hit.includes(v) ? { ...v, void: { reason: str(reason), at: now } } : v));
}

// ---------------------------------------------------------------- the whole run

/** What is left before the run can end, and whether it is finished. */
export function runView(contract, verdicts, { head } = {}) {
  const live = list(contract?.outcomes).filter((o) => o.state !== 'dropped');
  const open = live.filter((o) => o.state === 'open');
  const held = live.filter((o) => o.state === 'held');
  const unproven = live.filter((o) => o.state === 'unproven');
  const stale = live.filter((o) => o.state === 'passed' && headOfOutcome(head, o) && o['passed-at'] !== headOfOutcome(head, o));
  const noReserve = contract?.path === 'full'
    ? live.filter((o) => o.state === 'passed' && SCENARIO_KINDS.includes(o.kind) && !isStanding(o) && !verdictView(o, verdicts).reservePassed)
    : [];
  const finished = contract?.status === 'approved' && !open.length && !held.length && !stale.length && !noReserve.length;
  return {
    finished,
    counts: { all: live.length, passed: live.filter((o) => o.state === 'passed').length, open: open.length, held: held.length, unproven: unproven.length },
    open: open.map((o) => o.id), held: held.map((o) => ({ id: o.id, question: o.held?.question ?? '' })), unproven: unproven.map((o) => o.id),
    'passed-at-an-older-commit': stale.map((o) => o.id), 'no-reserve-pass': noReserve.map((o) => o.id),
  };
}

/** The work packets of a list contract: each one passed, started or untouched. */
export function packetsView(contract, units) {
  const byPacket = new Map();
  for (const o of list(contract?.outcomes)) {
    if (!o.packet || o.state === 'dropped') continue;
    if (!byPacket.has(o.packet)) byPacket.set(o.packet, []);
    byPacket.get(o.packet).push(o);
  }
  const committed = (id) => list(units).some((u) => list(u.serves).includes(id) && list(u.commits).length);
  return [...byPacket.entries()].map(([packet, outcomes]) => {
    const passed = outcomes.every((o) => o.state === 'passed');
    const started = outcomes.some((o) => o.state === 'passed' || committed(o.id));
    const blocks = outcomes.filter((o) => ['held', 'unproven'].includes(o.state)).map((o) => o.id);
    return { packet, state: passed ? 'passed' : started ? 'started' : 'untouched', outcomes: outcomes.map((o) => o.id), blocks };
  });
}

// ---------------------------------------------------------------- secrets

export const SECRET_PATTERNS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /\b(?:sk|pk|rk)-[A-Za-z0-9_-]{16,}\b/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
  /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:[^\s@/]+@[^\s]+/gi,
  /\b(?:authorization|bearer)\s*[:=]?\s*(?:bearer\s+)?[A-Za-z0-9._~+/-]{16,}=*/gi,
  /\b[A-Za-z0-9_]*(?:password|passwd|secret|token|api[_-]?key|access[_-]?key)[A-Za-z0-9_]*\s*[:=]\s*["']?[^\s"',;]{6,}/gi,
];

/** A text with each secret removed, and the count of what was removed. */
export function scrubSecrets(text) {
  let removed = 0;
  let out = String(text ?? '');
  for (const re of SECRET_PATTERNS) out = out.replace(re, () => { removed += 1; return '[removed: a secret]'; });
  return { text: out, removed };
}

/** True when every pass of an outcome in this epoch was on stand-ins, not on the real system. */
export function standInOnly(o, verdicts) {
  const passes = list(verdicts).filter((v) => v.outcome === o.id && v.verdict === 'pass' && !v.void);
  return passes.length > 0 && passes.every((v) => v['stand-in'] === true);
}

/**
 * The vendors of the builders and of the validators: a note when no validator was of another
 * vendor than the builders, because a model is lenient to work of its own vendor.
 */
export function vendorView(units) {
  const of = (pred) => [...new Set(list(units).filter((u) => pred(ROLES[u.role] ?? {}) && u.agent?.vendor).map((u) => u.agent.vendor))];
  const builders = of((r) => r.builds);
  const validators = of((r) => r.validator || r.judge);
  const other = validators.some((v) => !builders.includes(v));
  const all = [...new Set([...builders, ...validators])];
  return { builders, validators, ...(builders.length && validators.length && !other ? { note: `The builders and the validators were all ${all.join(' and ')}: no validator was of another vendor.` } : {}) };
}

// ---------------------------------------------------------------- the evidence page

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The evidence page of a run: each outcome beside its evidence. */
export function renderEvidence({ contract, verdicts, units, decisions = [], findings = [], known = [], vendors = null, unrecorded = [], head = null, at }) {
  const rows = list(contract.outcomes).map((o) => {
    const view = verdictView(o, verdicts);
    const mine = verdicts.filter((v) => v.outcome === o.id && !v.void);
    const lastFew = mine.slice(-3);
    const note = o.state === 'unproven' ? `Unproven on this machine: ${esc(o.probe?.why)}. You must check it. Probe: <code>${esc(o.probe?.command)}</code>`
      : o.state === 'held' ? `Held: ${esc(o.held?.question)}`
        : o.kind === 'artifact' && o.state === 'passed' ? 'Judged, not observed.'
          : o.state === 'passed' && standInOnly(o, verdicts) ? `Passed on stand-ins only: the real ${esc(list(o.prerequisites).join(', ') || 'system')} was not used.` : '';
    const ev = lastFew.map((v) => {
      const files = list(v.evidence).map((f) => (/\.(png|jpe?g|gif|webp)$/i.test(f) ? `<a href="${esc(f)}"><img src="${esc(f)}" alt="evidence of ${esc(o.id)}"></a>` : `<a href="${esc(f)}">${esc(f)}</a>`)).join(' ');
      return `<div class="v ${esc(v.verdict)}"><b>${esc(v.verdict)}</b> · ${esc(v.set ?? 'none')} · <code>${esc(String(v.commit ?? '').slice(0, 9))}</code><p>${esc(v.observed)}</p>${files}</div>`;
    }).join('');
    return `<tr class="${esc(o.state)}"><td><code>${esc(o.id)}</code><br><span class="k">${esc(o.kind)}</span></td><td>${esc(o.says)}${note ? `<p class="note">${note}</p>` : ''}${view.flaky ? '<p class="note">Flaky: its runs did not agree.</p>' : ''}</td><td><span class="s">${esc(o.state)}</span></td><td>${ev || '—'}</td></tr>`;
  }).join('\n');
  const view = runView(contract, verdicts, { head });
  const choice = decisions.map((d) => `<li><code>${esc(d.key)}</code>: ${esc(d.answer)}</li>`).join('');
  const found = findings.map((f) => `<li><b>${esc(f.severity)}</b> ${esc(f.issue)}${f.file ? ` <code>${esc(f.file)}</code>` : ''}</li>`).join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Evidence: ${esc(contract.slug)}</title>
<style>
:root{--bg:#fff;--fg:#1a1a1a;--mute:#666;--line:#ddd;--pass:#1a7f37;--fail:#b42318;--warn:#9a6700}
@media (prefers-color-scheme: dark){:root{--bg:#161616;--fg:#eee;--mute:#aaa;--line:#333;--pass:#4ac26b;--fail:#ff7b72;--warn:#d29922}}
body{background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif;margin:0;padding:16px;max-width:1100px;margin-inline:auto}
table{border-collapse:collapse;width:100%}td,th{border-top:1px solid var(--line);padding:8px;vertical-align:top;text-align:left}
.k,.note{color:var(--mute);font-size:13px}.s{font-weight:600}tr.passed .s{color:var(--pass)}tr.open .s,tr.held .s{color:var(--fail)}tr.unproven .s{color:var(--warn)}
.v{border-left:3px solid var(--line);padding-left:8px;margin-bottom:8px}.v.pass{border-color:var(--pass)}.v.fail{border-color:var(--fail)}.v p{margin:2px 0}
img{max-width:220px;max-height:160px;display:block;margin-top:4px}code{font-size:13px}@media (max-width:700px){td,th{display:block;border-top:0}tr{border-top:1px solid var(--line);display:block;padding:8px 0}}
</style></head><body>
<h1>Evidence: ${esc(contract.slug)}</h1>
<p>${view.counts.passed} of ${view.counts.all} outcomes passed · ${view.counts.held} held · ${view.counts.unproven} unproven · ${view.counts.open} open · path ${esc(contract.path)} · commit <code>${esc(headText(head))}</code> · ${esc(at)}</p>
<p>${view.finished ? 'The run finished.' : 'The run has not finished.'} ${list(units).filter((u) => u['fix-of'] != null).length} fix unit(s) of ${list(units).length} unit(s).</p>
<table><thead><tr><th>Outcome</th><th>Says</th><th>State</th><th>Evidence</th></tr></thead><tbody>
${rows}
</tbody></table>
${vendors?.note ? `<p class="note">${esc(vendors.note)}</p>` : ''}
${unrecorded.length ? `<p class="note">Commits on the run branch that no unit recorded: ${unrecorded.map((c) => `<code>${esc(shortCommit(c))}</code>`).join(' ')}. The lead does not write tracked files.</p>` : ''}
<h2>Choices of the run</h2><ul>${choice || '<li>None.</li>'}</ul>
<h2>Findings left open</h2><ul>${found || '<li>None.</li>'}</ul>
<h2>Known issues</h2><p class="note">Findings below the bar of a fix: no rule break at MED or higher, and no outcome named. They stay open.</p><ul>${known.map((f) => `<li><b>${esc(f.severity)}</b> ${esc(f.issue)}${f.file ? ` <code>${esc(f.file)}</code>` : ''}</li>`).join('') || '<li>None.</li>'}</ul>
</body></html>
`;
}
