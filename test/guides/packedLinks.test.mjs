import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { atRelease, guideFiles, installGuide, isGuide } from '../../scripts/guides/release-links.mjs';
import { brokenLinks } from '../../scripts/release/consumer/readme-links.mjs';
import { packWorkspace } from '../../scripts/release/unified/pack.mjs';
import { verifyPackedFiles } from '../../scripts/release/snapshot.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** Check the final staged npm archive. Local guides can point into the source checkout. */
function packed(manifest, onTestFinished) {
  const cache = mkdtempSync(join(tmpdir(), 'viz-pack-list-'));
  onTestFinished(() => rmSync(cache, { recursive: true, force: true }));
  const npm = (args, capture, cwd = ROOT) => execFileSync('npm', [...args, '--cache', cache], {
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, npm_config_update_notifier: 'false' }, shell: process.platform === 'win32',
  });
  const [report] = packWorkspace(npm, ROOT, manifest, cache);
  verifyPackedFiles(manifest, report);
  execFileSync('tar', ['-xzf', report.filename], { cwd: cache });
  const read = file => readFileSync(join(cache, 'package', file), 'utf8');
  return { files: report.files.map(file => file.path), version: report.version, read };
}

describe('a guide that ships in a package', () => {
  it('resolves every link inside the actual package or its release source', { timeout: 60_000 }, ({ onTestFinished }) => {
    const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
    const { files, version, read } = packed(manifest, onTestFinished);
    // Readers follow a release link to the measurements. The guide and fixtures stay in Git.
    expect(files.filter(file => file === 'PERFORMANCE.md' || file.startsWith('bench/'))).toEqual([]);
    const inventory = guideFiles('', manifest.files);
    for (const dir of ['', ...manifest.workspaces]) {
      const path = posix.join(dir, 'README.md');
      const anchors = text => [...text.matchAll(/\]\([^)]*(#[^\s)]+)\)/g)].map(match => match[1]);
      expect(anchors(read(path)), path).toEqual(anchors(readFileSync(join(ROOT, path), 'utf8')));
    }
    expect(files).toContain('dist/links/route.js');
    expect(files.filter(f => /\.(?:js|cjs|d\.ts)$/.test(f) && /^\/\/# sourceMappingURL=/m.test(read(f)))).toEqual([]);
    // A bundler's ignore hint must reach the host, or an optional import becomes a warning there.
    const hints = text => text.match(/@vite-ignore|webpackIgnore/g)?.length ?? 0;
    const hinted = files.filter(f => f.endsWith('.js') && hints(readFileSync(join(ROOT, f), 'utf8')) > 0);
    expect(hinted).toContain('dist/data/duckdbConnection.js');
    for (const file of hinted) expect(hints(read(file)), file).toBe(hints(readFileSync(join(ROOT, file), 'utf8')));
    const tag = 'v' + version;
    expect(read('src/library.md')).toContain(`${REPOSITORY}/blob/${tag}/src/agent/index.ts`);
    expect(inventory).toEqual(files.filter(isGuide).sort());
    // The source guides the package links to remain subject to the same
    // link and import checks, including those outside the installed set.
    const checkout = file => readFileSync(join(ROOT, file), 'utf8');
    const source = ['', ...manifest.workspaces].flatMap(dir => {
      const tree = posix.join(dir, 'src');
      return readdirSync(join(ROOT, tree), { recursive: true }).map(name => posix.join(tree, name.replaceAll('\\', '/')));
    });
    const inRepository = path => existsSync(join(ROOT, path));
    const checkoutFiles = [...new Set([...files, ...source])];
    expect(brokenLinks({ files: checkoutFiles, guides: checkoutFiles.filter(isGuide), version, read: checkout, inRepository })).toEqual([]);
    expect(brokenLinks({ files, version, read, inRepository })).toEqual([]);
    expect(read('CHANGELOG.md')).toContain(`(${REPOSITORY}/blob/${tag}/examples/host-walkthrough/README.md)`);
    // Migration tables can name the old packages, but a copied command must work today.
    const splitImport = /\b(?:import|from)\s*\(?\s*['"]vizfootprint-(?:ui|studio|vega-lite)\b/;
    const splitInstall = /\bnpm (?:i|install) [^\n]*\bvizfootprint-(?:ui|studio|vega-lite)\b/;
    for (const file of checkoutFiles.filter(f => isGuide(f) || (f.startsWith('skills/') && f.endsWith('.mjs')))) {
      const text = files.includes(file) ? read(file) : checkout(file);
      expect(text, file).not.toMatch(splitImport);
      expect(text, file).not.toMatch(splitInstall);
      for (const [, name] of text.matchAll(/`vizfootprint\/((?:ui|studio|vega-lite)(?:\/[\w./-]+)?)`/g)) {
        expect(manifest.exports['./' + name], file).toBeDefined();
      }
    }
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
  it('updates only matching stable install archives and keeps them usable during previews', () => {
    const download = version => new URL('v' + version + '/vizfootprint-' + version + '.tgz',
      REPOSITORY + '/releases/download/').href;
    const stable = download('11.0.0');
    for (const version of ['11.0.1-beta.1', '11.1.0-rc.2', '11.0.1+snapshot.1']) {
      expect(atRelease(stable, version)).toBe(stable);
    }
    const text = link => [
      'npm install ' + link, '[archive](' + link + ')', link + '?raw=true',
      stable.replace('footprintjs/', 'someone/'), stable.replace('/v11.0.0/', '/v9.0.0/'),
      stable + '.sha256', stable.replace('vizfootprint-', 'other-'), download('11.0.0-beta.1'),
    ].join('\n');
    expect(atRelease(text(stable), '11.0.1')).toBe(text(download('11.0.1')));
  });

  it('rewrites only excluded source links while preserving local files, headings, queries and examples', () => {
    const source = path => [
      '[guide](src/guide.md)', '[entry](<' + path + '#L7> "source")',
      '[entry]: ' + path + '?raw=true', '<a href="' + path + '">source</a>',
      '<!-- [comment](src/index.ts) -->', '`[literal](src/index.ts)`',
      '```md', '[literal](src/index.ts)', '```',
    ].join('\n');
    expect(installGuide('ui/README.md', source('src/index.ts'), new Set(['ui/src/guide.md']), '11.0.1'))
      .toBe(source(REPOSITORY + '/blob/v11.0.1/ui/src/index.ts'));
  });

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
    expect(wrong({ 'README.md': guide, 'src/guide.md': '[up](../README.md) [the package](..) [the same](../)' })).toEqual([]);
  });

  it('lets only the changelog point at an older release, and checks the rest of its links', () => {
    const older = `[then](${REPOSITORY}/blob/v1.0.0/ui/old.md)`;
    expect(wrong({ 'CHANGELOG.md': older })).toEqual([]);
    expect(wrong({ 'README.md': older })).toHaveLength(1);
    const lost = ['ui/README.md', `${REPOSITORY}/blob/main/ui/README.md`, `${REPOSITORY}/blob/v2.0.0/ui/old.md`];
    expect(wrong({ 'CHANGELOG.md': lost.map(link => `[then](${link})`).join(' ') })).toEqual(lost.map(link => 'CHANGELOG.md: ' + link));
  });

  it('points any file the archive leaves out at the release, and nothing outside the repository', () => {
    const text = '[a](examples/tour/README.md#start) [b](src/guide.md) [c](../elsewhere.md) [d](src) [e](.github/checks.yml)';
    expect(installGuide('CHANGELOG.md', text, new Set(['src/guide.md']), '11.0.1')).toBe(text
      .replace('examples/', REPOSITORY + '/blob/v11.0.1/examples/').replace('.github/', REPOSITORY + '/blob/v11.0.1/.github/'));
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
