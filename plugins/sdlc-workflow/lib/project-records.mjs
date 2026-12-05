// The records that wf writes for the whole project, in the `_project/` folder of the workflows
// root: the obligations after ship, the flaky-test list with its quarantines, and the ledger of
// the health sweeps. The folder sits beside `_design/`, so a linked project carries it to its
// records clone (lib/records-root.mjs isLocalOnly) and an unlinked one keeps it in
// `.ai/workflows/_project/`. The contracts that people write and review (`.ai/architecture.md`,
// `.ai/health.md`, `.ai/observability.md`, the ship-plan) stay in the code repo.
//
// It extends what exists: the paths come from lib/records-root.mjs `workflowsRoot`, each
// read-modify-write runs under lib/file-lock.mjs `withFileLock` on its file, the flaky list is fed
// by lib/suite-runs.mjs `readSuiteReceipts` (the failed tests that each receipt names, from
// `failedTests`), never by a second read of the raw logs. Findings, deferrals
// (lib/deferrals.mjs) and experiment follow-ups keep their own obligations; this file holds only
// what none of them has: a due date or a trigger, and an owner, for an obligation after ship.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { appendRecord, writeFileAtomic } from './atomic-write.mjs';
import { withFileLock } from './file-lock.mjs';
import { agentFix, refuse } from './fix.mjs';
import { workflowsRoot } from './records-root.mjs';
import { readSuiteReceipts } from './suite-runs.mjs';
import { parse, stringify } from './yaml.mjs';

export const PROJECT_DIR = '_project';
export const OBLIGATIONS_FILE = 'obligations.yaml';
export const FLAKY_FILE = 'flaky.yaml';
export const HEALTH_LEDGER_FILE = 'health-ledger.jsonl';

/** How an obligation ends: open while pending or linked; satisfied or cancelled leave the inbox. */
export const OBLIGATION_STATES = Object.freeze(['pending', 'linked', 'satisfied', 'cancelled']);
export const OPEN_OBLIGATION = new Set(['pending', 'linked']);

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const isMap = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const refused = (message) => refuse(message, agentFix('Give the fields that the error names, then write the entry again.'));

/** The `_project/` folder of a project: in the records clone of a linked project, else in `.ai/workflows/`. */
export const projectRecordsDir = (root) => join(workflowsRoot(root), PROJECT_DIR);
const fileOf = (root, name) => join(projectRecordsDir(root), name);

function readYamlFile(file) {
  if (!existsSync(file)) return {};
  try {
    const v = parse(readFileSync(file, 'utf8'));
    return isMap(v) ? v : {};
  } catch { return {}; }
}

function mutateYaml(file, fn) {
  return withFileLock(file, () => {
    const data = readYamlFile(file);
    const result = fn(data);
    writeFileAtomic(file, stringify(data));
    return result;
  });
}

// ---------------------------------------------------------------- obligations

/** The key of an entry: its source and its kind, so running ship or retro again adds nothing. */
export const obligationKey = (e) => `${String(e?.source ?? '')}\u0000${String(e?.kind ?? '')}`;

/** Every obligation of the project, in the order written. */
export function readObligations(root) {
  const list = readYamlFile(fileOf(root, OBLIGATIONS_FILE)).obligations;
  return Array.isArray(list) ? list.filter(isMap) : [];
}

const nextId = (list) => `ob-${list.reduce((m, e) => Math.max(m, Number(/^ob-(\d+)$/.exec(String(e.id))?.[1] ?? 0)), 0) + 1}`;

function editObligations(root, fn) {
  return mutateYaml(fileOf(root, OBLIGATIONS_FILE), (data) => {
    if (!Array.isArray(data.obligations)) data.obligations = [];
    return fn(data.obligations);
  });
}

/**
 * Add an obligation: `{ source, kind, what, owner, due?, after?, writer }`. `source` names the
 * record that holds it (`<slug>/<record>`); `due` is a date and `after` an event ("readout done").
 * An entry of the same source and kind is kept as it is: `{ added: false, entry }`.
 */
