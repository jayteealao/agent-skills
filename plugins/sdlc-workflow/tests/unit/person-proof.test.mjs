// A write in the name of the person needs positive proof, checked in the handler: a confirmed
// wf_person call (the host token), or an answer that this session's question tool logged. No
// WF_ACTOR proves nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PROOF_ENV, SESSION_ENV, atTerminal, hostConfirmed, mintHostProof, requirePerson, sessionOf } from '../../lib/person-proof.mjs';
import { answerMatches, witnessedEntry } from '../../lib/answer-witness.mjs';
import { appendAnswerEvent } from '../../lib/answers.mjs';
import { addDecision, applyTidy, decisionsOf, endDecision, importLegacy, personHere, readDecisions } from '../../lib/decisions.mjs';
import { clearStanding, declineStanding } from '../../lib/standing.mjs';
import { checkConsent, consentQuestion, grantConsent, revokeConsent } from '../../lib/consent.mjs';
import { waiveCause } from '../../lib/design-approve.mjs';
import { protectedChanges } from '../../lib/protected-fields.mjs';
import { setRecordPaths } from '../../lib/wf-ops.mjs';
import { packetFolderRecords } from '../../scripts/campaign.mjs';
import { personEnv } from '../helpers/person.mjs';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const NO_PROOF = Object.freeze({ PATH: process.env.PATH });

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-proof-'));
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: demo\nstatus: active\n---\n');
  return { root, dir, done: () => rmSync(root, { recursive: true, force: true }) };
}
const withEnv = (env, fn) => {
  const keep = { ...process.env };
  for (const k of Object.keys(process.env)) delete process.env[k];
  Object.assign(process.env, env);
  try { return fn(); } finally {
    for (const k of Object.keys(process.env)) delete process.env[k];
    Object.assign(process.env, keep);
  }
};

test('the proof: a host token, a witness of this session, or a terminal; no WF_ACTOR proves nothing', () => {
  assert.throws(() => requirePerson('grant consent', { env: NO_PROOF }), /nothing proves that the person asked to grant consent/);
  assert.throws(() => requirePerson('grant consent', { env: { WF_ACTOR: 'implement:api' } }), /implement:api is an agent of a run/);
  const proof = mintHostProof({ op: 'consent grant' });
  try {
    assert.equal(hostConfirmed(proof.env), true);
    assert.equal(requirePerson('grant consent', { env: proof.env }).kind, 'host');
    // A token with an actor is still an agent.
    assert.throws(() => requirePerson('grant consent', { env: { ...proof.env, WF_ACTOR: 'a' } }), /is an agent of a run/);
  } finally { proof.release(); }
  assert.equal(hostConfirmed(proof.env), false, 'a released token proves nothing');
  assert.equal(hostConfirmed({ [PROOF_ENV]: 'f'.repeat(32) }), false, 'a made-up token proves nothing');
  // A witness needs a session that the env names.
  assert.throws(() => requirePerson('record an entry', { env: NO_PROOF, witness: () => true }), /nothing proves/);
  assert.equal(requirePerson('record an entry', { env: { [SESSION_ENV]: 's1' }, witness: (s) => s === 's1' }).kind, 'witness');
  assert.equal(sessionOf({ CLAUDE_CODE_SESSION_ID: 'c1' }), 'c1');
  assert.equal(sessionOf({ [SESSION_ENV]: 'w', CLAUDE_CODE_SESSION_ID: 'c1' }), 'w');
  // A terminal of the person: both ends a terminal, and no agent host in the env.
  const tty = { stdin: { isTTY: true }, stdout: { isTTY: true } };
  assert.equal(atTerminal({}, tty), true);
  assert.equal(atTerminal({ CLAUDECODE: '1' }, tty), false);
  assert.equal(atTerminal({}, { stdin: { isTTY: false }, stdout: { isTTY: true } }), false);
});

test('the witness matches the option exactly, or the option and a separator', () => {
  assert.equal(answerMatches('Postgres', 'Postgres'), true);
  assert.equal(answerMatches('postgres.', 'Postgres'), true);
  for (const tail of [' — the team knows it', ': the team knows it', ' (the team knows it)', ' - the team knows it']) assert.equal(answerMatches(`Postgres${tail}`, 'Postgres'), true, tail);
  assert.equal(answerMatches('Postgres is wrong, use MySQL', 'Postgres'), false, 'a longer answer with no separator');
  assert.equal(answerMatches('Not Postgres', 'Postgres'), false, 'an answer that holds the option');
  assert.equal(answerMatches('Post', 'Postgres'), false, 'an option that holds the answer');
  assert.equal(answerMatches('Yes', 'Yes, but ask first'), false);
});

