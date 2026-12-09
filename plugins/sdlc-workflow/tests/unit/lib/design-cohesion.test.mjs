// The design board as one: near-duplicate screens of one area in two workflows, a look that two
// screens set differently, and a design decision that no page holds yet reach the approval
// question; a resolved review thread stamps its fix; after the approval, a fix inside the element
// of its thread is checked for scope before the approval takes it; a migration of the design
// system reads which of its steps are done.

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { appendAnswerEvent } from '../../../lib/answers.mjs';
import { addDecision } from '../../../lib/decisions.mjs';
import { approvalQuestion, approveDesign, diffWithinElement, resnapThreadFix } from '../../../lib/design-approve.mjs';
import { boardCohesion, cohesionLines, staticScreenChecks } from '../../../lib/design-check.mjs';
import { migrationSteps, runDesign } from '../../../lib/design-cli.mjs';
import { addComment, readReviewStamp, writeChecks } from '../../../lib/design-records.mjs';
import { screenFile, surfaceDir } from '../../../lib/design-surface.mjs';
import { workflowDir } from '../../../lib/records-root.mjs';
import { frontmatterOfDoc } from '../../../lib/records.mjs';
import { actAsPerson } from '../../helpers/person.mjs';

const TEST_SESSION = 'test-session';
process.env.WF_SESSION_ID = TEST_SESSION;
actAsPerson();

const DESIGN = '# Design\n\n## Colors\n\n| Role | Token | Value | Used for |\n|---|---|---|---|\n| ground | | #ffffff | page |\n| text | | #111111 | body |\n'
  + '\n## Typography\n\n| Role | Value | Used for |\n|---|---|---|\n| font-body | system-ui, sans-serif | body |\n| text-body | 16px | body |\n'
  + '\n## Layout\n\n| Role | Value | Used for |\n|---|---|---|\n| space-1 | 4px | tight |\n| space-2 | 8px | default |\n| size-target | 44px | targets |\n'
  + '\n## Shapes\n\n| Role | Value | Used for |\n|---|---|---|\n| radius-1 | 4px | controls |\n';
const INDEX = (slug) => `---\nschema: sdlc/v1\ntype: index\nslug: ${slug}\nstatus: in-progress\nux-impact: visual\n---\n`;

/** A page with the three sheets and one state, its own style and its body. */
const page = (body, style = '') => `<!doctype html><html><head><link rel="stylesheet" href="../tokens.css"><link rel="stylesheet" href="../layout.css"><link rel="stylesheet" href="../components.css"><style>${style}</style></head><body><main><section data-state="default">${body}</section></main></body></html>`;

async function design(pos, opt = { json: true }) {
  const lines = [];
  const code = await runDesign(pos, opt, (v) => lines.push(v));
  return { code, out: opt.json ? lines.at(-1) : lines.join('\n') };
}

/** A project in git with the workflows w1 and w2, the design record, tokens and one component. */
async function project() {
  const top = mkdtempSync(join(tmpdir(), 'design-cohesion-'));
  const root = join(top, 'Shop');
  for (const w of ['w1', 'w2']) {
    mkdirSync(join(root, '.ai', 'workflows', w), { recursive: true });
    writeFileSync(join(root, '.ai', 'workflows', w, '00-index.md'), INDEX(w));
    writeFileSync(join(root, '.ai', 'workflows', w, '02-shape.md'), `---\nschema: sdlc/v1\ntype: shape\nslug: ${w}\nstatus: complete\n---\n# Shape\n`);
  }
  execFileSync('git', ['init', '-q', root]);
  execFileSync('git', ['-C', root, 'config', 'user.email', 't@t']);
  execFileSync('git', ['-C', root, 'config', 'user.name', 't']);
  writeFileSync(join(root, '.gitignore'), '.ai/\n');
  const saved = process.env.SDLC_HOME;
  process.env.SDLC_HOME = join(top, 'home');
  const done = () => { if (saved === undefined) delete process.env.SDLC_HOME; else process.env.SDLC_HOME = saved; rmSync(top, { recursive: true, force: true, maxRetries: 40, retryDelay: 150 }); };
  writeFileSync(join(root, 'DESIGN.md'), DESIGN);
  writeFileSync(join(root, 'PRODUCT.md'), '# Product\n\nA shop.\n');
  for (const call of [['init', root], ['tokens', root], ['component', 'add', root, 'button']]) {
    const r = await design(call);
    assert.equal(r.code, 0, `${call.join(' ')}: ${JSON.stringify(r.out)}`);
  }
  writeFileSync(join(surfaceDir(root), 'current.md'), '# Current\n');
  writeFileSync(join(surfaceDir(root), 'direction.md'), '# Direction\n');
  return { root, dir: join(root, '.ai', 'workflows', 'w1'), done };
}

