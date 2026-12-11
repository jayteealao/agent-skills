// The operations of wf.mjs and the tools of the MCP server: every form has a tool, each example
// turns into a call and back into the same command line, the tools stay inside their budget,
// and the guards hold (a read tool does not write, a sub-agent does not call wf_person, an agent
// does not write in the name of the person).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { BOOLEAN_FLAGS } from '../../lib/cli-flags.mjs';
import { SIBLINGS, allOps, argvOf, callOf, headerBlocks } from '../../lib/ops/forms.mjs';
import { CALL_TIMEOUT_MS, fixOf, invoke, timeLimitMessage, workerEnv } from '../../lib/ops/invoke.mjs';
import { statusHint } from '../../lib/progress.mjs';
import { STORE_READS, readHint } from '../../lib/requires-resolve.mjs';
import { coverage, refusal, registry } from '../../lib/ops/registry.mjs';
import { LISTED_BY_FAMILY, callOfCommand, callTool, fullOp, inlineFields, opsByFamily, opsOf, toolList } from '../../mcp/tools.mjs';
import { INSTRUCTIONS, PAGE_ARG, PAGE_LIMIT, compactResult, handle, pageOf, toolResult } from '../../mcp/server.mjs';

// Claude Code cuts the instructions of a server and each description of a tool that loads at the
// start at 4,096 characters, with no warning: the text past the cut is lost.
test('the instructions and every tool description fit in 4,096 characters', async () => {
  assert.ok(INSTRUCTIONS.length <= 4096, `the instructions have ${INSTRUCTIONS.length} characters`);
  for (const t of await toolList()) assert.ok(t.description.length <= 4096, `${t.name} has ${t.description.length} characters`);
  for (const t of ['wf_context', 'wf_read', 'wf_query', 'wf_run', 'wf_step', 'wf_decide', 'wf_wait', 'wf_job', 'wf_act', 'wf_person']) assert.ok(INSTRUCTIONS.includes(t), `the instructions name ${t}`);
});

const words = (line) => [...line.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
const examples = () => headerBlocks().flatMap((b) => [...b.about.matchAll(/Example:\s*(.*?)(?=\s+Example:|$)/g)].map((m) => m[1]));

/** A command line as a set of flags and a list of positionals, so the order of the flags does not count. */
function canon(argv) {
  const pos = [];
  const opt = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--') { pos.push('--', ...argv.slice(i + 1)); break; }
    if (a.startsWith('--')) {
      const n = a.slice(2);
      opt[n] = BOOLEAN_FLAGS.has(n) ? true : [opt[n], argv[(i += 1)]].flat().filter((x) => x !== undefined);
    } else pos.push(a);
  }
  return { pos, opt: Object.fromEntries(Object.entries(opt).sort()) };
}

test('every operation of wf.mjs has one tool, and every row names an operation', () => {
  assert.deepEqual(coverage(), { missing: [], unknown: [] });
  assert.ok(allOps().size >= 170);
});

test('the sibling scripts have their operations too, each with one tool', () => {
  const ops = allOps();
  for (const s of SIBLINGS) {
    const mine = [...ops.values()].filter((o) => o.words[0] === s);
    assert.ok(mine.length >= 1, `${s} has no operation`);
    for (const o of mine) assert.ok(registry().has(o.name), `${o.name} has no tool`);
  }
  assert.equal(registry().get('campaign next').tool, 'wf_run');
  assert.equal(registry().get('campaign skip').tool, 'wf_person');
  assert.equal(registry().get('optimize trial').tool, 'wf_job');
  // design tokens writes the token files of the product; design tokens import only prints.
  assert.equal(registry().get('design tokens').tool, 'wf_run');
  assert.equal(registry().get('design tokens import').tool, 'wf_query');
  assert.match(refusal('wf_query', 'design tokens', {}), /belongs to wf_run/);
  assert.equal(refusal('wf_query', 'campaign write', { 'dry-run': true }), null, 'a dry run is a read');
  // A plain word of a form is filled by the call; a list of words is its type.
  assert.deepEqual(argvOf('orchestrate path', { root: '.', slug: 's', reason: 'r' }), ['orchestrate', 'path', '.', 's', 'up', '--reason', 'r']);
  assert.deepEqual(argvOf('prototype exit', { root: '.', slug: 's', type: 'park' }), ['prototype', 'exit', '.', 's', 'park']);
  assert.throws(() => argvOf('prototype exit', { root: '.', slug: 's', type: 'later' }), /one of park, graduate, close/);
  // The person's words for the build travel with graduate.
  assert.deepEqual(argvOf('prototype exit', { root: '.', slug: 's', type: 'graduate', note: 'keep it offline' }), ['prototype', 'exit', '.', 's', 'graduate', '--note', 'keep it offline']);
  // `<root> <slug> | <root> --all`: the second form makes the slug optional.
  assert.deepEqual(argvOf('optimize report', { root: '.', all: true }), ['optimize', 'report', '.', '--all']);
});

