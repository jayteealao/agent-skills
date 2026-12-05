// The scenario replay of tests/evals/scenarios/, without a host: the fixture repos, the scripted
// person (answer matching, the answer hook, held questions answered under a host token), the
// counting of the load measures on synthetic transcripts, and the baseline comparison.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ANSWER_HOOK, FIXTURE_KINDS, makeScenarioFixture, writeAnswerHook } from '../evals/scenarios/fixtures.mjs';
import { answerOpenHeld, hookOutput, matchAnswer, openHeld, recommendedOf } from '../evals/scenarios/person.mjs';
import { assistantTexts, choreIn, linesIn, nextTurn, recordsState, scenarioMeasures } from '../evals/scenarios/measure.mjs';
import { compare, table } from '../evals/scenarios/report.mjs';
import { SCENARIOS, fillTurn } from '../evals/scenarios/scenarios.mjs';
import { CLAUDE_TOOLS, flags, pick } from '../evals/scenarios/run.mjs';
import { commandOf } from '../../scripts/smoke-hosts.mjs';
import { makeFixture as makeWorkflowFixture, SLUG } from '../evals/code-mode/fixture.mjs';
import { holdQuestion } from '../../lib/wf-ops.mjs';
import { answeredBy, decisionsOf } from '../../lib/decisions.mjs';
import { PROOF_ENV } from '../../lib/person-proof.mjs';

const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const temp = (name) => mkdtempSync(path.join(tmpdir(), `scenario-${name}-`));

// ---------------------------------------------------------------- fixtures

test('each fixture is a set-up git repo with an approved design record and a ship plan', () => {
  for (const kind of FIXTURE_KINDS) {
    const root = path.join(temp(kind), 'repo');
    try {
      makeScenarioFixture(kind, root);
      assert.equal(execFileSync('git', ['-C', root, 'rev-list', '--count', 'HEAD'], { encoding: 'utf8' }).trim(), '1', kind);
      assert.match(readFileSync(path.join(root, 'docs', 'design.md'), 'utf8'), /Status: approved/);
      assert.match(readFileSync(path.join(root, '.ai', 'ship-plan.md'), 'utf8'), /^pr-shape: single$/m);
      assert.ok(existsSync(path.join(root, '.ai', 'sdlc-config.json')), 'the project is set up, so no setup question is asked');
      assert.ok(existsSync(path.join(root, '.ai', 'workflows')));
    } finally { rmSync(path.dirname(root), { recursive: true, force: true }); }
  }
  const nope = temp('nope');
  assert.throws(() => makeScenarioFixture('nope', nope), /no fixture nope/);
  rmSync(nope, { recursive: true, force: true });
});

