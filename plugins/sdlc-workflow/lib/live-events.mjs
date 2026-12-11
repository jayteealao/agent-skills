/**
 * lib/live-events.mjs — the event rules of a yolo run, for the watch script
 * (`scripts/yolo-watch.mjs`).
 *
 * Pure: no imports, no file system, no clock. A caller hands in the journal
 * lines it read and, for a stage end, what the stage's artifact says.
 */

// The merge stage of a yolo run writes no record of its own: its end is news, with what it merged.
export const STAGE_KINDS = Object.freeze(['plan', 'implement', 'verify', 'review', 'update-deps-exec', 'merge']);
/** The artifact prefix of each stage kind that writes a record. */
export const STAGE_FILE = Object.freeze({ plan: '04-plan', implement: '05-implement', verify: '06-verify', review: '07-review', 'update-deps-exec': '06-verify' });
/** The liveness floor: a silence under 20 minutes is never stale (_liveness.md). */
export const STALE_FLOOR_MS = 20 * 60 * 1000;
/**
 * The silence of a running agent's own transcript that makes it stale. A
 * working agent writes to its transcript at each tool call, and one tool call
 * lasts 10 minutes at most. In 537 workflow agents of two campaigns and one yolo
 * run, the only transcript silent for more than 16 minutes was a real hang (63
 * minutes). The journal cannot tell a hang from a long agent: an implement agent
 * ran 52 minutes at the median and 211 at the 95th percentile.
 */
export const AGENT_SILENT_MS = 15 * 60 * 1000;
/** The time after the end of a `decide wait` call in which its wait-end line can still come. */
export const WAIT_END_GRACE_MS = 60 * 1000;

const iso = (ms) => new Date(ms).toISOString();

/**
 * The JSON lines of a text. A last line with no newline is still being
 * written: it stays unread. `consumed` is the length of the text read, so the
 * caller keeps it as the offset of the next read.
 *
 * @param {string} text
 * @returns {{ lines: Array<Record<string, unknown>>, consumed: number }}
 */
export function parseJsonLines(text) {
  const source = String(text || '');
  const lastNl = source.lastIndexOf('\n');
  if (lastNl === -1) return { lines: [], consumed: 0 };
  const lines = [];
  for (const raw of source.slice(0, lastNl + 1).split('\n')) {
    const t = raw.trim();
    if (!t) continue;
    try {
      const value = JSON.parse(t);
      if (value && typeof value === 'object' && !Array.isArray(value)) lines.push(value);
    } catch {
      // A torn or hand-edited line: skip it.
    }
  }
  return { lines, consumed: lastNl + 1 };
}

/**
 * The stage and slice of a heartbeat line. An agent-end line may carry no
 * "stage" field, so the label ("verify:auth", "update-deps:exec") decides.
 * Only stage agents have a stage kind; a scout or a classifier is noise.
 */
export function stageOf(line) {
  if (!line) return { stage: null, slice: null };
  // A driver may label a stage agent `<stage>:<slice>@<slug>`.
  const raw = String(line.agent || '');
  const at = raw.lastIndexOf('@');
  const label = at === -1 ? raw : raw.slice(0, at);
  const cut = label.indexOf(':');
  const head = cut === -1 ? label : label.slice(0, cut);
  const rest = cut === -1 ? null : label.slice(cut + 1) || null;
  let stage = line.stage || null;
  if (!stage) {
    if (head === 'update-deps' && rest === 'exec') stage = 'update-deps-exec';
    else if (STAGE_KINDS.includes(head)) stage = head;
  }
  if (!STAGE_KINDS.includes(stage)) return { stage: null, slice: null };
  if (!(STAGE_KINDS.includes(head) || label === 'update-deps:exec')) return { stage: null, slice: null };
  const slice = line.slice || (stage === 'update-deps-exec' ? null : rest);
  return { stage, slice };
}

