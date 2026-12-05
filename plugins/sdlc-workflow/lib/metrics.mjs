// `status metrics [period in words]`: the delivery metrics of a project over a period, read-only.
//
// It reads what the records already hold, through the record access (so a linked project reads
// its clone): the index of each workflow (lib/workflow-index.mjs), the stage records, the slice
// checks (lib/slice-checks.mjs fixRounds), the cost ledger (lib/cost-ledger.mjs) and the driver
// journal. Each metric names its source. A metric with no evidence on disk is "not available",
// with the reason; stage times never stand in for deployment frequency, change failure rate or
// time to restore.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { aggregateCost, readCostRows } from './cost-ledger.mjs';
import { INDEX_NAME, frontmatterOfDoc, listDocs } from './records.mjs';
import { workflowsRoot } from './records-root.mjs';
import { fixRounds } from './slice-checks.mjs';

const DAY = 86_400_000;
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const UNITS = { day: 1, days: 1, week: 7, weeks: 7, month: 30, months: 30 };
export const DEFAULT_DAYS = 30;

/** The causes of a partial verify, as `partial-cause` of `06-verify-<slice>.md` names them. */
export const PARTIAL_CAUSES = Object.freeze(['runtime-evidence-deferred', 'environment', 'accepted-failure', 'flaky-test', 'out-of-scope', 'other']);

const isoDay = (t) => new Date(t).toISOString().slice(0, 10);
const time = (v) => { const t = Date.parse(String(v ?? '')); return Number.isFinite(t) ? t : null; };

/**
 * A period in words: "last 30 days", "last 2 weeks", "since November", "since 2026-11-01",
 * "this month", "last month". Nothing gives the last 30 days. `{ from, to, label }` in ms, or
 * `{ error }`.
 */
export function parsePeriod(words, now = Date.now()) {
  const w = String(words ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const today = new Date(now);
  const monthStart = (y, m) => Date.UTC(y, m, 1);
  if (!w) return { from: now - DEFAULT_DAYS * DAY, to: now, label: `the last ${DEFAULT_DAYS} days` };
  let m = /^(?:the )?(?:last|past) (\d+) (days?|weeks?|months?)$/.exec(w);
  if (m) return { from: now - Number(m[1]) * UNITS[m[2]] * DAY, to: now, label: `the last ${m[1]} ${m[2]}` };
  m = /^(?:the )?(?:last|past) (day|week|month)$/.exec(w);
  if (m && m[1] !== 'month') return { from: now - UNITS[m[1]] * DAY, to: now, label: `the last ${m[1]}` };
  if (w === 'this month') return { from: monthStart(today.getUTCFullYear(), today.getUTCMonth()), to: now, label: 'this month' };
  if (w === 'last month' || w === 'the last month') {
    const y = today.getUTCFullYear(); const mo = today.getUTCMonth();
    return { from: monthStart(mo ? y : y - 1, mo ? mo - 1 : 11), to: monthStart(y, mo), label: 'last month' };
  }
  m = /^since (.+)$/.exec(w);
  if (m) {
    const at = MONTHS.findIndex((n) => n === m[1] || n.slice(0, 3) === m[1]);
    if (at >= 0) {
      const y = today.getUTCFullYear() - (at > today.getUTCMonth() ? 1 : 0);
      return { from: monthStart(y, at), to: now, label: `since ${MONTHS[at][0].toUpperCase()}${MONTHS[at].slice(1)} ${y}` };
    }
    const t = time(m[1]);
    if (t !== null && t <= now) return { from: t, to: now, label: `since ${isoDay(t)}` };
  }
  return { error: `"${words}" is not a period: say "last 30 days", "last 2 weeks", "since November", "since 2026-11-01", "this month" or "last month"` };
}

function workflowDirs(root) {
  const base = workflowsRoot(root);
  if (!existsSync(base)) return [];
  return readdirSync(base, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith('.') && !e.name.startsWith('_'))
    .map((e) => ({ slug: e.name, dir: join(base, e.name) }));
}

const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};
const hours = (ms) => Math.round((ms / 3_600_000) * 10) / 10;

