// The branch of an intake call (skills/wf/reference/intake.md, Step 0) in code: the tokens after
// `intake` and the facts on disk give the branch, the reference that runs it, the slug and the
// mode that it took, or the message of a call that stops.
//
// The order of the branches: a work packet first; then the slug checks, because a slug can look
// like a mode word; then a mode word with no slug; else the default intake.
import { BUILD_FORMS } from './packets.mjs';
import { TERMINAL_WORKFLOW_STATUSES } from './workflow-index.mjs';
import { smallResume } from './small-path.mjs';

/** The entry modes and the maintenance words of intake. */
export const ENTRY_MODES = ['fix', 'hotfix', 'refactor', 'update-deps', 'adopt', 'optimize', 'simplify', 'task', 'incident'];
/** The modes of study: analysis that commits to no build. */
export const STUDY_MODES = ['investigate', 'discover', 'audit', 'rca', 'ideate', 'brainstorm', 'map', 'evaluate', 'research', 'reverse'];
export const MAINTENANCE_WORDS = ['amend', 'modernize', 'close', 'readout'];
export const MODE_WORDS = [...ENTRY_MODES, ...MAINTENANCE_WORDS];
/** The forms of a work packet that a standalone mode runs from; the study forms run under study. */
export const PACKET_MODES = ['investigate', 'discover', 'rca', 'task'];

/** The reference of a mode word: a study mode lives under study/, every other under intake/. */
const ref = (name) => (STUDY_MODES.includes(name) ? `reference/study/${name}.md` : `reference/intake/${name}.md`);

/**
 * @param {string[]} tokens the tokens after `intake` (an unsafe token is `@`)
 * @param {{ hasWorkflow(s): boolean, recordOf?(s, name): object|null, packetOf?(t): { form: string, source: string }|null,
 *   packetBySlug?(slug): { form: string, source: string }|null }} disk
 * @returns {{ branch: string, reference: string|null, slug?: string, mode?: string, closed?: boolean, stop?: string, seed?: number }}
 *   `seed` is the index of the first token that the mode gets.
 */
export function intakeBranch(tokens, disk) {
  const [t0, t1] = tokens;
  const fm = (slug, name) => disk.recordOf?.(slug, name) ?? null;
  if (!tokens.length) return { branch: 'empty', reference: ref('default') };

  // A work packet: its path, or a mode of a packet and the slug of one.
  const packet = t0 && t0 !== '@' ? disk.packetOf?.(t0) : null;
  if (packet) {
    if (BUILD_FORMS.includes(packet.form)) {
      return { branch: 'stop', reference: null, stop: `The campaign walk opens and builds this work packet. Type /wf campaign ${packet.source}.` };
    }
    if (PACKET_MODES.includes(packet.form)) return { branch: 'packet', reference: ref(packet.form), mode: packet.form, source: packet.source, seed: 1 };
  }
  if (PACKET_MODES.includes(t0) && t1 && t1 !== '@') {
    const p = disk.packetBySlug?.(t1);
    if (p && p.form === t0) return { branch: 'packet', reference: ref(t0), mode: t0, slug: t1, source: p.source, seed: 2 };
  }

  const isSlug = t0 !== '@' && disk.hasWorkflow(t0);
  if (isSlug) {
    const index = fm(t0, '00-index.md') ?? {};
    const closed = TERMINAL_WORKFLOW_STATUSES.has(String(index.status ?? ''));
    // 0. A maintenance word after a slug.
    if (MAINTENANCE_WORDS.includes(t1)) return { branch: 'maintenance', reference: ref(t1), slug: t0, mode: t1, seed: 2 };
    // 1. A mode word after a slug: a compressed slice.
    if (t1 === 'adopt') return { branch: 'stop', reference: null, slug: t0, stop: `adopt roots a new workflow from the current diff; it can't attach to an existing slug. Run /wf intake adopt (no slug), or /wf intake ${t0} <scope> to extend ${t0} with new work.` };
    if (t1 === 'optimize') return { branch: 'stop', reference: null, slug: t0, stop: `Run /wf loop optimize ${t0}.` };
    if (ENTRY_MODES.includes(t1)) return { branch: 'slug-mode', reference: ref(t1), slug: t0, mode: t1, seed: 2, ...(closed ? { closed: true } : {}) };
    if (tokens.length === 1) {
      const type = String(index['workflow-type'] ?? '');
      // 1a. The small path, at the step and the slice where its note stops.
      if (type === 'small') {
        const at = smallResume(fm(t0, '01-small.md'));
        return { branch: 'small', reference: ref('small'), slug: t0, seed: 1, resume: at.slice ? `${at.step} ${at.slice}` : at.step };
      }
      const brief = fm(t0, '01-intake.md');
      // 1b. The interview stopped before the brief.
      if (!brief && (!type || type === 'feature')) return { branch: 'resume-brief', reference: ref('default'), slug: t0, seed: 1 };
      // 1c. The shape is still to write.
      const shape = fm(t0, '02-shape.md');
      if (brief && (!shape || shape.status === 'awaiting-input')) {
        if (brief.status === 'awaiting-input') return { branch: 'resume-brief', reference: ref('default'), slug: t0, seed: 1 };
        return { branch: 'shape', reference: 'reference/shape.md', slug: t0, seed: 1 };
      }
    }
    // 1d. The shape phase again.
    if (t1 === 'shape') return { branch: 'shape', reference: 'reference/shape.md', slug: t0, seed: 2 };
    // 2. Free scope, or nothing: an extension. A study workflow, of any study mode, has no roster to extend.
    const studyType = String(index['workflow-type'] ?? '');
    if (STUDY_MODES.includes(studyType)) {
      return { branch: 'stop', reference: null, slug: t0, stop: `${t0} is a ${studyType} study: it has no slice roster to extend. Go on with it with /wf study ${studyType} ${t0} …, or start the follow-on work with /wf intake "<scope>" from ${t0}.` };
    }
    return { branch: 'extension', reference: ref('extend'), slug: t0, seed: 1, ...(closed ? { closed: true } : {}) };
  }

  // A maintenance word with no slug.
  if (t0 === 'amend' || t0 === 'modernize' || t0 === 'readout') {
    return { branch: 'stop', reference: null, stop: `${t0} acts on an existing workflow. Run /wf intake <slug> ${t0}; /wf status lists your workflows.` };
  }
  if (t0 === 'close') {
    if (t1 && t1 !== '@' && disk.hasWorkflow(t1)) return { branch: 'stop', reference: null, stop: `Run /wf intake ${t1} close — the slug comes first.` };
    return { branch: 'default', reference: ref('default'), seed: 0 };
  }
  // 3. A mode word with no slug: the mode, standalone.
  if (ENTRY_MODES.includes(t0)) return { branch: 'explicit', reference: ref(t0), mode: t0, seed: 1 };
  // 4. A description: the default intake, after the auto-route classification.
  return { branch: 'default', reference: ref('default'), seed: 0 };
}

