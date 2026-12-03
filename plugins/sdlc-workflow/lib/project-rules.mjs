// The standing rules of a project: the `rules` setting of .ai/sdlc-config.json.
//
// A steer is a rule of one workflow. A rule that holds for every workflow of the project (how a
// test runs, what a design must never do) was written again as a steer of each new workflow, and
// each list grew until no agent could read it. A project rule is written once, and each brief of
// each workflow prints the rules. Only the person sets a rule.
//
// A rule may carry a check: one sentence that a reviewer applies to a diff ("a decision value
// in the match code comes from player or game state, never a literal"). The review runs the
// project-rules rubric whenever a live rule has one, and each break is a finding of the ledger.
//
// A rule may name a list (`list: <brainstorm slug>`): it binds the brainstorm and every packet of its
// list, and no other workflow. It says how the work of the list runs (tests, end runs, budgets);
// a product decision for several packets is a list steer of the brainstorm instead.
//
//   rules: [ { key, text, check?, list?, at } ]
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { readDoc, INDEX_NAME } from './records.mjs';

import { writeFileAtomic } from './atomic-write.mjs';
import { withFileLock } from './file-lock.mjs';
import { STAGE_WRITERS, endDecision, readDecisions } from './decisions.mjs';
import { projectConfigPath, workflowsRoot } from './records-root.mjs';
import { agentFix, refuse } from './fix.mjs';
import { personOnly } from './actor.mjs';
import { STANDING_KEYS } from './standing.mjs';

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const isRule = (r) => r && typeof r === 'object' && typeof r.text === 'string' && r.text.trim();

function readConfigText(root) {
  const file = projectConfigPath(root);
  const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
  if (!text.trim()) return { file, text, cfg: {} };
  let cfg;
  try { cfg = JSON.parse(text.replace(/^﻿/, '')); } catch (e) {
    throw refuse(`${file} does not parse (${e.message}): repair it first`, agentFix('Repair the JSON of the file that the error names, then run the command again.'));
  }
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) throw refuse(`${file} is not a JSON object: repair it first`, agentFix('Repair the file that the error names so that it holds one JSON object, then run the command again.'));
  return { file, text, cfg };
}

/**
 * The list of a workflow: the brainstorm slug of its list, read from `origin-packet` of its index
 * (`<root>/<source>/work/<packet>.md`), or the slug itself for a brainstorm with a list. Null for
 * any other workflow.
 */
export function listOfWorkflow(root, slug) {
  if (!slug) return null;
  const dir = join(workflowsRoot(root), slug);
  let index = null;
  try { index = readDoc(dir, INDEX_NAME)?.frontmatter ?? null; } catch { index = null; }
  const m = /(?:^|\/)([^/]+)\/work\/[^/]+\.md$/.exec(String(index?.['origin-packet'] ?? '').replace(/\\/g, '/'));
  if (m) return m[1];
  return existsSync(join(dir, 'work', 'index.md')) ? slug : null;
}

/**
 * The live rules of a project, in the order of writing; [] when it has none or the config does not
 * read. With `slug`, only the rules that bind that workflow: a rule of a list binds only the
 * workflows of its list. With no slug, every live rule.
 */
export function readRules(root, { slug = null } = {}) {
  try {
    const { cfg } = readConfigText(root);
    const live = (Array.isArray(cfg.rules) ? cfg.rules : []).filter((r) => isRule(r) && !r.ended);
    if (!slug) return live;
    const list = listOfWorkflow(root, slug);
    return live.filter((r) => !r.list || r.list === list);
  } catch { return []; }
}

/**
 * True when a write of the config changes the rules of the project. Only `wf.mjs rule` writes them,
 * on the words of the person: a rule binds every stage of every workflow.
 */
export function rulesChanged(priorText, nextText) {
  const of = (text) => {
    if (text == null) return '[]';
    try { return JSON.stringify(JSON.parse(String(text).replace(/^\uFEFF/, ''))?.rules ?? []); } catch { return null; }
  };
  const before = of(priorText);
  const after = of(nextText);
  return before !== null && after !== null && before !== after;
}

