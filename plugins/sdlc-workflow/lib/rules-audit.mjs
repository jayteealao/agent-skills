// The audit of the rules of a project and the live steers of its workflows (`wf.mjs rule audit`).
//
// Rules and steers pile up: a steer of last month can say the opposite of a rule of this week,
// two packets can hold the same key with different answers, a steer can ask for what the plugin
// no longer does, or name a file or a slice that is gone. Code finds what it can check and prints
// only those issues, grouped, each with the ids to end; the session reads for the rest (conflicts
// of meaning, steers against the aims and plans of the project) and reports only issues too
// (reference/rules-audit.md). The person chooses what to end: `decide end` takes many ids at once.
//
// The kinds of issue:
//   plugin        the text asks for what the plugin now does another way (PLUGIN_NOW)
//   rule-copy     a steer holds the key of a rule of the project with other words
//   drift         one key is live in several workflows with different words, and no rule holds it
//   restates      a live entry says it supersedes, replaces or refines an entry that is still live
//   dead-ref      a steer leans on an entry of its workflow that was ended or replaced
//   gone-file     a steer names a file of the project that is not there
//   dropped-slice a steer names a slice of its workflow that was dropped
//   closed-scope  a steer scoped to a slice that is closed or gone: it binds nothing
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { decisionsOf, liveDecisions } from './decisions.mjs';

/**
 * What the plugin does now, where an older steer or rule may ask for something else. Each row is
 * a pattern of the older ask, what the plugin does now, and the reference that says so.
 */
export const PLUGIN_NOW = [
  {
    id: 'verify-red-to-implement',
    ask: /\b(?:back|route[sd]?|send[s]?|sent|return(?:s|ed)?)\b[^.]{0,40}\bimplement\b/i,
    topic: 'a red that verify finds goes back to implement',
    now: 'the stage that finds a red fixes it: verify fixes its reds (a further verify when its fix rounds run out), never sends them back to implement',
    ref: 'verify.md, "Adaptive routing"',
  },
  {
    id: 'tests-at-each-step',
    ask: /\b(?:each|every|after (?:a|each|every)|per)\s+(?:plan\s+)?step\b[^.]{0,80}\b(?:tests?|suite|guard set|guards|end run|full run)\b|\b(?:tests?|suite|guard set|guards)\b[^.]{0,60}\b(?:at|after|in) (?:each|every) step\b|\bstep that changes\b[^.]{0,120}\bruns?\b|\bafter a step, build and test\b/i,
    topic: 'a step runs tests, a guard set or a suite',
    now: 'a step only writes (format, lint and type checks); the tests, guard sets and measured runs run once, at the end of the stage',
    ref: '_workflow-rules.md, "A step only writes"',
  },
  {
    id: 'red-never-carried',
    ask: /\b(?:never|not|cannot|can't|no)\b[^.]{0,20}\bcarr(?:y|ied|ies)\b[^.]{0,40}\bred|\bred\b[^.]{0,40}\b(?:never|not|cannot|can't)\b[^.]{0,20}\bcarr(?:y|ied)/i,
    topic: 'a red is never carried',
    now: 'a red may be carried to a later open slice with its own work in that code (step check --carry-to); that slice owes it',
    ref: 'implement/_steps.md, the carried reds',
  },
];

