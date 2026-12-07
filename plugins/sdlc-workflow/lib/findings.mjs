// The findings ledger of a workflow: .ai/workflows/<slug>/findings.yaml, written by scripts only.
//
// One ledger holds the findings of review, audit and the PR bots. Within one run, two findings
// are one only when they share a dimension, a place (or a key) and an issue. A run merges its
// findings into the ledger by the merge law:
//   1. a finding of the run that matches a ledger entry (the same source, dimension and key,
//      or the same file and line) keeps that entry's id, surfaced-at and triage status;
//      last-seen-at moves, and a `resolved`, `refuted` or `fixed` entry opens again (a `fixed`
//      one keeps the fix that did not hold in `fixed-before`)
//   2. a new finding gets the next id of its dimension prefix (never a reused id), status open
//   3. an open entry of a dimension that the run checked and did not find again is resolved; when
//      the caller asks for evidence, only when its scout cleared it or its lines changed (else it
//      stays open with `unconfirmed-at`)
//   4. an entry of a dimension that the run did not check stays as it is
// A finding that its refuter refuted is kept with status `refuted` and the refuter's reason,
// so a reader can tell a checked surface from an unread one. A run that names the files of
// the work packet (the changed files and the files that call, import or test them) drops a
// finding in any other file: the review looks only at the packet. Rows are never deleted. Each
// merge appends one `runs` entry. The review file of a run is written whole from the ledger,
// so the ledger, not the file, keeps the history.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { writeFileAtomic } from './atomic-write.mjs';
import { withFileLock } from './file-lock.mjs';
import { parse, stringify } from './yaml.mjs';
import { agentFix, refuse } from './fix.mjs';

export const FINDINGS_FILE = 'findings.yaml';
// `packet`: a finding of an audit about a packet that the slice stage places (on a slice, on a later
// packet, or dropped). A run of findings add --source packet never resolves an earlier packet finding.
export const SOURCES = ['review', 'audit', 'pr-bot', 'packet'];
export const SEVERITIES = ['BLOCKER', 'HIGH', 'MED', 'LOW', 'NIT'];
export const STATUSES = ['open', 'resolved', 'refuted', 'fixed', 'deferred', 'dismissed', 'could-not-fix', 'kept-by-person'];
// The triage statuses, which `set` writes. A re-run keeps each one but `fixed`: a run that finds
// a fixed finding again opens it (rule 1 above), since the fix did not hold.
const TRIAGED = new Set(['fixed', 'deferred', 'dismissed', 'could-not-fix', 'kept-by-person']);
export const OPEN_STATUSES = new Set(['open', 'deferred', 'could-not-fix']);
// The statuses that only a decision of the person sets.
const PERSON_STATUSES = new Set(['dismissed', 'kept-by-person']);

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const norm = (p) => String(p ?? '').replace(/\\/g, '/').replace(/^\.\//, '');
const lineNo = (l) => { const m = /\d+/.exec(String(l ?? '')); return m ? Number(m[0]) : null; };

/** The id prefix of a dimension: its first three letters, upper case. */
export function prefixOf(dimension) {
  const letters = String(dimension ?? '').replace(/[^a-z]/gi, '').toUpperCase();
  return (letters.slice(0, 3) || 'GEN');
}

/** Read the ledger: { findings, runs }. A missing file is an empty ledger. */
export function readLedger(slugDir) {
  const file = join(slugDir, FINDINGS_FILE);
  if (!existsSync(file)) return { findings: [], runs: [] };
  const doc = parse(readFileSync(file, 'utf8')) ?? {};
  return { findings: Array.isArray(doc.findings) ? doc.findings : [], runs: Array.isArray(doc.runs) ? doc.runs : [] };
}

/** Write the ledger whole, through a temp file of this write. */
export function writeLedger(slugDir, ledger) {
  const file = join(slugDir, FINDINGS_FILE);
  const text = `${stringify({ schema: 'sdlc/v1', type: 'findings', findings: ledger.findings, runs: ledger.runs })}\n`;
  writeFileAtomic(file, text);
}

/**
 * One read-modify-write of the ledger: `fn` gets the ledger as it is now and writes it, under the
 * lock of the ledger file, so two writers lose no entry and never mint one id twice.
 * Returns what `fn` returns.
 */
export function updateLedger(slugDir, fn) {
  return withFileLock(join(slugDir, FINDINGS_FILE), () => fn(readLedger(slugDir)));
}

// Two findings are the same when they share a source, a slice, a dimension and a key, or a
// source, a slice, a dimension, a file and a line within 3 lines. A finding with no line matches only by key.
const sliceOf = (f) => f.slice ?? null;
function sameFinding(a, b) {
  if (a.source !== b.source || sliceOf(a) !== sliceOf(b)) return false;
  if (a.key && b.key) return a.key === b.key && a.dimension === b.dimension;
  // A finding of another dimension at the same place is another finding: it takes no id and no status of this one.
  if (a.dimension !== b.dimension) return false;
  if (!a.file || norm(a.file) !== norm(b.file)) return false;
  const la = lineNo(a.line);
  const lb = lineNo(b.line);
  return la != null && lb != null && Math.abs(la - lb) <= 3;
}

const rank = (s) => SEVERITIES.indexOf(s);
/** The key of a finding with no place: the first words of its issue, lower case, joined by dashes. */
const issueKey = (issue) => String(issue ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'packet-finding';
const STOP_WORDS = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'not', 'are', 'was', 'when', 'from', 'into', 'its', 'has', 'have', 'but', 'can', 'any', 'all']);
const issueWords = (issue) => new Set((String(issue ?? '').toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => w.length >= 3 && !STOP_WORDS.has(w)));

