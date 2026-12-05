// The report of a scenario pass, and its comparison with the baseline.
//
// A candidate passes when every scenario reaches its end, the sums of questions, chores, words
// and lines over the scenarios are level with the baseline or lower, and no scenario spends more
// than 1.5 times the tokens or the wall time of its baseline run.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SCENARIOS_DIR } from './fixtures.mjs';

export const BASELINE_FILE = join(SCENARIOS_DIR, 'baseline.json');
export const LOAD = Object.freeze(['questions', 'chores', 'words', 'lines']);
export const CAP = 1.5;

export function readBaseline(file = BASELINE_FILE) {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
}

/** The baseline document of a pass: the version it ran and one row per host and scenario. */
export function baselineOf(results, { version = null, at = new Date().toISOString() } = {}) {
  return { version, at, results: results.map(({ transcripts, ...r }) => r) };
}

const sum = (rows, k) => rows.reduce((n, r) => n + (Number(r[k]) || 0), 0);

/** The comparison of a pass with the baseline: `{ pass, why[], sums }`. A host or a scenario with no baseline row is named, never passed. */
export function compare(baseline, results) {
  const why = [];
  const base = baseline?.results ?? [];
  const find = (r) => base.find((b) => b.id === r.id && b.host === r.host);
  for (const r of results) if (!r.ended) why.push(`${r.host} ${r.id}: did not reach its end`);
  const paired = results.filter(find);
  for (const r of results.filter((x) => !find(x))) why.push(`${r.host} ${r.id}: no baseline run`);
  const sums = Object.fromEntries(LOAD.map((k) => [k, { baseline: sum(paired.map(find), k), now: sum(paired, k) }]));
  for (const k of LOAD) if (sums[k].now > sums[k].baseline) why.push(`${k} rose from ${sums[k].baseline} to ${sums[k].now}`);
  for (const r of paired) {
    const b = find(r);
    for (const k of ['tokens', 'wallMs']) if (b[k] && r[k] > CAP * b[k]) why.push(`${r.host} ${r.id}: ${k} ${r[k]} is over ${CAP} times the baseline ${b[k]}`);
  }
  return { pass: why.length === 0, why, sums };
}

/** The table of a pass, one row per host and scenario. */
export function table(results) {
  const lines = ['| host | scenario | ended | stages | questions | chores | words | lines | reports | wall s | tokens |', '|---|---|---|---|---|---|---|---|---|---|---|'];
  for (const r of results) {
    lines.push(`| ${r.host} | ${r.id} | ${r.ended ? 'yes' : 'no'} | ${r.stagesEnded} | ${r.questions} | ${r.chores} | ${r.words} | ${r.lines} | ${r.reports} | ${Math.round((r.wallMs ?? 0) / 1000)} | ${r.tokens} |`);
  }
  return lines.join('\n');
}
