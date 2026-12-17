import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { atRelease, guideFiles, isGuide } from '../../scripts/guides/release-links.mjs';
import { brokenLinks } from '../../scripts/release/consumer/readme-links.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** What npm would pack for one package, read from the checkout: its files and version. Nothing is written into it. */
function packed() {
  const cache = mkdtempSync(join(tmpdir(), 'viz-pack-list-'));
  try {
    const args = ['pack', '--workspaces=false', '--dry-run', '--json', '--ignore-scripts', '--cache', cache];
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
  it('resolves every link inside the actual package or its release source', { timeout: 60_000 }, () => {
    const { files, version } = packed();
    // Readers follow a release link to the measurements. The guide and fixtures stay in Git.
    expect(files.filter(file => file === 'PERFORMANCE.md' || file.startsWith('bench/'))).toEqual([]);
    const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
    const inventory = guideFiles('', manifest.files);
    for (const dir of ['', ...manifest.workspaces]) {
      expect(files).toContain(posix.join(dir, 'README.md'));
      expect(files.some(f => f.startsWith(posix.join(dir, 'src') + '/'))).toBe(true);
    }
    expect(inventory).toEqual(files.filter(isGuide).sort());
    // Migration tables can name the old packages, but a copied command must work today.
    const splitImport = /\b(?:import|from)\s*\(?\s*['"]vizfootprint-(?:ui|studio|vega-lite)\b/;
    const splitInstall = /\bnpm (?:i|install) [^\n]*\bvizfootprint-(?:ui|studio|vega-lite)\b/;
    for (const file of files.filter(f => isGuide(f) || (f.startsWith('skills/') && f.endsWith('.mjs')))) {
      const text = readFileSync(join(ROOT, file), 'utf8');
      expect(text, file).not.toMatch(splitImport);
      expect(text, file).not.toMatch(splitInstall);
      for (const [, name] of text.matchAll(/`vizfootprint\/((?:ui|studio|vega-lite)(?:\/[\w./-]+)?)`/g)) {
        expect(manifest.exports['./' + name], file).toBeDefined();
      }
    }
    expect(brokenLinks({
      files, version,
      read: (file) => readFileSync(join(ROOT, file), 'utf8'),
      inRepository: (path) => existsSync(join(ROOT, path)),
    })).toEqual([]);
  });

  it('retags guides, source folders and images through stable and preview releases', () => {
    const guide = tag => [
      `[checks](${REPOSITORY}/blob/${tag}/.github/workflows/checks.yml#run)`,
      `[UI](${REPOSITORY}/tree/${tag}/ui)`,
      `<img src="${REPOSITORY}/raw/${tag}/chart.svg?raw=true">`,
      `![Chart](https://raw.githubusercontent.com/footprintjs/vizfootprint/${tag}/chart.svg)`,
      `[Release archive](${REPOSITORY}/releases/tag/v1.1.0-beta.1)`,
      `[Main](${REPOSITORY}/blob/main/README.md)`,
      '[Other](https://github.com/other/vizfootprint/blob/v1.1.0/README.md)',
    ].join('\n');
    let text = guide('v1.1.0');
    for (const version of ['1.2.0', '1.3.0-beta.0', '1.3.0-beta.1', '1.3.0-rc.0+42', '1.3.0']) {
      text = atRelease(text, version);
      expect(text).toBe(guide(`v${version}`));
      expect(atRelease(text, version)).toBe(text);
    }
  });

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