/**
 * True when two findings of one place name the same issue: the same key, the same issue key, or
 * issue words that overlap by 0.6 or more of the shorter issue. Two bugs on one line are two issues.
 */
export function sameIssue(a, b) {
  if (a.key && b.key) return a.key === b.key;
  if (issueKey(a.issue) === issueKey(b.issue)) return true;
  const wa = issueWords(a.issue);
  const wb = issueWords(b.issue);
  if (!wa.size || !wb.size) return false;
  let shared = 0;
  for (const w of wa) if (wb.has(w)) shared += 1;
  return shared / Math.min(wa.size, wb.size) >= 0.6;
}

/**
 * Merge the findings of one run. `found` holds { dimension, severity, file, line, issue,
 * fix?, key?, confidence?, evidence?, preExisting?, refuted?, changesAcceptance?,
 * needsRuntimeEvidence?, rule? }. `needsRuntimeEvidence` names the experiment that settles a finding
 * that reading cannot settle. `rule` is the key of the project rule whose check the diff breaks:
 * the finding is fixed like any other, and it fails nothing else.
 * `refuted` is the refuter's reason. A finding with `changesAcceptance` has a fix that
 * changes an acceptance check: the review rewrites the check with the fix. A `preExisting`
 * finding is on lines that the change did not touch: it is debt, not a verdict input.
 * `dimensions` names every dimension that the run checked, also the ones that found nothing.
 * `slice` scopes the run: a per-slice run matches and resolves only the entries of its slice,
 * and a run of the whole packet (slice null) only the entries with no slice.
 * `files`, when it is not empty, is the scope of the run: a finding with a file outside it is
 * dropped and listed in `outOfScope`. A finding with no file stays.
 * A found item with `id` is that entry of the ledger (of the same source and slice), whatever its key.
 * `resolvable`, when given, holds the only ids that the run may resolve by not finding them again:
 * a review of fix commits only re-checks the findings that those fixes named.
 * `cleared` and `touched` ask for evidence before an entry resolves. When either is given, an open
 * entry that the run did not find again resolves only when its scout cleared it (`cleared`: ids, or
 * { id, reason }) or when `touched(entry)` says that its lines changed since it was last seen.
 * Otherwise it stays open and gets `unconfirmed-at`: a scout that missed a defect clears nothing.
 * Returns { ledger, added, resurfaced, resolved, unconfirmed, outOfScope, verdict, reopenedFixed }
 * and writes nothing; `reopenedFixed` lists the `fixed` entries that the run found again and opened.
 */
