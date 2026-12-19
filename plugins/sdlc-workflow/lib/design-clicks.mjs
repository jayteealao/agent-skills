// The approvals that a person gave on the canvas: for each workflow of a repo, the last click of
// Approve and the run that it started. The design server writes them, under the SDLC home and
// never in the repo or its records, as it does with the report of the design audit.
//
// A click is the proof of an approval with no answer event. It says that the canvas asked for the
// approval, from this computer or from another device. It does not prove which person clicked: the
// person chose that when the canvas got its button.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { writeJson } from './design-surface.mjs';
import { sdlcHomeDir } from './home.mjs';
import { pidAlive } from './proc.mjs';

/** The devices that a click can come from. */
export const DEVICES = Object.freeze(['this-computer', 'another-device']);

export const clicksPath = (root) => join(sdlcHomeDir(), 'design-approvals', `${createHash('sha1').update(resolve(root)).digest('hex').slice(0, 16)}.json`);

const read = (root) => {
  try {
    const j = JSON.parse(readFileSync(clicksPath(root), 'utf8'));
    return j && typeof j.runs === 'object' && j.runs ? j.runs : {};
  } catch { return {}; }
};

/**
 * The last click of each workflow: `{ <slug>: { at, device, screens, status, ... } }`, with
 * `status` `running`, `done`, `failed`, or `stopped` when the server of the run is gone.
 */
export function readClicks(root) {
  return Object.fromEntries(Object.entries(read(root)).map(([slug, r]) => [slug, r?.status === 'running' && !pidAlive(r.serverPid) ? { ...r, status: 'stopped' } : r]));
}

export function writeClick(root, slug, run) {
  writeJson(clicksPath(root), { schema: 'sdlc/design-approvals/v1', runs: { ...read(root), [slug]: run } });
  return run;
}

/** The click of a workflow at the time `at`, or null: an approval that stopped part way is trusted only with it. */
export function clickAt(root, slug, at) {
  const run = read(root)[slug];
  return run && typeof at === 'string' && run.at === at ? run : null;
}
