// The values that the records, the commands and the drivers share. Each module imports them
// from here. The schema (schemas/frontmatter.schema.json) holds the same enums, and
// `npm run lint:drift` checks that they are equal. The build of the yolo driver
// (scripts/build-drivers.mjs) inlines this module.
//
// No import here, and nothing but declarations: records.mjs and derive.mjs read these on every
// write, and the driver build refuses an impure module.

/** The statuses of a slice in the roster (03-slice.md). */
export const ROSTER_STATUSES = Object.freeze(['defined', 'in-progress', 'complete', 'deferred', 'skipped', 'dropped']);

/** A slice whose roster status is one of these is done: no stage of it is left to run. */
export const SLICE_DONE = Object.freeze(new Set(['complete', 'deferred', 'skipped', 'dropped']));

/**
 * A slice whose roster status is one of these is closed: nobody reads a note or a message to it,
 * and stage-done never changes its status. A deferred slice is done but not closed: it still waits
 * on the evidence of its deferral, and a verify of it runs again.
 */
export const SLICE_CLOSED = Object.freeze(new Set(['complete', 'skipped', 'dropped']));

/** The values of `progress.<stage>` in the index. */
export const PROGRESS_VALUES = Object.freeze(['not-started', 'in-progress', 'complete', 'skipped']);

/** The `status` of the index of a workflow. `ship finish` writes `shipped`. */
export const WORKFLOW_STATUSES = Object.freeze(['active', 'complete', 'closed', 'shipped']);

/** The size of a slice, from its estimated steps (lib/derive.mjs complexityOf). */
export const COMPLEXITY = Object.freeze(['xs', 's', 'm', 'l', 'xl']);

/** The `ux-impact` of a change or a slice. */
export const UX_IMPACT = Object.freeze(['none', 'visual', 'flow', 'new-surface']);

/** The ux-impact values that need a design stage. */
export const DESIGN_UX_IMPACT = Object.freeze(new Set(['visual', 'flow', 'new-surface']));

/** The change modes (a fix, a hotfix or a refactor): one slice, and stage files with no slice suffix. */
export const CHANGE_MODES = Object.freeze(['fix', 'hotfix', 'refactor']);

/** The verdicts of a review that let a workflow ship. */
export const REVIEW_CLEAN_VERDICTS = Object.freeze(['ship', 'ship-with-caveats']);

/** A slice whose implement failed this many times since the last retry is a split question. */
export const SPLIT_AFTER_STOPS = 2;

// The numbers that the prose of skills/wf/reference states too. The prose writes each one after a
// marker, `<!-- n:NAME -->6`, and `npm run lint:drift` checks that the two agree.

/** The agents that a run of a driver starts at once, the wave size of every host (args.agentSlots overrides it). */
export const AGENT_SLOTS = 6;

/** The fix agents that run at once, under AGENT_SLOTS. */
export const FIX_SLOTS = 3;

/** The longest command that `step check --run` runs itself, in minutes; a longer check is a job. */
export const CHECK_RUN_MINUTES = 8;
