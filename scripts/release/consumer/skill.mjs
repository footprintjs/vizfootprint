import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

function filesIn(dir) {
  return readdirSync(dir, { recursive: true }).filter(path => statSync(join(dir, path)).isFile()).sort();
}

export function checkSkill({ root, full, test, run }, core) {
  const folder = 'skills/vizfootprint';
  const skill = join(core, folder);
  test('installed-skill-files', () => {
    const expected = filesIn(join(root, folder));
    assert.deepEqual(filesIn(skill), expected);
    for (const path of ['SKILL.md', 'README.md', 'examples/agent.mjs', 'examples/dashboard.mjs', 'examples/turns.mjs']) {
      assert(existsSync(join(skill, path)), 'Missing skill file ' + path);
    }
    for (const path of ['AGENTS.md', ...expected.map(path => join(folder, path))]) {
      const file = join(core, path);
      const installed = readFileSync(file);
      assert(installed.equals(readFileSync(join(root, path))), 'Stale skill file ' + path);
      if (!path.endsWith('.md')) continue;
      for (const [, href] of installed.toString().matchAll(/\]\(([^)]+)\)/g)) {
        if (/^https?:/.test(href)) continue;
        assert(existsSync(join(dirname(file), href.split('#')[0])), path + ' → ' + href);
      }
    }
  });
  test('installed-dashboard-import', () => run(process.execPath, [join(skill, 'examples/dashboard.mjs')]));
  test('installed-dashboard-history', () => run(process.execPath, [join(skill, 'examples/history.mjs')]));
  if (full) test('installed-agent-checkpoint', () => run(process.execPath, [join(skill, 'examples/agent.mjs')]));
}