/** A passing check, newer than every page and sheet. */
const passed = (root, screens, more = {}) => writeChecks(root, { at: new Date(Date.now() + 5000).toISOString(), ran: true, screens, passed: true, failures: [], truncated: {}, notices: [], ...more });

test('boardCohesion names near-duplicate screens of one area in workflows that share none, and one look set two ways', () => {
  const body = '<h1>Your basket</h1><ul class="items"><li>Tea</li><li>Cups</li></ul><p class="total">Total 12</p><button data-component="button">Pay</button>';
  const screens = [
    { key: 'basket', html: page(body, '.total { font-weight: 600; }'), exists: true, area: 'shop', flow: null, workflows: ['w1'] },
    { key: 'cart', html: page(body.replace('Your basket', 'Your cart'), '.total { font-weight: 700; }'), exists: true, area: 'shop', flow: null, workflows: ['w2'] },
    { key: 'cart-twin', html: page(body), exists: true, area: 'shop', flow: null, workflows: ['w1', 'w3'] },
    { key: 'help', html: page('<h1>Help</h1><p>Ask us anything about your order and delivery times.</p>'), exists: true, area: 'shop', flow: null, workflows: ['w2'] },
    { key: 'away', html: page(body), exists: true, area: 'account', flow: null, workflows: ['w4'] },
  ];
  const c = boardCohesion(screens);
  const pairs = c.duplicates.map((d) => d.screens.join('+')).sort();
  assert.deepEqual(pairs, ['basket+cart', 'cart+cart-twin'], 'a pair that shares a workflow, another area or another content is no duplicate');
  assert.ok(c.duplicates.every((d) => d.area === 'shop' && d.share >= 0.85));
  assert.deepEqual(c.disagreements, [{ selector: '.total', prop: 'font-weight', values: [{ value: '600', screens: ['basket'] }, { value: '700', screens: ['cart'] }] }]);
  const lines = cohesionLines(c, ['basket']);
  assert.equal(lines.length, 2, 'only the items that touch the screens asked for');
  assert.match(lines[0], /^near-duplicate: basket and cart \(area shop; \d+% the same\) in w1 and w2/);
  assert.match(lines[1], /^disagree: \.total \{ font-weight \} is 600 on basket; 700 on cart/);
});

test('staticScreenChecks carries the cohesion beside its failures, and a page that holds the template is left out', () => {
  const tpl = (key) => `<!doctype html><html><head><title>${key}</title><link href="../tokens.css"><link href="../layout.css"><link href="../components.css"></head><body><main><section data-state="default"><h1>${key}</h1></section></main></body></html>`;
  const out = staticScreenChecks([
    { key: 'a', html: tpl('A'), exists: true, title: 'A', area: 'x', workflows: ['w1'] },
    { key: 'b', html: tpl('A'), exists: true, title: 'A', area: 'x', workflows: ['w2'] },
  ]);
  assert.deepEqual([...out], [], 'no failure');
  assert.deepEqual(Object.keys(out), ['0', '1'].slice(0, out.length), 'the cohesion is no item of the list');
  assert.ok(out.cohesion && Array.isArray(out.cohesion.duplicates));
});

test('design next shows the board and a decision that no page holds yet with the approval question', async () => {
  const p = await project();
  try {
    assert.equal((await design(['screen', 'add', p.root, 'basket'], { json: true, workflow: 'w1' })).code, 0);
    writeFileSync(screenFile(p.root, 'basket'), page('<h1>Basket</h1><p class="total">Total 12</p>'));
    passed(p.root, ['basket'], { cohesion: { duplicates: [{ screens: ['basket', 'cart'], area: 'shop', flow: null, workflows: [['w1'], ['w2']], share: 0.9 }], disagreements: [] } });
    await design(['review-pack', p.root, 'w1']);
    assert.equal((await design(['review-done', p.root, 'w1'])).code, 0);
    assert.equal((await design(['round', p.root, 'w1'])).code, 0);
    let n = (await design(['next', p.root, 'w1'])).out;
    assert.equal(n.step, 'ask', JSON.stringify(n));
    assert.equal(n.ask, approvalQuestion('w1'), 'the question keeps its exact text');
    assert.equal(n.board.length, 1);
    assert.match(n.board[0], /^near-duplicate: basket and cart/);
    assert.match(n.do, /board line/);
    addDecision(p.dir, { key: 'design:total', question: 'How heavy is the total?', answer: 'Bold', stage: 'design' }, { now: new Date(Date.now() + 60_000).toISOString() });
    n = (await design(['next', p.root, 'w1'])).out;
    assert.equal(n.step, 'ask');
    assert.match(n.board[1], /^decision not applied: w1: How heavy is the total\? → Bold/);
    const text = (await design(['next', p.root, 'w1'], {})).out;
    assert.match(text, /\nboard: near-duplicate: basket and cart/);
  } finally { p.done(); }
});