export function mergeRun(ledger, found, { source = 'review', dimensions = [], slice = null, run = null, files = null, resolvable = null, cleared = null, touched = null, now = nowIso() } = {}) {
  if (!SOURCES.includes(source)) throw refuse(`source must be one of ${SOURCES.join(', ')}`, agentFix('Run the command again with a --source that the error lists.'));
  const inPacket = Array.isArray(files) && files.length ? new Set(files.map(norm)) : null;
  const outOfScope = [];
  if (inPacket) {
    found = found.filter((f) => {
      if (!f.file || inPacket.has(norm(f.file))) return true;
      outOfScope.push(`${norm(f.file)}${f.line != null ? `:${f.line}` : ''}`);
      return false;
    });
  }
  const findings = ledger.findings.map((f) => ({ ...f }));
  const checked = new Set([...dimensions, ...found.map((f) => f.dimension)].filter(Boolean));
  const seen = new Set();
  const added = [];
  const resurfaced = [];
  const reopenedFixed = [];
  // Within-run dedupe: two findings of one dimension at one place (or of one key) are one finding
  // only when they also name the same issue. It keeps the higher severity and the other wording in
  // `alsoIssues`. Two issues at one place, or a finding of another dimension there, stay apart.
  const merged = [];
  for (const f of found) {
    if (!SEVERITIES.includes(f.severity)) throw refuse(`severity must be one of ${SEVERITIES.join(', ')}`, agentFix('Give each finding a severity that the error lists, then run the command again.'));
    // A finding with no dimension could never be resolved: no run checks the dimension null.
    if (!f.dimension || !String(f.dimension).trim()) throw refuse(`a finding needs its dimension: ${String(f.issue ?? '').slice(0, 80) || JSON.stringify(f).slice(0, 80)}`, agentFix('Give each finding its dimension, then run the command again.'));
    // A packet finding has no file: its key is its words, so a later audit finds it again.
    const g = { ...f, source, slice, ...(source === 'packet' && !f.key ? { key: issueKey(f.issue) } : {}) };
    const twin = merged.find((m) => sameFinding(m, g) && sameIssue(m, g));
    if (twin) {
      if (rank(g.severity) < rank(twin.severity)) twin.severity = g.severity;
      const words = String(g.issue ?? '').trim();
      if (words && words !== String(twin.issue ?? '').trim() && !(twin.alsoIssues ?? []).includes(words)) twin.alsoIssues = [...(twin.alsoIssues ?? []), words];
      // The twin is refuted only when both copies are refuted.
      if (!g.refuted) delete twin.refuted;
      if (g.changesAcceptance) twin.changesAcceptance = true;
      if (g.id && !twin.id) twin.id = g.id;
      continue;
    }
    merged.push(g);
  }
  for (const f of merged) {
    const byId = f.id ? findings.find((e) => e.id === f.id && !seen.has(e.id) && e.source === f.source && sliceOf(e) === sliceOf(f)) : null;
    const old = byId ?? findings.find((e) => !seen.has(e.id) && sameFinding(e, f));
    if (old) {
      seen.add(old.id);
      old['last-seen-at'] = now;
      delete old['unconfirmed-at'];
      // The entry follows its finding: the next run matches it at the place where this run saw it.
      if (f.file && f.line != null) { old.file = norm(f.file); old.line = String(f.line); }
      // A finding that the person or a triage set aside comes back as a graver one: it is open again.
      const graver = rank(f.severity) < rank(old.severity);
      if (graver && !f.refuted && ['dismissed', 'kept-by-person', 'deferred'].includes(old.status)) {
        old['set-aside-before'] = [...(old['set-aside-before'] ?? []), { status: old.status, reason: old.reason ?? null, severity: old.severity, 'reopened-at': now }];
        old.status = 'open'; old.reason = null; old['resolved-at'] = null; delete old.decision; old.reopened = (old.reopened ?? 0) + 1;
      }
      if (graver) old.severity = f.severity;
      if (f.issue) old.issue = f.issue;
      if (f.alsoIssues) old['also-issues'] = [...new Set([...(old['also-issues'] ?? []), ...f.alsoIssues])];
      if (f.evidence) old.evidence = f.evidence;
      if (typeof f.scenario === 'string' && f.scenario.trim()) old.scenario = f.scenario.trim();
      if (typeof f.rule === 'string' && f.rule.trim()) old.rule = f.rule.trim();
      if (typeof f.outcome === 'string' && f.outcome.trim()) old.outcome = f.outcome.trim();
      if (f.preExisting != null) old['pre-existing'] = Boolean(f.preExisting);
      if (f.changesAcceptance) old['changes-acceptance'] = true;
      if (f.refuted && old.status === 'open') { old.status = 'refuted'; old.reason = f.refuted; old['resolved-at'] = now; }
      else if (!f.refuted && (old.status === 'resolved' || old.status === 'refuted')) {
        old.status = 'open'; old.reason = null; old['resolved-at'] = null; old.reopened = (old.reopened ?? 0) + 1;
      } else if (!f.refuted && old.status === 'fixed') {
        // `fixed` is a claim, and a run that finds the finding again disproves it: the entry opens
        // again and counts in the verdict. `fixed-before` keeps the fix that did not hold.
        old['fixed-before'] = [...(old['fixed-before'] ?? []), { 'fixed-at': old['resolved-at'] ?? null, commit: old.commit ?? null, 'reopened-at': now }];
        delete old.commit;
        old.status = 'open'; old.reason = null; old['resolved-at'] = null; old.reopened = (old.reopened ?? 0) + 1;
        reopenedFixed.push(old.id);
      }
      resurfaced.push(old.id);
      continue;
    }
    const prefix = prefixOf(f.dimension);
    const max = findings.filter((e) => String(e.id).startsWith(`${prefix}-`))
      .reduce((m, e) => Math.max(m, Number(String(e.id).slice(prefix.length + 1)) || 0), 0);
    const entry = {
      id: `${prefix}-${max + 1}`,
      source,
      slice,
      dimension: f.dimension ?? null,
      severity: f.severity,
      confidence: f.confidence ?? null,
      'pre-existing': Boolean(f.preExisting),
      file: f.file ? norm(f.file) : null,
      line: f.line != null ? String(f.line) : null,
      key: f.key ?? null,
      issue: f.issue ?? '',
      ...(f.alsoIssues ? { 'also-issues': f.alsoIssues } : {}),
      evidence: f.evidence ?? null,
      ...(typeof f.scenario === 'string' && f.scenario.trim() ? { scenario: f.scenario.trim() } : {}),
      fix: f.fix ?? null,
      ...(f.changesAcceptance ? { 'changes-acceptance': true } : {}),
      ...(f.needsRuntimeEvidence ? { 'needs-runtime-evidence': f.needsRuntimeEvidence } : {}),
      ...(typeof f.rule === 'string' && f.rule.trim() ? { rule: f.rule.trim() } : {}),
      // The outcome of the contract that the finding shows failing, when a review names one.
      ...(typeof f.outcome === 'string' && f.outcome.trim() ? { outcome: f.outcome.trim() } : {}),
      status: f.refuted ? 'refuted' : 'open',
      reason: f.refuted ?? null,
      'surfaced-at': now,
      'last-seen-at': now,
      'resolved-at': f.refuted ? now : null,
    };
    findings.push(entry);
    seen.add(entry.id);
    added.push(entry.id);
  }
  const resolved = [];
  const unconfirmed = [];
  const onlyResolve = resolvable == null ? null : new Set([...resolvable].map(String));
  const evidence = cleared != null || touched != null;
  const clearedWhy = new Map((Array.isArray(cleared) ? cleared : []).map((c) => (typeof c === 'string' ? [c, null] : [String(c?.id ?? ''), c?.reason ? String(c.reason) : null])));
  for (const e of findings) {
    if (seen.has(e.id) || e.source !== source || sliceOf(e) !== slice || e.status !== 'open' || !checked.has(e.dimension)) continue;
    // A residual is an item that a verify accepted. A later accept of another slice says nothing about it:
    // it closes only when a review fixes it, with findings set.
    if (e.dimension === 'residual') continue;
    if (onlyResolve && !onlyResolve.has(e.id)) continue;
    if (evidence) {
      // Not finding an entry again is no proof that it is gone: its scout cleared it, or its lines changed.
      let why = null;
      if (clearedWhy.has(e.id)) why = `cleared: ${clearedWhy.get(e.id) ?? 'its scout checked it and found it gone'}`;
      else if (typeof touched === 'function' && touched(e)) why = 'its lines changed since it was last seen';
      if (!why) { e['unconfirmed-at'] = now; unconfirmed.push(e.id); continue; }
      e.reason = why;
      delete e['unconfirmed-at'];
    }
    e.status = 'resolved';
    e['resolved-at'] = now;
    resolved.push(e.id);
  }
  const verdict = verdictOf({ findings }, { source, slice });
  const runs = [...ledger.runs, { at: now, source, slice, run, dimensions: [...checked].sort(), raw: found.length + outOfScope.length, added: added.length, resurfaced: resurfaced.length, resolved: resolved.length, ...(unconfirmed.length ? { unconfirmed: unconfirmed.length } : {}), ...(outOfScope.length ? { 'out-of-scope': outOfScope.length } : {}), verdict }];
  return { ledger: { findings, runs }, added, resurfaced, resolved, unconfirmed, outOfScope, verdict, reopenedFixed };
}

