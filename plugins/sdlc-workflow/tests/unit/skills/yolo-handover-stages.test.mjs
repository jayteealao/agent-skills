// Each stage of the driver starts as a fresh agent from its brief, and a stage that fills its
// context hands over to a fresh agent of the same stage, at every stage boundary: plan,
// implement, verify and review. The fresh agent gets the place and the notes of the hand-over,
// and nothing else of the agent before it.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { scope } from '../../helpers/yolo-scope.mjs';

const wf = (cli) => `\`${cli}\``;

function driver() {
  const prompts = [];
  const answers = [];
  const values = {
    projectRoot: '/r', slug: 's', referenceRoot: '/p/skills/wf/reference', WF_CMD: 'node "/p/scripts/wf.mjs"', wf,
    GIT: 'git -C "/r"', RUN_ID: 'run-1', WALK: 'w', DRAFT_DIR: '/r/.ai/workflows/s/.draft', DELEGATE: false,
    CONTRACT: { wfCmd: 'node "/p/scripts/wf.mjs"', projectRoot: '/r', slug: 's', referenceRoot: '/p/skills/wf/reference', delegate: false, wf },
    EOB: '', CONTROL_FILE_RULE: '', DECISION_CONTRACT: '', CARRIED_BRANCHES: new Map(), log: () => {},
    CONTEXT_RULE: '', OUTPUT_RULE: '', LONG_RULE: '', RESOURCE_RULE: '', JOBS_RULE: '', WORK_RULES: '',
    steer: () => '', stopCheck: () => '', stageModel: () => ({}),
    READ_TOOL: 'the file-read tool', SHELL_READ: 'a shell read, ', HOST: 'claude', AGENT_SLOTS: 6, SKILL_DIR: '/p/skills/wf', SKILL_DIR_LINE: '',
    WF_DIR: '/r/.ai/workflows/s', WF_TOOLS_LINE: '', WF_OPS: null, JOURNAL_PATH: '/r/.ai/workflows/s/.driver-journal.jsonl', WATCH: '/p/scripts/yolo-watch.mjs',
    END_FLAGS: '', CONTROL_PATH: '/r/.ai/run/s/.control.json', LOG_DIR: '/r/.ai/run/logs', STEER_CMD: 'steer', SHOWN_STEERING: new Set(), ANSWERED: [], OPT: {}, MODELS: {}, AGENT_SEQ: 0,
    REC: (verb, rest) => `node "/p/scripts/wf.mjs" record ${verb} "/r" s${rest ? ` ${rest}` : ''}`,
    spawnAgent: async (prompt, opts) => { prompts.push({ prompt, label: opts.label }); return answers.shift(); },
  };
  const s = scope(values);
  return { s, prompts, answers };
}

const result = (stage, status, more = {}) => ({ stage, slice: 'a', status, artifactPath: 'x', terminal: {}, ...more });

for (const stage of ['plan', 'implement', 'verify', 'review']) {
  test(`${stage}: a fresh agent starts from the brief, and a hand-over starts a fresh agent of ${stage} with its notes only`, async () => {
    const { s, prompts, answers } = driver();
    answers.push(result(stage, 'handover', { handoverAt: 'step 4', stopReason: 'context full', handoverNotes: 'the parser is half done' }), result(stage, 'complete'));
    const res = await s.runStage(stage, 'a', { slices: [], branch: { base: 'main' }, reviewScope: 'per-slice' }, {})
    assert.equal(res.status, 'complete');
    assert.equal(prompts.length, 2, 'one agent, then one fresh agent');
    for (const { prompt, label } of prompts) {
      assert.equal(label, `${stage}:a`);
      assert.match(prompt, new RegExp(`wf\\.mjs" brief "/r" s ${stage} a`), 'each agent starts from the brief of its stage');
    }
    assert.doesNotMatch(prompts[0].prompt, /RESUME AFTER A HAND-OVER/);
    assert.match(prompts[1].prompt, /RESUME AFTER A HAND-OVER \(1 of 3\)/);
    assert.match(prompts[1].prompt, /at step 4/);
    assert.match(prompts[1].prompt, /Its notes: the parser is half done/);
    // The fresh agent carries nothing of the agent before it but the notes: the two prompts differ only by the hand-over.
    // (The journal lines of each agent carry its own sequence number.)
    const seqless = (p) => p.replace(/--seq "\d+"/g, '--seq "n"');
    assert.equal(seqless(prompts[1].prompt.replace(/\nRESUME AFTER A HAND-OVER[^\n]*\n/, '')), seqless(prompts[0].prompt));
  });
}

test('the notes of a hand-over are cut with the marker of where the rest is', async () => {
  const { s, prompts, answers } = driver();
  answers.push(result('implement', 'handover', { handoverAt: 'step 2', handoverNotes: 'n'.repeat(9000) }), result('implement', 'complete'));
  await s.runStage('implement', 'a', { slices: [], branch: { base: 'main' } }, {});
  assert.match(prompts[1].prompt, /\[cut at 4000 of 9000 characters: the stage record and the recorded steps hold the rest\]/);
});

test('verify: the round clause names the round of the slice out of the verify round cap', async () => {
  const { s, prompts, answers } = driver();
  answers.push(result('verify', 'complete'));
  await s.runStage('verify', 'a', { slices: [], branch: { base: 'main' }, reviewScope: 'per-slice' }, { round: 1, sliceRound: 3, roundsOf: 3 });
  assert.match(prompts[0].prompt, /verify ROUND 3 of 3:/);
});
