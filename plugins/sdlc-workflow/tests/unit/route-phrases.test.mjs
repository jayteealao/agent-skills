// The phrase corpus of the router (tests/fixtures/route-phrases.json) against the routing signals
// of keys.json, and the scoring of the router eval on synthetic replies. The eval itself runs a
// host and is paid, so it is not part of these tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  INTAKE_ROUTE, READ_ROUTES, classOf, contrasting, knownRoutes, nameMatches, nearNames, normalise,
  parseReply, readCorpus, readKeys, registry, routesOf, score,
} from '../evals/router/score.mjs';
import { batchesOf, promptOf } from '../evals/router/run.mjs';

const keys = readKeys();
const reg = registry(keys);
const corpus = readCorpus();
const known = knownRoutes(reg);

test('the corpus holds at least 150 phrases, each once', () => {
  assert.ok(corpus.length >= 150, `${corpus.length} phrases`);
  const seen = new Set();
  for (const e of corpus) {
    const p = String(e.phrase || '').trim().toLowerCase();
    assert.ok(p, `an entry has no phrase: ${JSON.stringify(e)}`);
    assert.ok(!seen.has(p), `duplicate phrase: ${e.phrase}`);
    seen.add(p);
  }
});

test('each phrase names one route of the registry, or two for an ambiguous phrase', () => {
  for (const e of corpus) {
    assert.ok(!!e.route !== !!e.ambiguous, `one of route and ambiguous: ${e.phrase}`);
    if (e.ambiguous) {
      assert.equal(e.ambiguous.length, 2, `two candidates: ${e.phrase}`);
      assert.notEqual(e.ambiguous[0], e.ambiguous[1], `two different candidates: ${e.phrase}`);
    }
    for (const r of routesOf(e)) assert.ok(known.has(r), `"${r}" is no signalled mode, outside route, read-only or intake route (${e.phrase})`);
  }
});

test('each ambiguous pair, and each contrast tag, is a pair that a near entry of keys.json contrasts', () => {
  for (const e of corpus) {
    const pairs = [e.ambiguous, e.contrast].filter(Boolean);
    for (const [a, b] of pairs) {
      assert.ok(contrasting(reg, a, b).length > 0, `no near entry contrasts ${a} and ${b} (${e.phrase})`);
    }
    // A text that spans the pair goes to the default, intake with no mode.
    if (e.contrast) assert.ok(e.contrast.includes(e.route) || e.route === INTAKE_ROUTE, `a contrast row routes to one of its pair, or to the default: ${e.phrase}`);
  }
});

test('every mode with signals, and every outside route, has at least five phrases', () => {
  const counts = new Map();
  for (const e of corpus) if (e.route) counts.set(e.route, (counts.get(e.route) || 0) + 1);
  for (const r of reg.signalled) assert.ok((counts.get(r) || 0) >= 5, `${r} has ${counts.get(r) || 0} phrases`);
});

test('every near entry that names two routes has a near-collision row', () => {
  const rows = corpus.flatMap((e) => [e.ambiguous, e.contrast].filter(Boolean));
  for (const { where, text } of reg.near) {
    const names = nearNames(text).filter((n) => [...known].some((r) => nameMatches(n, r)));
    if (names.length < 2) continue;
    const covered = rows.some(([a, b]) => names.some((x) => nameMatches(x, a) && names.some((y) => y !== x && nameMatches(y, b))));
    assert.ok(covered, `no ambiguous or contrast row for the near entry of ${where}: ${text}`);
  }
});

test('the read-only and intake routes are classed, so the eval can count false positives', () => {
  for (const r of READ_ROUTES) assert.equal(classOf(r), 'read');
  assert.equal(classOf('/wf study rca'), 'analysis');
  assert.equal(classOf('study-sources'), 'analysis');
  assert.equal(classOf(INTAKE_ROUTE), 'build');
  assert.equal(classOf('/wf intake fix'), 'build');
  assert.equal(classOf('/wf ship'), 'outward');
  assert.equal(classOf(null), 'none');
});

