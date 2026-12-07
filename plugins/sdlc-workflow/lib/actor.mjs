// Who runs a command: an agent of a run, or the session of the person.
//
// A launcher that starts each agent as its own process (the Codex driver, an orchestrate builder
// or validator) sets WF_ACTOR in the environment of that process. On a host whose sub-agents
// share the process of the session, a hook refuses the same commands for a sub-agent early
// (hooks/person-guard.mjs). No WF_ACTOR proves nothing: a write in the name of the person needs
// the proof of lib/person-proof.mjs, checked in the handler.
//
// An agent of a run writes nothing in the name of the person: no entry by the person, no steer,
// no approval, no rule of the project, no standing answer. It holds the question and waits.
import { readFileSync } from 'node:fs';
import { basename, isAbsolute, resolve } from 'node:path';
import { requirePerson } from './person-proof.mjs';
import { BOOLEAN_FLAGS } from './cli-flags.mjs';
import { commandAt, segmentsOf } from './shell-words.mjs';

export const ACTOR_ENV = 'WF_ACTOR';

/** The name of the agent that runs this process, or null when none is named. */
export const callerActor = (env = process.env) => String(env[ACTOR_ENV] ?? '').trim() || null;

/**
 * Refuse `what` (for example "write a steer") unless the person is proven: an agent of a run is
 * refused, and so is a caller with no proof (lib/person-proof.mjs). `opts.witness` is a check of
 * the answer log of the session (or true when the handler checked it itself).
 */
export function personOnly(what, env = process.env, opts = {}) {
  return requirePerson(what, { env, ...opts });
}

/**
 * What an entries file of decide add does in the name of the person, or null. A file that the
 * test cannot read yet (one the same command writes) is refused: write the file first.
 */
function personInFile(path, cwd) {
  let entries;
  try {
    entries = JSON.parse(readFileSync(isAbsolute(path) ? path : resolve(cwd ?? process.cwd(), path), 'utf8'));
  } catch {
    return 'record entries from a file that cannot be read before the command runs (write the file in an earlier call)';
  }
  const list = Array.isArray(entries) ? entries : entries?.answers ?? entries?.decisions ?? [entries];
  if (list.some((e) => e?.by === 'person')) return 'record an entry by the person';
  if (list.some((e) => e?.kind === 'steer' || e?.kind === 'approval')) return 'write a steer or an approval';
  return null;
}

// The operations of the person, by their words (the script of a sibling first), and what each does.
export const PERSON_OPS = [
  ['rule add', 'add a rule of the project'], ['rule adopt', 'add a rule of the project'], ['rule end', 'end a rule of the project'],
  ['carried place', 'place a carried red'], ['carried drop', 'drop a carried red'],
  ['report decide', 'decide what to build'],
  ['standing set', 'set a standing answer'], ['standing clear', 'clear a standing answer'], ['standing decline', 'decline a standing answer'],
  ['consent grant', 'grant consent'], ['consent revoke', 'revoke consent'],
  ['design approve', 'record an approval'], ['design waive', 'waive a design check'],
  ['decide import', 'import the old answer logs'],
  ['campaign skip', 'skip a packet'], ['campaign unskip', 'skip a packet'], ['campaign ahead', 'let a packet run ahead'], ['campaign digest', 'record an approval'], ['campaign reshape', 'change the shape of a list'], ['campaign confirm', 'confirm a proposed packet'], ['campaign move', 'change the order of a list'],
  ['orchestrate contract approve', 'record an approval'], ['orchestrate contract design', 'record an approval'],
  ['orchestrate change approve', 'record an approval'], ['orchestrate change refuse', 'record an approval'],
  ['orchestrate answer', 'record an entry by the person'], ['orchestrate agents', 'record an entry by the person'],
  ['orchestrate limit', 'raise a limit of the run'], ['orchestrate live', 'let the run work on a live checkout'], ['orchestrate waive', 'waive a guard of an effect'],
  ['prototype exit', 'end a prototype'],
  ['findings approve', 'record an approval'], ['campaign scope-migrate', 'move a list to the packet scope'],
  ['obligation cancel', 'cancel an obligation'],
  ['campaign split', 'split a packet'],
  ['campaign change approve', 'record an approval'], ['campaign change refuse', 'record an approval'], ['campaign change undo', 'undo a change set'],
  ['change approve', 'record an approval'], ['change refuse', 'record an approval'], ['change undo', 'undo a change set'],
];