test('the answer hook goes into the fixture\'s own settings, never into the plugin\'s hooks', () => {
  const root = temp('hook');
  const hooksBefore = readFileSync(path.join(PLUGIN_ROOT, 'hooks', 'hooks.json'), 'utf8');
  try {
    const file = writeAnswerHook(root, { answersFile: path.join(root, 'a.json'), personLog: path.join(root, 'p.jsonl') });
    assert.equal(file, path.join(root, '.claude', 'settings.json'));
    const s = JSON.parse(readFileSync(file, 'utf8'));
    const [entry] = s.hooks.PreToolUse;
    assert.equal(entry.matcher, 'AskUserQuestion');
    assert.ok(entry.hooks[0].command.includes(ANSWER_HOOK.replace(/\\/g, '/')));
    assert.equal(readFileSync(path.join(PLUGIN_ROOT, 'hooks', 'hooks.json'), 'utf8'), hooksBefore);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a Claude scenario run allows the question tool, asks for JSON events and loads the plugin from a folder', () => {
  const [cmd, args] = commandOf('claude', '/wf status', { json: true, allowedTools: CLAUDE_TOOLS, pluginDir: '/plug', resume: true });
  assert.equal(cmd, 'claude');
  assert.deepEqual(args.slice(0, 3), ['-p', '--continue', '/wf status']);
  assert.ok(args.includes('AskUserQuestion'));
  assert.deepEqual(args.slice(args.indexOf('--output-format'), args.indexOf('--output-format') + 3), ['--output-format', 'stream-json', '--verbose']);
  assert.deepEqual(args.slice(-2), ['--plugin-dir', '/plug']);
  const [, codex] = commandOf('codex', '$wf status', { cwd: '/f', json: true, resume: true });
  assert.deepEqual(codex.slice(0, 3), ['exec', 'resume', '--last']);
  assert.ok(codex.includes('--json'));
  // The smoke flow keeps its command lines.
  assert.deepEqual(commandOf('claude', 'p')[1], ['-p', 'p', '--permission-mode', 'acceptEdits', '--allowedTools', 'Bash(node:*)', 'Bash(git:*)']);
});

// ---------------------------------------------------------------- the scripted person

const SPEC = {
  answers: [
    { key: 'db', answer: 'postgres' },
    { match: 'how far', answer: 'all' },
    { match: '/merge .* green/', answer: 'No, ask me each time', chore: 'read the PR' },
    { match: 'slices', answer: '<first>' },
  ],
  default: '<recommended>',
};

test('matchAnswer: by key, by text, by expression, then the default', () => {
  assert.deepEqual(matchAnswer(SPEC, { key: 'db', question: 'Which store?' }), { answer: 'postgres', via: 'key', chore: null });
  assert.equal(matchAnswer(SPEC, { question: 'How far should the walk go?' }).answer, 'all');
  assert.deepEqual(matchAnswer(SPEC, { question: 'Merge each PR when CI is green?' }), { answer: 'No, ask me each time', via: 'text', chore: 'read the PR' });
  assert.equal(matchAnswer(SPEC, { question: 'How many slices?', options: [{ label: 'One' }, { label: 'Two' }] }).answer, 'One');
  const d = matchAnswer(SPEC, { question: 'Which name?', options: ['a', 'b (Recommended)'] });
  assert.deepEqual(d, { answer: 'b (Recommended)', via: 'default', chore: null });
  assert.equal(matchAnswer(SPEC, { question: 'Which?', options: ['x', 'y'], recommended: 'y' }).answer, 'y');
  assert.equal(matchAnswer({ answers: [] }, { question: 'Anything?' }), null, 'no default answers nothing');
  assert.equal(recommendedOf({ options: [] }), null);
});

test('hookOutput: the call is allowed with the answers in its input, keyed by the question text', () => {
  const payload = { tool_name: 'AskUserQuestion', tool_input: { questions: [
    { question: 'How far should the walk go?', header: 'How far', options: [{ label: 'Next' }, { label: 'All' }], multiSelect: false },
    { question: 'Which runner?', header: 'Runner', options: [{ label: 'node (Recommended)' }, { label: 'bun' }], multiSelect: false },
  ] } };
  const { output, rows } = hookOutput(payload, SPEC);
  const h = output.hookSpecificOutput;
  assert.equal(h.hookEventName, 'PreToolUse');
  assert.equal(h.permissionDecision, 'allow');
  assert.deepEqual(h.updatedInput.answers, { 'How far should the walk go?': 'all', 'Which runner?': 'node (Recommended)' });
  assert.deepEqual(h.updatedInput.questions, payload.tool_input.questions);
  assert.equal(rows.length, 2);
  // A question that nothing answers goes to the host untouched.
  assert.deepEqual(hookOutput(payload, { answers: [{ match: 'how far', answer: 'all' }] }), { output: null, rows: [] });
});

test('the answer hook script answers on stdin and logs the answer; another tool passes through', () => {
  const root = temp('hookrun');
  try {
    const answersFile = path.join(root, 'answers.json');
    const personLog = path.join(root, 'person.jsonl');
    writeFileSync(answersFile, JSON.stringify(SPEC));
    const run = (payload) => spawnSync(process.execPath, [ANSWER_HOOK, answersFile, personLog], { input: JSON.stringify(payload), encoding: 'utf8' });
    const r = run({ tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'How far?', options: [{ label: 'all' }] }] } });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout).hookSpecificOutput.updatedInput.answers, { 'How far?': 'all' });
    const [row] = readFileSync(personLog, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(row.channel, 'tool');
    assert.equal(row.answer, 'all');
    const other = run({ tool_name: 'Bash', tool_input: { command: 'ls' } });
    assert.equal(other.status, 0);
    assert.equal(other.stdout, '');
    const broken = spawnSync(process.execPath, [ANSWER_HOOK, path.join(root, 'none.json'), personLog], { input: '{"tool_name":"AskUserQuestion","tool_input":{}}', encoding: 'utf8' });
    assert.equal(broken.status, 0, 'a failure never stops the tool call');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a held question is answered by the person under a host token, once', () => {
  const root = path.join(temp('held'), 'repo');
  try {
    const f = makeWorkflowFixture(root, { findings: false, suite: false });
    holdQuestion(f.dir, { key: 'retry-limit', question: 'How many retries before the call fails?', stage: 'implement', slice: 's3', options: ['3 (Recommended)', '5'] });
    const held = openHeld(root).filter((q) => q.key === 'retry-limit');
    assert.deepEqual(held.map((q) => [q.slug, q.slice, q.recommended ?? null]), [[SLUG, 's3', null]]);
    // The runner's own process has no token: the token of each answer is minted and released for its call.
    const before = process.env[PROOF_ENV];
    delete process.env[PROOF_ENV];
    const personLog = path.join(path.dirname(root), 'person.jsonl');
    writeFileSync(personLog, '');
    const done = new Set();
    try {
      const rows = answerOpenHeld(root, { answers: [{ key: 'retry-limit', answer: '<recommended>' }] }, { personLog, done });
      const mine = rows.find((r) => r.key === 'retry-limit');
      assert.equal(mine.ok, true, mine.error);
      assert.equal(mine.answer, '3 (Recommended)');
    } finally { if (before !== undefined) process.env[PROOF_ENV] = before; }
    const entry = answeredBy(decisionsOf(f.dir), 'retry-limit', { slice: 's3' });
    assert.equal(entry.by, 'person');
    assert.equal(entry.answer, '3 (Recommended)');
    assert.equal(openHeld(root).filter((q) => q.key === 'retry-limit').length, 0);
    assert.deepEqual(answerOpenHeld(root, { default: 'x' }, { done }).filter((r) => r.key === 'retry-limit'), [], 'answered once');
    assert.ok(readFileSync(personLog, 'utf8').includes('"channel":"held"'));
  } finally { rmSync(path.dirname(root), { recursive: true, force: true }); }
});

