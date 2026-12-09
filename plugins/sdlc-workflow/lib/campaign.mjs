// lib/campaign.mjs — the pure helpers that outlive the wave campaign.
// The wave driver, the ledger and the dependency graph are gone; the walk's disk side is
// scripts/campaign.mjs over lib/packets.mjs. scripts/stage-yolo-driver.mjs still reads the
// stage models of a project from here.

/** The stages whose model the project sets in `models` of `.ai/sdlc-config.json`. */
export const MODEL_STAGES = Object.freeze(['plan', 'implement', 'verify', 'review', 'update-deps']);

/**
 * The tiers whose model the project sets in `models`: each names the model for the work of that
 * tier in the drivers (yolo, optimize) and the design audit. A tier that is not named runs on
 * its default id, and a stage that names the tier's alias follows it.
 */
export const MODEL_TIERS = Object.freeze(['opus', 'sonnet', 'haiku']);

/** A model name: an alias (opus, sonnet, haiku) or a model id that the host can run. */
export const MODEL_NAME = /^[A-Za-z0-9][A-Za-z0-9._:/@[\]-]*$/;

/**
 * The `models` block of a project config, kept to the known stages and tiers. A stage or a
 * tier may name any model that the host can run. A stage that is not named runs on the Opus tier.
 */
export function modelsOf(cfg) {
  const m = cfg?.models;
  if (!m || typeof m !== 'object' || Array.isArray(m)) return {};
  return Object.fromEntries([...MODEL_STAGES, ...MODEL_TIERS].filter((s) => typeof m[s] === 'string' && MODEL_NAME.test(m[s].trim())).map((s) => [s, m[s].trim()]));
}