/**
 * Set the triage status of one entry, with its reason. `commit` is the commit of a fix step;
 * `decision` is the id of the decision of the person that a dismissed finding goes against,
 * and it is the reason. `refutedBy` names the refuter that refuted a dismissed finding against the
 * code: it needs no person, unless the person kept the finding. Returns the entry.
 */
export function setStatus(ledger, id, status, reason = null, { now = nowIso(), commit = null, decision = null, refutedBy = null } = {}) {
  if (!STATUSES.includes(status)) throw refuse(`status must be one of ${STATUSES.join(', ')}`, agentFix('Run findings set again with a status that the error lists.'));
  const e = ledger.findings.find((f) => f.id === id);
  if (!e) throw refuse(`no finding ${id}`, agentFix('List the findings with findings list, then run the command again with an id that it lists.'));
  // A review run resolves or refutes a finding when it reads the code again (mergeRun); a set never does.
  if (status === 'resolved' || status === 'refuted') throw refuse(`a finding is ${status} only by a review run`, agentFix('Record a fix with findings set <id> fixed --commit <sha>, or run the review again: it resolves a finding that it no longer finds.'));
  const refuter = String(refutedBy ?? '').trim();
  if (refuter && status !== 'dismissed') throw refuse('only a dismissed finding names its refuter', agentFix('Run the command again with no --refuted-by, or with the status dismissed.'));
  if (refuter && decision) throw refuse('a dismissal names a decision of the person or a refuter, not both', agentFix('Run the command again with one of them.'));
  // A refuter that refuted the finding against the code dismisses it with its reason. A finding
  // that the person kept, or approved, stays with the person.
  const personKept = e.status === 'kept-by-person' || e.weight === 'person';
  if (refuter && personKept) throw refuse(`the person kept ${id}: a refuter does not dismiss it`, agentFix('Hold the question for the person with decide hold, wait for the answer, then run findings set again with --decision <its id>.'));
  if (refuter && !String(reason ?? '').trim()) throw refuse('a dismissed finding needs a reason', agentFix('Run the command again with --reason, the reason of the refuter, with file:line.'));
  // A finding that the change keeps goes against the review: the person decides it.
  if (PERSON_STATUSES.has(status) && !decision && !refuter) throw refuse(`a ${status} finding needs --decision <id>, a live answer of the person that keeps it${status === 'dismissed' ? ', or --refuted-by <the refuter> when a refuter refuted it against the code' : ''}`, agentFix(status === 'dismissed' ? 'When a refuter refuted the finding against the code, run findings set again with --refuted-by <the refuter> --reason "<its reason, with file:line>". Else hold the question for the person with decide hold, wait for the answer, and run findings set again with --decision <its id>.' : 'Hold the question for the person with decide hold, wait for the answer, then run findings set again with --decision <its id>.'));
  if (decision && !PERSON_STATUSES.has(status)) throw refuse('only a dismissed or kept-by-person finding names a decision', agentFix('Run the command again with no decision, or with the status dismissed or kept-by-person.'));
  if (decision) reason = reason ? `decision ${decision}: ${reason}` : `decision ${decision}`;
  if (refuter) reason = `refuted by ${refuter}: ${String(reason).trim()}`;
  // A fix is a commit. With no commit there is no fix to find.
  if (status === 'fixed' && !String(commit ?? '').trim()) throw refuse('a fixed finding needs the commit of the fix', agentFix('Run findings set again with --commit <the sha of the fix commit>. When no commit fixed it, the finding is not fixed: leave it open, or set could-not-fix with --reason.'));
  if (TRIAGED.has(status) && status !== 'fixed' && !reason) throw refuse(`a ${status} finding needs a reason`, agentFix('Run the command again with --reason, the reason for the status.'));
  e.status = status;
  e.reason = reason;
  e['resolved-at'] = OPEN_STATUSES.has(status) ? null : now;
  if (commit) e.commit = String(commit);
  else if (status !== 'fixed') delete e.commit;
  if (decision) e.decision = decision;
  else delete e.decision;
  if (refuter) e['refuted-by'] = refuter;
  else delete e['refuted-by'];
  return e;
}

