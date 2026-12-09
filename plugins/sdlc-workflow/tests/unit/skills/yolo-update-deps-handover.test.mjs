// The update-deps exec of the driver hands over as every stage does: an agent that fills its
// context returns status 'handover', and a fresh agent goes on from its place.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { scope } from '../../helpers/yolo-scope.mjs';

const wf = (cli) => `\`${cli}\``;

test('a hand-over of the update-deps exec starts a fresh exec agent at the saved place', async () => {
  const prompts = [];
  const answers = [
    { stage: 'verify', status: 'handover', handoverAt: 'Step 7, package b', stopReason: 'context full', handoverNotes: 'a is updated', artifactPath: '', terminal: {} },
    { stage: 'verify', status: 'complete', artifactPath: '/r/06-verify.md', terminal: {} },
  ];
  const said = [];
  const { execUpdateDeps } = scope({
    projectRoot: '/r', slug: 's', WF_CMD: 'node "/p/scripts/wf.mjs"', wf, referenceRoot: '/p/reference', GIT: 'git -C "/r"',
    READ_TOOL: 'the file-read tool', EOB: '', WORK_RULES: '', CONTROL_FILE_RULE: '', DECISION_CONTRACT: '', DELEGATE: false, ANSWERED: [],
    CONTRACT: { wfCmd: 'node "/p/scripts/wf.mjs"', projectRoot: '/r', slug: 's', referenceRoot: '/p/reference', delegate: false, wf },
    SHELL_READ: '', REC: (verb) => 'wf record ' + verb, stopCheck: () => '', heartbeatClause: () => '', stageModel: () => ({}), steer: () => '',
    log: (m) => said.push(m),
    spawnAgent: async (prompt) => { prompts.push(prompt); return answers.shift(); },
  });
  const res = await execUpdateDeps({ priorDeferrals: [], priorRun: null });
  assert.equal(res.status, 'complete');
  assert.equal(prompts.length, 2);
  assert.match(prompts[0], /return status 'handover'/);
  assert.doesNotMatch(prompts[0], /RESUME AFTER A HAND-OVER/);
  assert.match(prompts[1], /RESUME AFTER A HAND-OVER \(1 of 3\)/);
  assert.match(prompts[1], /at Step 7, package b/);
  assert.match(prompts[1], /a is updated/);
  assert.match(said[0], /update-deps:exec: handed over for a fresh context/);
});
