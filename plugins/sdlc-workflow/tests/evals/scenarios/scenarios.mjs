// The scenarios. Each names its fixture, the person's own /wf words (`script`, in order; `{slug}`
// is the newest workflow), the answers of the scripted person, and the end it must reach (`until`
// on the state of the records). Turns after the script are the person pushing the run on, and
// count as words or chores (measure.mjs nextTurn).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { run as campaign } from '../../../scripts/campaign.mjs';

const BRAINSTORM = 'brainstorm-notes';

const slicesDone = (w) => Boolean(w.slices && w.slices.total >= 2 && w.slices.open === 0);

/** The brainstorm board of the campaign scenario: two build packets, the second after the first. */
export function campaignBoard() {
  const packet = (key, order, items, goal) => ({
    key, title: key, shape: 'intake', slug: `notes-${key}`, entry: goal, state: 'proposed', order, items, goal,
    'acceptance-criteria': [goal], 'ux-impact': 'none', 'ux-impact-confirmed': true, 'try-out': 'no', 'estimated-slices': 1,
    ...(order > 1 ? { 'why-here': 'it builds on the first packet' } : {}),
  });
  return {
    schema: 'sdlc/v1', artifact: 'brainstorm-board', slug: BRAINSTORM, topic: 'notes service hardening',
    stack: { platforms: ['node'], languages: ['ts'], 'user-confirmed': true },
    areas: [{ key: 'api', name: 'API', side: 'solution', state: 'explored', scope: 'keep' }],
    threads: [{ key: 'main', name: 'Main', area: 'api', state: 'live' }],
    items: [
      { key: 'd-empty', kind: 'decision', thread: 'main', text: 'An empty note is refused with 400.', source: 'person', scope: 'keep', session: 1, 'decided-at': '2026-12-01T00:00:00Z' },
      { key: 'd-limit', kind: 'decision', thread: 'main', text: 'A note longer than 500 characters is refused with 413.', source: 'person', scope: 'keep', session: 1, 'decided-at': '2026-12-01T00:00:00Z' },
    ],
    work: [
      packet('empty', 1, ['d-empty'], 'POST /notes refuses an empty note with 400.'),
      packet('limit', 2, ['d-limit'], 'POST /notes refuses a note over 500 characters with 413.'),
    ],
  };
}

export const SCENARIOS = Object.freeze([
  {
    id: 'intake-to-ship',
    fixture: 'service',
    what: 'intake to ship of one slice',
    script: ['intake POST /notes accepts an empty note; it must refuse it with 400 as docs/design.md says'],
    answers: { answers: [{ match: 'how many slices', answer: '<first>' }], default: '<recommended>' },
    until: (s) => s.workflows.some((w) => w.progress.ship === 'complete'),
    maxTurns: 14,
  },
  {
    id: 'yolo-two-slices',
    fixture: 'cli',
    what: 'a yolo run of two slices with one question for the person',
    script: [
      'intake wordcount counts words wrong on several spaces, and needs --lines and a clean error for a missing file; two slices',
      'yolo {slug}',
    ],
    answers: { answers: [{ match: '/error|exit/', answer: '<recommended>' }], default: '<recommended>' },
    until: (s) => s.workflows.some(slicesDone),
    maxTurns: 10,
  },
  {
    id: 'campaign-two-packets',
    fixture: 'service',
    what: 'a campaign of two packets',
    setup(root) {
      const dir = join(root, '.ai', 'workflows', BRAINSTORM);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'brainstorm-board.json'), `${JSON.stringify(campaignBoard(), null, 2)}\n`);
      const r = campaign(['write', dir]);
      if (!r.ok) throw new Error(`the campaign list of the fixture: ${r.error}`);
    },
    script: [`campaign ${BRAINSTORM}`],
    answers: { answers: [{ match: 'how far', answer: 'all' }], default: '<recommended>' },
    slugOf: () => `campaign ${BRAINSTORM}`,
    until: (s) => ['notes-empty', 'notes-limit'].every((slug) => s.workflows.some((w) => w.slug === slug && w.slices && w.slices.total >= 1 && w.slices.open === 0)),
    maxTurns: 16,
  },
]);

export const scenarioOf = (id) => SCENARIOS.find((s) => s.id === id) ?? null;

/** Fill `{slug}` of a scripted turn with the newest workflow of the state. */
export function fillTurn(words, state) {
  const slug = [...state.workflows].filter((w) => !w.slug.startsWith('brainstorm-')).sort((a, b) => a.created.localeCompare(b.created)).at(-1)?.slug;
  return words.includes('{slug}') ? (slug ? words.replaceAll('{slug}', slug) : null) : words;
}