/**
 * Place a packet finding: on a slice of the packet (it binds that slice's plan and verify), on a
 * later packet (`deferred`, with `deferred-to`), or dropped with a reason. A finding with the
 * person's weight (approved by the person) is dropped or deferred only with a decision of the
 * person, which `decision` names. Returns the entry.
 */
export function placeFinding(ledger, id, { slice = null, packet = null, drop = false, reason = null, decision = null, now = nowIso() } = {}) {
  const e = ledger.findings.find((f) => f.id === id);
  if (!e) throw refuse(`no finding ${id}`, agentFix('List the packet findings with findings list --source packet, then run the command again with an id that it lists.'));
  if (e.source !== 'packet') throw refuse(`${id} is a ${e.source} finding: only a packet finding is placed`, agentFix('Triage a review finding with findings set.'));
  const ways = [Boolean(slice), Boolean(packet), Boolean(drop)].filter(Boolean).length;
  if (ways !== 1) throw refuse('place a finding one way: --slice <slice>, --packet <later packet>, or --drop', agentFix('Run the command again with exactly one of --slice, --packet or --drop.'));
  if ((packet || drop) && !String(reason ?? '').trim()) throw refuse('a finding deferred or dropped needs --reason', agentFix('Run the command again with --reason, why it does not belong to a slice of this packet.'));
  if ((packet || drop) && e.weight === 'person' && !decision) throw refuse(`${id} carries the approval of the person (${e.approval ?? 'approved'}): only the person moves it out of this packet`, agentFix('Hold the question for the person with decide hold (place it on a slice, or move it out), then run the command again with --decision <the id of the answer>.'));
  delete e['placed-slice']; delete e['deferred-to'];
  if (slice) { e['placed-slice'] = String(slice); e.status = 'open'; e.reason = null; }
  else if (packet) { e['deferred-to'] = String(packet); e.status = 'deferred'; e.reason = String(reason).trim(); }
  else { e.status = 'dismissed'; e.reason = String(reason).trim(); e['resolved-at'] = now; }
  if (decision) e.decision = decision;
  e['placed-at'] = now;
  return e;
}

