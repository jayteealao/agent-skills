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
//   list-copy     a packet steer holds the key or the words of a list steer of its list
//   copied-steer  the person's same words are a steer in three or more workflows: one list steer or one rule says it once
//   fold-stale    a steer folded into the shape of a packet ended or was replaced: the shape still says it
//
// A copy that campaign open or a board write makes (a steer with a source, from the brainstorm) is
// the list's own copy, not the person's words said again: it is never a copied-steer. A rule or a
// list steer of one list is compared only with the workflows of that list.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { cleanScope, decisionsOf, liveDecisions } from './decisions.mjs';
import { COPY_LIMIT, copyText, isGapSteer, oneTimeText } from './packet-scope.mjs';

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
 * @param {{ slug: string, dir: string, open: boolean, roster: { slug: string, status: string }[], list?: string|null, packet?: string|null }[]} workflows
 *   `list`: the brainstorm whose list the workflow is in (a brainstorm is in its own list); `packet`: its packet key
 * @param {object} [o]
 * @param {boolean} [o.all] the steers of closed workflows too
 * @param {(dir: string) => object[]} [o.entries] every entry of a workflow, live or not
 * @param {(rel: string) => boolean} [o.exists] whether a path of the project exists; null skips gone-file
 * @param {(w: object) => { stale: object[], packet: { source: string } | null } | null} [o.fold] the fold state of a packet; null skips fold-stale
 * @param {(list: string) => number|null} [o.livePackets] the packets of a list that are not done or dropped (its board); null counts the open packet workflows
 */