const RESTATES = /\b(?:supersed(?:e|es|ing)|replac(?:e|es|ing)|refin(?:e|es|ing)|overrul(?:e|es|ing)|overrid(?:e|es|ing))\b(?:\s+(?:the|its|my|his|her|their|steers?|entry|entries|answers?|decisions?|rules?|earlier|older))*\s+((?:D-\d+(?:\s*(?:,|and|&)\s*)?)+)/gi;
const VERBS = { supersed: 'supersedes', replac: 'replaces', refin: 'refines', overrul: 'overrules', overrid: 'overrides' };
const verbOf = (m) => VERBS[Object.keys(VERBS).find((k) => m.toLowerCase().startsWith(k))] ?? 'restates';
// A file path in backticks: a folder and a name with an extension, relative to the project.
const PATH = /`((?:[\w.-]+\/)+[\w.-]+\.[a-z0-9]{1,6})`/gi;
const DECISION = /\bD-\d+\b/g;
const clip = (s, n) => { const t = String(s).replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const textOf = (e) => String(e.answer ?? '').trim();
/** A short quote of `text` around `at` (an index), or its start. */
const quote = (text, at = 0, n = 120) => { const t = String(text); const from = Math.max(0, at - 40); return `${from ? '…' : ''}${clip(t.slice(from), n)}`; };

/**
 * The audit of one project: the issues that code finds.
 *
 * @param {{ key: string, text: string, check?: string, at?: string }[]} rules the live rules of the project
 * @param {{ slug: string, dir: string, open: boolean, roster: { slug: string, status: string }[] }[]} workflows
 * @param {object} [o]
 * @param {boolean} [o.all] the steers of closed workflows too
 * @param {(dir: string) => object[]} [o.entries] every entry of a workflow, live or not
 * @param {(rel: string) => boolean} [o.exists] whether a path of the project exists; null skips gone-file
 */
export function auditRules(rules, workflows, { all = false, entries = (dir) => decisionsOf(dir, { all: true }), exists = null } = {}) {
  const steers = [];
  const ofWorkflow = new Map();
  for (const w of workflows) {
    if (!all && !w.open) continue;
    let list = [];
    try { list = entries(w.dir) ?? []; } catch { list = []; }
    const live = liveDecisions(list);
    ofWorkflow.set(w.slug, { all: list, live, w });
    for (const e of live.filter((x) => x.kind === 'steer')) {
      steers.push({ where: w.slug, id: e.id, key: e.key ?? null, at: e.at ?? null, slice: e.scope?.slice ?? null, text: textOf(e), question: e.question ?? null });
    }
  }
  const at = (s) => `${s.where}:${s.id}`;
  const issues = [];
  const add = (kind, say, list, { end = [], quotes = [] } = {}) => issues.push({ kind, say, entries: list, end, quotes });
  const group = (map, k, v) => (map.get(k) ?? map.set(k, []).get(k)).push(v);

  // plugin: one issue for each behaviour, with every steer or rule that asks for the old one.
  for (const p of PLUGIN_NOW) {
    const hits = [];
    for (const r of rules) { const m = p.ask.exec(r.text); if (m) hits.push({ at: `rule ${r.key}`, q: quote(r.text, m.index) }); }
    for (const s of steers) { const m = p.ask.exec(s.text); if (m) hits.push({ at: at(s), q: quote(s.text, m.index) }); }
    if (hits.length) add('plugin', `${hits.length} ${hits.length === 1 ? 'entry asks' : 'entries ask'} that ${p.topic}; the plugin now: ${p.now} (${p.ref})`, hits.map((h) => h.at), { end: hits.filter((h) => !h.at.startsWith('rule ')).map((h) => h.at), quotes: hits.slice(0, 2).map((h) => `${h.at}: "${h.q}"`) });
  }

  // rule-copy and drift: one key live in several places with other words.
  const norm = (t) => t.replace(/\s+/g, ' ').trim();
  const byKey = new Map();
  for (const s of steers) if (s.key) (byKey.get(s.key) ?? byKey.set(s.key, []).get(s.key)).push(s);
  for (const r of rules) {
    const copies = byKey.get(r.key) ?? [];
    if (!copies.length) continue;
    const other = copies.filter((s) => norm(s.text) !== norm(r.text));
    add('rule-copy', `the rule ${r.key} is also a steer in ${copies.length} place(s)${other.length ? `, ${other.length} with other words` : ''}: the rule binds every workflow, so each copy is either the same rule twice or an older version of it`, copies.map(at), { end: copies.map(at), quotes: [`rule ${r.key}: "${clip(r.text, 120)}"`, ...other.slice(0, 1).map((s) => `${at(s)}: "${clip(s.text, 120)}"`)] });
    byKey.delete(r.key);
  }
  // drift: one issue for each set of workflows, with every key that differs among them.
  const driftBy = new Map();
  for (const [key, list] of byKey) {
    const places = [...new Set(list.map((s) => s.where))].sort();
    const texts = new Set(list.map((s) => norm(s.text)));
    if (places.length < 2 || texts.size < 2) continue;
    group(driftBy, places.join(' + '), { key, list });
  }
  for (const [places, keys] of driftBy) {
    const n = places.split(' + ').length;
    const where = n > 3 ? `${n} workflows (${places.split(' + ').slice(0, 3).join(', ')}, …)` : places;
    add('drift', `${keys.length} key(s) are live with different words in ${where}: a stage of each reads its own version: ${keys.slice(0, 8).map((k) => k.key).join(', ')}${keys.length > 8 ? ', …' : ''}`, keys.flatMap((k) => k.list.map(at)), { quotes: keys[0].list.slice(0, 2).map((s) => `${at(s)} [${keys[0].key}]: "${clip(s.text, 100)}"`) });
  }

  // restates, dead-ref and dropped-slice: what a steer says about the entries and slices of its own workflow.
  // dead-ref and dropped-slice are one issue for each dead entry or dropped slice, with every steer that names it.
  const deadBy = new Map();
  const droppedBy = new Map();
  for (const s of steers) {
    const own = ofWorkflow.get(s.where);
    const liveIds = new Set(own.live.map((e) => e.id));
    const named = new Set();
    for (const m of `${s.question ?? ''} ${s.text}`.matchAll(RESTATES)) {
      for (const id of m[1].match(DECISION) ?? []) {
        named.add(id);
        if (id !== s.id && liveIds.has(id) && !issues.some((x) => x.kind === 'restates' && x.entries[0] === at(s) && x.entries[1] === `${s.where}:${id}`)) add('restates', `${s.id} says it ${verbOf(m[0])} ${id}, and ${id} is still live: a stage reads both`, [at(s), `${s.where}:${id}`], { end: [`${s.where}:${id}`], quotes: [`${at(s)}: "${quote(s.text, m.index)}"`] });
      }
    }
    for (const id of new Set(s.text.match(DECISION) ?? [])) {
      if (id === s.id || named.has(id) || liveIds.has(id)) continue;
      const old = own.all.find((e) => e.id === id);
      if (old) group(deadBy, `${s.where}:${id}`, { s, old, q: quote(s.text, s.text.indexOf(id)) });
    }
    for (const r of own.w.roster.filter((x) => x.status === 'dropped')) {
      const i = s.text.indexOf(r.slug);
      if (r.slug.includes('-') && i >= 0 && s.slice !== r.slug) group(droppedBy, `${s.where}:${r.slug}`, { s, q: quote(s.text, i) });
    }
  }
  // One issue for each workflow: its steers that lean on dead entries, one line for each dead entry.
  const perWorkflow = (map) => { const w = new Map(); for (const [k, list] of map) group(w, k.split(':')[0], [k, list]); return w; };
  for (const [where, deads] of perWorkflow(deadBy)) {
    const lines = deads.map(([k, list]) => {
      const old = list[0].old;
      const how = old['ended-at'] || old['superseded-by'] === 'ended' ? `ended${old['ended-why'] ? `: ${clip(old['ended-why'], 80)}` : ''}` : `replaced by ${old['superseded-by']}`;
      return `${k.split(':')[1]} (${how}; "${clip(textOf(old), 70)}") ← ${list.map((x) => x.s.id).join(', ')}`;
    });
    const steersOf = [...new Set(deads.flatMap(([, list]) => list.map((x) => at(x.s))))];
    add('dead-ref', `${steersOf.length} live steer(s) of ${where} lean on ${deads.length} entr${deads.length === 1 ? 'y' : 'ies'} that ended or were replaced: each may say what no longer holds, or name an id of another workflow`, steersOf, { quotes: lines.slice(0, 8).concat(lines.length > 8 ? [`… ${lines.length - 8} more (--workflow ${where})`] : []) });
  }
  for (const [where, slices] of perWorkflow(droppedBy)) {
    const steersOf = [...new Set(slices.flatMap(([, list]) => list.map((x) => at(x.s))))];
    add('dropped-slice', `${steersOf.length} live steer(s) of ${where} name slices that were dropped: ${slices.map(([k, list]) => `${k.split(':')[1]} ← ${list.map((x) => x.s.id).join(', ')}`).slice(0, 6).join('; ')}`, steersOf);
  }

  // gone-file: a steer or a rule that names a file of the project that is not there.
  if (exists) {
    const seen = new Map();
    const look = (rel) => (seen.has(rel) ? seen.get(rel) : seen.set(rel, exists(rel)).get(rel));
    for (const s of steers) {
      const gone = [...new Set([...s.text.matchAll(PATH)].map((m) => m[1]))].filter((p) => !p.startsWith('.scratch/') && look(p) === false);
      if (gone.length) add('gone-file', `${s.id} names ${gone.length === 1 ? 'a file' : 'files'} that the project no longer has: ${gone.slice(0, 3).join(', ')}`, [at(s)], { quotes: [`${at(s)}: "${quote(s.text, s.text.indexOf(gone[0]))}"`] });
    }
  }

  // closed-scope: one issue for each workflow, with its steers of closed slices.
  const closedBy = new Map();
  for (const s of steers) {
    if (!s.slice) continue;
    const r = ofWorkflow.get(s.where).w.roster.find((x) => x.slug === s.slice);
    const why = !r ? 'not on the roster' : ['complete', 'skipped', 'dropped'].includes(r.status) ? r.status : null;
    if (why) (closedBy.get(s.where) ?? closedBy.set(s.where, []).get(s.where)).push({ s, why });
  }
  for (const [where, list] of closedBy) add('closed-scope', `${list.length} steer(s) of ${where} are scoped to slices that are closed or gone, so they bind nothing: ${[...new Set(list.map((x) => `${x.s.slice} (${x.why})`))].slice(0, 4).join(', ')}`, list.map((x) => at(x.s)), { end: list.map((x) => at(x.s)) });

  const order = ['plugin', 'rule-copy', 'restates', 'drift', 'dead-ref', 'gone-file', 'dropped-slice', 'closed-scope'];
  issues.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  issues.forEach((x, i) => { x.id = `I${i + 1}`; });
  return { rules: rules.length, steers, issues, workflows: [...ofWorkflow.keys()] };
}

/** The audit narrowed to one workflow: its steers, and the issues that name one of them. */
export function auditOf(a, slug) {
  const mine = (e) => e.startsWith(`${slug}:`);
  return { ...a, steers: a.steers.filter((s) => s.where === slug), issues: a.issues.filter((x) => x.entries.some(mine)), workflows: [slug] };
}

/** The ids of an issue to end, as the id list of decide end (`<slug>:D-n,...`). */
export const endList = (x) => x.end.join(',');

/**
 * The audit as text: only the issues, each with its entries, a quote or two, and the ids to end.
 * `steers`: then every steer of the scope, for the reading pass of one workflow.
 */
export function auditText(a, { steers = false } = {}) {
  const out = [`audit: ${a.rules} rule(s), ${a.steers.length} live steer(s) in ${a.workflows.length} workflow(s): ${a.issues.length} issue(s) that code finds. Conflicts of meaning and steers against the aims of the project are found by reading (reference/rules-audit.md).`];
  for (const x of a.issues) {
    out.push('', `${x.id} [${x.kind}] ${x.say}`);
    out.push(`   entries (${x.entries.length}): ${x.entries.length > 12 ? `${x.entries.slice(0, 12).join(', ')}, … (${x.entries.length - 12} more; --json lists all)` : x.entries.join(', ')}`);
    for (const q of x.quotes) out.push(`   ${q}`);
    if (x.end.length) out.push(`   to end (the id of decide end): ${x.end.length > 12 ? `the ${x.end.length} ids of --json` : endList(x)}`);
  }
  if (!a.issues.length) out.push('', 'no issue that code finds');
  if (steers) {
    let where = null;
    for (const s of [...a.steers].sort((x, y) => (x.where === y.where ? String(x.at).localeCompare(String(y.at)) : x.where.localeCompare(y.where)))) {
      if (s.where !== where) { where = s.where; out.push('', `## Steers of ${where} (for the reading pass; report only the issues)`); }
      out.push(`- ${s.id}${s.key ? ` ${s.key}` : ''}${s.slice ? ` [slice ${s.slice}]` : ''}${s.at ? ` (${String(s.at).slice(0, 10)})` : ''}: ${s.text}`);
    }
  }
  return out.join('\n');
}

/**
 * Whether a path of the project exists, for the gone-file check: null (not judged) when its first
 * folder is not a folder of the project, as in a path relative to a module or a records folder.
 */
export const existsIn = (projectRoot) => (rel) => (existsSync(join(projectRoot, rel.split('/')[0])) ? existsSync(join(projectRoot, rel)) : null);
