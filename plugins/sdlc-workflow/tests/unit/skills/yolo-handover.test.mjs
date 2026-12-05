// A stage that fills its context hands over: it saves its place and returns status 'handover',
// and the driver starts a fresh agent of the same stage at once. It is not a stop of the run:
// 'stopped' stays the answer to the person's stop request.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { scope } from '../../helpers/yolo-scope.mjs';

const wf = (cli) => `\`${cli}\``;
const values = { projectRoot: '/r', slug: 's', WF_CMD: 'node "/p/scripts/wf.mjs"', wf };

const done = { stage: 'implement', slice: 'a', status: 'complete', artifactPath: 'x', terminal: {} };
const handover = (at) => ({ stage: 'implement', slice: 'a', status: 'handover', handoverAt: at, stopReason: 'context full', handoverNotes: `notes at ${at}`, artifactPath: 'x', terminal: {} });

test('a hand-over starts a fresh agent of the stage, with the place and the notes', async () => {
  const { withHandovers } = scope(values);
  const seen = [];
  const said = [];
  const answers = [handover('step 23'), done];
  const res = await withHandovers(async (h) => { seen.push(h); return answers.shift(); }, 'implement:a', (m) => said.push(m));
  assert.equal(res.status, 'complete');
  assert.equal(seen[0], null, 'the first agent has no hand-over');
  assert.deepEqual(seen[1], { n: 1, at: 'step 23', reason: 'context full', notes: 'notes at step 23' });
  assert.match(said[0], /implement:a: handed over for a fresh context at step 23/);
});

test('a stage that hands over again and again hard-stops instead of looping', async () => {
  const { withHandovers, MAX_HANDOVERS } = scope(values);
  let runs = 0;
  const res = await withHandovers(async () => { runs++; return handover(`step ${runs}`); }, 'implement:a');
  assert.equal(runs, MAX_HANDOVERS + 1);
  assert.equal(res.status, 'hard-stop');
  assert.match(res.hardStopReason, /handed over for a fresh context 3 times in a row/);
});

test('a stop request is not a hand-over: it is returned as it is', async () => {
  const { withHandovers } = scope(values);
  let runs = 0;
  const stopped = { stage: 'implement', status: 'stopped', stopReason: 'stop request', artifactPath: '', terminal: {} };
  const res = await withHandovers(async () => { runs++; return stopped; }, 'implement:a');
  assert.equal(runs, 1);
  assert.equal(res, stopped);
});

test('the prompt tells a full stage to hand over, never to stop, and the fresh agent where to go on', () => {
  const { handoverRule, resumeAfterHandover } = scope(values);
  const rule = handoverRule('implement:a');
  assert.match(rule, /return status 'handover'/);
  assert.match(rule, /Never return 'stopped' for this/);
  assert.equal(resumeAfterHandover(null, 'implement:a', 'a'), '');
  const resume = resumeAfterHandover({ n: 1, at: 'step 23', reason: 'context full', notes: 'the parser is half done' }, 'implement:a', 'a');
  assert.match(resume, /at step 23/);
  assert.match(resume, /step where "\/r" s a/);
  assert.match(resume, /never redo a done step/);
  assert.match(resume, /the parser is half done/);
});

test('the stage result schema accepts a hand-over', () => {
  const { STAGE_RESULT } = scope(values);
  assert.ok(STAGE_RESULT.properties.status.enum.includes('handover'));
  assert.equal(STAGE_RESULT.properties.handoverAt.type, 'string');
  assert.equal(STAGE_RESULT.properties.handoverNotes.type, 'string');
});
