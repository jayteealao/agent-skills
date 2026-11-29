// The rules of the environment that every agent meets, and the skill-dir line that carries them.
// lib/skill-dir.mjs gives the line its own folder; the yolo driver gives it the folder of its
// reference root. The build of the driver (scripts/build-drivers.mjs) inlines this module, so it
// stays pure: no import, and nothing but declarations.

/**
 * The rules of the environment that every agent meets: the blocks of the hooks, the waits, the
 * tools of the main session. An agent that no brief built gets them from the SubagentStart hook.
 * skills/wf/workflows/optimize.js copies the text; lint:drift compares the copy.
 */
export const ENV_RULES = 'ENV: search with `fd` and `rg`, never `find` or `grep` (a hook blocks them). Never `sleep`: wait with `wf_wait`, or run a long command as a job (`talk job`). Make each wf call with the wf tools; the shell form is the fallback. `update_plan` and `TodoWrite` belong to the main session. Start no more sub-agents at a time than your brief allows (6 when it names no number).';

/** The line that binds `<skill-dir>` to the folder `d` (forward slashes) for an agent that did not load the skill, then the rules of the environment. */
export function skillDirLineOf(d) {
  return `skill-dir: ${d}\n` +
    `Each \`<skill-dir>\` in a file you read is this folder, and each \`wf.mjs\` command runs as \`node "${d}/scripts/wf.mjs" …\`. ` +
    'Never search the disk for wf.mjs, a script or the plugin folder.' + `\n${ENV_RULES}`;
}
