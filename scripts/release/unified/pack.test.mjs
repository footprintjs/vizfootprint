import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import { forInstall, packWorkspace } from './pack.mjs';

it('strips local build machinery only and keeps optional peer routing', () => {
  const install = { name: 'vizfootprint', imports: { '#lib': './lib.js' }, peerDependencies: { react: '>=18' } };
  const checkout = Object.freeze({ ...install, scripts: { prepare:'build' }, workspaces: ['ui'], devDependencies: { tsc: '1' } });
  expect(forInstall(checkout)).toEqual(install);
  expect(checkout.scripts.prepare).toBe('build');
});

describe('the packed files', () => {
  const manifest = { name: 'made-up', version: '1.2.3', type: 'module', exports: './dist/index.js' };
  const checkout = {
    'package.json': JSON.stringify(manifest),
    'README.md': 'See [the entry](dist/index.d.ts) and [the inside](dist/lonely.d.ts).\n',
    'dist/index.js': 'export const x = 1;\n',
    'dist/index.d.ts': "export * from './inner.js';\n",
    'dist/inner.d.ts': 'export declare const x: number;\n',
    'dist/lonely.js': 'export const y = 1;\n',
    'dist/lonely.d.ts': 'export declare const y: number;\n',
  };
  const list = dir => readdirSync(dir, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile())
    .map(entry => join(entry.parentPath, entry.name).slice(dir.length + 1).replaceAll('\\', '/')).sort();
  let root;
  let packed;
  /** Stands in for npm: it lists the folder it is called in. `lose` is a file it forgets while it packs. */
  const npm = lose => (args, _capture, cwd = root) => {
    const files = list(cwd).filter(path => cwd === root || path !== lose);
    if (cwd !== root) packed = Object.fromEntries(files.map(path => [path, readFileSync(join(cwd, path), 'utf8')]));
    return JSON.stringify([{ files: files.map(path => ({ path })) }]);
  };
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'viz-pack-test-'));
    mkdirSync(join(root, 'dist'));
    for (const [path, text] of Object.entries(checkout)) writeFileSync(join(root, path), text);
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('leave out the declarations no entry reaches, and say how many', () => {
    const { reports, unreached } = packWorkspace(npm(), root, manifest, root);
    expect(unreached).toBe(1);
    expect(reports[0].files.map(file => file.path)).toEqual(Object.keys(checkout).filter(path => path !== 'dist/lonely.d.ts').sort());
    expect(list(root)).toEqual(Object.keys(checkout).sort());
  });

  it('link a guide to the release for a file that stays out', () => {
    packWorkspace(npm(), root, manifest, root);
    expect(packed['README.md']).toBe('See [the entry](dist/index.d.ts) and '
      + '[the inside](https://github.com/footprintjs/vizfootprint/blob/v1.2.3/dist/lonely.d.ts).\n');
  });

  it.each(['dist/inner.d.ts', 'dist/lonely.js', 'README.md'])('may not lose anything else: %s', lose => {
    expect(() => packWorkspace(npm(lose), root, manifest, root)).toThrow('changed the package inventory');
  });
});
