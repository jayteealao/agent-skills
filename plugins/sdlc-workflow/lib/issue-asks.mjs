// The issues that a placement left with the person (`status: ask`) and that no held question
// carries: a placement written with no --apply, or a held question that left the index with no
// answer. `status` lists them, and the end of a slice holds them (`step complete`), so an issue
// never waits for a question that nobody asked.
import { answeredBy, decisionsOf } from './decisions.mjs';
import { INDEX_NAME, frontmatterOfDoc, listDocs } from './records.mjs';
import { issueQuestionKey } from './issue-keys.mjs';
import { issuesOf, readTalk } from './talk.mjs';

/** `[{ issue, key, record, question, options, recommended }]`, one for each ask that no held question carries. */
export function unheldAsks(dir) {
  let names = [];
  try { names = listDocs(dir).filter((n) => /^05i-issue-.+\.md$/.test(n)).sort(); } catch { return []; }
  if (!names.length) return [];
  const open = frontmatterOfDoc(dir, INDEX_NAME)?.['open-questions'];
  const held = new Set((Array.isArray(open) ? open : []).map((q) => (q && typeof q === 'object' ? q.key : q)).filter(Boolean));
  let decisions = [];
  try { decisions = decisionsOf(dir); } catch { decisions = []; }
  const closed = new Set(issuesOf(readTalk(dir), { open: false }).filter((i) => i.closed).map((i) => i.id));
  const out = [];
  for (const record of names) {
    const key = /^05i-issue-(.+)\.md$/.exec(record)[1];
    const p = frontmatterOfDoc(dir, record)?.placement;
    if (!p || p.status !== 'ask') continue;
    const issue = `T-${key.replace(/\D/g, '')}`;
    const q = issueQuestionKey(key);
    if (closed.has(issue) || held.has(q) || answeredBy(decisions, q)) continue;
    const ask = p.ask && typeof p.ask === 'object' ? p.ask : {};
    out.push({
      issue, key: q, record,
      question: ask.question || `The run found an issue that it could not place (${p.why ?? 'no reason recorded'}): ${issue}, investigation ${record}. Where does it go?`,
      options: Array.isArray(ask.options) && ask.options.length ? ask.options : ['Add a slice in this workflow', 'Leave it to a later packet or workflow', 'Park it'],
      recommended: ask.recommended || 'Leave it to a later packet or workflow',
    });
  }
  return out;
}