/** One frontmatter field of a markdown text, or null. */
export function frontmatterField(text, field) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text || '');
  if (!m) return null;
  const re = new RegExp(`^${field}:\\s*["']?([^"'\\r\\n#]*?)["']?\\s*(?:#.*)?$`, 'm');
  const f = re.exec(m[1]);
  return f ? f[1].trim() : null;
}

/**
 * A decision that needs the person: the artifact waits for input, or a record
 * in it (or its sibling .yaml) carries class: intent-bearing.
 *
 * @param {string} text the artifact
 * @param {string} [yaml] its sibling .yaml, when one exists
 */
export function decisionSignalOf(text, yaml = '') {
  const reasons = [];
  if (frontmatterField(text, 'status') === 'awaiting-input') reasons.push('awaiting-input');
  const ib = /class:\s*["']?intent-bearing/g;
  const count = (String(text || '').match(ib) || []).length + (String(yaml || '').match(ib) || []).length;
  if (count) reasons.push('intent-bearing');
  return reasons.length ? { reasons, intentBearing: count } : null;
}

/**
 * The ids and titles of the intent-bearing records in an artifact: a decision
 * table row or a YAML record with `class: intent-bearing`. Best effort: an id
 * is the first `D<n>` or `id:` near the class mark.
 *
 * @returns {Array<{ id: string, text: string }>}
 */
export function intentRecordsOf(text, yaml = '') {
  const out = [];
  const seen = new Set();
  const take = (id, body) => {
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ id, text: body.replace(/\s+/g, ' ').trim().slice(0, 160) });
  };
  for (const line of String(text || '').split(/\r?\n/)) {
    if (!/intent-bearing/.test(line)) continue;
    const id = /\b(D\d+)\b/.exec(line)?.[1] ?? null;
    const cells = line.split('|').map((c) => c.trim()).filter((c) => c && !/intent-bearing/.test(c) && !/^D\d+$/.test(c));
    if (id) take(id, cells.sort((a, b) => b.length - a.length)[0] ?? '');
  }
  const blocks = String(yaml || '').split(/\n\s*-\s+(?=id:)/);
  for (const block of blocks) {
    if (!/class:\s*["']?intent-bearing/.test(block)) continue;
    const id = /id:\s*["']?([\w.-]+)/.exec(block)?.[1] ?? null;
    const body = /(?:text|decision|title):\s*["']?([^\n"']+)/.exec(block)?.[1] ?? '';
    if (id) take(id, body);
  }
  return out;
}

/** The state of one run's journal that the event rules keep between polls. */
export function freshRunState() {
  return { run: null, lastLineAt: null, prevLineAt: null, longestGapMs: 0, newest: null, ended: false, staleFor: null, decisionsSeen: [], openStages: {}, questionsSeen: [], waitingFrom: null };
}

/** The liveness limit: the run's own longest gap, never under the 20-minute floor. */
export const liveLimitMs = (st) => Math.max(STALE_FLOOR_MS, st.longestGapMs || 0);

/**
 * The events of new journal lines, with the state updated in place.
 *
 * @param {string} slug
 * @param {object} st the run state (freshRunState)
 * @param {Array<Record<string, unknown>>} lines the new lines, in order
 * @param {object} [options]
 * @param {{ run: string, seq: number } | null} [options.emitFrom] emit only lines after this one
 * @param {(stage: string, slice: string | null) => ({ rel: string, status: string | null, signal: { reasons: string[], intentBearing: number } | null, mtime: number } | null)} [options.artifactOf]
 *   what the stage's artifact says now; absent, a stage end carries no artifact
 * @param {(keys: string[]) => Array<Record<string, unknown>>} [options.questionsOf]
 *   the held questions of the keys, from `open-questions` of the index; absent, a waiting line sends no question
 */
export function applyLines(slug, st, lines, { emitFrom = null, artifactOf = () => null, questionsOf = () => [] } = {}) {
  const events = [];
  for (const line of lines) {
    if (!line || typeof line !== 'object') continue;
    const at = Date.parse(line.at || '');
    if (line.run && line.run !== st.run) {
      // A new run: its gaps are its own, and the old run's end does not end it.
      st.run = line.run; st.longestGapMs = 0; st.prevLineAt = null; st.ended = false; st.openStages = {};
    }
    if (Number.isFinite(at)) {
      if (st.prevLineAt !== null) st.longestGapMs = Math.max(st.longestGapMs, at - st.prevLineAt);
      st.prevLineAt = at; st.lastLineAt = at;
    }
    const before = st.newest;
    st.newest = { event: line.event || null, agent: line.agent || null, status: line.status || null, at: line.at || null };
    if (line.driver) st.driver = line.driver;
    if (line.campaign) st.campaign = line.campaign;
    st.staleFor = null;
    const emit = emitFrom === null || (line.run === emitFrom.run && Number(line.seq) > emitFrom.seq);
    if (line.event === 'run-end') {
      st.ended = true;
      st.endedRun = line.run || st.run;
      if (emit) events.push({ event: 'run-end', slug, run: line.run || st.run, stoppedAt: line.stoppedAt || null, inferred: false, at: line.at || null });
      continue;
    }
    let { stage, slice } = stageOf(line);
    // An agent-end that names its stage and slice and no agent (written by hand) closes the open
    // stage agent of that stage and slice.
    let endKey = line.agent;
    if (line.event === 'agent-end' && !String(line.agent ?? '').trim() && STAGE_KINDS.includes(line.stage)) {
      stage = line.stage;
      slice = line.slice || null;
      endKey = Object.keys(st.openStages || {}).findLast((k) => {
        const at = stageOf({ agent: k });
        return at.stage === stage && (at.slice || null) === slice;
      }) ?? (slice ? `${stage}:${slice}` : stage);
    }
    // A stage agent holds a question (`decide hold`, a `held` line) and goes on with the work that
    // does not depend on it, or blocks in `decide wait` (a `waiting` line) for the person's answer.
    // Either line gives one `question` event with each held question that no earlier line sent, so
    // the person sees a question at its hold; the later waiting line of the same hold, and the
    // calls of the wait every few minutes, send nothing new.
    if (line.event === 'waiting' || line.event === 'held') {
      if (line.event === 'held') {
        // A hold is no wait: the agent works on, and its silence is judged as before the line.
        st.newest = before;
      } else {
        if (before && before.event !== 'waiting') st.waitingFrom = before;
        const until = Date.parse(line.until || '');
        if (Number.isFinite(until)) st.newest.until = until;
      }
      const keys = Array.isArray(line.keys) ? line.keys.map(String) : line.key ? [String(line.key)] : [];
      const seen = st.questionsSeen || [];
      const fresh = questionsOf(keys)
        .filter((q) => q && q.key && !seen.includes(`${q.key}@${q['held-at'] || ''}`));
      if (fresh.length) {
        st.questionsSeen = [...seen, ...fresh.map((q) => `${q.key}@${q['held-at'] || ''}`)].slice(-200);
        if (emit) events.push({ event: 'question', slug, run: line.run || st.run, stage, slice, agent: line.agent || null, questions: fresh, until: line.until || null, at: line.at || null });
      }
      continue;
    }
    // The wait ended: the agent works again, so its silence is judged as that of a running agent.
    if (line.event === 'wait-end') {
      if (st.waitingFrom) st.newest = st.waitingFrom;
      st.waitingFrom = null;
      continue;
    }
    // A stop request held: the agent that was stopped wrote no start and no end.
    if (line.event === 'stop-honoured') {
      if (emit) events.push({ event: 'stop', slug, run: line.run || st.run, stage: null, slice: null, kind: 'stop-request', reason: line.reason || null, at: line.at || null, resume: resumeCommand(slug) });
      continue;
    }
    if (!stage) continue;
    if (line.event === 'agent-start') {
      // A later stage of the same slice starts only after the earlier one returned: an earlier
      // stage that is still open lost its end line, and is not running.
      for (const k of laterStageCloses(st.openStages, stage, slice)) delete st.openStages[k];
      st.openStages[line.agent] = line.at || null;
      if (emit) events.push({ event: 'stage-start', slug, run: line.run || st.run, stage, slice, agent: line.agent, at: line.at || null });
      continue;
    }
    if (line.event !== 'agent-end') continue;
    const startedAt = st.openStages[endKey] || null;
    delete st.openStages[endKey];
    if (!emit) continue;
    const artifact = artifactOf(stage, slice);
    events.push({
      event: 'stage-end', slug, run: line.run || st.run, stage, slice, agent: endKey, parallel: 1,
      status: line.status || null, errors: Number.isFinite(Number(line.errors)) ? Number(line.errors) : null,
      startedAt, at: line.at || null, artifact: artifact ? artifact.rel : null, artifactStatus: artifact ? artifact.status : null,
      ...(stage === 'merge' ? mergeFields(line) : {}),
    });
    if (line.status === 'hard-stop' || line.status === 'stopped') {
      events.push({
        event: 'stop', slug, run: line.run || st.run, stage, slice,
        kind: line.status === 'stopped' ? 'stop-request' : 'hard-stop', at: line.at || null,
        resume: resumeCommand(slug),
      });
    }
    if (artifact && artifact.signal) {
      const key = `${artifact.rel}@${artifact.mtime}`;
      if (!st.decisionsSeen.includes(key)) {
        st.decisionsSeen = [...st.decisionsSeen, key].slice(-200);
        events.push({ event: 'decision', slug, run: line.run || st.run, stage, slice, artifact: artifact.rel, reasons: artifact.signal.reasons, intentBearing: artifact.signal.intentBearing, at: line.at || null });
      }
    }
  }
  return events;
}

/** The stages of one slice, in the order that a chain runs them. */
const CHAIN_STAGES = Object.freeze(['plan', 'implement', 'verify', 'review']);

/**
 * The open agents that the start of `stage` on `slice` closes: the open agents of an earlier stage
 * of the same slice. A slug-wide agent (no slice) closes nothing.
 */
export function laterStageCloses(openStages, stage, slice) {
  const rank = CHAIN_STAGES.indexOf(stage);
  if (!slice || rank <= 0) return [];
  return Object.keys(openStages || {}).filter((k) => {
    const at = stageOf({ agent: k });
    return at.slice === slice && CHAIN_STAGES.indexOf(at.stage) !== -1 && CHAIN_STAGES.indexOf(at.stage) < rank;
  });
}

/**
 * What a merge stage did, from its end line: whether it made a merge commit, the files of a
 * conflict it could not resolve, and whether its scratch copy is gone (a merge removes it).
 */
function mergeFields(line) {
  const merged = line.merged === true || line.merged === 'true' ? true : line.merged === false || line.merged === 'false' ? false : null;
  const conflicts = Array.isArray(line.conflicts) ? line.conflicts.map(String) : String(line.conflicts ?? '').split(',').map((s) => s.trim()).filter((s) => s && s !== 'none');
  const ok = line.status === 'complete' || (line.status == null && !conflicts.length);
  return { merged, conflicts, worktreeRemoved: ok && !conflicts.length };
}

/**
 * The command that resumes a stopped run: its own yolo drive. A packet of a campaign list
 * resumes the same way; the walk reads the packet states again.
 */
export function resumeCommand(slug) {
  return `/wf yolo ${slug}`;
}

/**
 * Silence, judged against the run's own cadence. A silence whose newest line
 * is an agent-start is a stale driver; one whose newest line is an agent-end
 * means every agent returned, so the run ended.
 *
 * `activityMs` is the newest write to the running agent's own transcript, when
 * the caller found it. With it, the agent is stale after AGENT_SILENT_MS of
 * transcript silence, and the journal cadence does not count.
 *
 * `lifeMs` is the newest write of the other records of the run (steps.jsonl, the progress
 * record): a step that a stage records is a sign of life as well. `jobAlive`: a job of the run
 * still runs, so the run is not silent, whatever the files say.
 *
 * Silence after an agent-end is only a guess that the run ended: it is said once as `quiet`, and
 * the watch goes on. Only the end line of the driver (run-end) ends a run.
 */
export function judgeSilence(slug, st, nowMs, watchStartMs, activityMs = null, { lifeMs = null, jobAlive = false } = {}) {
  if (st.ended || st.lastLineAt === null) return [];
  if (jobAlive) return [];
  // A re-arm resets `ended` for a relaunch; a run whose newest line is its end is silent by design.
  if (st.newest && st.newest.event === 'run-end') return [];
  // A stage agent that waits for an answer in `decide wait` is silent by design, until the end
  // of that call. Past the end, with no wait-end line, the command died: the silence counts.
  if (st.newest && st.newest.event === 'waiting' && !(Number.isFinite(st.newest.until) && nowMs > st.newest.until + WAIT_END_GRACE_MS)) return [];
  // An agent that started and has not ended still runs, whatever the newest line is: the end of a
  // verify beside a running implement is not the end of the run.
  const open = openAgents(st).length > 0;
  const running = open || Boolean(st.newest && st.newest.event === 'agent-start');
  const byTranscript = Number.isFinite(activityMs) && running;
  // The start of the watch bounds both signals: a watch never calls a run stale for silence before it started.
  const life = Number.isFinite(lifeMs) ? lifeMs : 0;
  const since = byTranscript ? Math.max(st.lastLineAt, activityMs, watchStartMs, life) : Math.max(st.lastLineAt, watchStartMs, life);
  const silentMs = nowMs - since;
  const limit = byTranscript ? AGENT_SILENT_MS : liveLimitMs(st);
  if (silentMs <= limit) return [];
  if (!open && st.newest && ENDS.includes(st.newest.event)) {
    // Every agent returned and the driver wrote no end: the driver may be between two agents, or
    // gone. Say it once for this silence; the end line of the driver, or the gone driver process
    // (--driver-pid), ends the watch.
    const quietKey = `quiet:${st.lastLineAt}`;
    if (st.staleFor === quietKey) return [];
    st.staleFor = quietKey;
    return [{ event: 'quiet', slug, run: st.run, inferred: true, lastAgent: st.newest.agent, lastStatus: st.newest.status, silentMinutes: Math.round(silentMs / 60000), limitMinutes: Math.round(limit / 60000), at: iso(nowMs) }];
  }
  const key = String(st.lastLineAt);
  if (st.staleFor === key) return [];
  st.staleFor = key;
  return [{
    event: 'stale', slug, run: st.run, lastAgent: st.newest && st.newest.agent, lastLineAt: iso(st.lastLineAt),
    silentMinutes: Math.round(silentMs / 60000), limitMinutes: Math.round(limit / 60000),
    signal: byTranscript ? 'transcript' : 'journal', at: iso(nowMs),
  }];
}

/**
 * The liveness of a run at a moment: `live` inside half the limit, `quiet`
 * past half of it, `stale` past it, `ended` after the run's end or a clean
 * stop, `none` before any line.
 */
// The lines after which silence is the end of the run, not a hung agent.
const ENDS = ['agent-end', 'stop-honoured'];

/** The agents of the run that started and have not ended, by label. */
export const openAgents = (st) => Object.keys((st && st.openStages) || {});

export function livenessOf(st, nowMs) {
  if (st.lastLineAt === null) return { state: 'none', silentMs: null, limitMs: liveLimitMs(st) };
  const silentMs = Math.max(0, nowMs - st.lastLineAt);
  const limitMs = liveLimitMs(st);
  if (st.ended || (st.newest && st.newest.event === 'run-end')) return { state: 'ended', silentMs, limitMs };
  if (silentMs > limitMs) return { state: !openAgents(st).length && st.newest && ENDS.includes(st.newest.event) ? 'ended' : 'stale', silentMs, limitMs };
  if (silentMs > limitMs / 2) return { state: 'quiet', silentMs, limitMs };
  return { state: 'live', silentMs, limitMs };
}