/**
 * A slice moves to another workflow (slice move): its open findings go with it. Each open finding
 * of the ledger of `fromDir` scoped to `slice` (its `slice`, or a packet finding placed on it) is
 * copied to the ledger of `toDir` with a new id, `moved-from` and a `moves` line, and the source
 * entry is closed as dismissed with `moved-to`. Returns the `old → new` ids.
 */
export function moveFindings(fromDir, toDir, slice, { from, to, why }, { now = nowIso() } = {}) {
  const picked = readLedger(fromDir).findings.filter((f) => OPEN_STATUSES.has(f.status) && (f['placed-slice'] === slice || f.slice === slice));
  if (!picked.length) return [];
  const ids = new Map();
  updateLedger(toDir, (ledger) => {
    for (const f of picked) {
      const prefix = String(f.id).replace(/-\d+$/, '');
      const max = ledger.findings.filter((e) => String(e.id).startsWith(`${prefix}-`)).reduce((m, e) => Math.max(m, Number(String(e.id).slice(prefix.length + 1)) || 0), 0);
      const id = `${prefix}-${max + 1}`;
      ledger.findings.push({ ...structuredClone(f), id, 'moved-from': `${from}:${f.id}`, moves: [...(f.moves ?? []), { at: now, from: `${from}/${slice}`, to: `${to}/${slice}`, why: String(why) }] });
      ids.set(f.id, id);
    }
    writeLedger(toDir, ledger);
  });
  updateLedger(fromDir, (ledger) => {
    for (const e of ledger.findings) {
      if (!ids.has(e.id)) continue;
      e.status = 'dismissed';
      e.reason = `moved with the slice ${slice} to ${to} (${ids.get(e.id)})`;
      e['moved-to'] = `${to}:${ids.get(e.id)}`;
      e['resolved-at'] = now;
    }
    writeLedger(fromDir, ledger);
  });
  return [...ids].map(([a, b]) => `${a} → ${b}`);
}