function writeRules(root, mutate, now = nowIso()) {
  const file = projectConfigPath(root);
  return withFileLock(file, () => {
    const { text, cfg } = readConfigText(root);
    const rules = (Array.isArray(cfg.rules) ? cfg.rules : []).filter(isRule);
    const result = mutate(rules, now);
    if (rules.length) cfg.rules = rules; else delete cfg.rules;
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    writeFileAtomic(file, `${JSON.stringify(cfg, null, 2).replace(/\n/g, eol)}${eol}`);
    return result;
  });
}

const keyOf = (rules, key) => {
  if (key) return String(key).trim();
  let n = rules.length + 1;
  while (rules.some((r) => r.key === `rule-${n}`)) n += 1;
  return `rule-${n}`;
};

/** The check of a rule, trimmed: null when none is given, '' when it is given empty. One sentence on one line. */
function checkOf(check) {
  if (check == null) return null;
  const c = check === true ? '' : String(check).trim();
  if (/[\r\n]/.test(c)) throw refuse('a check is one sentence on one line', agentFix('Run the command again with a --check of one sentence that a reviewer can apply to a diff.'));
  return c;
}

/**
 * Add a rule. A rule with the same key is replaced. `check` is the sentence that a review applies
 * to a diff. With the `key` of a live rule, a `check` and no `text`, the rule keeps its text and
 * takes the check. Returns { rule, replaced }.
 */
export function addRule(root, { key = null, text, check = null, list = null }, { now = nowIso() } = {}) {
  personOnly('add a rule of the project');
  const chk = checkOf(check);
  const lst = list == null || list === '' ? null : String(list).trim();
  if (lst && !existsSync(join(workflowsRoot(root), lst, 'work', 'index.md'))) {
    throw refuse(`${lst} is not a brainstorm with a list`, agentFix('Run the command again with --list <the slug of the brainstorm whose packets the rule binds>, or with no --list for a rule of the whole project.'));
  }
  if (chk === '') throw refuse('a check needs its sentence', agentFix('Run the command again with --check "<one sentence that a reviewer applies to a diff>".'));
  if (key && !/^[a-z0-9][a-z0-9-]{0,60}$/.test(String(key))) throw refuse(`the key ${key} is not a short name`, agentFix('Run the command again with a --key of lowercase letters, digits and dashes.'));
  if (!String(text ?? '').trim() && chk && key) {
    return writeRules(root, (rules, at_) => {
      const at = rules.findIndex((r) => r.key === String(key).trim() && !r.ended);
      if (at < 0) throw refuse(`no rule ${key}`, agentFix('Run rule list to see the keys, then run the command again with one of them, or give --text for a new rule.'));
      rules[at] = { ...rules[at], check: chk, 'check-at': at_ };
      return { rule: rules[at], replaced: true };
    }, now);
  }
  if (!String(text ?? '').trim()) throw refuse('a rule needs its text', agentFix('Run the command again with --text "<the rule, in the words of the person>".'));
  return writeRules(root, (rules) => {
    const rule = { key: keyOf(rules, key), text: String(text).trim(), ...(chk ? { check: chk } : {}), ...(lst ? { list: lst } : {}), at: now };
    // A rule with the key of an ended rule is a new rule: the ended one keeps its place in the history.
    const at = rules.findIndex((r) => r.key === rule.key && !r.ended);
    if (at >= 0) rules[at] = rule; else rules.push(rule);
    return { rule, replaced: at >= 0 };
  });
}

/** End a rule: it stays in the config as ended, with the reason, and no reader lists it. Returns the rule. */
export function endRule(root, key, why) {
  personOnly('end a rule of the project');
  if (!key) throw refuse('rule end: <key> is required', agentFix('Run rule list to see the keys, then run the command again with one of them.'));
  if (!String(why ?? '').trim()) throw refuse('an end needs its reason', agentFix('Run the command again with --reason "<why the rule no longer holds>".'));
  return writeRules(root, (rules, at_) => {
    const at = rules.findIndex((r) => r.key === key && !r.ended);
    if (at < 0) throw refuse(`no rule ${key}`, agentFix('Run rule list to see the keys, then run the command again with one of them.'));
    // The rule stays in the config with its end and the reason: no reader lists it, and the history keeps why.
    rules[at] = { ...rules[at], ended: at_, 'ended-why': String(why).trim() };
    return rules[at];
  });
}

