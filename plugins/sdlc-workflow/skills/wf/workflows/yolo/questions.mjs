// ---------------------------------------------------------------------------
// QUESTIONS. A stage returns an intent-bearing decision as a question; the run stops and
// the main session asks it. questionsOf() keeps the entries that name a key and a question.
// ---------------------------------------------------------------------------
export function questionsOf(res) {
  const list = res && Array.isArray(res.questions) ? res.questions : []
  return list
    .filter(q => q && typeof q === 'object' && String(q.key || '').trim() && String(q.question || '').trim())
    .map(q => ({ ...q, stage: q.stage || (res && res.stage) || null, slice: sliceOf(q.slice || (res && res.slice)) }))
}

// A slug-wide stage has no slice. An agent sometimes names its scope as the slice.
export function sliceOf(s) {
  return !s || s === 'slug-wide' ? null : s
}

// The questions as one line each, for the stop reason.
export function questionsText(list) {
  return (list || []).map(q => `${q.key}: ${String(q.question).slice(0, 200)}` +
    `${q.recommended ? ` (recommended: ${String(q.recommended).slice(0, 80)})` : ''}`).join('; ')
}

// The answers that reach this stage of this slice: the entries of args.answered whose stage
// and slice match (an entry with no stage or no slice matches any), the newest per key.
// One stage can stop on several questions, so it gets every answer in `all`.
export function answeredFor(answered, stage, sliceArg) {
  const hits = (answered || []).filter(a => a && (!a.stage || a.stage === stage) && (!sliceOf(a.slice) || sliceOf(a.slice) === sliceArg))
  const byKey = new Map(hits.map((a, i) => [a.key || `#${i}`, a]))
  const list = [...byKey.values()]
  if (!list.length) return null
  if (list.length === 1) return list[0]
  return { ...list[list.length - 1], key: list.map(a => a.key || 'answer').join(','), all: list }
}
// The stops that ask the person what the work is for; every other stop guards the work (safety),
// or is a fault of wf (wf-bug), or a stop that the person asked for (request).
export const INTENT_STOPS = new Set(['charter-checkpoint', 'steering-checkpoint'])
export function stopClassOf(o, bugs) {
  if (!o || !o.stopped) return null
  if ((Array.isArray(o.questions) && o.questions.length) || INTENT_STOPS.has(o.stoppedAt)) return 'intent'
  if (o.stoppedAt === 'stop-request') return 'request'
  return bugs.length ? 'wf-bug' : 'safety'
}

// stopOut() — the one shape of a stop. `at` is the stop point (a stage, 'stop-request', 'exec',
// a checkpoint); `extra` carries the fields of the walk that stopped (mode, slice, ran, route).
export function stopOut(at, reason, extra) {
  return { ok: false, stopped: true, stoppedAt: at, reason, ...extra }
}

// seeStop() — an agent of this run found a stop request: the driver starts no further stage.
export function seeStop(reason) {
  if (!STOP_SEEN.reason) STOP_SEEN.reason = String(reason || 'stop request')
}

// bothStops() — a walk returns one stop. When a second stop came at the same boundary (a fix branch
// that is not merged, beside a stage that stopped), its reason joins the first: no stop is lost.
export function bothStops(first, second) {
  if (!first) return second || null
  if (!second) return first
  // The same stop request, seen at two places, is one stop.
  if (first.stoppedAt === 'stop-request' && second.stoppedAt === 'stop-request') return first
  return { ...first, reason: `${first.reason} ALSO, at '${second.stoppedAt}': ${second.reason}`, alsoStopped: { at: second.stoppedAt, reason: second.reason, route: second.route || null } }
}

// settle() — the steps after a stage returns, the same in every walk. A stop request means the
// stage did no work, so it joins nothing. Otherwise the decisions get their classes (one
// corrective round; driveReview classifies a review itself), the result joins `ran` when the
// walk keeps one, and status 'questions' stops the walk. Returns { res, stop }, where stop is
// 'stop-request', 'questions' or null.
export async function settle(res, idx, ran) {
  if (res && res.status === 'stopped') {
    seeStop(res.stopReason)
    return { res, stop: 'stop-request' }
  }
  if (res && res.stage !== 'review') res = await classifyDecisions(res, idx)
  if (ran) ran.push(res)
  return { res, stop: res && res.status === 'questions' ? 'questions' : null }
}

// The stop of a stage that returned questions: the run stops, and the main session asks them.
export function questionStop(res) {
  const questions = questionsOf(res)
  const at = (res && res.stage) || 'stage'
  return stopOut(at,
    questions.length
      ? `${at} waits for the person: ${questionsText(questions)}`
      : `${at} returned status questions without a question`,
    { questions, route: `answer the questions, then re-run /wf yolo ${slug}` })
}
