// The audit of the rules of a project and the live steers of its workflows (`wf.mjs rule audit`).
//
// Rules and steers pile up: a steer of last month can say the opposite of a rule of this week,
// two packets can hold the same key with different answers, and a steer can ask for what the
// plugin no longer does. Code finds what it can check, as flags; the session reads the rest and
// judges each pair that cannot both be followed (reference/rules-audit.md). The person then
// chooses what to end: `rule end` and `decide end`, both through wf_person.
//
// The flags:
//   restates     a later live entry says it supersedes, replaces, refines or overrules an entry that is still live
//   same-key     one key is live in more than one place (a rule and a steer, or the steers of two workflows) with different text
//   plugin       the text asks for what the plugin now does another way (PLUGIN_NOW)
//   closed-scope a steer scoped to a slice that is closed, dropped or gone: it binds nothing
import { decisionsOf, liveDecisions } from './decisions.mjs';

/**
 * What the plugin does now, where an older steer or rule may ask for something else. Each row is
 * a pattern of the older ask, what the plugin does now, and the reference that says so.
 */
export const PLUGIN_NOW = [
  {
    id: 'verify-red-to-implement',
    ask: /\b(?:back|route[sd]?|send[s]?|sent|return(?:s|ed)?)\b[^.]{0,40}\bimplement\b/i,
    now: 'The stage that finds a red fixes it: a red that verify finds is fixed in verify (a further verify when its fix rounds run out), never sent back to implement.',
    ref: 'verify.md, "Adaptive routing"',
  },
  {
    id: 'tests-at-each-step',
    ask: /\b(?:each|every|after (?:a|each|every)|per)\s+(?:plan\s+)?step\b[^.]{0,80}\b(?:tests?|suite|guard set|guards|end run|full run)\b|\b(?:tests?|suite|guard set|guards)\b[^.]{0,60}\b(?:at|after|in) (?:each|every) step\b|\bstep that changes\b[^.]{0,120}\bruns?\b/i,
    now: 'A step only writes: it runs format, lint and type checks; the tests, guard sets and measured runs run once, at the end of the stage, on the final code.',
    ref: '_workflow-rules.md, "A step only writes"',
  },
  {
    id: 'red-never-carried',
    ask: /\b(?:never|not|cannot|can't|no)\b[^.]{0,20}\bcarr(?:y|ied|ies)\b[^.]{0,40}\bred|\bred\b[^.]{0,40}\b(?:never|not|cannot|can't)\b[^.]{0,20}\bcarr(?:y|ied)/i,
    now: 'A red may be carried to a later open slice that has its own work in that code (step check --carry-to); that slice owes it, and its verify does not pass before.',
    ref: 'implement/_steps.md, the carried reds',
  },
];

const RESTATES = /\b(?:supersed(?:e|es|ing)|replac(?:e|es|ing)|refin(?:e|es|ing)|overrul(?:e|es|ing)|overrid(?:e|es|ing))\b(?:\s+(?:the|its|my|his|her|their|steers?|entry|entries|answers?|decisions?|rules?|earlier|older))*\s+((?:D-\d+(?:\s*(?:,|and|&)\s*)?)+)/gi;
const VERBS = { supersed: 'supersedes', replac: 'replaces', refin: 'refines', overrul: 'overrules', overrid: 'overrides' };
const verbOf = (m) => VERBS[Object.keys(VERBS).find((k) => m.toLowerCase().startsWith(k))] ?? 'restates';
const clip = (s, n) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s));
const textOf = (e) => String(e.answer ?? '').trim();

/**
 * The audit of one project.
 *
 * @param {{ key: string, text: string, check?: string, at?: string }[]} rules the live rules of the project
 * @param {{ slug: string, dir: string, open: boolean, roster: { slug: string, status: string }[] }[]} workflows
 * @param {object} [o]
 * @param {boolean} [o.all] the steers of closed workflows too
 * @param {(dir: string) => object[]} [o.live] the live entries of a workflow
 */