/**
 * A packet leaves the list (a change set merges or dissolves it): each finding of the ledger of
 * `dir` deferred to it (`deferred-to` names one of `names`, its key or its slug) is deferred to
 * the packet `to` that takes its work, with a `moves` line. Returns the ids re-pointed.
 */
export function repointDeferred(dir, names, to, { why }, { now = nowIso() } = {}) {
  const from = new Set((Array.isArray(names) ? names : [names]).map(String));
  if (!existsSync(join(dir, FINDINGS_FILE))) return [];
  return updateLedger(dir, (ledger) => {
    const ids = [];
    for (const e of ledger.findings) {
      if (e.status !== 'deferred' || !from.has(String(e['deferred-to'] ?? ''))) continue;
      e.moves = [...(e.moves ?? []), { at: now, from: `packet ${e['deferred-to']}`, to: `packet ${to}`, why: String(why) }];
      e['deferred-to'] = String(to);
      ids.push(e.id);
    }
    if (ids.length) writeLedger(dir, ledger);
    return ids;
  });
}

/** Mark packet findings approved by the person: each one keeps the person's weight. Returns the ids marked. */
export function approveFindings(ledger, ids, decisionId) {
  const want = ids === 'all' ? null : new Set(ids);
  const marked = [];
  for (const e of ledger.findings) {
    if (e.source !== 'packet' || !['open', 'deferred'].includes(e.status)) continue;
    if (want && !want.has(e.id)) continue;
    e.approval = decisionId; e.weight = 'person';
    marked.push(e.id);
  }
  return marked;
}