test('the example of every form turns into a call and back into the same command line', () => {
  const seen = examples();
  assert.ok(seen.length >= 154);
  for (const ex of seen) {
    const argv = words(ex.replace(/^.*?wf\.mjs"?\s+/, ''));
    const c = callOf(argv);
    assert.ok(c, `no operation for ${ex}`);
    assert.deepEqual(canon(argvOf(c.op, c.fields)), canon(argv), ex);
  }
});

test('a call with a field that its form lacks, or without a needed positional, is refused with the names', () => {
  assert.throws(() => argvOf('record set', { root: '.', slug: 'x', name: 'index', value: 'y' }), /has no field value; its fields are: root, slug, name, path/);
  assert.throws(() => argvOf('step done', { root: '.', slug: 'x', slice: 'a' }), /needs n/);
  assert.throws(() => argvOf('board add', { root: '.', slug: 'x', type: 'nope' }), /type is one of item, thread/);
});

test('a list that a client sent as its JSON text is the list; a value with brackets stays one value', () => {
  const sent = argvOf('record set', { root: 'R', slug: 'x', name: 'index', path: '["evidence-quality.live=4", "workflow-files+=a.md"]' });
  assert.deepEqual(sent.slice(-2), ['evidence-quality.live=4', 'workflow-files+=a.md']);
  assert.deepEqual(argvOf('record set', { root: 'R', slug: 'x', name: 'index', path: 'title=[draft] notes' }).at(-1), 'title=[draft] notes');
  assert.deepEqual(argvOf('campaign slice-order', { root: 'R', slug: 'x', slice: 'a', after: 'b', 'word-add': 'add' }).slice(0, 5), ['campaign', 'slice-order', 'R', 'x', 'add'], 'the root of slice-order is filled like every other root');
});

test('the read tools run a writing operation only with its read flag', () => {
  assert.equal(refusal('wf_query', 'index', { check: true }), null);
  assert.match(refusal('wf_query', 'index', {}), /only with check: true/);
  assert.match(refusal('wf_read', 'record set', {}), /belongs to wf_run/);
  for (const r of registry().values()) if (r.tool === 'wf_person') assert.notEqual(refusal('wf_run', r.op), null);
});

test('an operation with a read flag is listed once, in the tool that writes, whose description names the flag', () => {
  const tools = toolList();
  for (const r of registry().values()) {
    if (!r.readWith) continue;
    assert.ok(!opsOf('wf_query').includes(r.op), `wf_query lists ${r.op}`);
    const own = tools.find((t) => t.name === r.tool);
    assert.ok(opsOf(r.tool).includes(r.op), `${r.tool} lists ${r.op}`);
    assert.ok(own.description.includes(`"${r.readWith}": true`), `${r.tool} names the flag of ${r.op}`);
  }
});

test('every operation stays reachable: in the op enum of its tool, or by its family in the description and by help', async () => {
  const tools = toolList();
  for (const t of tools) {
    const list = t.inputSchema.properties.op?.enum ?? t.inputSchema.properties.items?.items?.properties?.op?.enum;
    if (list) { for (const op of opsOf(t.name)) assert.ok(list.includes(op), `${t.name} lists ${op}`); continue; }
    assert.ok(LISTED_BY_FAMILY.has(t.name), `${t.name} has no op enum`);
    const { listed, rare } = opsByFamily(t.name);
    for (const op of opsOf(t.name)) {
      const head = op.split(' ')[0];
      assert.ok(rare.includes(head) ? t.description.includes(head) : listed.some((l) => l === head || l.startsWith(`${head} `)), `${t.name} names the family of ${op}`);
    }
    const h = await callTool('wf_query', { op: 'help', command: t.name }, { root: process.cwd() });
    assert.equal(h.ok, true);
    assert.deepEqual(Object.values(h.data.ops).flat().sort(), [...opsOf(t.name)].sort(), `help lists every op of ${t.name}`);
  }
  // An op that the description names only by its family is still taken.
  assert.equal(fullOp('wf_run', 'orchestrate unit amend'), 'orchestrate unit amend');
  assert.equal(refusal('wf_run', 'orchestrate unit amend', {}), null);
});

test('the ten tools fit the budget, and wf_person asks the person', () => {
  const tools = toolList();
  assert.equal(tools.length, 10);
  // The tools that load at the start of every session: under 4,000 tokens at four characters each.
  const loaded = JSON.stringify(tools.filter((t) => t._meta['anthropic/alwaysLoad'])).length;
  assert.ok(loaded < 15_500, `${loaded} characters`);
  assert.ok(JSON.stringify(tools).length < 19_000, `${JSON.stringify(tools).length} characters`);
  const person = tools.find((t) => t.name === 'wf_person');
  assert.equal(person._meta['anthropic/requiresUserInteraction'], true);
  for (const t of tools) assert.equal(t.annotations.readOnlyHint, ['wf_context', 'wf_read', 'wf_query'].includes(t.name), t.name);
});

test('an operation may leave out its first word within its tool', () => {
  assert.equal(fullOp('wf_step', 'done'), 'step done');
  assert.equal(fullOp('wf_decide', 'hold'), 'decide hold');
  assert.equal(fullOp('wf_read', 'record get'), 'record get');
});

test('a fix command of wf.mjs becomes the tool call that does the same', () => {
  assert.deepEqual(callOfCommand('wf.mjs status C:/p'), { tool: 'wf_context', arguments: { op: 'status' } });
  assert.deepEqual(callOfCommand('wf.mjs decide hold . demo --key db --question "Which db?" --stage plan'), { tool: 'wf_decide', arguments: { op: 'decide hold', slug: 'demo', key: 'db', question: 'Which db?', stage: 'plan' } });
  assert.deepEqual(fixOf('fix.who: agent\nfix.do: List the workflows.\nfix: wf.mjs status .'), { who: 'agent', do: 'List the workflows.', command: 'wf.mjs status .' });
  assert.equal(callOfCommand('wf.mjs design approve C:/p demo'), null, 'the picked Approve proves design approve: its retry is no wf_person call');
});

test('every caller but the person runs with WF_ACTOR, so the person-only guards refuse it', () => {
  assert.equal(workerEnv('agent', {}, {}).WF_ACTOR, 'agent');
  assert.equal(workerEnv(undefined, {}, {}).WF_ACTOR, 'unknown');
  assert.equal(workerEnv('person', {}, { WF_ACTOR: 'x' }).WF_ACTOR, undefined);
});

test('the server speaks both handshakes and returns its JSON once, as text', async () => {
  const old = await handle({ id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25' } });
  assert.equal(old.result.protocolVersion, '2025-11-25');
  const modern = await handle({ id: 2, method: 'server/discover', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' } } });
  assert.equal(modern.result.resultType, 'complete');
  assert.ok(modern.result.supportedVersions.includes('2026-07-28'));
  const r = toolResult({ ok: true, data: { a: 1 } });
  assert.deepEqual(JSON.parse(r.content[0].text), { ok: true, data: { a: 1 } });
  assert.equal(r.structuredContent, undefined, 'the JSON goes out once');
  assert.equal((await handle({ id: 3, method: 'nosuch' })).error.code, -32601);
});

test('a wait and a query come in their compact form: no empty warnings or next, and a wait that saw nothing gives its state and cursor', () => {
  const waiting = { ok: true, data: { state: 'waiting', events: [], cursor: 'c1' }, warnings: [], next: [{ tool: 'wf_wait', arguments: { for: 'run', slug: 'demo', cursor: 'c1' } }] };
  assert.deepEqual(compactResult(waiting, { name: 'wf_wait', args: {} }), { ok: true, data: { state: 'waiting', cursor: 'c1' }, next: waiting.next });
  const read = { ok: true, data: { rows: [] }, warnings: [], next: [] };
  assert.deepEqual(compactResult(read, { name: 'wf_query', args: { op: 'findings list' } }), { ok: true, data: { rows: [] } }, 'the data keeps its shape');
  assert.deepEqual(compactResult(read, { name: 'wf_query', args: { full: true } }), read, 'full keeps the whole');
  assert.deepEqual(compactResult(read, { name: 'wf_run', args: {} }), read, 'a write keeps its form');
  assert.deepEqual(JSON.parse(toolResult(waiting, { name: 'wf_wait', args: {} }).content[0].text).data, { state: 'waiting', cursor: 'c1' });
});

test('a result over the page limit comes in pages: a list by items, a text by lines, each with the call of the next page', () => {
  const call = { name: 'wf_read', args: { slug: 'demo' } };
  const rows = Array.from({ length: 400 }, (_, i) => ({ id: `F-${i}`, issue: 'y'.repeat(80) }));
  const first = JSON.parse(toolResult({ ok: true, data: { rows, count: 400 } }, call).content[0].text);
  assert.ok(JSON.stringify(first).length <= PAGE_LIMIT);
  assert.deepEqual([first.page.of, first.page.count, first.page.from, first.data.count], ['data.rows', 400, 0, 400]);
  const to = first.page.to;
  assert.equal(first.data.rows.length, to);
  assert.deepEqual(first.next[0].arguments, { slug: 'demo', [PAGE_ARG]: to });
  const second = JSON.parse(toolResult({ ok: true, data: { rows, count: 400 } }, { ...call, args: first.next[0].arguments }).content[0].text);
  assert.equal(second.data.rows[0].id, `F-${to}`);
  const text = Array.from({ length: 2000 }, (_, i) => `line ${i}`).join('\n');
  const t = JSON.parse(toolResult({ ok: true, data: text }, call).content[0].text);
  assert.ok(JSON.stringify(t).length <= PAGE_LIMIT);
  assert.equal(t.page.of, 'characters');
  assert.ok(t.data.endsWith('\n'), 'a text page ends at a line end');
});

test('a long line of the JSON text is cut in its middle, so the first page is never nearly empty', () => {
  const r = { ok: true, data: { brief: 'x'.repeat(44000) } };
  const first = pageOf(r, { name: 'wf_context', args: { slug: 'demo' } });
  assert.equal(first.page.of, 'characters');
  assert.ok(first.page.to > PAGE_LIMIT / 2, `the first page ends at ${first.page.to}`);
  assert.ok(JSON.stringify(first).length <= PAGE_LIMIT);
  const second = pageOf(r, { name: 'wf_context', args: { slug: 'demo', [PAGE_ARG]: first.page.to } });
  assert.equal(second.page.from, first.page.to);
  assert.ok(second.page.to > second.page.from + PAGE_LIMIT / 2);
});

test('the shell note names the exact call of a wf line with a bare path and a multi-word op', async () => {
  const { toolCallOf } = await import('../../hooks/shell-wf-note.mjs');
  const link = await toolCallOf('node /c/x/wf.mjs design component link . order-row --code src/Row.tsx --name Row');
  assert.equal(link.op, 'design component link');
  assert.match(link.call, /^wf_run \{ "op": "design component link", .*"code": "src\/Row\.tsx"/);
  const list = await toolCallOf('node ~/.claude/plugins/x/wf.mjs decide list . demo');
  assert.equal(list.call, 'wf_read { "slug": "demo", "items": [{ "op": "decide list" }] }');
  assert.equal((await toolCallOf('node "C:/a b/wf.mjs" step done . demo api 3 --sha HEAD')).op, 'step done');
  assert.equal((await toolCallOf("node '/a b/campaign.mjs' status . x && echo hi")).op, 'campaign status');
  // The words of the op still name it when its arguments do not parse.
  assert.equal((await toolCallOf('node /x/wf.mjs decide list')).op, 'decide list');
  assert.equal((await toolCallOf('node /x/wf.mjs frob')).call, null);
  assert.equal(await toolCallOf('echo wf.mjs'), null);
});

test('the shell note does not send design approve to wf_person: the picked Approve proves it', async () => {
  const { toolCallOf, noteOf } = await import('../../hooks/shell-wf-note.mjs');
  const approve = await toolCallOf('node /x/wf.mjs design approve . demo');
  assert.equal(approve.op, 'design approve');
  assert.equal(noteOf(approve), null);
  assert.match(noteOf(await toolCallOf('node /x/wf.mjs decide list . demo')), /wf_read/);
});

test('the hook refuses wf_person for a sub-agent, and lets the session call it', () => {
  const hook = join(import.meta.dirname, '..', '..', 'hooks', 'pre-tool-use-all.mjs');
  const call = (input) => spawnSync(process.execPath, [hook], { input: JSON.stringify(input), encoding: 'utf8' });
  const person = 'mcp__plugin_sdlc-workflow_wf__wf_person';
  assert.equal(call({ agent_id: 'a1', tool_name: person, tool_input: {} }).status, 2);
  assert.equal(call({ tool_name: person, tool_input: {} }).status, 0);
  assert.equal(call({ agent_id: 'a1', tool_name: 'mcp__plugin_sdlc-workflow_wf__wf_step', tool_input: {} }).status, 0);
});

test('record put takes its records map as JSON text too, and still refuses text that is no map', () => {
  const root = mkdtempSync(join(tmpdir(), 'mcp-inline-'));
  try {
    const r = inlineFields(root, 'record put', { slug: 'demo', records: JSON.stringify({ '04-plan-api.md': ['---', 'type: plan', '---', '# Plan', ''].join('\n') }) });
    assert.equal(r.error, undefined, r.error);
    assert.deepEqual(r.fields.draft, ['04-plan-api.md']);
    assert.match(readFileSync(join(root, '.ai', 'workflows', 'demo', '.draft', '04-plan-api.md'), 'utf8'), /# Plan/);
    assert.match(inlineFields(root, 'record put', { slug: 'demo', records: 'not a map' }).error, /records is a map/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a call stopped at the time limit of one call says so, and says to run it as a job', async () => {
  const root = mkdtempSync(join(tmpdir(), 'wf-mcp-limit-'));
  try {
    const r = await invoke({ op: 'help', fields: {}, root, timeoutMs: 1 });
    assert.equal(r.ok, false);
    assert.match(r.error.message, /stopped at the 1-second limit of one call; do not run it again as it is: run it as a job \(wf_job\)/);
    assert.match(timeLimitMessage(CALL_TIMEOUT_MS), /^stopped at the 10-minute limit of one call/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the run notice and the read hints of requires give the tool call and the command line with its paths', () => {
  const hint = statusHint('C:\\repo');
  assert.match(hint, /`wf_context \{ "op": "status", "slug": "<slug>", "brief": true \}`/);
  assert.match(hint, /\(CLI: `node "[^"<]+\/skills\/wf\/scripts\/wf\.mjs" status "C:\/repo" "<slug>" --brief`\)/);
  assert.doesNotMatch(hint, /<skill-dir>|<root>/);
  for (const [name, read] of Object.entries(STORE_READS)) {
    const h = readHint('/repo', ...read('demo', 'api'));
    assert.match(h, /^`wf_(read|query) \{.*\}` \(CLI: `node "[^"<]+\/scripts\/wf\.mjs" .+ "\/repo" demo/, name);
  }
});

test('a brief comes whole: the stage reads it before it acts, so it is not paged', () => {
  const text = `${'- a line of the brief\n'.repeat(2500)}`;
  const r = { ok: true, data: text, warnings: [], next: [] };
  assert.ok(JSON.stringify(r).length > PAGE_LIMIT);
  assert.equal(pageOf(r, { name: 'wf_context', args: { op: 'brief', slug: 'demo', stage: 'implement' } }), r);
  assert.equal(pageOf(r, { name: 'wf_context', args: { slug: 'demo', stage: 'implement' } }), r);
  assert.ok(pageOf(r, { name: 'wf_context', args: { op: 'status', slug: 'demo' } }).page, 'another read is still paged');
});