test('design next: "Approve, but ..." is a change request, with or without the contract written; "Approve" approves', async () => {
  const p = await project();
  try {
    assert.equal((await design(['screen', 'add', p.root, 'basket'], { json: true, workflow: 'w1' })).code, 0);
    writeFileSync(screenFile(p.root, 'basket'), page('<h1>Basket</h1>'));
    passed(p.root, ['basket']);
    await design(['review-pack', p.root, 'w1']);
    assert.equal((await design(['review-done', p.root, 'w1'])).code, 0);
    assert.equal((await design(['round', p.root, 'w1'])).code, 0);
    const answer = (text, ms) => appendAnswerEvent(p.root, { tool: 'AskUserQuestion', questions: [{ question: approvalQuestion('w1'), header: 'Design', answer: text }] }, { session: TEST_SESSION, now: new Date(Date.now() + ms) });
    answer('Approve, but make the header smaller', 10_000);
    let n = (await design(['next', p.root, 'w1'])).out;
    assert.equal(n.step, 'adjust', JSON.stringify(n));
    assert.match(n.why, /make the header smaller/);
    writeFileSync(join(p.dir, '02c-craft.md'), '---\nschema: sdlc/v1\ntype: design-contract\nslug: w1\n---\n# Contract\n');
    n = (await design(['next', p.root, 'w1'])).out;
    assert.equal(n.step, 'adjust', 'a written contract does not turn a change request into an approval');
    answer('Approve', 20_000);
    n = (await design(['next', p.root, 'w1'])).out;
    assert.equal(n.step, 'approve', JSON.stringify(n));
  } finally { p.done(); }
});

test('resolving a review thread stamps the fixed screen in the review, and a thread of a person stamps nothing', async () => {
  const p = await project();
  try {
    assert.equal((await design(['screen', 'add', p.root, 'basket'], { json: true, workflow: 'w1' })).code, 0);
    writeFileSync(screenFile(p.root, 'basket'), page('<h1>Basket</h1><p class="total">Total 12</p>'));
    await design(['review-pack', p.root, 'w1']);
    assert.equal((await design(['review-done', p.root, 'w1'])).code, 0);
    const first = readReviewStamp(p.root, 'w1').screens.basket;
    const review = addComment(p.root, 'basket', { text: 'Token role: the total uses the wrong weight.', author: 'review:model', anchor: { selector: '.total' } }).thread.id;
    const person = addComment(p.root, 'basket', { text: 'Bigger, please.', author: 'po', anchor: { selector: 'h1' } }).thread.id;
    writeFileSync(screenFile(p.root, 'basket'), page('<h1>Basket</h1><p class="total"><strong>Total 12</strong></p>'));
    const r = await design(['comments', 'reply', p.root, 'basket', review], { json: true, text: 'Made it strong', resolve: true });
    assert.equal(r.code, 0, JSON.stringify(r.out));
    assert.deepEqual(r.out.review.stamped, ['w1']);
    assert.equal(r.out.resnap.resnapped, false, 'nothing is approved yet');
    const after = readReviewStamp(p.root, 'w1');
    assert.notEqual(after.screens.basket, first);
    assert.equal(after.history.at(-1).fixed, review);
    assert.deepEqual((await design(['next', p.root, 'w1'])).out.screens ?? [], [], 'the fix starts no new review');
    writeFileSync(screenFile(p.root, 'basket'), page('<h1>Basket!</h1><p class="total"><strong>Total 12</strong></p>'));
    const q = await design(['comments', 'reply', p.root, 'basket', person], { json: true, text: 'Done', resolve: true });
    assert.deepEqual(q.out.review.stamped, [], 'a thread of a person stamps no review');
  } finally { p.done(); }
});