function journalLines(dir) {
  const file = join(dir, '.driver-journal.jsonl');
  if (!existsSync(file)) return [];
  const out = [];
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch { /* a torn line is left out */ }
  }
  return out;
}
const atOf = (e) => time(e?.at ?? e?.ts ?? e?.time);

const defaultCommitTime = (cwd, sha) => {
  try { return time(execFileSync('git', ['show', '-s', '--format=%cI', sha], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()); } catch { return null; }
};

const available = (value, unit, source, extra = {}) => ({ value, unit, source, ...extra });
const notAvailable = (why, source) => ({ value: null, notAvailable: why, source });

/**
 * The metrics of a project over a period. `{ period, metrics: { <name>: { value, unit, source } |
 * { value: null, notAvailable, source } }, workflows }`.
 */
export function projectMetrics(root, period, { commitTime = (sha) => defaultCommitTime(root, sha) } = {}) {
  const inPeriod = (t) => t !== null && t >= period.from && t <= period.to;
  const cycle = []; const lead = []; const stage = {}; const waits = []; const rounds = [];
  const deploys = []; const partial = {}; let verifies = 0; let shippedSlices = 0; let tokens = 0; let costed = 0;
  let ships = 0;
  const all = workflowDirs(root);
  for (const { dir } of all) {
    const index = frontmatterOfDoc(dir, INDEX_NAME) ?? {};
    const docs = listDocs(dir);
    const runs = docs.filter((n) => /^09-ship-run-.+\.md$/.test(n)).map((n) => frontmatterOfDoc(dir, n) ?? {})
      .filter((r) => r.status === 'complete' && r['go-nogo'] !== 'no-go');
    const shippedAt = runs.map((r) => time(r['updated-at'] ?? r['created-at'])).filter(inPeriod).sort((a, b) => a - b);
    if (shippedAt.length) {
      ships += 1;
      const created = time(index['created-at']);
      if (created !== null) cycle.push(shippedAt[0] - created);
      const slices = frontmatterOfDoc(dir, '03-slice.md')?.slices;
      const n = Array.isArray(slices) ? slices.length : 1;
      shippedSlices += n;
      const agg = aggregateCost(readCostRows(dir));
      if (agg.rows) { costed += n; tokens += agg.total.input + agg.total.output + agg.total.cacheRead + agg.total.cacheWrite; }
    }
    for (const r of runs) {
      const at = time(r['updated-at'] ?? r['created-at']);
      if (!inPeriod(at) || !(r.environment || r['release-tag'])) continue;
      deploys.push(at);
      const first = r['head-sha-at-start'] ? commitTime(r['head-sha-at-start']) : null;
      if (first !== null && first <= at) lead.push(at - first);
    }
    for (const n of docs.filter((x) => /^06-verify-.+\.md$/.test(x))) {
      const v = frontmatterOfDoc(dir, n) ?? {};
      if (!inPeriod(time(v['updated-at'] ?? v['created-at']))) continue;
      verifies += 1;
      if (v.result === 'partial') {
        const cause = PARTIAL_CAUSES.includes(v['partial-cause']) ? v['partial-cause'] : 'unrecorded';
        partial[cause] = (partial[cause] ?? 0) + 1;
      }
      const slice = v['slice-slug'];
      if (slice) rounds.push(fixRounds(dir, slice));
    }
    const lines = journalLines(dir);
    const open = new Map();
    lines.forEach((e, i) => {
      const at = atOf(e);
      if (at === null) return;
      if (e.event === 'stage-start' && e.stage) open.set(e.stage, at);
      if (e.event === 'stage-end' && e.stage && open.has(e.stage) && inPeriod(at)) {
        (stage[e.stage] ??= []).push(at - open.get(e.stage));
        open.delete(e.stage);
      }
      if (/wait/.test(String(e.event ?? '')) && inPeriod(at)) {
        const next = lines.slice(i + 1).map(atOf).find((t) => t !== null && t >= at);
        if (next !== undefined) waits.push(next - at);
      }
    });
  }
  const weeks = Math.max(1, (period.to - period.from) / (7 * DAY));
  const partialCount = Object.values(partial).reduce((a, b) => a + b, 0);
  const noIncident = 'no incident or rollback record on disk: it comes from the incident and rollback records';
  const metrics = {
    'cycle time': cycle.length ? available(hours(median(cycle)), 'hours (median)', '00-index.md created-at to the first complete 09-ship-run-*.md', { count: cycle.length })
      : notAvailable('no workflow shipped in the period', '00-index.md, 09-ship-run-*.md'),
    'stage time': Object.keys(stage).length ? available(Object.fromEntries(Object.entries(stage).map(([k, v]) => [k, hours(median(v))])), 'hours (median) per stage', '.driver-journal.jsonl stage-start and stage-end')
      : notAvailable('no driver run in the period wrote stage-start and stage-end', '.driver-journal.jsonl'),
    'wait time': waits.length ? available(hours(median(waits)), 'hours (median), best effort', '.driver-journal.jsonl: a wait event to the next event', { count: waits.length })
      : notAvailable('no driver run in the period waited on the person', '.driver-journal.jsonl'),
    'fix rounds': rounds.length ? available(Math.round((rounds.reduce((a, b) => a + b, 0) / rounds.length) * 10) / 10, 'rounds per verified slice (mean)', 'slice-checks.jsonl via fixRounds', { count: rounds.length })
      : notAvailable('no slice was verified in the period', 'slice-checks.jsonl'),
    'cost per shipped slice': costed ? available(Math.round(tokens / costed), 'tokens per slice', 'cost-<yyyy-mm>.jsonl of each shipped workflow', { slices: costed })
      : notAvailable(ships ? 'the shipped workflows have no cost ledger' : 'no workflow shipped in the period', 'cost-<yyyy-mm>.jsonl'),
    'deployment frequency': deploys.length ? available(Math.round((deploys.length / weeks) * 10) / 10, 'deploys per week', '09-ship-run-*.md with an environment or a release tag', { count: deploys.length })
      : notAvailable('no ship run in the period recorded an environment or a release tag', '09-ship-run-*.md'),
    'lead time for changes': lead.length ? available(hours(median(lead)), 'hours (median)', 'the commit time of head-sha-at-start to the deploy of 09-ship-run-*.md', { count: lead.length })
      : notAvailable(deploys.length ? 'the deploys record no head-sha-at-start that git knows' : 'no deploy in the period', '09-ship-run-*.md, git'),
    'partial verifies by cause': verifies ? available({ share: Math.round((partialCount / verifies) * 100), causes: partial }, 'percent of verifies, and the count per cause', '06-verify-*.md result and partial-cause', { verifies })
      : notAvailable('no verify in the period', '06-verify-*.md'),
    'change failure rate': notAvailable(noIncident, 'incident and rollback records'),
    'time to restore': notAvailable(noIncident, 'incident and rollback records'),
    'escaped defects': notAvailable(noIncident, 'incident and rollback records'),
  };
  return { period: { from: new Date(period.from).toISOString(), to: new Date(period.to).toISOString(), label: period.label }, workflows: all.length, metrics };
}

/** The metrics for a person: one line each, with its source or why it is not available. */
export function metricsText(r) {
  const lines = [`Metrics for ${r.period.label} (${r.period.from.slice(0, 10)} to ${r.period.to.slice(0, 10)}), ${r.workflows} workflow(s):`];
  for (const [name, m] of Object.entries(r.metrics)) {
    if (m.value === null) { lines.push(`- ${name}: not available: ${m.notAvailable} (source: ${m.source})`); continue; }
    const v = typeof m.value === 'object' ? JSON.stringify(m.value) : m.value;
    lines.push(`- ${name}: ${v} ${m.unit} (source: ${m.source})`);
  }
  return lines.join('\n');
}
