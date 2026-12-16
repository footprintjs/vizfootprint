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

  const REPOSITORY = 'https://github.com/footprintjs/vizfootprint';
  /** The wrong links of a package that holds these guides and `src/a.ts`, from a checkout that also holds `ui/README.md`. */
  const wrong = (texts) => brokenLinks({
    files: [...Object.keys(texts), 'src/a.ts'],
    version: '2.0.0',
    read: (file) => texts[file],
    inRepository: (path) => path === 'ui/README.md' || path === 'ui',
  });

  it('links to a packed file or folder, or to an address at its own release', () => {
    const guide = [
      '[packed](src/a.ts) [its folder](src) [the folder, with a slash](./src/) [a heading](#use) [a place in it](src/a.ts#L3) [here](./)',
      `[this release](${REPOSITORY}/blob/v2.0.0/ui/README.md#use) [a folder](${REPOSITORY}/tree/v2.0.0/ui) [its picture](${REPOSITORY}/raw/v2.0.0/ui/README.md?raw=true)`,
      `[elsewhere](https://example.com/x) [mail](mailto:a@example.com) [the releases](${REPOSITORY}/releases/latest)`,
      'A link is written `[words](target)` or `<a href="target">`. A footnote[^1] leads nowhere, and so does a comment.',
      '[^1]: Words, not an address.',
      '<!-- [a note to a writer](target) -->',
      '```md',
      '[words](target)',
      '```',
    ].join('\n');
    expect(wrong({ 'README.md': guide, 'src/guide.md': '[up](../README.md) [the package](..) [the same](../)', 'CHANGELOG.md': '[then](ui/README.md)' })).toEqual([]);
  });

  it.each([
    ['a sibling that is not packed', 'ui/README.md'],
    ['a file outside the package', '../README.md'],
    ['the folder above the package', '..'],
    ['a path from the root, which is the website’s', '/src/a.ts'],
    ['another release', `${REPOSITORY}/blob/v1.0.0/ui/README.md`],
    ['a branch, which moves on', `${REPOSITORY}/blob/main/ui/README.md`],
    ['a folder of a branch', `${REPOSITORY}/tree/main/ui`],
    ['a whole branch', `${REPOSITORY}/tree/main`],
    ['a file this release does not have', 'https://raw.githubusercontent.com/footprintjs/vizfootprint/v2.0.0/ui/none.png'],
  ])('refuses %s, however the link is written', (_, href) => {
    for (const link of [`[words](${href})`, `![a picture](${href})`, `[words](${href} "a title")`, `[words](<${href}>)`, `[words]: ${href}`, `<a class="x" href="${href}">words</a>`, `<A HREF="${href}">words</A>`, `<img src='${href}'>`]) {
      expect(wrong({ 'README.md': `Read on.\n\n${link}` }), link).toEqual([`README.md: ${href}`]);
    }
  });

  it('lists every wrong link of every guide, in the order it is read', () => {
    const texts = { 'README.md': '<a href="b.md">b</a> [c](c.md)\n[d]: d.md\n', 'src/guide.md': '[e](e.md)' };
    expect(wrong(texts)).toEqual(['README.md: b.md', 'README.md: c.md', 'README.md: d.md', 'src/guide.md: e.md']);
  });
});