/** The packet findings that still wait for their place: open, on no slice. */
export const unplacedFindings = (ledger) => ledger.findings.filter((f) => f.source === 'packet' && f.status === 'open' && !f['placed-slice']);

// The entries of one source and one scope. `slice: undefined` selects every scope.
const select = (ledger, { source = null, slice } = {}) =>
  ledger.findings.filter((f) => (!source || f.source === source) && (slice === undefined || sliceOf(f) === slice));

/**
 * The verdict of the open findings that the change made (pre-existing findings are debt):
 * dont-ship on a BLOCKER, ship-with-caveats on a HIGH or a MED, otherwise ship. A deferred or
 * could-not-fix finding counts as open.
 */
export function verdictOf(ledger, scope = {}) {
  const open = select(ledger, scope).filter((f) => OPEN_STATUSES.has(f.status) && !f['pre-existing']);
  if (open.some((f) => f.severity === 'BLOCKER')) return 'dont-ship';
  if (open.some((f) => f.severity === 'HIGH' || f.severity === 'MED')) return 'ship-with-caveats';
  return 'ship';
}

/** The metric fields of a review file's frontmatter, from the ledger. */
export function metricsOf(ledger, scope = {}) {
  const rows = select(ledger, scope);
  const open = rows.filter((f) => OPEN_STATUSES.has(f.status));
  const mine = open.filter((f) => !f['pre-existing']);
  const n = (list, sev) => list.filter((f) => f.severity === sev).length;
  const last = [...ledger.runs].reverse().find((r) => (!scope.source || r.source === scope.source) && (scope.slice === undefined || (r.slice ?? null) === scope.slice));
  return {
    verdict: verdictOf(ledger, scope),
    'commands-run': [...new Set(ledger.runs.filter((r) => !scope.source || r.source === scope.source).flatMap((r) => r.dimensions ?? []))].sort(),
    'metric-commands-run': last?.dimensions?.length ?? 0,
    'metric-findings-total': open.length,
    'metric-findings-raw': last?.raw ?? 0,
    'metric-findings-blocker': n(mine, 'BLOCKER'),
    'metric-findings-high': n(mine, 'HIGH'),
    // The severity counts are the change's own findings: with -pre-existing they add up to -total.
    'metric-findings-med': n(mine, 'MED'),
    'metric-findings-low': n(mine, 'LOW'),
    'metric-findings-nit': n(mine, 'NIT'),
    'metric-findings-pre-existing': open.length - mine.length,
    'metric-findings-resolved': rows.filter((f) => f.status === 'resolved').length,
    'metric-findings-fixed': rows.filter((f) => f.status === 'fixed').length,
    'metric-findings-total-ever': rows.length,
  };
}

/** The findings table of a review file: open rows first, then the closed rows, in id order. */
export function findingsTable(ledger, scope = {}) {
  const rows = select(ledger, scope);
  if (!rows.length) return 'No findings.';
  const open = (f) => (OPEN_STATUSES.has(f.status) ? 0 : 1);
  const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  return [
    '| ID | Severity | Dimension | Where | Issue | Status |',
    '|---|---|---|---|---|---|',
    ...[...rows].sort((a, b) => open(a) - open(b) || byId(a, b)).map((f) => `| ${f.id} | ${f.severity} | ${cell(f.dimension)} | ${f.file ? `\`${cell(f.file)}${f.line ? `:${cell(f.line)}` : ''}\`` : '—'} | ${cell(f.issue)}${f['pre-existing'] ? ' (pre-existing)' : ''} | ${f.status}${OPEN_STATUSES.has(f.status) && f['unconfirmed-at'] ? ' (not found again, not confirmed gone)' : ''}${f.reason ? `: ${cell(f.reason)}` : ''} |`),
  ].join('\n');
}
