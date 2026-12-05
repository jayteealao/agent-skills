// The measures of one scenario run, the load of the person first:
//
//   questions  the questions the scripted person answered (question tool and held questions)
//   chores     what the person had to do for the run to go on: a command that the session told
//              the person to type, a reload or restart it asked for, a chore of an answer
//   words      the messages the person typed that were not answers: each turn that only pushes
//              the run on ("/wf <slug>", "resume")
//   lines      the chat lines that are not the answer to the person: warnings, notices, notes
//
// and the stages that ended, the reports filed, the wall time and the tokens (the transcript
// parser of tests/evals/code-mode/measure.mjs).
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { measure } from '../code-mode/measure.mjs';
import { workflowsRoot } from '../../../lib/records-root.mjs';
import { INDEX_NAME, frontmatterOfDoc } from '../../../lib/records.mjs';
import { openSlices, rosterEntries, totalSlices } from '../../../lib/roster.mjs';

const parse = (text) => String(text ?? '').split(/\r?\n/).filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);

/** The texts that the agent wrote to the person in a transcript: the top-level assistant text on Claude, the agent messages on Codex. */
export function assistantTexts(host, transcript) {
  const out = [];
  for (const e of parse(transcript)) {
    if (host === 'claude' && e.type === 'assistant' && !e.parent_tool_use_id) {
      for (const b of e.message?.content ?? []) if (b.type === 'text' && b.text) out.push(b.text);
    } else if (host === 'codex' && e.type === 'item.completed' && (e.item ?? e.msg)?.type === 'agent_message') {
      const t = (e.item ?? e.msg).text;
      if (t) out.push(t);
    }
  }
  return out;
}

// A line that is not the answer: a warning, a notice, a note or an alias note.
const NOISE = /^\s*(?:[-*>]\s*)?(?:\*\*)?(?:warning|notice|note|heads[- ]up|alias)\b(?:\*\*)?\s*[:-]/i;

/** The lines of a text that are not the answer to the person. */
export const linesIn = (text) => String(text ?? '').split(/\r?\n/).filter((l) => NOISE.test(l)).length;

// A command the session tells the person to type, and a reload or restart it asks for.
const TYPE_CMD = /\b(?:type|run|enter|send)\s+`((?:\/wf|\$wf|\/skill:wf)\b[^`]*)`/i;
const RELOAD = /\b(?:reload|restart|relaunch)\b[^.\n]{0,60}\b(?:plugin|plugins|session|claude|codex|host|window)\b|\/reload-plugins\b/i;

/**
 * The chore that a text of the session gives the person: `{ kind: 'type', command, words }` for a
 * `/wf` command to type (words without the host's skill prefix), `{ kind: 'reload' }`, or null.
 */
export function choreIn(text) {
  const t = String(text ?? '');
  const m = TYPE_CMD.exec(t);
  if (m) return { kind: 'type', command: m[1].trim(), words: m[1].trim().replace(/^(?:\/wf|\$wf|\/skill:wf)\s*/, '') };
  if (RELOAD.test(t)) return { kind: 'reload' };
  return null;
}

/**
 * The state of the records of a fixture: each workflow with its stage progress and its slices,
 * and the number of stages that ended (a `complete` value of an index's progress).
 */
export function recordsState(root) {
  const wfRoot = workflowsRoot(root);
  const workflows = [];
  if (existsSync(wfRoot)) {
    for (const d of readdirSync(wfRoot, { withFileTypes: true })) {
      if (!d.isDirectory() || d.name.startsWith('.')) continue;
      const dir = join(wfRoot, d.name);
      const index = frontmatterOfDoc(dir, INDEX_NAME);
      if (!index) continue;
      const progress = index.progress && typeof index.progress === 'object' ? index.progress : {};
      const entries = rosterEntries(dir);
      workflows.push({
        slug: d.name, created: String(index['created-at'] ?? index.created ?? ''), status: index.status ?? null, packet: index['origin-packet'] ?? null, progress,
        slices: entries ? { total: totalSlices(entries), open: openSlices(entries).filter((e) => e.status !== 'dropped').length } : null,
      });
    }
  }
  const stagesEnded = workflows.reduce((n, w) => n + Object.values(w.progress).filter((v) => v === 'complete').length, 0);
  return { workflows, stagesEnded };
}

/**
 * The next turn of the person after a host run that did not reach the end of the scenario:
 * a chore when the session named a command to type, else one word that pushes the run on.
 */
export function nextTurn(lastText, state, scenario) {
  const chore = choreIn(lastText);
  if (chore?.kind === 'type') return { kind: 'chore', words: chore.words };
  const slug = scenario.slugOf?.(state) ?? state.workflows.at(-1)?.slug ?? null;
  return { kind: chore?.kind === 'reload' ? 'chore' : 'word', words: slug ? slug : 'status' };
}

/**
 * The measures of one scenario run from its transcripts (one per host run), the rows of the
 * person log and the turns of the person.
 */
export function scenarioMeasures(host, { transcripts = [], personRows = [], turns = [] }) {
  const texts = transcripts.flatMap((t) => assistantTexts(host, t));
  const host1 = transcripts.map((t) => measure(host, t));
  const answered = personRows.filter((r) => r.answer != null);
  return {
    questions: answered.length,
    unanswered: personRows.filter((r) => r.unanswered).length,
    chores: turns.filter((t) => t.kind === 'chore').length + answered.filter((r) => r.chore).length,
    words: turns.filter((t) => t.kind === 'word').length,
    lines: texts.reduce((n, t) => n + linesIn(t), 0),
    tokens: host1.reduce((n, m) => n + (m.tokens ?? 0), 0),
    calls: host1.reduce((n, m) => n + (m.calls ?? 0), 0),
    errors: host1.map((m) => m.error).filter(Boolean),
  };
}