test('a multi-select answer matches whether its options are joined with "," or ", "', () => {
  assert.equal(answerMatches('C1 parse,C3 stats,C6 sandbox', 'C1 parse, C3 stats, C6 sandbox'), true);
  assert.equal(answerMatches('C1 parse, C3 stats', 'C1 parse,C3 stats'), true);
  assert.equal(answerMatches('C1 parse,C3 stats', 'C1 parse, C3 stats, C6 sandbox'), false, 'a subset of the picks');
});

test('a witness row binds to its session; a row with no session or of another proves nothing', () => {
  const f = fixture();
  try {
    appendAnswerEvent(f.root, { tool: 'AskUserQuestion', questions: [{ question: 'Which database?', answer: 'Postgres' }] }, { session: 's1' });
    appendAnswerEvent(f.root, { tool: 'AskUserQuestion', questions: [{ question: 'Which cache?', answer: 'Redis' }] }, { session: null });
    const db = { key: 'db', question: 'Which database?', answer: 'Postgres', by: 'person' };
    assert.equal(witnessedEntry(f.root, db, { session: 's1' }), true);
    assert.equal(witnessedEntry(f.root, db, { session: 's2' }), false);
    assert.equal(witnessedEntry(f.root, db, { session: null }), false);
    assert.equal(witnessedEntry(f.root, { key: 'c', question: 'Which cache?', answer: 'Redis' }, { session: 's1' }), false, 'a row with no session');
    assert.equal(witnessedEntry(f.root, { ...db, kind: 'steer' }, { session: 's1' }), true, 'a steer that records a pick');
    assert.equal(witnessedEntry(f.root, { ...db, kind: 'approval' }, { session: 's1' }), false);
    assert.equal(witnessedEntry(f.root, { ...db, replaces: ['D-001'] }, { session: 's1' }), false);
    // At the handler: the entry by the person passes with the witness, and the CLI refuses it without.
    const cli = (env, ...more) => spawnSync(process.execPath, [path.join(pluginRoot, 'scripts', 'wf.mjs'), 'decide', 'add', f.root, 'demo', '--key', 'db', '--question', 'Which database?', '--by', 'person', ...more], { encoding: 'utf8', env: { ...NO_PROOF, SDLC_HOME: path.join(f.root, '.home'), ...env } });
    const refused = cli({}, '--answer', 'Postgres');
    assert.equal(refused.status, 1);
    assert.match(refused.stderr + refused.stdout, /wf_person/);
    assert.equal(cli({ [SESSION_ENV]: 's2' }, '--answer', 'Postgres').status, 1, 'another session');
    assert.equal(cli({ [SESSION_ENV]: 's1' }, '--answer', 'MySQL').status, 1, 'another answer');
    const ok = cli({ [SESSION_ENV]: 's1' }, '--answer', 'Postgres: the team knows it');
    assert.equal(ok.status, 0, ok.stderr);
    assert.equal(readDecisions(f.dir).at(-1).by, 'person');
  } finally { f.done(); }
});

test('an entry with no by is a stage entry; ending or replacing an entry of the person needs the proof', () => {
  const f = fixture();
  try {
    const person = personEnv();
    withEnv(NO_PROOF, () => assert.equal(addDecision(f.dir, { key: 'k', answer: 'x' }).entry.by, 'stage'));
    const steer = withEnv(person, () => addDecision(f.dir, { kind: 'steer', answer: 'no new deps', by: 'person', scope: { slice: 'api' } }).entry);
    withEnv(NO_PROOF, () => {
      assert.throws(() => endDecision(f.dir, steer.id, 'done'), /nothing proves that the person asked to end/);
      assert.throws(() => addDecision(f.dir, { kind: 'note', answer: 'x', scope: { slice: 'api' }, replaces: [steer.id] }), /replace D-\d+, an entry of the person/);
      // decide tidy keeps a steer of the person for the person.
      const plan = applyTidy(f.dir, { api: 'complete' });
      assert.deepEqual(plan.end, []);
      assert.equal(plan.held[0].id, steer.id);
    });
    withEnv(person, () => assert.equal(endDecision(f.dir, steer.id, 'done')['superseded-by'], 'ended'));
  } finally { f.done(); }
});

