// The parts of an artifact page and the deck, in a real browser: the page runs without an origin
// and under the policy of an artifact page, and a small host around it plays the viewer.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { checkBrowser, openBrowser } from '../../lib/design-check.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const ROOM = fileURLToPath(new URL('../../skills/wf/artifact/', import.meta.url));
const skip = checkBrowser(ROOT) ? false : 'no browser on this computer';

const LOOK = ':root{--ground:#fff;--surface:#f2f4f2;--ink:#161c17;--quiet:#656f66;--line:#d3d7d4;--accent:#17653c;--on-accent:#fff;--series-1:#05653a;--series-2:#2566a9;--series-3:#cc7200;--good:#047e39;--warn:#906606;--bad:#bd413f;--font-head:sans-serif;--font-body:sans-serif;--font-mono:monospace;--head-weight:700;--head-scale:1;--head-case:none;--text-scale:1;--space-scale:1;--radius:4px}body{margin:20px;font-family:sans-serif}';
const PAGES = {
  check: '<wf-check key="Release" label="Release"><ul><li data-id="notes" data-done>Notes</li><li data-id="tag">Tag</li><li data-id="tell">Tell</li></ul></wf-check>',
  lanes: '<wf-lanes key="work"><section data-lane="todo"><h3>To do</h3><ul><li data-id="a">A</li><li data-id="b">B</li></ul></section><section data-lane="done"><h3>Done</h3><ul></ul></section></wf-lanes>',
  board: '<wf-board key="ideas" fill><ul><li data-id="one" data-x="0" data-y="0">One</li><li data-id="two" data-x="400" data-y="0">Two</li></ul></wf-board>',
  sheet: '<wf-sheet key="cost"><table><thead><tr><th>Item</th><th data-type="number" data-total="sum">Pieces</th><th data-type="number">Each</th><th data-type="number" data-total="sum">Cost</th><th data-type="check">Paid</th></tr></thead><tbody><tr data-id="van"><td>Van</td><td>2</td><td>180</td><td>=B1*C1</td><td></td></tr><tr data-id="box"><td>Boxes</td><td>10</td><td>3</td><td>=B2*C2</td><td>yes</td></tr></tbody></table></wf-sheet>',
  ask: '<wf-ask name="storage" type="choice" label="Storage" other><p>Where?</p><ul><li data-value="pg"><b>Postgres</b> <small>one thing</small></li><li>Kafka</li></ul></wf-ask><wf-ask name="parts" type="many" label="In"><p>What?</p><ul><li>Search</li><li>Export</li></ul></wf-ask><wf-ask name="order" type="rank" label="Order"><p>First?</p><ul><li>Speed</li><li>Docs</li><li>Price</li></ul></wf-ask><wf-ask name="sure" type="scale" label="Confidence" high="certain"><p>Sure?</p></wf-ask><wf-ask name="why" type="text" label="Reason"><p>Why?</p></wf-ask><wf-ask name="screens" type="review" label="Screens"><p>Which?</p><ul><li>Home</li><li>Map</li></ul></wf-ask><wf-tune name="corner" type="range" label="Corners" min="0" max="40" unit="px" value="8" var="--corner"></wf-tune><wf-tune name="dense" type="choice" label="Density" options="loose: Loose, tight: Tight" attr="data-dense"></wf-tune>',
  live: '<wf-live query="slices" by="slice"><b id="n" data-live="count:status=done"></b><table><tbody><template><tr title="{{status}}" onclick="{{slice}}"><td>{{slice}}</td><td><i data-if="status=done">ok</i></td></tr></template></tbody></table><p data-when="empty">None.</p></wf-live>',
  own: '<wf-live data="build"><b id="n" data-live="count:state=done"></b><table><tbody><template><tr><td>{{name}}</td><td>{{state}}</td></tr></template></tbody></table><p data-when="empty">Not begun.</p></wf-live>',
  page: '<h1 data-edit="title">Old title</h1><button data-open="why">Why</button><dialog id="why"><h2>Because</h2><p>Text</p></dialog><div style="height:1800px"></div><button id="low" data-open="why">Why, far down</button><div><div data-step="Push">First</div><div data-step="Test">Second</div></div>',
  deck: `<main><section data-slide data-layout="title"><h1>Start</h1><aside data-notes>Say hello</aside></section><section data-slide><h2 data-edit="claim">Steps</h2><ul><li data-step>one</li><li data-step>two</li></ul></section><section data-slide data-title="Full"><h2>Much</h2>${'<p>A line of some length for this slide.</p>'.repeat(14)}</section></main>`,
};
const host = (page, caps) => `<!doctype html><meta name="viewport" content="width=device-width"><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%;display:block}</style><iframe sandbox="allow-scripts" src="/page/${page}"></iframe><script>
const caps=${JSON.stringify(caps)}, data={}, state={}, answers=[], said=[], puts=[]; let views={slices:[{slice:'<img src=x>',status:'done'},{slice:'b',status:'open'}]};
const f=document.querySelector('iframe'); const post=(m)=>f.contentWindow.postMessage({wf:1,...m},'*'); const push=()=>post({type:'push',what:'changed',value:true});
const put=(k,id,v)=>{const l=data[k]??={};l[id]=l[id]?Object.fromEntries(Object.entries({...l[id],...v}).filter(([,x])=>x!==null)):v};
addEventListener('message',(e)=>{const m=e.data;if(m?.wf!==1)return;said.push(m);if(m.type==='answer')answers.push([m.key,JSON.parse(m.value),m.label]);if(m.type!=='call')return;const p=m.params;const need={state:'state',data:'data',query:'queries'}[m.method.split('.')[0]];let value=null,error;
if(!caps.includes(need))error={code:'not_granted',message:'no'};else if(m.method==='state.get')value=state[p.key]??null;else if(m.method==='state.set')state[p.key]=p.value;else if(m.method==='data.list')value=Object.entries(data[p.key]??{}).map(([id,v])=>({id,value:v}));else if(m.method==='data.put'){puts.push([p.id,p.value]);put(p.key,p.id,p.value)}else if(m.method==='data.remove')delete data[p.key]?.[p.id];else value=views[p.name];
setTimeout(()=>post({type:'result',id:m.id,value,error}),5)});</script>`;