export function addObligation(root, e, { now = nowIso() } = {}) {
  for (const f of ['source', 'kind', 'what', 'owner', 'writer']) {
    if (!String(e?.[f] ?? '').trim()) throw refused(`obligation: ${f} is required`);
  }
  if (!e.due && !e.after) throw refused('obligation: give a due date or an after event');
  if (e.due && !Number.isFinite(Date.parse(String(e.due)))) throw refused(`obligation: due ${e.due} is not a date`);
  return editObligations(root, (list) => {
    const have = list.find((x) => obligationKey(x) === obligationKey(e));
    if (have) return { added: false, entry: have };
    const entry = {
      id: nextId(list), source: String(e.source), kind: String(e.kind), what: String(e.what), owner: String(e.owner),
      ...(e.due ? { due: String(e.due) } : {}), ...(e.after ? { after: String(e.after) } : {}),
      state: 'pending', writer: String(e.writer), at: now,
    };
    list.push(entry);
    return { added: true, entry };
  });
}

function changeOne(root, id, fn) {
  return editObligations(root, (list) => {
    const e = list.find((x) => x.id === id);
    if (!e) throw refused(`obligation: no entry ${id}`);
    return fn(e);
  });
}

/** A workflow works on the obligation. */
export function linkObligation(root, id, workflow, { now = nowIso() } = {}) {
  if (!String(workflow ?? '').trim()) throw refused('obligation link: the workflow is required');
  return changeOne(root, id, (e) => {
    if (!OPEN_OBLIGATION.has(e.state)) throw refused(`obligation ${id} is ${e.state}`);
    Object.assign(e, { state: 'linked', 'linked-to': String(workflow), 'linked-at': now });
    return e;
  });
}

/** The ship of a workflow satisfies each obligation linked to it, with the commit as evidence. */
export function satisfyLinked(root, workflow, commit, { now = nowIso() } = {}) {
  if (!String(commit ?? '').trim()) throw refused('obligation satisfy: the commit is required');
  return editObligations(root, (list) => {
    const done = list.filter((e) => e.state === 'linked' && e['linked-to'] === workflow);
    for (const e of done) Object.assign(e, { state: 'satisfied', 'satisfied-by': { commit: String(commit), at: now } });
    return done;
  });
}

/** Only the person cancels, with the reason recorded. */
export function cancelObligation(root, id, { reason, by }, { now = nowIso() } = {}) {
  if (by !== 'person') throw refused('obligation cancel: only the person cancels an obligation');
  if (!String(reason ?? '').trim()) throw refused('obligation cancel: the reason is required');
  return changeOne(root, id, (e) => {
    if (!OPEN_OBLIGATION.has(e.state)) throw refused(`obligation ${id} is ${e.state}`);
    Object.assign(e, { state: 'cancelled', cancelled: { reason: String(reason), at: now } });
    return e;
  });
}

/** An event happened ("readout done"): each open obligation that waits on it is due from now. */
export function triggerObligations(root, event, { now = nowIso() } = {}) {
  return editObligations(root, (list) => {
    const hit = list.filter((e) => OPEN_OBLIGATION.has(e.state) && e.after === event && !e['triggered-at']);
    for (const e of hit) e['triggered-at'] = now;
    return hit;
  });
}

/** The open obligations that are due: the date passed, or the event happened. */
export function dueObligations(list, now = Date.now()) {
  return list.filter((e) => OPEN_OBLIGATION.has(e.state)
    && ((e.due && Date.parse(String(e.due)) <= now) || Boolean(e['triggered-at'])));
}

// ---------------------------------------------------------------- flaky tests and quarantine

/**
 * The flaky tests of a set of suite receipts: a test that failed in one run and passed in
 * another run of the same suite at the same commit. `[{ test, suite, fails, passes, lastSeen }]`.
 */
