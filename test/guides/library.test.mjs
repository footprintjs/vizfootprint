import { build } from 'esbuild';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const here = path => new URL('../../' + path, import.meta.url);
const read = path => readFileSync(here(path), 'utf8');
const index = here('./src/library.md');
const guide = read('./src/library.md');
const { workspaces, version } = JSON.parse(read('./package.json'));
const releaseTag = `v${version}`;
const source = `https://github.com/footprintjs/vizfootprint/blob/${releaseTag}/`;
const roots = ['', ...workspaces.map(dir => dir + '/')];

const checkout = path => path.startsWith(source) ? here(path.slice(source.length)) : new URL(path, index);

const rows = guide.split('\n').filter(line => line.startsWith('| [')).map(line => {
  const [, name, link, sample] = line.split(' | ');
  const entry = fileURLToPath(checkout(link.match(/\(([^)]+)\)/)[1]));
  return { name: name.slice(1, -1), entry, symbol: sample.split('`')[1] };
});

it('reaches every source guide from the packaged example index and resolves all checkout links', () => {
  expect(read('./examples/README.md')).toContain('](../src/library.md)');
  const links = new Set();
  for (const [, path] of guide.matchAll(/\]\(([^)]+)\)/g)) {
    const target = checkout(path);
    const sibling = workspaces.some(dir => target.href.startsWith(here(dir + '/').href));
    expect(path.startsWith(source), path).toBe(sibling);
    expect(statSync(target).isFile(), path).toBe(true);
    links.add(target.href);
  }
  for (const root of roots) {
    const dir = here('./' + root + 'src/');
    for (const path of readdirSync(dir, { recursive: true })) {
      if (path.endsWith('README.md')) expect(links, path).toContain(new URL(path.replaceAll('\\', '/'), dir).href);
    }
  }
});

it('names every typed import once and offers a real export from each entry', async () => {
  const expected = roots.flatMap(root => {
    const pkg = JSON.parse(read('./' + root + 'package.json'));
    return Object.entries(pkg.exports).filter(([, target]) => target.types).map(([key, target]) => {
      const name = pkg.name + key.slice(1);
      // UI and Studio bundle modules. Core and Vega preserve their directory structure.
      let runtime = target.types.replace(/\.d\.ts$/, '.js');
      if (root === 'ui/') runtime = './dist/' + (key === '.' ? pkg.name : key.slice(2).replaceAll('/', '-')) + '.js';
      if (root === 'studio/') runtime = './dist/' + target.types.split('/')[2] + '.js';
      expect(target.default, name).toBe(runtime);
      if (target.import) expect(target.import, name).toBe(runtime);
      return name;
    });
  });
  expect(rows.map(row => row.name).sort()).toEqual(expected.sort());

  // Resolve re-exports without loading optional peers or relying on a previous build.
  const { metafile } = await build({
    entryPoints: [...new Set(rows.map(row => row.entry))],
    bundle: true, splitting: true, format: 'esm', jsx: 'automatic', packages: 'external',
    metafile: true, write: false, outdir: 'in-memory', logLevel: 'silent',
  });
  const symbols = new Map(Object.values(metafile.outputs).filter(o => o.entryPoint).map(o => [resolve(o.entryPoint), o.exports]));
  for (const { name, entry, symbol } of rows) expect(symbols.get(entry), name).toContain(symbol);
});