let server; let b; let base;
before(async () => {
  if (skip) return;
  server = createServer((q, r) => {
    const origin = `http://${q.headers.host}`; const url = new URL(q.url, origin); const [, what, name] = url.pathname.split('/');
    const send = (type, body, more = {}) => { r.writeHead(200, { 'content-type': type, 'access-control-allow-origin': '*', ...more }); r.end(body); };
    if (what === 'artifact' && ['bridge.js', 'kit.js', 'kit.css', 'deck.js'].includes(name)) { send(name.endsWith('css') ? 'text/css' : 'text/javascript', readFileSync(`${ROOM}${name}`)); return; }
    if (what === 'host') { send('text/html', host(name, (url.searchParams.get('caps') ?? 'state,data,queries').split(','))); return; }
    // The order of the files is the one of the server: the bridge first, the deck in the head, the kit last.
    if (what === 'page' && PAGES[name]) { send('text/html', `<!doctype html><html lang="en" data-motion="off" data-rule="line"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><script src="/artifact/bridge.js"></script><style>@layer wf;</style><link rel="stylesheet" href="/artifact/kit.css"><style id="wf-look">${LOOK}</style>${name === 'deck' ? '<script src="/artifact/deck.js"></script>' : ''}</head><body>${PAGES[name]}<script src="/artifact/kit.js"></script></body></html>`, { 'content-security-policy': `sandbox allow-scripts; default-src 'none'; script-src ${origin} 'unsafe-inline'; style-src ${origin} 'unsafe-inline'; img-src data:; font-src ${origin}; connect-src 'none'` }); return; }
    r.writeHead(404); r.end();
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); base = `http://127.0.0.1:${server.address().port}`;
  b = await openBrowser(ROOT); assert.ok(b, 'the browser starts');
});
after(async () => { try { await b?.close(); } finally { server?.closeAllConnections?.(); server?.close(); } });

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
let world = null;
/** Run code in the page itself, in a world of its own: the policy of the page forbids eval in it. */
async function inPage(code) {
  if (!world) { const { frameTree } = await b.send('Page.getFrameTree'); const frame = frameTree.childFrames?.[0]?.frame.id ?? frameTree.frame.id; world = (await b.send('Page.createIsolatedWorld', { frameId: frame })).executionContextId; }
  const r = await b.send('Runtime.evaluate', { contextId: world, expression: code, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}
const inHost = (code) => b.evaluate(code);
async function until(run, want, what) { let v; for (let i = 0; i < 60; i += 1) { try { v = await run(); } catch (e) { v = String(e.message); } if (typeof want === 'function' ? want(v) : JSON.stringify(v) === JSON.stringify(want)) return v; await sleep(50); } assert.deepEqual(v, want, what); return v; }
async function show(page, { caps = 'state,data,queries', width = 1100, height = 800, alone = false } = {}) {
  world = null; const r = await b.open(`${base}/${alone ? 'page' : 'host'}/${page}?caps=${caps}`, { width, height }); assert.ok(r.ok); await until(() => inPage('document.readyState'), 'complete'); await sleep(120);
}
const mid = async (sel) => { const p = await inPage(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`); assert.ok(p, `${sel} is there`); return p; };
const mouse = (type, { x, y }, more = {}) => b.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...more });
const click = async (at) => { const p = typeof at === 'string' ? await mid(at) : at; await mouse('mousePressed', p); await mouse('mouseReleased', p); };
const drag = async (from, to) => { const a = typeof from === 'string' ? await mid(from) : from; await mouse('mousePressed', a); for (let i = 1; i <= 6; i += 1) await mouse('mouseMoved', { x: a.x + ((to.x - a.x) * i) / 6, y: a.y + ((to.y - a.y) * i) / 6 }); await mouse('mouseReleased', to); };
const KEYS = { Enter: 13, Escape: 27, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Delete: 46, Tab: 9 };
const key = async (k, modifiers = 0) => { const p = { key: k, code: KEYS[k] ? k : `Key${k.toUpperCase()}`, windowsVirtualKeyCode: KEYS[k] ?? k.toUpperCase().charCodeAt(0), modifiers }; await b.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...p }); if (k === 'Enter') await b.send('Input.dispatchKeyEvent', { type: 'char', text: '\r', ...p }); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', ...p }); };
const type = (text) => b.send('Input.insertText', { text });
const texts = (sel) => inPage(`[...document.querySelectorAll(${JSON.stringify(sel)})].map(e=>e.textContent.trim())`);
const faults = () => inHost('said.filter(m=>m.type==="error").map(m=>m.message)');

test('a checklist ticks, adds, moves and undoes, and an item of the agent joins it', { skip }, async () => {
  await show('check');
  assert.deepEqual(await texts('.wfk-count'), ['1 of 3']);
  await click('[data-id="tag"] input'); await until(() => inHost('data.release?.tag'), { done: true }, 'only the changed field goes out');
  await click('.wfk-add input'); await type('Call Ana'); await key('Enter');
  await until(() => inHost('Object.values(data.release).filter(x=>x.text).map(x=>[x.text,x.at])'), [['Call Ana', 4000]]);
  await inHost('put("release","agent-1",{text:"From the agent",done:true});put("release","notes",{done:false});push()');
  await until(() => texts('.wfk-row .wfk-text'), ['Notes', 'Tag', 'Tell', 'Call Ana', 'From the agent']); assert.deepEqual(await texts('.wfk-count'), ['2 of 5']);
  // By the grip: with the mouse, then with the keys.
  const top = await inPage('(()=>{const r=document.querySelector("[data-id=notes]").getBoundingClientRect();return{x:r.x+40,y:r.y+2}})()'); const grip = await mid('[data-id="tell"] .wfk-grip'); await drag(grip, { x: grip.x, y: top.y });
  await until(() => texts('.wfk-row .wfk-text'), ['Tell', 'Notes', 'Tag', 'Call Ana', 'From the agent']); await until(() => inHost('data.release.tell'), { at: 0 });
  await inPage('document.querySelector("[data-id=notes] .wfk-grip").focus()'); await key('ArrowDown'); await until(() => texts('.wfk-row .wfk-text'), ['Tell', 'Tag', 'Notes', 'Call Ana', 'From the agent']);
  assert.equal(await inPage('document.activeElement.closest("li").dataset.id'), 'notes', 'the grip keeps the focus');
  await click('[data-id="agent-1"] .wfk-off'); await until(() => inHost('"agent-1" in data.release'), false); await click('.wfk-say button'); await until(() => inHost('data.release["agent-1"]?.text'), 'From the agent');
  assert.deepEqual(await faults(), []);
});

test('a page that may not keep data still works and says so', { skip }, async () => {
  await show('check', { caps: 'questions' }); await until(() => texts('.wfk-say'), (t) => /may not keep data/.test(t[0])); await click('[data-id="tag"] input'); assert.deepEqual(await texts('.wfk-count'), ['2 of 3']);
  await show('check', { alone: true }); await until(() => texts('.wfk-say'), (t) => /open on its own/.test(t[0]));
});

test('a card goes to another lane by hand and by key', { skip }, async () => {
  await show('lanes'); const to = await mid('[data-lane="done"] .wfk-rows'); await drag('[data-id="a"] .wfk-grip', to); await until(() => inHost('data.work.a.lane'), 'done'); assert.deepEqual(await texts('.wfk-count'), ['1', '1']);
  await inPage('document.querySelector("[data-id=b] .wfk-grip").focus()'); await key('ArrowRight'); await until(() => texts('[data-lane="done"] .wfk-row'), ['A', 'B']);
});

test('a board: write a note, move, draw an arrow and a line, and undo keeps the later change of the agent', { skip }, async () => {
  await show('board'); const at = await mid('[data-id="one"]'); await drag(at, { x: at.x + 80, y: at.y + 160 }); await until(() => inHost('data.ideas?.one'), { x: 80, y: 160 });
  await inHost('put("ideas","one",{text:"Agent wrote this"});push()'); await until(() => texts('[data-id="one"]'), ['Agent wrote this']);
  await inPage('document.querySelector("[data-id=one]").focus()'); await key('z', 2); await until(() => inHost('data.ideas.one'), { x: 0, y: 0, text: 'Agent wrote this' });
  await click('[data-tool="arrow"]'); await drag('[data-id="one"]', await mid('[data-id="two"]')); await until(() => inHost('Object.values(data.ideas).filter(x=>x.type==="arrow").map(x=>[x.from,x.to])'), [['one', 'two']]);
  await click('.wfk-pick input'); await type('feeds'); await key('Enter'); await until(() => texts('.wfk-word'), ['feeds']);
  await click('[data-tool="pen"]'); await drag({ x: 200, y: 560 }, { x: 420, y: 600 }); await until(() => inHost('Object.values(data.ideas).filter(x=>x.type==="pen").length'), 1); assert.equal(await inPage('document.querySelector(".wfk-inks g path.wfk-stroke").getBBox().width>150'), true);
  await click('[data-tool="note"]'); await click({ x: 700, y: 560 }); await type('A new note'); await key('Escape', 0); await until(() => inHost('Object.values(data.ideas).filter(x=>x.type==="note").length'), 0, 'Escape drops an empty new note');
  await click('[data-tool="note"]'); await click({ x: 700, y: 560 }); await type('A new note'); await click({ x: 950, y: 120 }); await until(() => inHost('Object.values(data.ideas).filter(x=>x.type==="note").map(x=>x.text)'), ['A new note']);
  await inPage('document.querySelector("[data-id=two]").focus()'); await key('Delete'); await until(() => inHost('[data.ideas.two,Object.values(data.ideas).some(x=>x.type==="arrow")]'), [{ gone: true }, false], 'the arrows of a part go with it');
  await key('z', 2); await inPage('document.querySelector("[data-id=one]").focus()'); await key('z', 2); await until(() => inPage('!!document.querySelector("[data-id=two]")'), true); assert.deepEqual(await faults(), []);
});

test('a sheet: values, a formula, a paste, totals, a tick, undo', { skip }, async () => {
  await show('sheet'); const cell = (k) => `[data-key="cost/${k}"]`; assert.deepEqual(await texts('tfoot td span'), ['12', '390']);
  await click(cell('van.B')); await key('Enter'); await inPage('document.activeElement.select()'); await type('3'); await key('Enter'); await until(() => inHost('data.cost.van'), { B: '3' }); assert.deepEqual(await texts(cell('van.D')), ['540']); assert.equal(await inPage('document.activeElement.dataset.key'), 'cost/box.B');
  await inPage(`(()=>{const d=new DataTransfer();d.setData('text/plain','7\\t8\\n9\\t10\\n1\\t1');document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))})()`);
  await until(() => texts('tbody tr'), (r) => r.length === 4); assert.deepEqual(await inHost('data.cost.box'), { B: '7', C: '8' }); assert.deepEqual(await texts(cell('box.D')), ['56']);
  await key('z', 2); await until(() => texts('tbody tr'), (r) => r.length === 2); assert.deepEqual(await texts('tfoot td span'), ['13', '570']);
  await click(cell('van.E')); await until(() => inHost('data.cost.van.E'), 'yes');
  await click(cell('van.D')); await key('Enter'); await inPage('document.activeElement.select()'); await type('=D1+1'); await key('Enter'); await until(() => texts(cell('van.D')), ['#CYCLE']); await click(cell('van.D')); assert.match((await texts('.wfk-sum'))[0], /its own result/); assert.deepEqual(await faults(), []);
});

test('each question proposes one readable sentence, and a control changes the page', { skip }, async () => {
  await show('ask', { height: 2200 }); const last = (k) => inHost(`answers.filter(a=>a[0]===${JSON.stringify(k)}).at(-1)??null`);
  assert.equal(await inHost('answers.length'), 0, 'nothing is proposed before the person acts');
  await click('[data-key="storage/pg"]'); await until(() => last('storage'), ['storage', 'pg', 'Storage: Postgres']);
  await click('[name="storage"] input[type="text"]'); await type('SQLite'); await until(() => last('storage'), ['storage', 'SQLite', 'Storage: SQLite']);
  await click('[data-key="parts/search"]'); await click('[data-key="parts/export"]'); await until(() => last('parts'), ['parts', ['search', 'export'], 'In: Search and Export']);
  await inPage('document.querySelector("[data-value=price] .wfk-grip").focus()'); await key('ArrowUp'); await until(() => last('order'), ['order', ['speed', 'price', 'docs'], 'Order: 1. Speed, 2. Price, 3. Docs']);
  await click('.wfk-marks label:last-child'); await until(() => last('sure'), ['sure', 5, 'Confidence: 5 of 5 (certain)']);
  await click('textarea'); await type('It is one thing to run'); await until(() => last('why'), ['why', 'It is one thing to run', 'Reason: It is one thing to run']);
  await click('[data-key="screens/home"] [data-word="keep"]'); await click('[data-key="screens/map"] [data-word="change"]'); await click('[data-key="screens/map"] .wfk-note'); await type('too small'); await until(() => last('screens'), ['screens', [{ item: 'home', verdict: 'keep' }, { item: 'map', verdict: 'change', note: 'too small' }], 'Screens: keep Home; change Map (too small).']);
  await inPage('document.querySelector("[name=corner] [type=range]").focus()'); await key('ArrowRight'); await until(() => last('corner'), ['corner', '9', 'Corners: 9px']); assert.equal(await inPage('document.documentElement.style.getPropertyValue("--corner")'), '9px');
  await click('[name="dense"] .wfk-seg label:last-child'); await until(() => last('dense'), ['dense', 'tight', 'Density: Tight']); assert.equal(await inPage('document.documentElement.dataset.dense'), 'tight'); assert.deepEqual(await faults(), []);
});

test('a live view shows the rows that the agent keeps on the page, and follows them', { skip }, async () => {
  await show('own', { caps: 'data' }); await until(() => inPage('document.querySelector("[data-when=empty]").hidden'), false);
  await inHost('put("build","a",{name:"Test",state:"running"});push()'); await until(() => texts('tbody td'), ['Test', 'running']);
  await inHost('put("build","a",{state:"done"});push()'); await until(() => texts('tbody td'), ['Test', 'done']); assert.deepEqual(await texts('#n'), ['1']);
});

test('a live view fills its template with text only, follows a change and shows when it is empty', { skip }, async () => {
  await show('live'); await until(() => texts('tbody td:first-child'), ['<img src=x>', 'b']); assert.deepEqual(await texts('#n'), ['1']); assert.deepEqual(await texts('tbody i'), ['ok']);
  assert.equal(await inPage('document.querySelectorAll("img,[onclick]").length'), 0); assert.equal(await inPage('document.querySelector("tbody tr").title'), 'done');
  await inHost('views.slices=[];push()'); await until(() => inPage('document.querySelector("[data-when=empty]").hidden'), false); await show('live', { caps: 'data' }); await until(() => texts('[data-when="error"]'), ['This page may not read the work of wf.']);
});

test('text in place is kept with the words it replaced, a dialog opens beside its button, steps walk', { skip }, async () => {
  await show('page', { height: 2400 }); await click('h1'); await inPage('getSelection().selectAllChildren(document.querySelector("h1"))'); await type('New title'); await key('Enter'); await until(() => inHost('state["edit.title"]'), { text: 'New title', was: 'Old title' });
  await click('#low'); const d = await inPage('(()=>{const r=document.querySelector("dialog").getBoundingClientRect();const b=document.querySelector("#low").getBoundingClientRect();return[document.querySelector("dialog").open,Math.abs(r.top+r.height/2-b.top-b.height/2)<60]})()'); assert.deepEqual(d, [true, true]); await key('Escape'); assert.equal(await inPage('document.querySelector("dialog").open'), false);
  assert.deepEqual(await inPage('[...document.querySelectorAll(".wfk-step")].map(e=>e.hidden)'), [false, true]); await click('[aria-label="Next step"]'); assert.deepEqual(await inPage('[...document.querySelectorAll(".wfk-step")].map(e=>e.hidden)'), [true, false]); assert.deepEqual(await faults(), []);
});

test('a deck tells the viewer its slides at once, builds by key, and prints one slide a page', { skip }, async () => {
  await show('deck', { width: 960, height: 540 }); const deck = await inHost('said.find(m=>m.type==="deck")'); assert.deepEqual(deck.titles, ['Start', 'Steps', 'Full']); assert.equal(deck.index, 0); assert.ok(await inHost('said.findIndex(m=>m.type==="deck")<said.findIndex(m=>m.type==="loaded")'));
  const waits = () => inPage('document.querySelectorAll("[data-at=now] [data-wait]").length'); await click({ x: 700, y: 300 }); await until(() => inHost('said.filter(m=>m.type==="slide").map(m=>m.index)'), [1]); assert.equal(await waits(), 2); await key('ArrowRight'); assert.equal(await waits(), 1); await key('ArrowRight'); await key('ArrowRight'); await until(() => inHost('said.filter(m=>m.type==="slide").at(-1).index'), 2);
  assert.equal(await inPage('(()=>{const s=document.querySelector("[data-at=now]");const r=s.getBoundingClientRect();return s.scrollHeight<=s.clientHeight+1&&Math.round(r.width)===960&&Math.abs(r.height-540)<1&&+s.style.getPropertyValue("--fit")<1})()'), true, 'too much text is drawn smaller, on the same sheet');
  await inHost('post({type:"slide",index:1})'); await until(() => inPage('document.querySelector("[data-at=now] h2").textContent'), 'Steps'); assert.equal(await waits(), 0, 'who jumps to a slide sees all of it');
  await click('h2[data-edit]'); await key('ArrowRight'); assert.equal(await inPage('document.querySelector("[data-at=now] h2").textContent'), 'Steps', 'a key in a text moves its cursor, not the deck'); assert.equal(await inPage('getComputedStyle(document.querySelector("[data-notes]")).display'), 'none'); assert.deepEqual(await faults(), []);
  await show('deck', { alone: true, width: 390, height: 844 }); const w = await inPage('(()=>{const r=document.querySelector("[data-at=now]").getBoundingClientRect();return[Math.round(r.width),Math.round(r.height)]})()'); assert.deepEqual(w, [390, 219]); const { data } = await b.send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true }); assert.equal(Buffer.from(data, 'base64').toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g).length, 3);
});
