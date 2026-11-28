// The proof of the person in a test: the token that the wf_person tool of the MCP server writes
// for a call that the host confirmed (lib/person-proof.mjs). A test that runs a write of the
// person, in its process or in a child process with its env, takes it from here.
import { PROOF_ENV, mintHostProof } from '../../lib/person-proof.mjs';

// One token for the test process, removed when it exits.
let proof = null;
const token = () => {
  if (!proof) { proof = mintHostProof({ op: 'test' }); process.on('exit', () => proof.release()); }
  return proof.token;
};

/** The env of a child process that runs as the person: a host token, and no actor. */
export function personEnv(base = process.env) {
  const env = { ...base, [PROOF_ENV]: token() };
  delete env.WF_ACTOR;
  return env;
}

/** Run as the person for the rest of this test process: the env of the process carries a host token. */
export function actAsPerson() {
  process.env[PROOF_ENV] = token();
  return process.env[PROOF_ENV];
}
/** Run `fn` with no proof of the person: the env of the process loses its host token for the call. */
export function withoutProof(fn) {
  const old = process.env[PROOF_ENV];
  delete process.env[PROOF_ENV];
  const back = () => { if (old !== undefined) process.env[PROOF_ENV] = old; };
  try {
    const r = fn();
    if (r && typeof r.then === 'function') return r.finally(back);
    back();
    return r;
  } catch (e) { back(); throw e; }
}

export { PROOF_ENV };
