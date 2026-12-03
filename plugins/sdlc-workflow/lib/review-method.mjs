// The method of a review scout, and the tiers of its refuters. One source for the two prompts: the
// scout prompt of review/_dispatch.md Step 3 holds SCOUT_METHOD and SCOUT_COVERAGE word for word
// (a unit test checks it), and the yolo driver builds its scout prompt from the same constants.
// Pure: the driver build inlines this module.

/** What a scout does before it reports a finding. `<skill-dir>` is the skill folder of the run. */
export const SCOUT_METHOD = [
  'METHOD. Do these before you report any finding:',
  '1. Read what the change is for: the acceptance checks of the slices in scope, their plan steps, and the goal of the intake.',
  '2. Read each changed function whole. Find its callers with `rg -n "<name>"` and read them, and read its tests. A changed',
  '   contract breaks its callers: follow it into them, also into files that the diff does not touch.',
  '3. For each candidate, write its scenario: the input or the interleaving that fails, and the path it takes, citing',
  '   file:line on that path, lines outside the diff included. A candidate with no scenario is not a finding.',
  '4. Before you say that the change misuses a dependency, read the installed source of that dependency, per',
  '   `<skill-dir>/reference/_source-study.md` (the `study-sources` skill).',
  'Grade each finding by the impact that its scenario reaches in this codebase. The severity anchor of the rubric is the',
  'ceiling, not the grade. A "missing X" with no failure path is LOW or NIT.',
  'Report only issues that the change makes or touches.',
].join('\n');

/** What a scout returns besides its findings: what it checked, what it could not, and the open findings it cleared. */
export const SCOUT_COVERAGE = [
  'COVERAGE. Return "checked": the sections of the rubric that you worked through. Return "notChecked": one',
  '{ "what", "why" } for each section or file that you could not check. An empty findings list with an empty',
  'checked list reads as "did not look".',
  'OPEN FINDINGS. Check each open finding of your dimension again at HEAD. When it is still there, report it again',
  'as a finding. When it is gone, list it under "cleared" as { "id", "reason" }, the reason with file:line. Do not',
  'clear a finding that you did not check.',
].join('\n');

/** The method block with the skill folder of the run in place of `<skill-dir>`. */
export const scoutMethod = (skillDir) => SCOUT_METHOD.replace(/<skill-dir>/g, String(skillDir ?? '<skill-dir>'));

/** True when a finding carries a failure scenario: the input or interleaving and its path. */
export const hasScenario = (f) => Boolean(f && typeof f.scenario === 'string' && f.scenario.trim());

/** The severities whose findings get two refuters at high effort; the others get one. */
export const DEEP_REFUTE_SEVERITIES = Object.freeze(['BLOCKER', 'HIGH']);

/** The two angles of the refuters of a BLOCKER or HIGH finding. */
export const REFUTE_ANGLES = Object.freeze([
  { key: 'guard', text: 'Look upstream: find the guard, the caller or the type that keeps the failing input or interleaving from reaching this code.' },
  { key: 'run', text: 'Run the scenario in your head line by line at HEAD: show where it does not happen as written.' },
]);

/**
 * The verdict of a finding that two refuters checked: it falls only when both refute it, and it
 * stands when either one cannot. Returns the reason of the refuters, or null when it stands.
 */
export function bothRefuted(verdicts) {
  const list = (verdicts ?? []).filter(Boolean);
  if (list.length < 2 || !list.every((v) => v.refuted === true)) return null;
  return list.map((v) => String(v.reason || 'refuted')).join(' | ');
}
