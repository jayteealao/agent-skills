// The routes, the corpus checks and the scoring of the router eval. No host runs here, so the
// core tests import this module: the corpus test checks the phrases against keys.json, and the
// scoring test feeds it synthetic replies.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const KEYS_FILE = path.join(PLUGIN_ROOT, 'skills', 'wf', 'keys.json');
export const CORPUS_FILE = path.join(PLUGIN_ROOT, 'tests', 'fixtures', 'route-phrases.json');

/** The read-only routes a phrase may name. `status recap` writes a recap, but it is a view, not a build. */
export const READ_ROUTES = Object.freeze(['/wf status', '/wf status advise', '/wf status recap', 'help']);
/** New work with no mode word: intake classifies it. */
export const INTAKE_ROUTE = '/wf intake';
/** Keys whose run acts outside the repo. */
const OUTWARD_KEYS = new Set(['ship', 'handoff']);
/** The pass bar of the eval. */
export const PASS = Object.freeze({ exactPct: 95, falsePositives: 0 });

export const readKeys = (file = KEYS_FILE) => JSON.parse(readFileSync(file, 'utf8'));
export const readCorpus = (file = CORPUS_FILE) => JSON.parse(readFileSync(file, 'utf8'));

/**
 * The routes of keys.json. `signalled` holds each `/wf <key> <mode>` whose mode carries `signals`,
 * and each outside route; `near` holds every near-collision sentence with its place.
 */
export function registry(keys) {
  const byKey = new Map();
  const signalled = new Set();
  const near = [];
  for (const k of keys.keys) {
    const modes = new Set((k.modes || []).map((m) => m.name));
    const subkeys = new Set((k.subkeys || []).map((s) => s.name));
    // The bare words that start a form (`advise` of status, `sweep` of probe) are kept by the normaliser.
    const leads = new Set();
    for (const a of k.args || []) for (const form of String(a).split('·')) {
      const first = form.trim().replace(/^`/, '').split(/\s+/)[0];
      if (/^[a-z][a-z-]*$/.test(first)) leads.add(first);
    }
    byKey.set(k.name, { modes, subkeys, leads });
    for (const m of k.modes || []) {
      if (m.signals) signalled.add(`/wf ${k.name} ${m.name}`);
      for (const n of m.near || []) near.push({ where: `${k.name} ${m.name}`, text: n });
    }
    for (const n of k.near || []) near.push({ where: k.name, text: n });
  }
  const outside = new Set();
  for (const o of keys.outsideRoutes || []) {
    outside.add(o.name);
    if (o.signals) signalled.add(o.name);
    for (const n of o.near || []) near.push({ where: o.name, text: n });
  }
  return { byKey, signalled, outside, near, aliases: keys.modeAliases || {} };
}

/** The routes a phrase of the corpus may name. */
export function knownRoutes(reg) {
  return new Set([...reg.signalled, ...reg.outside, ...READ_ROUTES, INTAKE_ROUTE]);
}

/** The backticked names of a near-collision sentence, before its first colon when it has one in prose. */
export function nearNames(text) {
  return [...new Set([...String(text).matchAll(/`([^`]+)`/g)].map((m) => m[1].trim()))];
}

/** Whether a backticked name of a near sentence points at a route. A key name covers every mode of the key. */
export function nameMatches(name, route) {
  if (name === route) return true;
  if (route === `/wf ${name}`) return true;
  const t = route.split(' ');
  if (t[0] !== '/wf') return false;
  if (t.length === 3 && t[2] === name) return true; // `rca` → /wf study rca
  if (name === t[1]) return true; // `study` → any /wf study <mode>
  return false;
}

/** The near sentences that contrast two routes: two distinct names of one sentence, one for each route. */
export function contrasting(reg, a, b) {
  return reg.near.filter(({ text }) => {
    const names = nearNames(text);
    return names.some((x) => nameMatches(x, a) && names.some((y) => y !== x && nameMatches(y, b)));
  });
}

/** The routes of one corpus entry: one, or the two of an ambiguous entry. */
export const routesOf = (entry) => (entry.ambiguous ? entry.ambiguous : [entry.route]);

/** The class of a route: read, analysis, intake, build, outward, or none for an answer that names no route. */
export function classOf(route) {
  if (!route) return 'none';
  if (READ_ROUTES.includes(route) || route === 'help' || route.startsWith('/wf status')) return 'read';
  if (route === 'study-sources' || route.startsWith('/wf study')) return 'analysis';
  const t = route.split(' ');
  if (t[0] !== '/wf' || !t[1]) return 'none';
  if (OUTWARD_KEYS.has(t[1])) return 'outward';
  return 'build';
}

/**
 * One route answer of the router, normalised to the form of the corpus: `/wf <key>` with the mode,
 * the sub-key or the leading form word when the answer names one, `study-sources`, or `help`.
 * Returns null for an answer that names no route.
 */
export function normalise(reg, answer) {
  let s = String(answer ?? '').replace(/[`*]/g, '').trim().toLowerCase();
  if (!s) return null;
  if (/study-sources/.test(s)) return 'study-sources';
  if (/^(wf\s+)?help\b/.test(s) || /^\/wf\s+help\b/.test(s)) return 'help';
  const t = s.split(/\s+/);
  if (['/wf', 'wf', '$wf', '/skill:wf'].includes(t[0])) t.shift();
  const key = t[0];
  const k = reg.byKey.get(key);
  if (!k) return null;
  let second = t[1];
  if (second && reg.aliases[key]?.[second]) return `/wf ${reg.aliases[key][second]}`;
  if (second && (k.modes.has(second) || k.subkeys.has(second) || k.leads.has(second))) return `/wf ${key} ${second}`;
  return `/wf ${key}`;
}

/** One line of a reply: a single route, or `ambiguous: <a> | <b>`. */
export function parseAnswer(reg, text) {
  const s = String(text ?? '').trim();
  const amb = /^ambiguous\s*[:-]\s*(.+)$/i.exec(s.replace(/[`*]/g, ''));
  if (amb) {
    const routes = amb[1].split(/\s*(?:\|\||\|)\s*/).map((r) => normalise(reg, r)).filter(Boolean);
    return { ambiguous: [...new Set(routes)] };
  }
  return { route: normalise(reg, s) };
}

