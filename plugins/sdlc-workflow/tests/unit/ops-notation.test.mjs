// One notation of a wf call in the prose, `wf: <op> <args>`, renders as the tool call and the
// command line that the references write, both from the forms of wf.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { parseCliLine, parseNotation, renderCall, renderCli, renderNotation } from '../../lib/ops/render.mjs';

test('a notation is its operation with the root and the slug implied, and renders as the pair of the references', () => {
  const c = parseNotation('wf: record set 03-slice slices[a].status=complete');
  assert.deepEqual(c, { op: 'record set', fields: { slug: '<slug>', name: '03-slice', path: ['slices[a].status=complete'] } });
  assert.equal(parseNotation('wf: no such op'), null);
  const text = renderNotation('Mark it with `wf: step done a 3 --sha HEAD`.');
  const s = parseNotation('wf: step done a 3 --sha HEAD');
  assert.equal(text, `Mark it with \`${renderCall(s.op, s.fields)}\` (CLI: \`${renderCli(s.op, s.fields)}\`).`);
  // The command line reads back as the same operation.
  assert.equal(parseCliLine(renderCli(s.op, s.fields)).op, 'step done');
  assert.throws(() => renderNotation('`wf: no such op`'), /no operation of wf fits/);
});
