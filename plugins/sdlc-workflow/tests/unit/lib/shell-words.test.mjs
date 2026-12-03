// A shell command line as commands of words (lib/shell-words.mjs), and the names of issue records
// (lib/issue-keys.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { commandAt, segmentsOf, withoutHeredocBodies } from '../../../lib/shell-words.mjs';
import { issueKeyOf, issueQuestionKey, issueRecordOf } from '../../../lib/issue-keys.mjs';

const texts = (command) => segmentsOf(command).map((seg) => seg.map((w) => (w.redirect ? `>${w.text}` : w.text)));

test('a command line splits into commands at ; && || | & and a newline, and keeps quoted words whole', () => {
  assert.deepEqual(texts('cd "a b" && node wf.mjs talk post --text \'x; y\' | tee log; echo done & wait'),
    [['cd', 'a b'], ['node', 'wf.mjs', 'talk', 'post', '--text', 'x; y'], ['tee', 'log'], ['echo', 'done'], ['wait']]);
  assert.deepEqual(texts('npm test 2>&1 > out.txt\nls # a comment'), [['npm', 'test', '>out.txt'], ['ls']]);
  const [[, quoted]] = segmentsOf('echo "$HOME/x"');
  assert.equal(quoted.quoted, true);
  assert.equal(quoted.variable, true, 'a variable inside double quotes is a variable');
});

test('a heredoc body and a PowerShell here-string are text, not commands', () => {
  const s = "cat <<'EOF' > f.txt\nrm -rf /\nEOF\necho after";
  assert.equal(withoutHeredocBodies(s), "cat <<'EOF' > f.txt\necho after");
  assert.deepEqual(texts(s), [['cat', '>f.txt'], ['echo', 'after']]);
  assert.deepEqual(texts("git commit -m @'\nrm -rf /\n'@"), [['git', 'commit', '-m', '']], 'the here-string is one empty word');
});

test('the command word comes after assignments, prefixes and env', () => {
  const at = (command) => { const [words] = segmentsOf(command); return words[commandAt(words)]?.text; };
  assert.equal(at('FOO=1 BAR=2 node wf.mjs'), 'node');
  assert.equal(at('sudo -E node x'), '-E', 'sudo is a prefix; its own flags are not read');
  assert.equal(at('env -u CLAUDE_X FOO=1 node wf.mjs'), 'node');
  assert.equal(at('time nohup npm test'), 'npm');
});

test('the names of an issue record and its question come from the talk id', () => {
  assert.equal(issueKeyOf('T-12'), 't12');
  assert.equal(issueRecordOf(issueKeyOf('T-12')), '05i-issue-t12.md');
  assert.equal(issueQuestionKey('t12'), 'issue-t12');
  assert.equal(issueKeyOf(null), 't');
});
