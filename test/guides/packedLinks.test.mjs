import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { brokenLinks } from '../../scripts/release/consumer/readme-links.mjs';
import { PACKAGES } from '../../scripts/release/lockstep.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** What npm would pack for one package, read from the checkout: its files and version. Nothing is written into it. */
function packed({ dir, name }) {
  const cache = mkdtempSync(join(tmpdir(), 'viz-pack-list-'));
  try {
    const args = ['pack', ...(dir === '.' ? ['--workspaces=false'] : ['-w', name]), '--dry-run', '--json', '--ignore-scripts', '--cache', cache];
    const [report] = JSON.parse(execFileSync('npm', args, {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, npm_config_update_notifier: 'false' }, shell: process.platform === 'win32',
    }));
    return { files: report.files.map((file) => file.path), version: report.version };
  } finally {
    rmSync(cache, { recursive: true, force: true });
  }
}

describe('a guide that ships in a package', () => {
  for (const pkg of PACKAGES) {
    it(`${pkg.name}: every link works once it is installed`, { timeout: 60_000 }, () => {
      const { files, version } = packed(pkg);
      expect(files).toContain('README.md');
      expect(brokenLinks({
        files,
        version,
        read: (file) => readFileSync(join(ROOT, pkg.dir, file), 'utf8'),
        inRepository: (path) => existsSync(join(ROOT, path)),
      })).toEqual([]);
    });
  }

  it('links to a packed file or folder, or to an address at its own release', () => {
    const guide = [
      '[packed](src/a.ts) [its folder](src) [the folder, with a slash](./src/) [a heading](#use) [a place in it](src/a.ts#L3)',
      '[this release](https://github.com/footprintjs/vizfootprint/blob/v2.0.0/ui/README.md#use) [elsewhere](https://example.com/x) [mail](mailto:a@example.com)',
      '[a sibling](ui/README.md) [another release](https://github.com/footprintjs/vizfootprint/blob/v1.0.0/ui/README.md)',
      '[no such file](https://raw.githubusercontent.com/footprintjs/vizfootprint/v2.0.0/ui/none.png)',
      'A link is written `[words](target)`.',
      '```md',
      '[words](target)',
      '```',
    ].join('\n');
    const texts = { 'README.md': guide, 'src/guide.md': '[up](../README.md) [outside](../../README.md)', 'CHANGELOG.md': '[then](ui/README.md)' };
    expect(brokenLinks({
      files: [...Object.keys(texts), 'src/a.ts'],
      version: '2.0.0',
      read: (file) => texts[file],
      inRepository: (path) => path === 'ui/README.md',
    })).toEqual([
      'README.md: ui/README.md',
      'README.md: https://github.com/footprintjs/vizfootprint/blob/v1.0.0/ui/README.md',
      'README.md: https://raw.githubusercontent.com/footprintjs/vizfootprint/v2.0.0/ui/none.png',
      'src/guide.md: ../../README.md',
    ]);
  });
});