export function flakyTests(receipts) {
  const runs = new Map();
  for (const r of receipts) {
    if (!r?.suite || !r?.sha) continue;
    const k = `${r.suite}\u0000${r.sha}`;
    if (!runs.has(k)) runs.set(k, []);
    runs.get(k).push(r);
  }
  const out = new Map();
  for (const group of runs.values()) {
    const failedIn = new Map();
    for (const r of group) for (const t of r.failed ?? []) failedIn.set(t, (failedIn.get(t) ?? 0) + 1);
    for (const [test, fails] of failedIn) {
      const passes = group.filter((r) => !(r.failed ?? []).includes(test) && (r.result === 'pass' || (r.failed ?? []).length > 0)).length;
      if (!passes) continue;
      const k = `${group[0].suite}\u0000${test}`;
      const prior = out.get(k) ?? { test, suite: group[0].suite, fails: 0, passes: 0, lastSeen: null };
      prior.fails += fails;
      prior.passes += passes;
      const last = group.map((r) => String(r.at ?? '')).sort().at(-1) || null;
      if (last && (!prior.lastSeen || last > prior.lastSeen)) prior.lastSeen = last;
      out.set(k, prior);
    }
  }
  return [...out.values()].sort((a, b) => b.fails - a.fails || a.test.localeCompare(b.test));
}

/** The flaky list as it was last written: `{ tests, quarantine, updatedAt }`. */
export function readFlaky(root) {
  const d = readYamlFile(fileOf(root, FLAKY_FILE));
  return {
    tests: Array.isArray(d.tests) ? d.tests.filter(isMap) : [],
    quarantine: Array.isArray(d.quarantine) ? d.quarantine.filter(isMap) : [],
    updatedAt: d['updated-at'] ?? null,
  };
}

/** Write the flaky list again from the suite receipts; the quarantines stay. */
export function refreshFlaky(root, { now = nowIso(), receipts = readSuiteReceipts(root) } = {}) {
  const tests = flakyTests(receipts);
  mutateYaml(fileOf(root, FLAKY_FILE), (d) => {
    d.tests = tests;
    d['updated-at'] = now;
  });
  return tests;
}

/**
 * Quarantine a flaky test: a skip that the person approved inside the CI-red question, with an
 * expiry. `{ test, suite, until, approvedIn }`; `approvedIn` is the decision key of the answer.
 */
export function quarantineTest(root, q, { now = nowIso() } = {}) {
  for (const f of ['test', 'until', 'approvedIn']) if (!String(q?.[f] ?? '').trim()) throw refused(`quarantine: ${f} is required`);
  const until = Date.parse(String(q.until));
  if (!Number.isFinite(until)) throw refused(`quarantine: until ${q.until} is not a date`);
  if (until <= Date.parse(now)) throw refused('quarantine: the expiry must be in the future');
  return mutateYaml(fileOf(root, FLAKY_FILE), (d) => {
    if (!Array.isArray(d.quarantine)) d.quarantine = [];
    d.quarantine = d.quarantine.filter((x) => !(x.test === q.test && (x.suite ?? null) === (q.suite ?? null)));
    const entry = { test: String(q.test), ...(q.suite ? { suite: String(q.suite) } : {}), until: String(q.until), 'approved-in': String(q.approvedIn), at: now };
    d.quarantine.push(entry);
    return entry;
  });
}

/** The quarantines that hold now, and the expired ones: an expired test is back in verification. */
export function quarantineState(root, now = Date.now()) {
  const { quarantine } = readFlaky(root);
  const active = [];
  const expired = [];
  for (const q of quarantine) (Date.parse(String(q.until)) > now ? active : expired).push(q);
  return { active, expired };
}

// ---------------------------------------------------------------- the health ledger

/** Append one sweep run to the ledger: `{ sweep, proposed, accepted, high }`. */
export function appendHealthRun(root, row, { now = nowIso() } = {}) {
  const full = { at: now, sweep: String(row.sweep), proposed: Number(row.proposed) || 0, accepted: Number(row.accepted) || 0, high: Number(row.high) || 0 };
  appendRecord(fileOf(root, HEALTH_LEDGER_FILE), `${JSON.stringify(full)}\n`);
  return full;
}

/** The ledger, oldest first. */
export function readHealthLedger(root) {
  const file = fileOf(root, HEALTH_LEDGER_FILE);
  if (!existsSync(file)) return [];
  const out = [];
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch { /* a torn line is left out */ }
  }
  return out;
}