export function auditRules(rules, workflows, { all = false, live = (dir) => liveDecisions(decisionsOf(dir)) } = {}) {
  const steers = [];
  const byWorkflow = new Map();
  for (const w of workflows) {
    if (!all && !w.open) continue;
    let entries = [];
    try { entries = live(w.dir); } catch { entries = []; }
    byWorkflow.set(w.slug, entries);
    for (const e of entries.filter((x) => x.kind === 'steer')) {
      steers.push({ where: w.slug, id: e.id, key: e.key ?? null, at: e.at ?? null, by: e.by ?? null, slice: e.scope?.slice ?? null, packet: e.scope?.packet ?? null, text: textOf(e), question: e.question ?? null });
    }
  }
  const flags = [];
  // restates: a live entry that says it supersedes a live entry of the same workflow.
  for (const s of steers) {
    for (const m of `${s.question ?? ''} ${s.text}`.matchAll(RESTATES)) {
      for (const id of m[1].match(/D-\d+/g) ?? []) {
        if (id === s.id) continue;
        const old = (byWorkflow.get(s.where) ?? []).find((e) => e.id === id);
        if (old) flags.push({ flag: 'restates', entries: [`${s.where} ${s.id}`, `${s.where} ${id}`], say: `${s.id} says it ${verbOf(m[0])} ${id}, and ${id} is still live: both bind every stage that reads them` });
      }
    }
  }
  for (const r of rules) {
    for (const m of `${r.text}`.matchAll(RESTATES)) {
      for (const id of m[1].match(/D-\d+/g) ?? []) {
        const live = steers.filter((s) => s.id === id);
        for (const s of live) flags.push({ flag: 'restates', entries: [`rule ${r.key}`, `${s.where} ${id}`], say: `the rule ${r.key} names ${id} as an entry it replaces or refines, and ${id} is still live in ${s.where}` });
      }
    }
  }
  // same-key: a rule and a steer, or the steers of two workflows, with one key and other text.
  const keyed = new Map();
  for (const r of rules) keyed.set(r.key, [{ at: `rule ${r.key}`, text: r.text }]);
  for (const s of steers) if (s.key) (keyed.get(s.key) ?? keyed.set(s.key, []).get(s.key)).push({ at: `${s.where} ${s.id}`, text: s.text });
  for (const [key, list] of keyed) {
    if (list.length < 2) continue;
    const texts = new Set(list.map((x) => x.text.replace(/\s+/g, ' ').trim()));
    if (texts.size > 1) flags.push({ flag: 'same-key', entries: list.map((x) => x.at), say: `the key ${key} is live in ${list.length} places with ${texts.size} different texts` });
  }
  // plugin: the text asks for what the plugin does another way now.
  const asks = [...rules.map((r) => ({ at: `rule ${r.key}`, text: r.text })), ...steers.map((s) => ({ at: `${s.where} ${s.id}`, text: s.text }))];
  for (const a of asks) {
    for (const p of PLUGIN_NOW) {
      const m = p.ask.exec(a.text);
      if (m) flags.push({ flag: 'plugin', entries: [a.at], say: `"${clip(m[0], 90)}" — the plugin now: ${p.now} (${p.ref})`, rule: p.id });
    }
  }
  // closed-scope: a steer of a slice that is closed, dropped or not on the roster.
  for (const s of steers) {
    if (!s.slice) continue;
    const w = workflows.find((x) => x.slug === s.where);
    const r = w?.roster.find((x) => x.slug === s.slice);
    if (!r) flags.push({ flag: 'closed-scope', entries: [`${s.where} ${s.id}`], say: `scoped to the slice ${s.slice}, which is not on the roster of ${s.where}` });
    else if (['complete', 'skipped', 'dropped'].includes(r.status)) flags.push({ flag: 'closed-scope', entries: [`${s.where} ${s.id}`], say: `scoped to the slice ${s.slice}, which is ${r.status}: it binds nothing now` });
  }
  // One flag of a kind on one set of entries.
  const seen = new Set();
  const unique = flags.filter((x) => { const k = `${x.flag}|${x.entries.join('+')}|${x.rule ?? ''}`; if (seen.has(k)) return false; seen.add(k); return true; });
  return { rules, steers, flags: unique, workflows: workflows.filter((w) => all || w.open).map((w) => w.slug) };
}

/** The audit narrowed to one workflow: its steers, the rules, and the flags that touch it. */
export function auditOf(a, slug) {
  const touches = (e) => e.startsWith('rule ') || e.startsWith(`${slug} `);
  return { ...a, steers: a.steers.filter((s) => s.where === slug), flags: a.flags.filter((x) => x.entries.some((e) => e.startsWith(`${slug} `)) && x.entries.every(touches) || x.entries.some((e) => e.startsWith(`${slug} `))), workflows: [slug] };
}

/**
 * The audit as text: the flags, each with the text of the entries it names (each entry once).
 * `full`: then every rule and every steer in scope, for the reading pass.
 */
export function auditText(a, { full = false } = {}) {
  const out = [`audit: ${a.rules.length} rule(s), ${a.steers.length} live steer(s) in ${a.workflows.length} workflow(s), ${a.flags.length} flag(s)`];
  const order = ['restates', 'same-key', 'plugin', 'closed-scope'];
  const textAt = new Map([...a.rules.map((r) => [`rule ${r.key}`, r.text]), ...a.steers.map((s) => [`${s.where} ${s.id}`, `${s.key ? `[${s.key}] ` : ''}${s.text}`])]);
  const shown = new Set();
  out.push('', '## Flags (found by code; the conflicts that only reading finds are not here)');
  for (const f of order) {
    for (const x of a.flags.filter((y) => y.flag === f)) {
      out.push(`- ${x.flag}: ${x.entries.join(' + ')} — ${x.say}`);
      for (const e of x.entries) {
        if (shown.has(e) || !textAt.has(e)) continue;
        shown.add(e);
        out.push(`    ${e}: ${clip(textAt.get(e), full ? 4000 : 400)}`);
      }
    }
  }
  if (!a.flags.length) out.push('- none');
  if (!full) {
    const per = new Map();
    for (const s of a.steers) per.set(s.where, (per.get(s.where) ?? 0) + 1);
    out.push('', '## Steers by workflow (read one with --workflow <slug>, every one with --full)');
    for (const [w, n] of [...per].sort((x, y) => y[1] - x[1])) out.push(`- ${w}: ${n}`);
    out.push('', `## Rules of the project`);
    for (const r of a.rules) out.push(`- rule ${r.key}: ${clip(r.text, 400)}`);
    return out.join('\n');
  }
  out.push('', '## Rules of the project');
  for (const r of a.rules) out.push(`- rule ${r.key}${r.at ? ` (${String(r.at).slice(0, 10)})` : ''}: ${r.text}${r.check ? ` [check: ${r.check}]` : ''}`);
  if (!a.rules.length) out.push('- none');
  let where = null;
  for (const s of [...a.steers].sort((x, y) => (x.where === y.where ? String(x.at).localeCompare(String(y.at)) : x.where.localeCompare(y.where)))) {
    if (s.where !== where) { where = s.where; out.push('', `## Steers of ${where}`); }
    out.push(`- ${s.id}${s.key ? ` ${s.key}` : ''}${s.slice ? ` [slice ${s.slice}]` : ''}${s.at ? ` (${String(s.at).slice(0, 10)})` : ''}: ${s.text}`);
  }
  return out.join('\n');
}
