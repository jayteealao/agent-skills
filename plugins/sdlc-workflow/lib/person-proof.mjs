// The proof that a write in the name of the person comes from the person.
//
// No WF_ACTOR proves nothing: a shell can clear the variable, and a sub-agent that starts its own
// host (`claude -p`, `codex exec`) runs with none. A write by the person, a steer, an approval, a
// rule, a standing answer or a consent passes only with one of these proofs, checked in the
// handler that writes it:
//
//   host      the wf_person tool of the MCP server: the host asked the person to confirm the call.
//             The server writes a token for the call in the temp folder and gives the worker
//             its name in WF_PERSON_PROOF; the token is removed when the call ends.
//   witness   an answer that the host question tool of this session logged (lib/answers.mjs),
//             for an answer entry by the person, matched entry by entry (lib/answer-witness.mjs).
//             A handler that reads the log itself (consent grant, design approve) proves its write
//             the same way. The witness id `A-<n>` that the question hook returns names the
//             event; the text match of the question stays as the fallback.
//   terminal  a command that a person typed in a terminal: stdin and stdout are a terminal, and
//             no agent host is in the environment.
//
// The token and the log guard against mistakes of an agent, not against a hostile shell: the
// shell-write guard refuses writes to them, and that is all.
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { agentFix, refuse } from './fix.mjs';
import { writeFileAtomic } from './atomic-write.mjs';
import { WITNESS_ID } from './answers.mjs';

export const PROOF_ENV = 'WF_PERSON_PROOF';
/** The session of the host, as the MCP server gives it to a worker. */
export const SESSION_ENV = 'WF_SESSION_ID';
/** The variables that name the session of the host, in order: the server's, then each host's own. */
export const SESSION_ENVS = Object.freeze([SESSION_ENV, 'CLAUDE_CODE_SESSION_ID', 'CLAUDE_SESSION_ID', 'CODEX_SESSION_ID', 'CODEX_THREAD_ID', 'PI_SESSION_ID']);
/** The variables that an agent host sets in its shell: a command with one of them was not typed by the person. */
const AGENT_HOST_ENVS = Object.freeze(['CLAUDECODE', 'CLAUDE_CODE_SESSION_ID', 'CLAUDE_CODE_ENTRYPOINT', 'AI_AGENT', 'CODEX_SANDBOX', 'CODEX_THREAD_ID', 'CODEX_SESSION_ID', 'CODEX_CI', 'PI_SESSION_ID', 'PI_CODING_AGENT', 'SDLC_MCP']);
/** How long a host token holds: the server removes it at the end of the call, this is the backstop. */
export const PROOF_MS = 60 * 60_000;

/** The folder of the host tokens: in the temp folder of this user, shared by the server and its workers. */
export const proofDir = () => join(tmpdir(), 'sdlc-person-proof');

/**
 * Write the token of one confirmed call of the person. Returns `{ token, env, release }`: `env`
 * goes into the env of the worker, and `release()` removes the token.
 */
export function mintHostProof({ op = null, now = new Date() } = {}) {
  const token = randomBytes(16).toString('hex');
  const dir = proofDir();
  mkdirSync(dir, { recursive: true });
  const file = join(dir, token);
  writeFileAtomic(file, `${JSON.stringify({ at: now.toISOString(), op, pid: process.pid })}\n`);
  return { token, env: { [PROOF_ENV]: token }, release: () => rmSync(file, { force: true }) };
}

/** Whether the env carries the token of a call that the host confirmed. */
export function hostConfirmed(env = process.env, { now = Date.now() } = {}) {
  const token = String(env?.[PROOF_ENV] ?? '').trim();
  if (!/^[0-9a-f]{32}$/.test(token)) return false;
  try {
    const row = JSON.parse(readFileSync(join(proofDir(), token), 'utf8'));
    const at = Date.parse(row.at);
    return at <= now + 60_000 && now - at <= PROOF_MS;
  } catch { return false; }
}

/** The session of the host that runs this command, or null when it cannot be told. */
export function sessionOf(env = process.env) {
  for (const k of SESSION_ENVS) {
    const v = String(env?.[k] ?? '').trim();
    if (v) return v;
  }
  return null;
}

/** Whether a person typed this command in a terminal: a terminal on both ends, and no agent host. */
export function atTerminal(env = process.env, stdio = process) {
  if (AGENT_HOST_ENVS.some((k) => String(env?.[k] ?? '').trim())) return false;
  return Boolean(stdio?.stdin?.isTTY && stdio?.stdout?.isTTY);
}

/** The fix of a write in the name of the person with no proof. */
export const PERSON_FIX = 'In the main session, call wf_person with the same operation: the host asks the person to confirm it. For an answer that the person picked in AskUserQuestion, record it with the question as asked: the answer log of this session proves it. A sub-agent never does either: it holds the question with decide hold.';

/**
 * The proof that the person makes this write, or a refusal. `what` names the write ("record an
 * entry"). `witness`: a function that says whether the answer log of this session proves the
 * write (it gets the session), or true when the handler proved it itself.
 * Returns `{ kind: 'host' | 'witness' | 'terminal', session }`.
 */
export function requirePerson(what, { env = process.env, witness = null, stdio = process } = {}) {
  const actor = String(env?.WF_ACTOR ?? '').trim();
  if (actor) {
    throw refuse(`${actor} is an agent of a run: it does not ${what} in the name of the person`, agentFix('Hold the question for the person with decide hold and wait for the answer with decide wait. For a choice of your own, record it with --by stage or --by delegate. For another agent, post in the talk.'));
  }
  const session = sessionOf(env);
  if (hostConfirmed(env)) return { kind: 'host', session };
  if (witness === true) return { kind: 'witness', session };
  if (typeof witness === 'function' && session && witness(session)) return { kind: 'witness', session };
  if (atTerminal(env, stdio)) return { kind: 'terminal', session };
  throw refuse(`nothing proves that the person asked to ${what}: no confirmed wf_person call${typeof witness === 'function' ? `, and no answer of ${session ? 'this session' : 'a known session'} in the answer log matches it` : ''}`, agentFix(PERSON_FIX));
}

/**
 * The session whose logged answers prove a write that reads the answer log itself (consent grant,
 * design approve): `{ session }` for findAnswer, with `session: null` (any named session) only for
 * a confirmed wf_person call that has no session. Refuses an agent, and a caller with no session.
 * With `witness`, the witness id `A-<n>` that the question hook gave for the answer, the result
 * carries it too, so findAnswer reads that event first and matches the text only as the fallback.
 */
export function answerSession(what, env = process.env, { witness = null } = {}) {
  const actor = String(env?.WF_ACTOR ?? '').trim();
  if (actor) requirePerson(what, { env });
  const id = typeof witness === 'string' && WITNESS_ID.test(witness.trim()) ? { witness: witness.trim() } : {};
  const session = sessionOf(env);
  if (session) return { session, ...id };
  if (hostConfirmed(env)) return { session: null, ...id };
  throw refuse(`nothing tells the session that asked the person, so no logged answer proves that the person asked to ${what}`, agentFix(PERSON_FIX));
}

/** Whether the person is proven for a write, with no throw. */
export function personProven(what, opts = {}) {
  try { requirePerson(what, opts); return true; } catch { return false; }
}