/** The `branch:` line of the dispatch. */
export function branchLine(b) {
  const parts = [`branch: ${b.branch}`];
  if (b.reference) parts.push(`reference=${b.reference}`);
  if (b.slug) parts.push(`slug=${b.slug}`);
  if (b.mode) parts.push(`mode=${b.mode}`);
  if (b.source) parts.push(`source=${b.source}`);
  if (b.resume) parts.push(`resume=${b.resume}`);
  if (b.closed) parts.push('closed');
  const lines = [parts.join(' · ')];
  if (b.stop) lines.push(`stop: ${b.stop}`);
  return lines.join('\n');
}

/**
 * The branch of a study call (skills/wf/reference/study.md, Step 0), in the order of intakeBranch:
 * a work packet first, then a slug, then a mode word, else the text that study classifies.
 * @param {string[]} tokens the tokens after `study`
 */
export function studyBranch(tokens, disk) {
  const [t0, t1] = tokens;
  const STUDY = 'reference/study.md';
  if (!tokens.length) return { branch: 'empty', reference: STUDY };
  const packet = t0 && t0 !== '@' ? disk.packetOf?.(t0) : null;
  if (packet && STUDY_MODES.includes(packet.form)) return { branch: 'packet', reference: ref(packet.form), mode: packet.form, source: packet.source, seed: 1 };
  if (STUDY_MODES.includes(t0) && PACKET_MODES.includes(t0) && t1 && t1 !== '@') {
    const p = disk.packetBySlug?.(t1);
    if (p && p.form === t0) return { branch: 'packet', reference: ref(t0), mode: t0, slug: t1, source: p.source, seed: 2 };
  }
  if (t0 !== '@' && disk.hasWorkflow(t0)) {
    const index = disk.recordOf?.(t0, '00-index.md') ?? {};
    const closed = TERMINAL_WORKFLOW_STATUSES.has(String(index.status ?? ''));
    if (STUDY_MODES.includes(t1)) return { branch: 'slug-mode', reference: ref(t1), slug: t0, mode: t1, seed: 2, ...(closed ? { closed: true } : {}) };
    return { branch: 'classify', reference: STUDY, slug: t0, seed: 1 };
  }
  if (STUDY_MODES.includes(t0)) return { branch: 'explicit', reference: ref(t0), mode: t0, seed: 1 };
  return { branch: 'classify', reference: STUDY, seed: 0 };
}