/** The runs of a sweep that count for its accept rate. */
export const RATE_WINDOW = 10;

/**
 * Whether a sweep's proposals are shown on this run. A sweep whose proposals were accepted less
 * than half the time over its last runs is shown every other run; a high-severity finding is
 * never muted. `{ show, rate, runs }`.
 */
export function sweepVisibility(ledger, sweep, { high = false } = {}) {
  const runs = ledger.filter((r) => r.sweep === sweep);
  const recent = runs.slice(-RATE_WINDOW);
  const proposed = recent.reduce((n, r) => n + (r.proposed || 0), 0);
  const accepted = recent.reduce((n, r) => n + (r.accepted || 0), 0);
  const rate = proposed ? accepted / proposed : null;
  const muted = rate !== null && rate < 0.5;
  return { show: high || !muted || runs.length % 2 === 0, rate, runs: runs.length };
}

// ---------------------------------------------------------------- the CLI of `wf.mjs obligation` and `wf.mjs flaky`

/** One obligation satisfied by its id: a readout or a check with its record or commit as the evidence. */
export function satisfyObligation(root, id, { commit = null, evidence = null } = {}, { now = nowIso() } = {}) {
  if (!String(commit ?? '').trim() && !String(evidence ?? '').trim()) throw refused('obligation satisfy: give the commit or the evidence record');
  return changeOne(root, id, (e) => {
    if (!OPEN_OBLIGATION.has(e.state)) throw refused(`obligation ${id} is ${e.state}`);
    Object.assign(e, { state: 'satisfied', 'satisfied-by': { ...(commit ? { commit: String(commit) } : {}), ...(evidence ? { evidence: String(evidence) } : {}), at: now } });
    return e;
  });
}

/** A new due date for an open obligation (an experiment extended): it leaves the inbox until then. */
export function extendObligation(root, id, due) {
  if (!Number.isFinite(Date.parse(String(due ?? '')))) throw refused(`obligation extend: due ${due} is not a date`);
  return changeOne(root, id, (e) => {
    if (!OPEN_OBLIGATION.has(e.state)) throw refused(`obligation ${id} is ${e.state}`);
    Object.assign(e, { due: String(due) });
    delete e['triggered-at'];
    return e;
  });
}

const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const obligationLine = (e, now = Date.now()) => {
  const due = dueObligations([e], now).length ? ' DUE' : '';
  const when = [e.due ? `due ${e.due}` : null, e.after ? `after ${e.after}` : null].filter(Boolean).join(', ');
  const link = e['linked-to'] ? ` → ${e['linked-to']}` : '';
  return `${e.id} [${e.state}${due}] ${e.kind} of ${e.source}: ${e.what} (owner ${e.owner}; ${when})${link}`;
};

/**
 * The CLI of `wf.mjs obligation`: `{ code, value, text }`. `cancel` is the person's: `personOnly`
 * (lib/actor.mjs) refuses an agent of a run and a caller with no proof.
 */
