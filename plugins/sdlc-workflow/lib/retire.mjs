// The retirement of a deprecated thing: the `retire-when` of the remove packet of a deprecation or a
// replacement (`{ condition, check?, accepted? }`). The check command lists the consumers that are
// left, one per line; the ones the person accepted by name do not count. Zero traffic is never
// assumed: with no check command, the consumers left are unknown and the person judges the condition.
// The removal is an obligation of the project with the trigger `after: retire-when: <list>/<packet>`.
import { runShell } from './proc.mjs';
import { addObligation } from './project-records.mjs';

/** The trigger of the obligation of a removal. */
export const RETIRE_TRIGGER = 'retire-when';

/**
 * The event of the removal of one packet: `retire-when: <list>/<packet>`. Each removal waits on
 * its own event, so `obligation trigger` makes due only the removal whose condition held.
 */
export const retireEvent = (src, key) => `${RETIRE_TRIGGER}: ${src}/${key}`;

/**
 * Run the check of a retire-when: `{ condition, known, left, met, error? }`. `known` is false with no
 * check command; `met` is true only when the check ran and no consumer that the person did not
 * accept is left.
 */
export function retireCheck(root, retireWhen, { timeoutMs = 20_000, run = runShell } = {}) {
  const condition = String(retireWhen?.condition ?? '').trim();
  const accepted = new Set((Array.isArray(retireWhen?.accepted) ? retireWhen.accepted : []).map((s) => String(s).trim()));
  const check = String(retireWhen?.check ?? '').trim();
  // With no check, only the person's words that the condition holds (`held`) let the removal run.
  if (!check) return { condition, known: false, left: null, met: Boolean(String(retireWhen?.held ?? '').trim()) };
  const r = run(check, { cwd: root, timeoutMs });
  if (r.status !== 0) return { condition, known: false, left: null, met: false, error: r.timedOut ? 'the check timed out' : `the check exited ${r.status ?? 'with no status'}: ${String(r.stderr ?? '').trim().split('\n').at(-1) ?? ''}` };
  const left = String(r.stdout ?? '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !accepted.has(l));
  return { condition, known: true, left, met: left.length === 0 };
}

/** The obligation of the removal of a packet with a retire-when, added once (keyed by its source). */
export function retireObligation(root, src, packet, { writer = 'campaign write' } = {}) {
  const rw = packet?.['retire-when'];
  if (!rw?.condition) return null;
  return addObligation(root, {
    source: `${src}/work/${packet.key}`, kind: 'retire', what: `remove what packet ${packet.key} retires, when: ${rw.condition}`,
    owner: 'person', after: retireEvent(src, packet.key), writer,
  });
}
