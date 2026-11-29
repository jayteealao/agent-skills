// The folder of the wf skill, `<skill-dir>` of every reference, resolved once by code.
//
// Only the session that loaded SKILL.md knows `<skill-dir>` (the host shows the folder of the
// skill). A sub-agent, a driven stage agent, an agent of a run, or a session after a compaction
// reads a reference that says `node "<skill-dir>/scripts/wf.mjs"` and has no folder for it. So
// every prompt that code builds for another agent carries one `skill-dir:` line, and the
// dispatch and the brief print it too. With no such line, `node "$HOME/.sdlc/bin/wf.mjs"
// skill-dir` prints the folder: the session start of every host writes that stable entry point.
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ENV_RULES, skillDirLineOf } from './env-rules.mjs';

const slash = (p) => String(p).replace(/\\/g, '/').replace(/\/+$/, '');

/** The absolute folder of the wf skill of this plugin copy, with forward slashes. */
export const SKILL_DIR = slash(resolve(dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'wf'));

/** The skill folder of a reference folder (`<skill-dir>/reference`). */
export const skillDirOf = (referenceRoot) => slash(referenceRoot).replace(/\/reference$/, '');

/** The stable entry point that prints the folder when no prompt names it. */
export const SKILL_DIR_FALLBACK = 'node "$HOME/.sdlc/bin/wf.mjs" skill-dir';

/** The rules of the environment that every agent meets (lib/env-rules.mjs). */
export { ENV_RULES };

/** The line that binds `<skill-dir>` for an agent that did not load the skill, and the rules of the environment. */
export function skillDirLine(dir = SKILL_DIR) {
  return skillDirLineOf(slash(dir));
}