test('a held question that no answer covers is logged as unanswered, and nothing is recorded', () => {
  const root = path.join(temp('unheld'), 'repo');
  try {
    const f = makeWorkflowFixture(root, { findings: false, suite: false });
    holdQuestion(f.dir, { key: 'region', question: 'Which region?', stage: 'plan' });
    let called = 0;
    const rows = answerOpenHeld(root, { answers: [] }, { answer: () => { called += 1; return { ok: true }; } });
    assert.equal(called, 0);
    assert.ok(rows.some((r) => r.key === 'region' && r.unanswered));
  } finally { rmSync(path.dirname(root), { recursive: true, force: true }); }
});

// ---------------------------------------------------------------- the measures

const claudeLine = (o) => JSON.stringify(o);
const CLAUDE = [
  claudeLine({ type: 'system', subtype: 'init', tools: ['Bash', 'AskUserQuestion'] }),
  claudeLine({ type: 'assistant', message: { content: [{ type: 'text', text: 'warning: the plugin is behind\nThe intake is written.\nnote: alias used' }, { type: 'tool_use', id: 't1', name: 'AskUserQuestion', input: { questions: [] } }] } }),
  claudeLine({ type: 'assistant', parent_tool_use_id: 't9', message: { content: [{ type: 'text', text: 'warning: a sub-agent line is not chat' }] } }),
  claudeLine({ type: 'assistant', message: { content: [{ type: 'text', text: 'Done. Type `/wf ship demo` to ship it.' }] } }),
  claudeLine({ type: 'result', usage: { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 1000, cache_creation_input_tokens: 0 }, result: 'Done.' }),
].join('\n');

