// The learnings of past work match the words and the paths of the work, with a second pass on the
// tags of the matches; the repo corpus wins over the global one on the same file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { matchSolutions, readIndex, termsOf } from '../../lib/solutions.mjs';

function corpus(dir, entries) {
  mkdirSync(dir, { recursive: true });
  const lines = ['# Solutions'];
  for (const [file, title, hook, tags] of entries) {
    mkdirSync(join(dir, file.split('/')[0]), { recursive: true });
    writeFileSync(join(dir, file), `---\nschema: sdlc/v1\ntype: solution\ntags: [${tags.join(', ')}]\n---\n# ${title}\n`);
    lines.push(`- [${title}](${file}) — ${hook}`);
  }
  writeFileSync(join(dir, 'INDEX.md'), `${lines.join('\n')}\n`);
}

test('the terms of the work: words and path segments, with no short or stop words', () => {
  assert.deepEqual(termsOf({ words: 'Token refresh and the', paths: ['src/auth/session.ts'] }), ['token', 'refresh', 'auth', 'session']);
});

test('a learning matches by its title, hook or tags; its tags find more; the repo corpus wins', () => {
  const top = mkdtempSync(join(tmpdir(), 'solutions-'));
  try {
    const root = join(top, 'repo');
    const global = join(top, 'global');
    corpus(join(root, '.ai', 'solutions'), [
      ['gotcha/refresh.md', 'Refresh races', 'two tabs refresh one token', ['auth', 'race']],
      ['testing/race.md', 'Flaky waits', 'sleep-based waits', ['race']],
      ['misc/other.md', 'Unrelated', 'css grid', ['layout']],
    ]);
    corpus(global, [['gotcha/refresh.md', 'Global copy', 'refresh', ['auth']], ['domain/billing.md', 'Billing cents', 'store cents', ['auth']]]);
    writeFileSync(join(root, '.ai', 'sdlc-config.json'), JSON.stringify({ solutions: { globalDir: global } }));
    assert.equal(readIndex(join(root, '.ai', 'solutions')).length, 3);
    const m = matchSolutions(root, { words: 'token refresh', paths: ['src/auth/session.ts'] });
    const titles = m.map((x) => x.title);
    assert.equal(titles[0], 'Refresh races');
    assert.ok(titles.includes('Flaky waits'), 'the tag race of the first match finds it');
    assert.ok(titles.includes('Billing cents'), 'the global corpus is read');
    assert.ok(!titles.includes('Global copy'), 'the repo file of the same name wins');
    assert.ok(!titles.includes('Unrelated'));
    assert.deepEqual(matchSolutions(root, { words: '' }), []);
  } finally { rmSync(top, { recursive: true, force: true }); }
});