test('the old logs import only with the proof, as legacy entries that are not the person', () => {
  const f = fixture();
  try {
    writeFileSync(path.join(f.dir, 'steer.md'), '- prefer the queue\n');
    withEnv(NO_PROOF, () => {
      assert.throws(() => importLegacy(f.dir), /import the old answer logs/);
      // The first write does not import them either.
      addDecision(f.dir, { key: 'k', answer: 'x' });
      assert.equal(readDecisions(f.dir).length, 1);
    });
    withEnv(personEnv(), () => assert.deepEqual(importLegacy(f.dir), { added: 1, skipped: 0 }));
    const legacy = readDecisions(f.dir).find((e) => e.source === 'steer.md');
    assert.equal(legacy.by, 'legacy');
  } finally { f.done(); }
});

test('the handlers of the person refuse with no proof: standing, consent, design waive', () => {
  const f = fixture();
  try {
    withEnv(NO_PROOF, () => {
      assert.throws(() => declineStanding(f.root, 'run-decisions'), /decline a standing answer/);
      assert.throws(() => clearStanding(f.root, 'run-decisions'), /clear a standing answer/);
      assert.throws(() => revokeConsent(f.root, 'demo'), /revoke consent/);
      assert.throws(() => waiveCause(f.root, 'demo', { cause: 'x', reason: 'y' }), /waive a design check/);
      assert.throws(() => grantConsent(f.root, 'demo'), /nothing tells the session/);
    });
    withEnv(personEnv(), () => assert.deepEqual(declineStanding(f.root, 'run-decisions').key, 'run-decisions'));
  } finally { f.done(); }
});