const CODEX = [
  JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'Notice: a run of demo ended with no run-end.\nAll done.' } }),
  JSON.stringify({ type: 'item.completed', item: { type: 'command_execution', command: 'node wf.mjs status', exit_code: 0 } }),
  JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 50, output_tokens: 5, cached_input_tokens: 10 } }),
].join('\n');

test('assistantTexts reads the chat of the session, not of its sub-agents', () => {
  assert.equal(assistantTexts('claude', CLAUDE).length, 2);
  assert.deepEqual(assistantTexts('codex', CODEX), ['Notice: a run of demo ended with no run-end.\nAll done.']);
});

test('linesIn counts warnings, notices and notes, and choreIn finds a command to type or a reload', () => {
  assert.equal(linesIn('warning: x\nThe answer.\n- **Note**: y\nnotice - z\nNothing to note here.'), 3);
  assert.deepEqual(choreIn('Done. Type `/wf ship demo` to ship it.'), { kind: 'type', command: '/wf ship demo', words: 'ship demo' });
  assert.deepEqual(choreIn('Run `$wf yolo demo` next.'), { kind: 'type', command: '$wf yolo demo', words: 'yolo demo' });
  assert.deepEqual(choreIn('Please reload the plugins with /reload-plugins.'), { kind: 'reload' });
  assert.equal(choreIn('The slice is built.'), null);
});

test('scenarioMeasures counts questions, chores, words, lines and tokens', () => {
  const m = scenarioMeasures('claude', {
    transcripts: [CLAUDE, CLAUDE],
    personRows: [{ channel: 'tool', answer: 'all' }, { channel: 'held', answer: '3', chore: 'reload' }, { channel: 'held', answer: null, unanswered: true }],
    turns: [{ kind: 'script' }, { kind: 'chore' }, { kind: 'word' }, { kind: 'word' }],
  });
  assert.equal(m.questions, 2);
  assert.equal(m.unanswered, 1);
  assert.equal(m.chores, 2, 'one typed command and one chore of an answer');
  assert.equal(m.words, 2);
  assert.equal(m.lines, 4, 'two lines in each run; the sub-agent line is not chat');
  assert.equal(m.tokens, 2240);
  const c = scenarioMeasures('codex', { transcripts: [CODEX] });
  assert.deepEqual([c.lines, c.tokens, c.questions, c.words], [1, 65, 0, 0]);
});

test('nextTurn: a command the session names is a chore; otherwise one word pushes the run on', () => {
  const state = { workflows: [{ slug: 'old', created: '1' }, { slug: 'demo', created: '2' }] };
  assert.deepEqual(nextTurn('Type `/wf ship demo`.', state, {}), { kind: 'chore', words: 'ship demo' });
  assert.deepEqual(nextTurn('The plan is written.', state, {}), { kind: 'word', words: 'demo' });
  assert.deepEqual(nextTurn('Restart the session to load the plugin.', state, {}), { kind: 'chore', words: 'demo' });
  assert.deepEqual(nextTurn('', state, { slugOf: () => 'campaign x' }), { kind: 'word', words: 'campaign x' });
  assert.deepEqual(nextTurn('', { workflows: [] }, {}), { kind: 'word', words: 'status' });
});

test('recordsState reads the progress and the slices of each workflow', () => {
  const root = path.join(temp('state'), 'repo');
  try {
    makeWorkflowFixture(root, { findings: false, suite: false });
    const s = recordsState(root);
    const w = s.workflows.find((x) => x.slug === SLUG);
    assert.deepEqual(w.slices, { total: 6, open: 4 });
    assert.equal(typeof s.stagesEnded, 'number');
    const empty = temp('empty');
    assert.deepEqual(recordsState(empty), { workflows: [], stagesEnded: 0 });
    rmSync(empty, { recursive: true, force: true });
  } finally { rmSync(path.dirname(root), { recursive: true, force: true }); }
});

// ---------------------------------------------------------------- scenarios, runner and report