const SCRIPT = /(?:^|[\\/])(wf|campaign|orchestrate|prototype)\.mjs$/;

/** The positional words and the flags of the words after a script. */
function argvOf(words) {
  const pos = [];
  const flags = {};
  for (let k = 0; k < words.length; k += 1) {
    const t = words[k].text;
    const m = /^--([\w-]+)(?:=(.*))?$/.exec(t);
    if (!m || words[k].quoted) { pos.push(t); continue; }
    if (m[2] !== undefined) { flags[m[1]] = m[2]; continue; }
    if (BOOLEAN_FLAGS.has(m[1]) || k + 1 >= words.length || /^--/.test(words[k + 1].text)) { flags[m[1]] = true; continue; }
    flags[m[1]] = words[k + 1].text;
    k += 1;
  }
  return { pos, flags };
}

/** What one call of a wf script does in the name of the person, or null. */
function personOpOf(script, args, cwd) {
  const { pos, flags } = argvOf(args);
  const words = [...(script === 'wf' ? [] : [script]), ...pos].map((w) => w.toLowerCase());
  const said = words.join(' ');
  if (said.startsWith('decide add')) {
    if (flags.by === 'person') return 'record an entry by the person';
    if (flags.kind === 'steer' || flags.kind === 'approval') return 'write a steer or an approval';
    if (flags.replaces) return 'replace an entry';
    if (typeof flags.file === 'string') return personInFile(flags.file, cwd);
    return null;
  }
  const hit = PERSON_OPS.find(([op]) => said === op || said.startsWith(`${op} `));
  return hit ? hit[1] : null;
}

/**
 * The commands of wf that only the session of the person runs, read from a shell command line:
 * each command whose program is node and whose script is wf.mjs or a sibling script (or a shell
 * variable that names one: `node $wf`). A command that only mentions the words is not one. This
 * is an early message for a sub-agent; the handlers hold the rule.
 */
export function personOnlyCommand(command, { cwd } = {}) {
  for (const { script, args } of wfCalls(command)) {
    const what = personOpOf(script, args, cwd);
    if (what) return what;
  }
  return null;
}

/**
 * Each call of a wf script in a shell command line: `{ script, args }`, the script by its name
 * (`wf`, `campaign`, …) and the words after it.
 */
function* wfCalls(command) {
  for (const seg of segmentsOf(command)) {
    const words = seg.filter((w) => !w.redirect);
    const at = commandAt(words);
    const prog = words[at];
    if (!prog || !/^node(?:\.exe)?$/i.test(basename(prog.text.replace(/\\/g, '/')))) continue;
    // The script: the first word after node's own flags.
    let k = at + 1;
    while (k < words.length && /^-/.test(words[k].text)) k += 1;
    const scriptWord = words[k];
    if (!scriptWord) continue;
    const m = SCRIPT.exec(scriptWord.text.replace(/\\/g, '/'));
    const script = m ? m[1] : scriptWord.variable || /^\$/.test(scriptWord.text) ? 'wf' : null;
    if (script) yield { script, args: words.slice(k + 1) };
  }
}

/**
 * The actors that a shell command line names in the talk of a run: the `--as` of each call of a
 * wf script, and for a talk command with no `--as` the name of `--stage` with `--slice`.
 */
export function namedActors(command) {
  const out = [];
  for (const { script, args } of wfCalls(command)) {
    const { pos, flags } = argvOf(args);
    if (typeof flags.as === 'string' && flags.as.trim()) out.push(flags.as.trim());
    else if (script === 'wf' && String(pos[0] ?? '').toLowerCase() === 'talk' && typeof flags.stage === 'string' && flags.stage) {
      out.push(`${flags.stage}:${typeof flags.slice === 'string' && flags.slice && flags.slice !== 'slug-wide' ? flags.slice : 'slug-wide'}`);
    }
  }
  return [...new Set(out)];
}