/** One line per rule, for a brief or a list. */
export const ruleLine = (r) => `[${r.key}]${r.list ? ` (list ${r.list})` : ''} ${r.text}`;

/** The check line of a rule, printed under it; null when the rule has no check. */
export const ruleCheckLine = (r) => (typeof r?.check === 'string' && r.check.trim() ? `check: ${r.check.trim()}` : null);

/** The live rules that carry a check: the review runs the project-rules rubric when one exists. */
export const checkedRules = (root, { slug = null } = {}) => readRules(root, { slug }).filter((r) => ruleCheckLine(r));

// ---------------------------------------------------------------- from steers

const sameText = (s) => String(s ?? '').replace(/\(carried from[^)]*\)/gi, '').replace(/\s+/g, ' ').trim().toLowerCase();

/** The workflow folders of a project: [{ slug, dir }]. */
function workflowDirs(root) {
  const base = workflowsRoot(root);
  if (!existsSync(base)) return [];
  return readdirSync(base, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith('.') && !e.name.startsWith('_'))
    .map((e) => ({ slug: e.name, dir: join(base, e.name) }));
}

/** The live steers of the person with no slice, in every workflow of the project. */
function liveSteers(root) {
  const out = [];
  for (const w of workflowDirs(root)) {
    let list = [];
    try { list = readDecisions(w.dir); } catch { continue; }
    for (const e of list) {
      // A steer whose key the run reads from the store of the workflow (run-decisions) stays there.
      // A question that the brainstorm left to the build is an answer to one named question of one packet, not a rule.
      if (e.stage === 'brainstorm' && e.key && /^The person left this to the build./.test(String(e.answer ?? ''))) continue;
      // A rule of the project comes only from a steer of the person.
      if (e.by !== 'person' || STAGE_WRITERS.includes(e.stage)) continue;
      if (e.kind === 'steer' && !e['superseded-by'] && !e.scope?.slice && !Object.hasOwn(STANDING_KEYS, String(e.key ?? ''))) out.push({ ...w, id: e.id, key: e.key ?? null, text: String(e.answer ?? '') });
    }
  }
  return out;
}

/**
 * The steers that say the same thing in `min` or more workflows: each one is a rule of the
 * project that was copied into its workflows. Returns [{ key, text, workflows, entries }], the
 * most copied first.
 */
export function ruleCandidates(root, { min = 3 } = {}) {
  const groups = new Map();
  for (const s of liveSteers(root)) {
    const k = sameText(s.text);
    if (!k) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(s);
  }
  return [...groups.values()]
    .map((g) => ({ key: g.find((s) => s.key)?.key ?? null, text: g[0].text, workflows: new Set(g.map((s) => s.slug)).size, entries: g.map((s) => ({ slug: s.slug, id: s.id })) }))
    .filter((g) => g.workflows >= min)
    .sort((a, b) => b.workflows - a.workflows);
}

/**
 * Make one steer a rule of the project, and end each live steer of any workflow that says the
 * same thing. `from` is `<slug>:<id>`. Returns { rule, ended: [{ slug, id }] }.
 */
export function adoptRule(root, { from, key = null, check = null, list = null }, { now = nowIso() } = {}) {
  const [slug, id] = String(from ?? '').split(':');
  const all = liveSteers(root);
  const src = all.find((s) => s.slug === slug && s.id === id);
  if (!src) throw refuse(`no live steer ${from}`, agentFix('Run rule candidates to see the steers, then run the command again with --from <slug>:<id> of one of them.'));
  // A rule of a list ends only the copies in the workflows of that list.
  const same = all.filter((s) => sameText(s.text) === sameText(src.text) && (!list || listOfWorkflow(root, s.slug) === list));
  const { rule } = addRule(root, { key: key ?? src.key ?? null, text: src.text.replace(/\s*\(carried from[^)]*\)/gi, ''), check, list }, { now });
  const ended = [];
  for (const s of same) {
    endDecision(s.dir, s.id, `it is the project rule ${rule.key} now`, { now });
    ended.push({ slug: s.slug, id: s.id });
  }
  return { rule, ended };
}
