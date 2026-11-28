// The fixture workflow of the code-mode eval, enlarged to the size of a long run: 45 decisions
// (a third notes to a slice), 50 findings, 30 talk messages and the steps of two slices. The
// output budget test and the cost script (tests/evals/wf-cost.mjs) read the same workflow.
import { join } from 'node:path';

import { SLUG, makeFixture } from '../evals/code-mode/fixture.mjs';
import { addDecision } from '../../lib/decisions.mjs';
import { mergeRun, readLedger, writeLedger } from '../../lib/findings.mjs';
import { appendStep } from '../../lib/steps.mjs';
import { post } from '../../lib/talk.mjs';

export { SLUG };

const WORDS = 'the retry loop keeps the request id and the backoff grows with a cap so a timeout never retries forever while the store writes each row once and the route answers with the status of the job'.split(' ');

/** Plain words of about `n` characters, from the word `seed` on. */
export const lorem = (n, seed) => {
  let s = '';
  for (let i = seed; s.length < n; i += 1) s += `${WORDS[i % WORDS.length]} `;
  return `${s.trim()}.`;
};

/** The 45 decisions of the enlarged workflow, as `decide add --file` takes them. */
export const DECISIONS = Array.from({ length: 45 }, (_, i) => ({
  key: `k${i}`, question: `Question ${i}: ${lorem(110, i)}`, answer: lorem(180, i + 3),
  ...(i % 3 === 0 ? { kind: 'note', slice: 's4' } : { kind: 'answer', ...(i % 2 ? { slice: ['s3', 's4', 's5'][i % 3] } : {}) }),
}));

/** The 40 findings that the enlargement adds to the 10 of the fixture. */
export const FOUND = Array.from({ length: 40 }, (_, i) => ({
  title: `Finding ${i}`, dimension: ['correctness', 'security', 'perf', 'style'][i % 4], severity: ['HIGH', 'MED', 'LOW', 'NIT'][i % 4],
  file: `src/f${i % 7}.js`, line: String(i * 3 + 1), issue: lorem(220, i),
}));

/**
 * Build the enlarged workflow under `root` with the library, not the command line, so a test
 * builds it in a second. Returns the folder of the workflow.
 */
export function makeEnlarged(root, { decisions = true, findings = true, talk = true, steps = true } = {}) {
  makeFixture(root, { findings: true, suite: true });
  const dir = join(root, '.ai', 'workflows', SLUG);
  const at = Date.parse('2026-10-26T10:00:00Z');
  if (decisions) {
    DECISIONS.forEach((d, i) => addDecision(dir, { kind: d.kind, key: d.key, question: d.question, answer: d.answer, by: 'stage', scope: d.slice ? { slice: d.slice } : {} }, { now: new Date(at + i * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z') }));
  }
  if (findings) {
    let ledger = readLedger(dir);
    ledger = mergeRun(ledger, FOUND.slice(0, 20), { source: 'review', slice: 's3', now: '2026-10-26T10:00:00Z' }).ledger;
    ledger = mergeRun(ledger, FOUND.slice(20), { source: 'audit', slice: 's4', now: '2026-10-26T10:00:00Z' }).ledger;
    writeLedger(dir, ledger);
  }
  if (talk) {
    for (let i = 0; i < 30; i += 1) {
      post(dir, { by: `implement:s${(i % 3) + 3}`, to: [['s3', 's4', 's5', 'driver'][i % 4]], kind: ['info', 'request', 'handover', 'done'][i % 4], text: lorem(200, i) }, { now: at + i * 1000 });
    }
  }
  if (steps) {
    for (const slice of ['s4', 's5']) {
      for (let n = 1; n <= 6; n += 1) {
        appendStep(dir, { slice, event: 'start', step: n, title: `Step ${n} ${lorem(30, n)}`, head: null, branch: 'main' }, { now: '2026-10-26T10:00:00Z' });
        appendStep(dir, { slice, event: 'done', step: n, noChange: true, head: null, branch: 'main' }, { now: '2026-10-26T10:00:00Z' });
      }
    }
  }
  return dir;
}