test('diffWithinElement holds a change to the element of the thread, and refuses a wider one', () => {
  const a = page('<div class="card"><p class="total">Total 12</p></div><footer><a href="#">Help</a></footer>');
  assert.deepEqual(diffWithinElement(a, a.replace('Total 12', '<b>Total</b> 12'), '.card .total'), { within: true });
  assert.deepEqual(diffWithinElement(a, a.replace('class="total"', 'class="total big"'), 'div > p.total'), { within: true }, 'the attributes of the element are inside it');
  assert.match(diffWithinElement(a, a.replace('Help', 'Support'), '.total').why, /outside the element \.total/);
  assert.match(diffWithinElement(a, a.replace('<style></style>', '<style>.total{color:red}</style>'), '.total').why, /outside/, 'a style of the page reaches every element');
  assert.match(diffWithinElement(a, a.replace('</footer>', '<p>More</p></footer>'), 'p').why, /names 1 element\(s\) in the approved page and 2 in the page now/);
  assert.match(diffWithinElement(a, a, '.total:hover').why, /not one that the scoped check reads/);
  assert.deepEqual(diffWithinElement(a, a.replace('Total 12', 'Total 13'), '[class="total"]'), { within: true });
});

test('after the approval, a thread fix is checked for scope before the approval takes it', async () => {
  const p = await project();
  try {
    assert.equal((await design(['screen', 'add', p.root, 'basket'], { json: true, workflow: 'w1' })).code, 0);
    const approved = page('<h1>Basket</h1><div class="card"><p class="total">Total 12</p></div>');
    writeFileSync(screenFile(p.root, 'basket'), approved);
    passed(p.root, ['basket']);
    assert.equal((await design(['round', p.root, 'w1'])).code, 0);
    appendAnswerEvent(p.root, { tool: 'AskUserQuestion', questions: [{ question: approvalQuestion('w1'), header: 'Design', answer: 'Approve' }] }, { session: TEST_SESSION, now: new Date(Date.now() + 10000) });
    writeFileSync(join(p.dir, '02c-craft.md'), '---\nschema: sdlc/v1\ntype: design-contract\nslug: w1\n---\n# Contract\n');
    const a = await approveDesign(p.root, 'w1', { browser: null });
    assert.equal(a.ok, true, a.reason);
    const thread = addComment(p.root, 'basket', { text: 'The total is too light.', author: 'po', anchor: { selector: '.card .total' } }).thread.id;
    assert.deepEqual(await resnapThreadFix(p.root, 'basket', thread, { browser: null }), { resnapped: false, needsApproval: false, why: 'the page is as its approved version, or no approval holds it' });
    // A change outside the element of the thread needs a new approval.
    writeFileSync(screenFile(p.root, 'basket'), approved.replace('<h1>Basket</h1>', '<h1>Your basket</h1>'));
    let r = await resnapThreadFix(p.root, 'basket', thread, { browser: null });
    assert.deepEqual([r.resnapped, r.needsApproval, r.workflow], [false, true, 'w1']);
    assert.match(r.why, /outside the element \.card \.total/);
    // A change inside it passes the scope; with no browser for the new picture, the approval cannot take it.
    writeFileSync(screenFile(p.root, 'basket'), approved.replace('Total 12', '<strong>Total 12</strong>'));
    r = await resnapThreadFix(p.root, 'basket', thread, { browser: null });
    assert.deepEqual([r.resnapped, r.needsApproval], [false, true]);
    assert.match(r.why, /no browser for the picture of basket/);
    assert.equal(frontmatterOfDoc(workflowDir(p.root, 'w1'), '02c-craft.md')['approval-commit'], a.commit, 'a refused re-snap changes no approval');
  } finally { p.done(); }
});

test('migrationSteps reads which steps of a migration of the design system are done', async () => {
  const p = await project();
  try {
    let steps = migrationSteps(p.root);
    assert.deepEqual(steps.map((s) => s.step), [1, 2, 3, 4, 5, 6]);
    assert.equal(steps[0].state, 'done', 'the tokens have every kind');
    assert.equal(steps[3].state, 'run design check', 'no check is stored');
    assert.equal((await design(['screen', 'add', p.root, 'basket'], { json: true, workflow: 'w1' })).code, 0);
    writeFileSync(screenFile(p.root, 'basket'), page('<h1>Basket</h1>'));
    passed(p.root, ['basket'], { failures: [{ screen: 'basket', check: 'token', cause: '#fff', message: 'raw', viewport: 'phone', state: 'default' }] });
    steps = migrationSteps(p.root);
    assert.deepEqual(steps.map((s) => s.state), ['done', 'done', 'done', 'to do', 'done', 'to do']);
    const text = (await design(['foundation', p.root], {})).out;
    assert.match(text, /\nmigration: 1 token tables: done; 2 layout primitives: done; 3 component specs: done; 4 screens on the library: to do;/);
    assert.equal((await design(['foundation', p.root])).out.migration.length, 6);
  } finally { p.done(); }
});