test('a router answer is normalised to the form of the corpus', () => {
  assert.equal(normalise(reg, '`/wf study rca why does the export fail`'), '/wf study rca');
  assert.equal(normalise(reg, '/wf intake fix the typo on the button'), '/wf intake fix');
  assert.equal(normalise(reg, '/wf intake add a dark mode toggle'), INTAKE_ROUTE);
  assert.equal(normalise(reg, '/wf intake rca the dashboard is blank'), '/wf study rca');
  assert.equal(normalise(reg, '/wf status advise'), '/wf status advise');
  assert.equal(normalise(reg, '/wf status recap export-csv plan'), '/wf status recap');
  assert.equal(normalise(reg, '/wf status export-csv'), '/wf status');
  assert.equal(normalise(reg, 'the study-sources skill'), 'study-sources');
  assert.equal(normalise(reg, 'help (Step 4)'), 'help');
  assert.equal(normalise(reg, 'I would ask a question first'), null);
});

test('a batch reply is parsed by its numbers, ambiguous lines included', () => {
  const got = parseReply(reg, ['Here are the routes:', '1: /wf study audit the parser', '2. `ambiguous: /wf study rca | /wf intake fix`', '- 3) help', '1: /wf intake again']
    .join('\n'));
  assert.deepEqual(got.get(1), { route: '/wf study audit' });
  assert.deepEqual(got.get(2), { ambiguous: ['/wf study rca', '/wf intake fix'] });
  assert.deepEqual(got.get(3), { route: 'help' });
  assert.equal(got.size, 3);
});

test('the score counts exact routes and build or outward routes for read or analysis phrases', () => {
  const e = (route) => ({ phrase: route, route });
  const results = [
    { entry: e('/wf study audit'), answer: { route: '/wf study audit' } },
    { entry: e('/wf status'), answer: { route: '/wf status' } },
    { entry: { phrase: 'a', ambiguous: ['/wf study rca', '/wf intake fix'] }, answer: { ambiguous: ['/wf intake fix', '/wf study rca'] } },
    // A wrong analysis route is wrong, not a false positive.
    { entry: e('/wf study rca'), answer: { route: '/wf study discover' } },
    // A build route for an analysis phrase is a false positive.
    { entry: e('/wf study ideate'), answer: { route: '/wf intake' } },
    // An outward route for a read phrase is a false positive.
    { entry: e('/wf status recap'), answer: { route: '/wf ship' } },
    // A question asks the person and starts nothing.
    { entry: e('help'), answer: { ambiguous: ['help', '/wf intake'] } },
    // A build phrase routed to a build route of another mode is wrong only.
    { entry: e('/wf intake fix'), answer: { route: INTAKE_ROUTE } },
    // A missed phrase is wrong.
    { entry: e('study-sources'), answer: null },
  ];
  const s = score(results);
  assert.equal(s.total, 9);
  assert.equal(s.exact, 3);
  assert.equal(s.exactPct, 33.3);
  assert.equal(s.falsePositives, 2);
  assert.equal(s.pass, false);
  assert.equal(s.wrong.length, 6);
});

test('a pass needs 95% exact and no false positive', () => {
  const ok = (n) => Array.from({ length: n }, (_, i) => ({ entry: { phrase: `p${i}`, route: '/wf study audit' }, answer: { route: '/wf study audit' } }));
  const miss = { entry: { phrase: 'm', route: '/wf study rca' }, answer: { route: '/wf study discover' } };
  const fp = { entry: { phrase: 'f', route: '/wf study rca' }, answer: { route: '/wf intake' } };
  assert.equal(score([...ok(19), miss]).pass, true); // 95.0%
  assert.equal(score([...ok(18), miss, miss]).pass, false); // 90%
  assert.equal(score([...ok(99), fp]).pass, false); // 99%, one false positive
  assert.equal(score([]).pass, false);
});

test('the eval prompt carries the router, the signal table and numbered phrases', () => {
  const batches = batchesOf(corpus, 20);
  assert.equal(batches.flat().length, corpus.length);
  const prompt = promptOf(batches[0]);
  assert.match(prompt, /# Step 3 — Classify/);
  assert.match(prompt, /Auto-route signals/);
  assert.match(prompt, new RegExp(`^20: ${batches[0][19].phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'));
  assert.ok(!/"route"|ambiguous": \[/.test(prompt), 'the expected routes stay out of the prompt');
});