test('consent counts only from an answer of a named session; a field written by hand grants nothing', () => {
  const f = fixture();
  try {
    const q = consentQuestion('demo');
    appendAnswerEvent(f.root, { tool: 'AskUserQuestion', questions: [{ question: q, answer: 'Yes' }] }, { session: null });
    withEnv({ ...NO_PROOF, [SESSION_ENV]: 's1' }, () => assert.equal(grantConsent(f.root, 'demo').ok, false, 'a row with no session'));
    appendAnswerEvent(f.root, { tool: 'AskUserQuestion', questions: [{ question: q, answer: 'Yes' }] }, { session: 's1' });
    withEnv({ ...NO_PROOF, [SESSION_ENV]: 's2' }, () => assert.equal(grantConsent(f.root, 'demo').ok, false, 'another session'));
    withEnv({ ...NO_PROOF, [SESSION_ENV]: 's1' }, () => assert.equal(grantConsent(f.root, 'demo').ok, true));
    assert.equal(checkConsent(f.root, 'demo').ok, true);
    // A consent written into the index by hand has no answer behind it.
    const g = fixture();
    try {
      writeFileSync(path.join(g.dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: demo\nmodel-invocation:\n  granted: true\n  by: person\n  answered-at: "2026-11-01T00:00:00.000Z"\n---\n');
      assert.equal(checkConsent(g.root, 'demo').ok, false);
    } finally { g.done(); }
  } finally { f.done(); }
});

test('record set refuses the fields that the person or their op owns', () => {
  const f = fixture();
  try {
    withEnv(NO_PROOF, () => {
      assert.throws(() => setRecordPaths(f.dir, '00-index.md', ['model-invocation.granted=true']), /model-invocation is written by consent grant/);
      assert.throws(() => setRecordPaths(f.dir, '00-index.md', ['progress.design=skipped', 'design-skip-reason=none']), /a skipped design needs ux-impact: none/);
      setRecordPaths(f.dir, '00-index.md', ['ux-impact=none']);
      assert.doesNotThrow(() => setRecordPaths(f.dir, '00-index.md', ['progress.design=skipped', 'design-skip-reason=no screen']));
    });
    const before = { 'runtime-evidence-deferrals': [{ ac: 'AC-1', 'cleared-by': null }] };
    const by = (v) => protectedChanges(before, { 'runtime-evidence-deferrals': [{ ac: 'AC-1', 'cleared-by': v }] }, { dir: f.dir, env: NO_PROOF }).map((x) => x.field);
    assert.deepEqual(by('the person accepted the risk'), ['runtime-evidence-deferrals[0].cleared-by']);
    assert.deepEqual(by('probe:run1'), [], 'a receipt clears it');
    assert.deepEqual(by('D-077'), ['runtime-evidence-deferrals[0].cleared-by'], 'no such decision');
    assert.deepEqual(protectedChanges({}, { 'direction-confirmed-by': 'answer-event', 'approval-commit': 'abc', 'image-gate': 'pass' }, { env: NO_PROOF }).map((x) => x.field), ['direction-confirmed-by', 'approval-commit', 'image-gate']);
    assert.deepEqual(protectedChanges({}, { 'runtime-evidence-deferrals': [{ 'ship-override-authorization': 'yes' }] }, { env: NO_PROOF }).map((x) => x.field), ['runtime-evidence-deferrals[0].ship-override-authorization']);
  } finally { f.done(); }
});

test('an entry of the person that another computer wrote is read, but no gate counts it', () => {
  assert.equal(personHere({ by: 'person', machine: 'other-box' }, 'this-box'), false);
  assert.equal(personHere({ by: 'person', machine: 'this-box' }, 'this-box'), true);
  assert.equal(personHere({ by: 'person' }, 'this-box'), true, 'an entry from before the computer was named');
  assert.equal(personHere({ by: 'stage', machine: 'this-box' }, 'this-box'), false);
});

test('a board decision with no session is copied as a stage entry, never as the person', () => {
  const records = packetFolderRecords({
    src: 'board', now: '2026-11-28T00:00:00Z', packetText: '# P\n', list: {}, trunk: 'main',
    packet: { key: 'P1', 'packet-slug': 'p1', file: 'p1.md', 'carried-decisions': [{ key: 'db', text: 'sqlite', session: 's1' }, { key: 'ui', text: 'tabs' }] },
  });
  const text = records['decisions.yaml'];
  const by = Object.fromEntries([...text.matchAll(/key: (\w+)[\s\S]*?by: ([\w ]+)/g)].map((m) => [m[1], m[2].trim()]));
  assert.equal(by.db, 'person');
  assert.equal(by.ui, 'stage');
});

test('the CLI operations of the person refuse with no proof before any change: orchestrate, campaign, prototype', () => {
  const f = fixture();
  try {
    const env = { ...NO_PROOF, SDLC_HOME: path.join(f.root, '.home') };
    const run = (script, args) => spawnSync(process.execPath, [path.join(pluginRoot, 'scripts', script), ...args], { encoding: 'utf8', env });
    for (const [script, args] of [
      ['orchestrate.mjs', ['contract', 'approve', f.root, 'demo', '--words', 'ok']],
      ['orchestrate.mjs', ['contract', 'design', f.root, 'demo', 'O-1', '--checklist', 'x.json']],
      ['orchestrate.mjs', ['change', 'approve', f.root, 'demo', '--words', 'ok']],
      ['orchestrate.mjs', ['answer', f.root, 'demo', 'O-1', '--words', 'ok']],
      ['orchestrate.mjs', ['agents', 'allow', f.root, 'demo', '--ids', 'host:x', '--words', 'ok']],
      ['campaign.mjs', ['skip', f.root, 'demo', 'P1', '--reason', 'r']],
      ['campaign.mjs', ['unskip', f.root, 'demo', 'P1']],
      ['campaign.mjs', ['ahead', f.root, 'demo', 'P1']],
      ['campaign.mjs', ['digest', f.root, 'demo', 'P1', '--answer', 'none']],
      ['prototype.mjs', ['exit', f.root, 'demo', 'close']],
    ]) {
      const r = run(script, args);
      assert.notEqual(r.status, 0, `${script} ${args.slice(0, 2).join(' ')} ran`);
      assert.match(r.stdout + r.stderr, /nothing proves that the person/, `${script} ${args.slice(0, 2).join(' ')}: ${r.stdout}${r.stderr}`);
    }
    assert.equal(readFileSync(path.join(f.dir, '00-index.md'), 'utf8').includes('contract'), false);
    assert.equal(decisionsOf(f.dir).length, 0);
  } finally { f.done(); }
});

test('an answer typed in the Other field proves an entry that starts with it, quoted or followed by punctuation', () => {
  const typed = 'Steer on 43 what else missing, in what other actions is this missing';
  assert.equal(answerMatches(`"${typed}" — expanded: the foot surface of a pass`, typed), true, 'quoted, then a dash');
  assert.equal(answerMatches(`${typed}. Expanded: the foot surface of a pass`, typed), true, 'a full stop after a long typed answer');
  assert.equal(answerMatches(`${typed} and also the keeper`, typed), false, 'words that run on are not the person\'s');
  assert.equal(answerMatches('Steer on 43 what else missing', typed), false, 'a part of the typed answer');
  assert.equal(answerMatches('Postgres. And MySQL too', 'Postgres'), false, 'a short picked option still needs its separator');
});