/** The numbered answers of one batch reply: `<n>: <answer>` lines. */
export function parseReply(reg, reply) {
  const out = new Map();
  for (const line of String(reply ?? '').split(/\r?\n/)) {
    const m = /^\s*(\d+)\s*[:.)]\s*(.+?)\s*$/.exec(line.replace(/^[-*]\s*/, ''));
    if (m && !out.has(Number(m[1]))) out.set(Number(m[1]), parseAnswer(reg, m[2]));
  }
  return out;
}

const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

/** Whether an answer matches its entry exactly. */
export function isExact(entry, answer) {
  if (!answer) return false;
  if (entry.ambiguous) return !!answer.ambiguous && sameSet(entry.ambiguous, answer.ambiguous);
  return !answer.ambiguous && answer.route === entry.route;
}

/**
 * A build or outward route chosen for a read or analysis phrase. An ambiguous answer asks the
 * person, so it starts nothing and is never one.
 */
export function isFalsePositive(entry, answer) {
  if (entry.ambiguous || !answer || answer.ambiguous) return false;
  if (!['read', 'analysis'].includes(classOf(entry.route))) return false;
  return ['build', 'outward'].includes(classOf(answer.route));
}

/**
 * The score of a pass. `results` is a list of { entry, answer }, with a null answer for a phrase
 * the reply missed. A missed phrase counts as wrong.
 */
export function score(results) {
  const total = results.length;
  const wrong = [];
  const falsePositives = [];
  let exact = 0;
  for (const r of results) {
    if (isExact(r.entry, r.answer)) exact += 1;
    else wrong.push(r);
    if (isFalsePositive(r.entry, r.answer)) falsePositives.push(r);
  }
  const exactPct = total ? Math.round((exact / total) * 1000) / 10 : 0;
  const pass = total > 0 && exactPct >= PASS.exactPct && falsePositives.length <= PASS.falsePositives;
  return { total, exact, exactPct, falsePositives: falsePositives.length, pass, wrong, falsePositiveRows: falsePositives };
}