export function auditRules(rules, workflows, { all = false, entries = (dir) => decisionsOf(dir, { all: true }), exists = null, fold = null, livePackets = null } = {}) {
  const steers = [];
  const ofWorkflow = new Map();
  for (const w of workflows) {
    if (!all && !w.open) continue;
    let list = [];
    try { list = entries(w.dir) ?? []; } catch { list = []; }
    const live = liveDecisions(list);
    ofWorkflow.set(w.slug, { all: list, live, w });
    for (const e of live.filter((x) => x.kind === 'steer')) {
      const ofList = cleanScope(e.scope).list ?? null;
      steers.push({
        where: w.slug, id: e.id, key: e.key ?? null, by: e.by ?? null, packet: w.packet ?? null, at: e.at ?? null, slice: e.scope?.slice ?? null, text: textOf(e), question: e.question ?? null,
        // The list it binds, a list steer of its brainstorm, or a copy that open or the board made.
        list: ofList ?? w.list ?? null, listSteer: Boolean(ofList), copy: !ofList && e.stage === 'brainstorm' && typeof e.source === 'string' && e.source.trim() !== '', gap: isGapSteer(e),
      });
    }
  }
  const at = (s) => `${s.where}:${s.id}`;
  const issues = [];
  const add = (kind, say, list, { end = [], quotes = [], subject = null } = {}) => issues.push({ kind, say, entries: list, end, quotes, ...(subject ? { subject } : {}) });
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
  const same = (a, b) => norm(a).toLowerCase() === norm(b).toLowerCase();
  // A steer that an issue of a copy already names is not judged again by drift or copied-steer.
  const handled = new Set();
  for (const r of rules) {
    // A rule of one list binds only the workflows of that list.
    const copies = steers.filter((s) => !handled.has(s) && (!r.list || s.list === r.list) && ((s.key && s.key === r.key) || (s.text && same(s.text, r.text))));
    if (!copies.length) continue;
    const other = copies.filter((s) => !same(s.text, r.text));
    const binds = r.list ? `every workflow of the list ${r.list}` : 'every workflow';
    add('rule-copy', `the rule ${r.key}${r.list ? ` (list ${r.list})` : ''} is also a steer in ${copies.length} place(s)${other.length ? `, ${other.length} with other words` : ''}: the rule binds ${binds}, so each copy is either the same rule twice or an older version of it`, copies.map(at), { end: copies.map(at), quotes: [`rule ${r.key}: "${clip(r.text, 120)}"`, ...other.slice(0, 1).map((s) => `${at(s)}: "${clip(s.text, 120)}"`)] });
    for (const s of copies) handled.add(s);
  }
  // list-copy: a steer of a packet (or of a workflow of the list) with the key or the words of a list
  // steer. The list steer binds every packet of its list, read live by each brief: the packet's own
  // entry is the same steer twice or an older version of it. One issue for each list.
  const listCopies = new Map();
  for (const l of steers.filter((x) => x.listSteer)) {
    for (const s of steers) {
      if (s === l || s.listSteer || handled.has(s) || s.list !== l.list) continue;
      if (!((l.key && s.key === l.key) || (s.text && same(s.text, l.text)))) continue;
      group(listCopies, l.list, { l, s });
      handled.add(s);
    }
  }
  for (const [list, pairs] of listCopies) {
    const ofList = [...new Set(pairs.map((p) => at(p.l)))];
    const other = pairs.filter((p) => !same(p.s.text, p.l.text));
    const keys = [...new Set(pairs.map((p) => p.l.key ?? p.l.id))];
    add('list-copy', `${pairs.length} steer(s) of workflows of the list ${list} repeat ${ofList.length} list steer(s) of it (${keys.slice(0, 6).join(', ')}${keys.length > 6 ? ', …' : ''})${other.length ? `, ${other.length} with other words` : ''}: the list steer binds every packet, so each copy is the same steer twice or an older version of it. A packet that needs other words keeps its steer under a key of its own`, [...ofList, ...pairs.map((p) => at(p.s))], { end: pairs.map((p) => at(p.s)), quotes: [`${at(pairs[0].l)} (list steer): "${clip(pairs[0].l.text, 100)}"`, ...(other[0] ? [`${at(other[0].s)}: "${clip(other[0].s.text, 100)}"`] : [])] });
  }
  const byKey = new Map();
  for (const s of steers) if (s.key && !handled.has(s)) group(byKey, s.key, s);
  // copied-steer: the person's same words live in three or more workflows, one entry in each. One
  // entry says it once: a list steer (decide add --list <brainstorm>) for what to build, a rule (rule
  // add, with --list for one list) for how the work runs. The copies that open made of a steer of the
  // whole brainstorm are the list's own (campaign scope-report turns them into one list steer), and a
  // list steer is the one place: neither is counted.
  const byText = new Map();
  // A steer that holds an audit finding is not a copy: scope-migrate makes it a packet finding.
  for (const s of steers) if (!s.slice && s.text && !s.copy && !s.listSteer && !s.gap && !handled.has(s)) group(byText, copyText(s.text), s);
  // Within one list, every such steer is one issue: campaign scope-report shows each as a list steer
  // or a rule of the list, and scope-migrate moves them on the person's answer and ends the copies
  // itself, so the issue names nothing to end. Across lists, one issue for each text.
  const inList = new Map();
  // As campaign scope-migrate judges a group (copyGroups): one list entry only for a group in half or
  // more of the open packets of its list; a group among a few packets (as after a split) is theirs,
  // not an issue; a steer of one night's run is over.
  // The live packets of a list are those of its board (livePackets), not only the opened ones; the
  // copies count in the open workflows alone, so --all and --workflow judge a group as the whole audit does.
  const openPackets = new Map();
  for (const w of workflows) if (w.open && w.packet && w.list) openPackets.set(w.list, (openPackets.get(w.list) ?? 0) + 1);
  const wideIn = (list) => Math.max(COPY_LIMIT, Math.ceil((livePackets?.(list) ?? openPackets.get(list) ?? 0) / 2));
  const openSlugs = new Set(workflows.filter((w) => w.open).map((w) => w.slug));
  const liveIn = (ss) => new Set(ss.filter((s) => s.packet && openSlugs.has(s.where)).map((s) => s.where)).size;
  for (const list of byText.values()) {
    const places = [...new Set(list.map((s) => s.where))];
    if (places.length < COPY_LIMIT) continue;
    for (const s of list) handled.add(s);
    const lists = [...new Set(list.map((s) => s.list))];
    // What scope-migrate takes: the person's steers in COPY_LIMIT or more packets of the list.
    const moved = list.filter((s) => s.by === 'person' && s.packet);
    const oneNight = oneTimeText(list[0].text, list.find((s) => s.key)?.key);
    if (lists.length === 1 && lists[0] && !oneNight && liveIn(list) < wideIn(lists[0])) continue;
    if (lists.length === 1 && lists[0] && new Set(moved.map((s) => s.where)).size >= COPY_LIMIT && (oneNight || liveIn(moved) >= wideIn(lists[0]))) { group(inList, lists[0], moved); continue; }
    // One list, but not the person's words in 3 packets (an agent wrote some): scope-migrate leaves them.
    const one = lists.length === 1 && lists[0] ? lists[0] : null;
    const how = one
      ? `record it once in the list ${one}: a list steer (decide add --list ${one}) for what to build, or a rule of the list (rule add --list ${one}) for how the work runs`
      : 'record it once: a rule of the project (rule add) when it binds every workflow, or a list steer of each list (decide add --list <brainstorm>)';
    add('copied-steer', `the same steer was said in ${places.length} workflows${one ? '' : ' of more than one list'}${list[0].key ? ` [${list[0].key}]` : ''}: ${how}; then end these, which it replaces`, list.map(at), { end: list.map(at), quotes: [`${at(list[0])}: "${clip(list[0].text, 120)}"`] });
  }
  for (const [one, groups] of inList) {
    const keys = groups.map((g) => g[0].key ?? at(g[0]));
    const nights = groups.filter((g) => oneTimeText(g[0].text, g[0].key)).length;
    add('copied-steer', `${groups.length} steer(s) were each said again in 3 or more workflows of the list ${one} (${keys.slice(0, 6).join(', ')}${keys.length > 6 ? ', …' : ''}): ${nights === groups.length ? "each was for one night's run, which is over: scope-migrate ends them." : `${nights ? `${nights} of them for one night's run, which are over; ` : ''}each other should be said once, as a list steer or a rule of the list.`} campaign scope-report ${one} shows what each becomes (one entry of the list, or kept in its packets when they are a few); campaign scope-migrate ${one}, on the person's answer, moves them and ends the copies. End nothing by hand first`, groups.flat().map(at), { quotes: groups.slice(0, 2).map((g) => `${at(g[0])} (and ${g.length - 1} more): "${clip(g[0].text, 100)}"`) });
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

  // fold-stale: a packet whose shape says a steer that has since ended or been replaced. The shape
  // is read before the live steers, so a stage follows the old words until the shape is rewritten.
  if (fold) {
    for (const w of workflows) {
      if ((!all && !w.open) || !w.packet) continue;
      let st = null;
      try { st = fold(w); } catch { st = null; }
      if (!st?.stale?.length) continue;
      const ids = st.stale.map((e) => (e.from === 'list' ? `${st.packet?.source ?? w.list}:${e.id}` : `${w.slug}:${e.id}`));
      add('fold-stale', `the shape of ${w.slug} folds in ${ids.length} steer(s) that ended or were replaced since: rewrite the lines of the shape that say them, then fold again (packet fold)`, ids, { subject: w.slug, quotes: st.stale.slice(0, 2).map((e, i) => `${ids[i]}: "${clip(textOf(e), 100)}"`) });
    }
  }

  const order = ['plugin', 'rule-copy', 'list-copy', 'copied-steer', 'restates', 'drift', 'fold-stale', 'dead-ref', 'gone-file', 'dropped-slice', 'closed-scope'];
  issues.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  issues.forEach((x, i) => { x.id = `I${i + 1}`; });
  const lists = Object.fromEntries(workflows.map((w) => [w.slug, w.list ?? null]));
  return { rules: rules.length, ruleLists: rules.map((r) => r.list ?? null), lists, steers, issues, workflows: [...ofWorkflow.keys()] };
}

/**
 * The audit narrowed to one workflow: its steers, the list steers that bind it (a packet reads the
 * list steers of its list live), and the issues that name one of them. The rule count is of the rules
 * that bind it.
 */
export function auditOf(a, slug) {
  const list = a.lists?.[slug] ?? null;
  const binds = (s) => s.where === slug || (list && s.listSteer && s.list === list);
  const steers = a.steers.filter(binds);
  const ids = new Set(steers.map((s) => `${s.where}:${s.id}`));
  const rules = a.ruleLists ? a.ruleLists.filter((l) => !l || l === list).length : a.rules;
  // A list-copy or fold-stale issue names a list steer too, but it is of the packets it names: another packet's is not this one's.
  const mine = (e) => e.startsWith(`${slug}:`);
  const shows = (x) => (x.kind === 'fold-stale' ? x.subject === slug : x.entries.some(mine) || (x.kind !== 'list-copy' && x.entries.some((e) => ids.has(e))));
  return { ...a, rules, steers, issues: a.issues.filter(shows), workflows: [slug] };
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
      if (s.where !== where) {
        where = s.where;
        const listOf = a.workflows.length === 1 && a.workflows[0] !== where && s.listSteer;
        out.push('', listOf ? `## List steers of ${s.list} (they bind ${a.workflows[0]}, read live by its brief; for the reading pass)` : `## Steers of ${where} (for the reading pass; report only the issues)`);
      }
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