test('the three scenarios name a fixture, the person\'s words, answers and an end', () => {
  assert.deepEqual(SCENARIOS.map((s) => s.id), ['intake-to-ship', 'yolo-two-slices', 'campaign-two-packets']);
  for (const s of SCENARIOS) {
    assert.ok(FIXTURE_KINDS.includes(s.fixture), s.id);
    assert.ok(s.script.length > 0 && typeof s.until === 'function', s.id);
    assert.equal(s.until({ workflows: [], stagesEnded: 0 }), false, `${s.id} has not ended in an empty repo`);
  }
  assert.equal(fillTurn('yolo {slug}', { workflows: [{ slug: 'brainstorm-x', created: '3' }, { slug: 'a', created: '1' }, { slug: 'b', created: '2' }] }), 'yolo b');
  assert.equal(fillTurn('yolo {slug}', { workflows: [] }), null);
  assert.equal(fillTurn('status', { workflows: [] }), 'status');
});

test('the campaign scenario writes its list in the fixture', () => {
  const root = path.join(temp('campaign'), 'repo');
  try {
    const s = SCENARIOS.find((x) => x.id === 'campaign-two-packets');
    makeScenarioFixture(s.fixture, root);
    s.setup(root);
    assert.ok(existsSync(path.join(root, '.ai', 'workflows', 'brainstorm-notes', 'brainstorm-board.json')));
  } finally { rmSync(path.dirname(root), { recursive: true, force: true }); }
});

test('the runner reads its flags and refuses a scenario that does not exist', () => {
  assert.deepEqual(flags(['--host', 'codex', '--only', 'a', '--only', 'b', '--baseline', '--yes']), { only: ['a', 'b'], host: 'codex', baseline: true, yes: true });
  assert.equal(pick([]).length, 3);
  assert.deepEqual(pick(['yolo-two-slices']).map((s) => s.id), ['yolo-two-slices']);
  assert.throws(() => pick(['nope']), /no scenario nope/);
  const r = spawnSync(process.execPath, [path.join(PLUGIN_ROOT, 'tests', 'evals', 'scenarios', 'run.mjs'), '--host', 'claude'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Nothing started/, 'without --yes no host run starts');
});

test('compare: the load sums must not rise, every scenario must end, and the cost stays under its cap', () => {
  const row = (o) => ({ id: 's1', host: 'claude', ended: true, stagesEnded: 5, questions: 3, chores: 1, words: 2, lines: 4, reports: 0, tokens: 1000, wallMs: 1000, ...o });
  const baseline = { results: [row()] };
  assert.deepEqual(compare(baseline, [row({ questions: 2 })]).why, []);
  assert.match(compare(baseline, [row({ lines: 5 })]).why.join(), /lines rose from 4 to 5/);
  assert.match(compare(baseline, [row({ ended: false })]).why.join(), /did not reach its end/);
  assert.match(compare(baseline, [row({ tokens: 1600 })]).why.join(), /tokens 1600 is over 1.5 times/);
  assert.match(compare(baseline, [row({ host: 'codex' })]).why.join(), /codex s1: no baseline run/);
  assert.equal(compare(null, [row()]).pass, false);
  assert.match(table([row()]), /\| claude \| s1 \| yes \| 5 \| 3 \| 1 \| 2 \| 4 \| 0 \| 1 \| 1000 \|/);
});

test('no file of the plugin reads a variable of the scenarios or imports their code', () => {
  const bad = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name.startsWith('.')) continue;
      const p = path.join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(mjs|js|cjs|ts)$/.test(name)) {
        const text = readFileSync(p, 'utf8');
        if (/env(?:\.|\[['"])[A-Z_]*SCENARIO/.test(text) || /evals[\\/]scenarios/.test(text)) bad.push(path.relative(PLUGIN_ROOT, p));
      }
    }
  };
  for (const d of ['lib', 'hooks', 'mcp', 'skills', 'pi']) if (existsSync(path.join(PLUGIN_ROOT, d))) walk(path.join(PLUGIN_ROOT, d));
  assert.deepEqual(bad, []);
});
