// What binds a workflow beyond its intake and shape: a reader of those records sees only what
// they say when they were written. The live steers came later, the steers of a brainstorm aimed
// at a packet live in the brainstorm, and a question held for the person is in the index. A read
// of the intake or the shape names each, with the read that lists it.
import { basename, dirname, join } from 'node:path';

import { decisionsOf, inScope, liveDecisions } from './decisions.mjs';
import { INDEX_NAME, readDoc } from './records.mjs';

/** The records whose read gets the hint: the intake and the shape of a workflow. */
export const SCOPE_RECORDS = /^0[12]-(intake|shape)\b/;

/** The source workflow and the packet of a packet workflow (origin-packet: <source>/work/<packet>.md), or null. */
export function packetOf(index) {
  const m = /(?:^|\/)([^/]+)\/work\/([^/]+)\.md$/.exec(String(index?.['origin-packet'] ?? '').replace(/\\/g, '/'));
  return m ? { source: m[1], packet: m[2] } : null;
}

/**
 * The entries that bind a workflow and are in none of its records: `{ steers, brainstorm, aimed, held }`,
 * each a count with the read that lists it, or null when there are none.
 */
export function bindingScope(dir, { root = '.' } = {}) { // root: the project as a word of the command
  const slug = basename(dir);
  const index = readDoc(dir, INDEX_NAME)?.frontmatter ?? {};
  const steers = liveDecisions(decisionsOf(dir)).filter((e) => e.kind === 'steer').length;
  const p = packetOf(index);
  let brainstorm = 0;
  let aimed = 0;
  if (p) {
    // The steers of the brainstorm that bind the packet: its list steers, read live by every packet
    // of the list, and the ones aimed at it. A steer of the whole brainstorm with no list was copied
    // into the packet at open.
    const own = liveDecisions(decisionsOf(join(dirname(dir), p.source))).filter((e) => e.kind === 'steer' && inScope(e, { packet: p.packet }) && (e.scope?.list === p.source || e.scope?.packet === p.packet));
    brainstorm = own.length;
    aimed = own.filter((e) => e.scope?.packet === p.packet).length;
  }
  const held = Array.isArray(index['open-questions']) ? index['open-questions'].length : 0;
  const r = root;
  const parts = [];
  if (steers) parts.push(`${steers} live steer(s) of ${slug} (decide list ${r} ${slug} --kind steer)`);
  if (brainstorm) parts.push(`${brainstorm} steer(s) of the brainstorm ${p.source} in the scope of this packet, ${aimed} of them aimed at it (decide list ${r} ${p.source} --kind steer --packet ${p.packet})`);
  if (held) parts.push(`${held} question(s) held for the person (the open-questions of the index; decide list shows them with state held until they are answered)`);
  return parts.length ? { steers, brainstorm, aimed, held, text: `what binds ${slug} beyond this record: ${parts.join('; ')}. Read them before you judge what the work plans.` } : null;
}