export async function runObligation(pos, opt, { env = process.env } = {}) {
  const [verb, root, id] = pos;
  const verbs = ['add', 'link', 'satisfy', 'extend', 'trigger', 'list', 'cancel'];
  if (!verbs.includes(verb) || !root) throw refuse(`obligation: <${verbs.join('|')}> <root> are required`, agentFix('Run the command again with one of the verbs that the error lists, then the root.'));
  const needId = () => { if (!str(id)) throw refused(`obligation ${verb}: <id> is required: the id as obligation list prints it`); return id; };
  switch (verb) {
    case 'add': {
      const { callerActor } = await import('./actor.mjs');
      const r = addObligation(root, { source: str(opt.source), kind: str(opt.kind), what: str(opt.what), owner: str(opt.owner), due: str(opt.due), after: str(opt.after), writer: callerActor(env) ?? 'session' });
      return { code: 0, value: r, text: `${r.added ? 'added' : 'kept (already there)'} ${obligationLine(r.entry)}` };
    }
    case 'link': {
      const e = linkObligation(root, needId(), str(opt.workflow));
      return { code: 0, value: e, text: `linked ${obligationLine(e)}` };
    }
    case 'satisfy': {
      if (str(id)) {
        const e = satisfyObligation(root, id, { commit: str(opt.commit), evidence: str(opt.evidence) });
        return { code: 0, value: [e], text: `satisfied ${obligationLine(e)}` };
      }
      if (!str(opt.workflow)) throw refused('obligation satisfy: give <id>, or --workflow <slug> with --commit');
      const done = satisfyLinked(root, str(opt.workflow), str(opt.commit));
      return { code: 0, value: done, text: done.length ? done.map((e) => `satisfied ${obligationLine(e)}`).join('\n') : `no obligation is linked to ${opt.workflow}` };
    }
    case 'extend': {
      const e = extendObligation(root, needId(), str(opt.due));
      return { code: 0, value: e, text: `extended ${obligationLine(e)}` };
    }
    case 'trigger': {
      if (!str(opt.event)) throw refused('obligation trigger: --event is required');
      const hit = triggerObligations(root, str(opt.event));
      return { code: 0, value: hit, text: hit.length ? hit.map((e) => `due now: ${obligationLine(e)}`).join('\n') : `no open obligation waits on ${opt.event}` };
    }
    case 'cancel': {
      const { personOnly } = await import('./actor.mjs');
      personOnly('cancel an obligation', env);
      const e = cancelObligation(root, needId(), { reason: str(opt.reason), by: 'person' });
      return { code: 0, value: e, text: `cancelled ${obligationLine(e)}` };
    }
    default: {
      const all = readObligations(root);
      const list = opt.open ? all.filter((e) => OPEN_OBLIGATION.has(e.state)) : all;
      return { code: 0, value: list.map((e) => ({ ...e, due: e.due ?? null, isDue: dueObligations([e]).length > 0 })), text: list.length ? list.map((e) => obligationLine(e)).join('\n') : 'no obligations' };
    }
  }
}

/**
 * The CLI of `wf.mjs flaky`: `{ code, value, text }`. `list` reads the suite receipts and writes
 * nothing; `quarantine` needs the decision key of the person's answer to the CI-red question in
 * the workflow, and an expiry in the future.
 */
export async function runFlaky(pos, opt) {
  const [verb, root, slug, test] = pos;
  if (!['list', 'quarantine'].includes(verb) || !root) throw refuse('flaky: <list|quarantine> <root> are required', agentFix('Run the command again with list or quarantine, then the root.'));
  if (verb === 'list') {
    const tests = flakyTests(readSuiteReceipts(root));
    const { active, expired } = quarantineState(root);
    const value = { tests, quarantine: active, expired };
    const lines = [
      `${tests.length} flaky test(s), ${active.length} in quarantine, ${expired.length} back in verification`,
      ...tests.map((t) => `- ${t.test} (${t.suite}): ${t.fails} failed, ${t.passes} passed at one commit`),
      ...active.map((q) => `- quarantined until ${q.until}: ${q.test} (answer ${q['approved-in']})`),
      ...expired.map((q) => `- expired ${q.until}, back in verification: ${q.test}`),
    ];
    return { code: 0, value, text: lines.join('\n') };
  }
  if (!str(slug) || !str(test)) throw refused('flaky quarantine: <slug> <test> are required');
  const key = str(opt.decision);
  if (!key) throw refused('flaky quarantine: --decision is required: the key of the answer to the CI-red question');
  const { answeredBy, readDecisions } = await import('./decisions.mjs');
  const hit = answeredBy(readDecisions(join(workflowsRoot(root), slug)), key);
  if (!hit || (hit.by !== 'person' && !String(hit.key ?? '').startsWith('standing:'))) {
    throw refuse(`flaky quarantine: ${slug} holds no answer of the person under ${key}`, agentFix('Ask the CI-red question with the quarantine option, record the person\'s answer, then run the command again with its key.'));
  }
  const entry = quarantineTest(root, { test, suite: str(opt.suite), until: str(opt.until), approvedIn: `${slug}:${key}` });
  return { code: 0, value: entry, text: `quarantined ${entry.test} until ${entry.until} (answer ${entry['approved-in']}); at the expiry it is back in verification` };
}
