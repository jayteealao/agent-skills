// The checks of the screens in a headless browser, and the approval that a script records
// from the answer event: the commit, the manifest, the pictures, the contract fields and the
// settled rule of the design gate.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { appendAnswerEvent } from '../../lib/answers.mjs';
import { approvalQuestion, approveDesign, systemStay, waiveCause } from '../../lib/design-approve.mjs';
import { runDesign } from '../../lib/design-cli.mjs';
import { CHECK_MOVES, browserPids, checkBrowser, failureLines, runChecks } from '../../lib/design-check.mjs';
import { pidAlive } from '../../lib/proc.mjs';
import { approvalPicture, readChecks } from '../../lib/design-records.mjs';
import { addComponent } from '../../lib/design-components.mjs';
import { addScreen, initSurface, missingDesignFiles, readManifest, screenFile, writeTokens } from '../../lib/design-surface.mjs';
import { designGateRefusal, designSettled } from '../../lib/design-lane.mjs';
import { listVersions } from '../../lib/design-versions.mjs';
import { frontmatterOfDoc, writeDoc } from '../../lib/records.mjs';
import { actAsPerson } from '../helpers/person.mjs';

function project() {
  const top = mkdtempSync(join(tmpdir(), 'design-approve-'));
  const root = join(top, 'Shop');
  mkdirSync(join(root, '.ai', 'workflows', 'w1'), { recursive: true });
  execFileSync('git', ['init', '-q', root]);
  execFileSync('git', ['-C', root, 'config', 'user.email', 't@t']);
  execFileSync('git', ['-C', root, 'config', 'user.name', 't']);
  writeFileSync(join(root, '.gitignore'), '.ai/\n');
  writeFileSync(join(root, '.ai', 'workflows', 'w1', '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: w1\nux-impact: visual\n---\n');
  const saved = process.env.SDLC_HOME;
  process.env.SDLC_HOME = join(top, 'home');
  initSurface(root);
  addScreen(root, 'basket', { title: 'Basket', area: 'checkout', workflow: 'w1', slice: 's1' });
  const page = readFileSync(screenFile(root, 'basket'), 'utf8')
    .replace('<section data-state="default"><h1>Basket</h1></section>', '<section data-state="default"><h1>Basket</h1><p style="color:#ccc">Two items</p><a href="pay.html" style="font-size:12px">Pay</a></section>')
    .replace('<section data-state="worst"><h1>Basket</h1></section>', '<section data-state="worst"><h1>Basket</h1><p style="width:80px;height:20px;overflow:hidden;white-space:nowrap">A product name that is far too long for its box</p></section>');
  writeFileSync(screenFile(root, 'basket'), page);
  return { root, done: () => { if (saved === undefined) delete process.env.SDLC_HOME; else process.env.SDLC_HOME = saved; rmSync(top, { recursive: true, force: true }); } };
}

// The approval answers come from the question tool of this session.
const SESSION = 'design-approve-session';
process.env.WF_SESSION_ID = SESSION;
actAsPerson();
const answer = (root, slug, text, at) => appendAnswerEvent(root, { tool: 'AskUserQuestion', questions: [{ question: approvalQuestion(slug), header: 'Design', answer: text }] }, { now: new Date(at), session: SESSION });
const contractOf = (root) => frontmatterOfDoc(join(root, '.ai', 'workflows', 'w1'), '02c-craft.md');

test('without a browser, the checks report the missing states and the sheets that the page does not link, and say why they did not run', async () => {
  const { root, done } = project();
  try {
    writeFileSync(screenFile(root, 'basket'), '<html><body><section data-state="default">x</section></body></html>');
    const r = await runChecks(root, { browser: null });
    assert.equal(r.ran, false);
    assert.match(r.reason, /no browser/);
    assert.deepEqual(r.failures.map((f) => [f.check, f.move]), [['states', 'harden'], ['token', 'colorize'], ['layout', 'layout'], ['component', null]]);
    assert.match(r.failures[0].message, /empty, loading, error, worst/);
    assert.deepEqual(r.failures.slice(1).map((f) => f.message), ['The page does not link tokens.css', 'The page does not link layout.css', 'The page does not link components.css']);
    assert.ok(r.failures[3].do, 'a failure with no move says what to do');
  } finally { done(); }
});

test('the approval needs the contract and a new approve in the answer log; then it commits and stamps', async () => {
  const { root, done } = project();
  try {
    const index = frontmatterOfDoc(join(root, '.ai', 'workflows', 'w1'), '00-index.md');
    assert.match((await approveDesign(root, 'w1', { browser: null })).reason, /write 02c-craft\.md first/);
    writeFileSync(join(root, '.ai', 'workflows', 'w1', '02c-craft.md'), '---\nschema: sdlc/v1\ntype: design-contract\nslug: w1\nscreens: [basket]\ndirection-confirmed-by: in-session\nimage-gate: pass\n---\n# Contract\n');
    assert.equal(designSettled(index, contractOf(root), []), false, 'a contract that names screens needs the approval of a script');
    assert.match(designGateRefusal({ index, hasBrief: false, contract: contractOf(root), slug: 'w1', missingBoards: [] }), /no approval is recorded/);

    const none = await approveDesign(root, 'w1', { browser: null });
    assert.deepEqual([none.ok, none.question], [false, approvalQuestion('w1')]);
    answer(root, 'w1', 'Adjust', '2026-10-25T10:00:00Z');
    assert.match((await approveDesign(root, 'w1', { browser: null })).reason, /answered: Adjust/);

    answer(root, 'w1', 'Approve', '2026-10-25T10:05:00Z');
    const r = await approveDesign(root, 'w1', { browser: null, now: new Date('2026-10-25T10:06:00Z') });
    assert.equal(r.ok, true, r.reason);
    assert.deepEqual([r.screens, r.committed, r.pictures], [['basket'], true, 0]);
    const log = execFileSync('git', ['-C', root, 'log', '--format=%s'], { encoding: 'utf8' }).trim().split('\n');
    assert.deepEqual(log, ['design: record the approval of w1', 'design: approve basket for w1']);
    const files = execFileSync('git', ['-C', root, 'show', '--name-only', '--format=', r.commit], { encoding: 'utf8' }).trim().split('\n').sort();
    assert.deepEqual(files, ['.ai/design/components.css', '.ai/design/layout.css', '.ai/design/screens.json', '.ai/design/screens/basket.html', '.ai/design/tokens.css'], 'only the surface, never the ignored records');
    assert.equal(readManifest(root).screens.basket.approvals[0].commit, r.commit);
    const c = contractOf(root);
    assert.deepEqual([c['direction-confirmed-by'], c['approval-commit'], c['answered-at'], c['screens']], ['answer-event', r.commit, '2026-10-25T10:05:00.000Z', ['basket']]);
    assert.match(c['image-gate'], /^skipped:no browser/);
    assert.equal(designSettled(index, c, missingDesignFiles(root, join(root, '.ai', 'workflows', 'w1'), c)), true);

    assert.match((await approveDesign(root, 'w1', { browser: null })).reason, /no new answer event/, 'one answer approves once');
    rmSync(screenFile(root, 'basket'));
    assert.deepEqual(missingDesignFiles(root, join(root, '.ai', 'workflows', 'w1'), c), ['.ai/design/screens/basket.html']);
    assert.equal(designSettled(index, c, missingDesignFiles(root, join(root, '.ai', 'workflows', 'w1'), c)), false, 'a missing approved screen unsettles the design');
  } finally { done(); }
});

test('a screen with a script of its own fails the frame check; handlers that the canvas does itself pass; the approval goes on over the failure', async () => {
  const { root, done } = project();
  try {
    addScreen(root, 'tabs', { title: 'Tabs', area: 'checkout', workflow: 'w1', slice: 's1' });
    const add = (key, markup) => writeFileSync(screenFile(root, key), readFileSync(screenFile(root, key), 'utf8').replace('</body>', `${markup}</body>`));
    add('basket', '<script>document.querySelectorAll("[data-v]").forEach((b) => { b.onclick = () => b.classList.toggle("on"); })</script>');
    add('tabs', `<div data-fam data-view="list"><button data-v="table" onclick="this.closest('[data-fam]').dataset.view = this.dataset.v; this.parentElement.querySelectorAll('.on').forEach((e) => e.classList.remove('on')); this.classList.add('on')">Table</button></div>`);
    const r = await runChecks(root, { browser: null, workflow: 'w1' });
    const frames = r.failures.filter((x) => x.check === 'frame');
    assert.deepEqual(frames.map((x) => [x.screen, x.message, x.move, x.viewport, x.state]), [['basket', 'The canvas draws the page in a frame: it has a script of its own', null, null, null]]);
    assert.match(frames[0].do, /inline handler .*delete the script.*does not block the approval/);
    assert.match(failureLines(frames)[0], /^basket: frame: The canvas draws the page in a frame: it has a script of its own — do: Move each click/);

    // It is no system check: nothing stays for the approval, and it has no waiver.
    assert.deepEqual(systemStay(root, 'w1').causes, []);
    assert.throws(() => waiveCause(root, 'w1', { cause: frames[0].message, reason: 'The list sorts live' }), /no token, component, layout, library failure/);
    writeFileSync(join(root, '.ai', 'workflows', 'w1', '02c-craft.md'), '---\nschema: sdlc/v1\ntype: design-contract\nslug: w1\nscreens: [basket, tabs]\ndirection-confirmed-by: in-session\nimage-gate: pass\n---\n# Contract\n');
    answer(root, 'w1', 'Approve', new Date(Date.now() + 1000).toISOString());
    const a = await approveDesign(root, 'w1', { browser: null, now: new Date(Date.now() + 2000) });
    assert.equal(a.ok, true, a.reason);
    assert.deepEqual(a.screens, ['basket', 'tabs']);

    // A page that the migration made from an old board keeps its script, and no frame failure names it.
    writeFileSync(screenFile(root, 'basket'), readFileSync(screenFile(root, 'basket'), 'utf8').replace('<head>', '<head><meta name="wf:migrated-from" content="w1/basket">'));
    assert.deepEqual((await runChecks(root, { browser: null, keys: ['basket'] })).failures.filter((x) => x.check === 'frame'), []);
  } finally { done(); }
});

const browser = checkBrowser(process.cwd());
test('in a browser: each check finds its fault with a box and a move; a token failure blocks the approval until it is waived; the approval stores pictures', { skip: browser ? false : 'no Chromium on this machine' }, async () => {
  const { root, done } = project();
  try {
    writeFileSync(join(root, 'DESIGN.md'), [
      '# Design', '', '## Colors', '', '| Role | Value | Used for |', '|---|---|---|', '| ground | #ffffff | page |', '| text | #111111 | body |', '',
      '## Typography', '', '| Role | Value | Used for |', '|---|---|---|', '| font-body | system-ui, sans-serif | body |', '',
    ].join('\n'));
    writeTokens(root);
    const r = await runChecks(root, { now: new Date('2026-10-25T09:00:00Z') });
    assert.equal(r.ran, true);
    const kinds = new Set(r.failures.map((f) => f.check));
    for (const k of ['contrast', 'target-size', 'worst-case']) assert.ok(kinds.has(k), `${k} is found`);
    const contrast = r.failures.find((f) => f.check === 'contrast');
    assert.equal(contrast.move, CHECK_MOVES.contrast);
    assert.match(contrast.message, /#cccccc on #ffffff/);
    assert.ok(contrast.rect.width > 0 && contrast.rect.height > 0);
    assert.ok(r.failures.filter((f) => f.check === 'worst-case').every((f) => f.state === 'worst'));
    assert.equal(readChecks(root).failures.length, r.failures.length);

    writeFileSync(join(root, '.ai', 'workflows', 'w1', '02c-craft.md'), '---\nschema: sdlc/v1\ntype: design-contract\nslug: w1\n---\n# Contract\n');
    answer(root, 'w1', 'Approve', '2026-10-25T10:05:00Z');
    // The raw colour of the page is a token failure: the approval is refused, and the answer stays unused.
    const token = r.failures.find((f) => f.check === 'token');
    assert.equal(token?.cause, '#cccccc', JSON.stringify(r.failures.filter((f) => f.check === 'token')));
    const refused = await approveDesign(root, 'w1');
    assert.equal(refused.ok, false);
    assert.match(refused.reason, /^System check failures stay: 1 cause\(s\)/);
    assert.match(refused.reason, /#cccccc/);
    assert.match(refused.fix.command, /wf\.mjs design waive .* w1 --cause/);
    const lines = [];
    assert.equal(await runDesign(['waive', root, 'w1'], { json: true, cause: '#cccccc', reason: 'The grey of the old print style, kept on purpose' }, (v) => lines.push(v)), 0, JSON.stringify(lines.at(-1)));
    assert.deepEqual(readManifest(root).waivers.map((w) => [w.workflow, w.cause]), [['w1', '#cccccc']]);
    const a = await approveDesign(root, 'w1');
    assert.equal(a.ok, true, a.reason);
    assert.equal(a.pictures, 1);
    const png = readFileSync(approvalPicture(root, a.commit, 'basket'));
    assert.equal(png.readUInt32BE(0), 0x89504e47);
    assert.equal(contractOf(root)['image-gate'], 'pass');
    assert.equal(contractOf(root)['check-failures'], r.failures.length);
    assert.ok(existsSync(approvalPicture(root, a.commit, 'basket')));
  } finally { done(); }
});

test('in a browser: missing values, a broken image, overlapping text, a script error and a raw color fail', { skip: browser ? false : 'no Chromium on this machine' }, async () => {
  const { root, done } = project();
  try {
    writeFileSync(join(root, 'DESIGN.md'), '# Design\n\n## Colors\n\n| Role | Token | Value |\n|---|---|---|\n| accent | --accent | #1a73e8 |\n| text | --text | #111111 |\n');
    writeTokens(root);
    addScreen(root, 'pay', { title: 'Pay', area: 'checkout', workflow: 'w1', slice: 's1' });
    const page = readFileSync(screenFile(root, 'pay'), 'utf8')
      .replace('</style>', '  .price { color: #1a74e8; }\n</style>')
      .replace('<section data-state="default"><h1>Pay</h1></section>', `<section data-state="default"><h1>Pay</h1>
<p>Delivery: undefined</p><p class="price">Total 4</p><img src="missing.png" alt="" width="40" height="40">
<div style="position:relative"><span>First label</span><span style="position:absolute;left:0;top:0">Second label</span></div>
<script>window.notThere()</script></section>`);
    writeFileSync(screenFile(root, 'pay'), page);
    const r = await runChecks(root, { keys: ['pay', 'basket'] });
    const of = (screen, check) => r.failures.filter((f) => f.screen === screen && f.check === check);
    assert.ok(of('pay', 'display').some((f) => /"undefined"/.test(f.message)), 'the text of a missing value');
    assert.ok(of('pay', 'display').some((f) => /missing\.png does not load/.test(f.message)), 'the broken image');
    assert.ok(of('pay', 'overlap').some((f) => /"Second label" overlaps the text "First label"/.test(f.message)));
    const token = of('pay', 'token').find((f) => /\.price/.test(f.message));
    assert.match(token.message, /#1a74e8 .* nearest token is --accent \(#1a73e8\)/);
    assert.equal(token.move, 'colorize');
    assert.ok(token.rect.width > 0);
    assert.ok(of('pay', 'token').every((f) => f.state === 'default' && f.viewport === 'phone'), 'the token check runs once, in the default state of the first viewport');
    assert.equal(of('pay', 'script').length, 1, 'one script error per screen');
    assert.equal(of('pay', 'script')[0].move, null);
    for (const check of ['display', 'overlap', 'script']) assert.deepEqual(of('basket', check), [], `no ${check} failure on a clean screen`);
    // One raw color in one rule: one cause, one place, one line.
    const lines = failureLines(of('pay', 'token').filter((f) => /\.price/.test(f.message)));
    assert.equal(lines.length, 1);
    assert.match(lines[0], /^pay \(phone; default\): token: .* — move: colorize$/);
  } finally { done(); }
});

const CONTRACT = '---\nschema: sdlc/v1\ntype: design-contract\nslug: w1\n---\n# Contract\n';
const writeContract = (root) => writeFileSync(join(root, '.ai', 'workflows', 'w1', '02c-craft.md'), CONTRACT);

test('a rewrite of the contract does not bring back an approve that was used', async () => {
  const { root, done } = project();
  try {
    writeContract(root);
    answer(root, 'w1', 'Approve', '2026-10-25T10:05:00Z');
    assert.equal((await approveDesign(root, 'w1', { browser: null, now: new Date('2026-10-25T10:06:00Z') })).ok, true);
    // The amend puts a new contract (record put replaces the whole frontmatter): it has no answered-at.
    writeDoc(join(root, '.ai', 'workflows', 'w1'), '02c-craft.md', { frontmatter: { schema: 'sdlc/v1', type: 'design-contract', slug: 'w1' }, body: '# Contract\n' });
    assert.equal(contractOf(root)['answered-at'], undefined);
    const again = await approveDesign(root, 'w1', { browser: null, now: new Date('2026-10-26T09:00:00Z') });
    assert.equal(again.ok, false);
    assert.match(again.reason, /no new answer event/);
    assert.equal(listVersions(root, 'w1').approved.length, 1);
    answer(root, 'w1', 'Approve', '2026-10-26T10:00:00Z');
    assert.equal((await approveDesign(root, 'w1', { browser: null, now: new Date('2026-10-26T10:01:00Z') })).ok, true, 'a new approve records the next approval');
  } finally { done(); }
});

test('a capture that fails keeps the approval in the contract, and a rerun makes no second version', async () => {
  const { root, done } = project();
  try {
    writeContract(root);
    answer(root, 'w1', 'Approve', '2026-10-25T10:05:00Z');
    // A browser whose start throws.
    const r = await approveDesign(root, 'w1', { browser: { path: 42, kind: 'chromium' }, now: new Date('2026-10-25T10:06:00Z') });
    assert.equal(r.ok, true, r.reason);
    const c = contractOf(root);
    assert.deepEqual([c['approval-commit'], c['answered-at']], [r.commit, '2026-10-25T10:05:00.000Z']);
    assert.match(c['image-gate'], /^skipped:the approval pictures failed/);
    assert.match((await approveDesign(root, 'w1', { browser: null })).reason, /no new answer event/);
    assert.equal(listVersions(root, 'w1').approved.length, 1);
    assert.equal(readManifest(root).screens.basket.approvals.length, 1);
  } finally { done(); }
});

test('an approval that stopped part way is ended by the next run, with one commit and one version', async () => {
  const { root, done } = project();
  try {
    writeContract(root);
    answer(root, 'w1', 'Approve', '2026-10-25T10:05:00Z');
    // The state of a run that stopped after it took the answer and before its commit.
    writeFileSync(join(root, '.ai', 'workflows', 'w1', '.design-approval.json'), JSON.stringify({ answeredAt: '2026-10-25T10:05:00.000Z', answer: 'Approve', screens: ['basket'], at: '2026-10-25T10:06:00Z', slice: null, reason: null }));
    const r = await approveDesign(root, 'w1', { browser: null });
    assert.deepEqual([r.ok, r.resumed], [true, true], r.reason);
    assert.equal(contractOf(root)['answered-at'], '2026-10-25T10:05:00.000Z');
    assert.ok(!existsSync(join(root, '.ai', 'workflows', 'w1', '.design-approval.json')), 'the record of the steps goes when the approval ends');
    assert.match((await approveDesign(root, 'w1', { browser: null })).reason, /no new answer event/);
    assert.equal(listVersions(root, 'w1').approved.length, 1);
    assert.equal(readManifest(root).screens.basket.approvals.length, 1);
  } finally { done(); }
});

test('a page that the migration made from an old board is checked in one state, and no state is missing', async () => {
  const { root, done } = project();
  try {
    writeFileSync(screenFile(root, 'basket'), '<html><head><meta name="wf:screen" content="basket"><meta name="wf:migrated-from" content="w1/r2/boards/basket.html"></head><body>old board</body></html>');
    const r = await runChecks(root, { browser: null });
    assert.deepEqual(r.failures.filter((f) => f.check === 'states'), [], 'a migrated page needs no five states');
    writeFileSync(screenFile(root, 'basket'), '<html><body><section data-state="default">x</section></body></html>');
    assert.equal((await runChecks(root, { browser: null })).failures.filter((f) => f.check === 'states').length, 1, 'a page of the stage still needs them');
  } finally { done(); }
});

test('design server url with a root prints the canvas URL of that repo', async () => {
  const { root, done } = project();
  try {
    const lines = [];
    // --no-start: the test reads the address and starts no server.
    assert.equal(await runDesign(['server', 'url', root], { 'no-start': true, workflow: 'w1' }, (t) => lines.push(t)), 0);
    assert.match(lines.join('\n'), /^computer: http:\/\/127\.0\.0\.1:\d+\/r\/shop\/\?workflow=w1$/m);
    assert.match(lines.join('\n'), /^phone: (http\S+\/r\/shop\/\?workflow=w1|none \(no tailnet address\))$/m);
  } finally { done(); }
});

test('in a browser: a named color, a gradient and a custom property of the page are not tokens', { skip: browser ? false : 'no Chromium on this machine' }, async () => {
  const { root, done } = project();
  try {
    writeFileSync(join(root, 'DESIGN.md'), '# Design\n\n## Colors\n\n| Role | Token | Value |\n|---|---|---|\n| accent | --accent | #1a73e8 |\n| text | --text | #111111 |\n');
    writeTokens(root);
    const page = readFileSync(screenFile(root, 'basket'), 'utf8')
      .replace('</style>', '  .named { color: red; }\n  .fade { background-image: linear-gradient(#ff0000, #00ff00); }\n  .own { --mine: #f00; color: var(--mine); }\n  .fine { color: var(--accent); }\n</style>')
      .replace('<h1>Basket</h1><p', '<h1>Basket</h1><p class="named">Named</p><p class="fade">Fade</p><p class="own">Own</p><p class="fine">Fine</p><p');
    writeFileSync(screenFile(root, 'basket'), page);
    const r = await runChecks(root, { keys: ['basket'] });
    const token = r.failures.filter((f) => f.check === 'token').map((f) => f.message);
    assert.ok(token.some((m) => /\.named/.test(m)), token.join('\n'));
    assert.ok(token.some((m) => /\.fade/.test(m) && /background-image/.test(m)), token.join('\n'));
    assert.ok(token.some((m) => /custom property --mine, which is not a token/.test(m)), token.join('\n'));
    assert.ok(!token.some((m) => /\.fine/.test(m)), 'a token is fine');
  } finally { done(); }
});

// A screen of the project that uses the component `button`, which has a page; `badge` has none.
function withButton(root) {
  addComponent(root, 'button', { title: 'Button', workflow: 'w1' });
  const page = readFileSync(screenFile(root, 'basket'), 'utf8')
    .replace('<h1>Basket</h1><p', '<h1>Basket</h1><button class="button" data-component="button">Pay</button><span data-component="badge">2</span><p');
  writeFileSync(screenFile(root, 'basket'), page);
}

async function approved(root) {
  const lines = [];
  const code = await runDesign(['approved', root, 'w1'], { json: true }, (v) => lines.push(v));
  const text = [];
  await runDesign(['approved', root, 'w1'], {}, (v) => text.push(v));
  return { code, out: lines.at(-1), text: text.join('\n') };
}

test('without a browser, the approval goes on and notes each component that it could not picture', async () => {
  const { root, done } = project();
  try {
    withButton(root);
    writeContract(root);
    answer(root, 'w1', 'Approve', '2026-10-25T10:05:00Z');
    const r = await approveDesign(root, 'w1', { browser: null, now: new Date('2026-10-25T10:06:00Z') });
    assert.equal(r.ok, true, r.reason);
    assert.equal(r.componentPictures, 0);
    assert.deepEqual(r.componentsSkipped.map((c) => c.key), ['badge', 'button']);
    assert.ok(r.componentsSkipped.every((c) => /no browser/.test(c.why)));
    // A picture that a run with a browser left lists with its page.
    const file = approvalPicture(root, r.commit, 'component--button');
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, Buffer.from('89504e470d0a1a0a', 'hex'));
    const a = await approved(root);
    assert.equal(a.code, 0);
    assert.deepEqual(a.out.components.map((c) => [c.key, c.picture]), [['button', file]]);
    assert.ok(a.out.components[0].page.replace(/\\/g, '/').endsWith('.ai/design/components/button.html'));
    assert.ok(a.text.split('\n').includes(`component button: ${a.out.components[0].page} picture ${file}`), a.text);
  } finally { done(); }
});

test('in a browser: the approval stores one full-page picture of each component page that the screens use, and design approved lists it', { skip: browser ? false : 'no Chromium on this machine' }, async () => {
  const { root, done } = project();
  try {
    withButton(root);
    // A page taller than the viewport: the picture holds all of it.
    const page = join(root, '.ai', 'design', 'components', 'button.html');
    writeFileSync(page, readFileSync(page, 'utf8').replace('</body>', '<div style="height:3000px"></div>\n</body>'));
    writeContract(root);
    answer(root, 'w1', 'Approve', '2026-10-25T10:05:00Z');
    const r = await approveDesign(root, 'w1', { now: new Date('2026-10-25T10:06:00Z') });
    assert.equal(r.ok, true, r.reason);
    assert.deepEqual([r.pictures, r.componentPictures], [1, 1]);
    assert.deepEqual(r.componentsSkipped, [{ key: 'badge', why: 'the component has no page' }]);
    const png = readFileSync(approvalPicture(root, r.commit, 'component--button'));
    assert.equal(png.readUInt32BE(0), 0x89504e47);
    const width = png.readUInt32BE(16);
    assert.equal(width, Number(readManifest(root).viewports[Object.keys(readManifest(root).viewports)[0]].split('x')[0]), 'the width of the first viewport');
    assert.ok(png.readUInt32BE(20) >= 3000, `the full height of the page, not the viewport: ${png.readUInt32BE(20)}`);
    const a = await approved(root);
    assert.deepEqual(a.out.components.map((c) => c.key), ['button']);
    assert.match(a.text, /^component button: .*button\.html picture .*component--button\.png$/m);
  } finally { done(); }
});

// Runs last: a browser that a check did not end holds the test process open, and the run never ends.
test('every browser that the checks started has ended', { skip: browser ? false : 'no Chromium on this machine' }, async () => {
  const pids = browserPids();
  assert.ok(pids.length > 0, 'the browser tests started a browser');
  const until = Date.now() + 5000;
  while (pids.some(pidAlive) && Date.now() < until) await new Promise((ok) => setTimeout(ok, 100));
  assert.deepEqual(pids.filter(pidAlive), [], 'a browser is still running');
});
