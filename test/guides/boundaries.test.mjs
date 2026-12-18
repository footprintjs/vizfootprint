import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { here, read, section, word } from './fixture.mjs';

/** Every non-test source file under a folder: its path from the repository root, and its text. */
const sources = (folder) =>
  readdirSync(here(folder), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(ts|tsx|mjs|js)$/.test(entry.name) && !/\.(test|fixture|helpers)\.[a-z]+$/.test(entry.name))
    .map((entry) => `${entry.parentPath}/${entry.name}`)
    .filter((path) => !/\/(node_modules|dist)\//.test(path))
    .map((path) => ({ path: path.slice(here('./').pathname.length), text: readFileSync(path, 'utf8') }));
const importsFoottrace = ({ text }) => /(from|import\(|require\()\s*['"]foottrace/.test(text);

describe('README boundaries', () => {
  const notYet = section('Not yet');
  it('foottrace is imported in the two places the line names, and nowhere else in the package', () => {
    expect(notYet).toContain('**The record is this library\'s own format.**');
    const importers = ['./src', './ui/src', './studio/src', './bridges'].flatMap(sources).filter(importsFoottrace).map(({ path }) => path).sort();
    expect(importers).toEqual(['src/analysis/scalarProvenance/index.ts', 'src/why/resolvers.ts']);
    expect(notYet).toContain(`Today foottrace is used in ${word(importers.length)} places, \`src/why\` and \`src/analysis/scalarProvenance\``);
  });

  it('intent routing is behind no package door', () => {
    expect(notYet).toContain('**Intent routing has no package entry.**');
    expect(notYet).toContain('can be imported only by a file path, never by a package name.');
    // The built module exists in the archive. Its TypeScript source stays in the checkout.
    expect(read('./src/links/route.ts')).toMatch(/export (async )?function routeIntent\b/);
    const { files } = JSON.parse(read('./package.json'));
    expect(files).toContain('dist');
    expect(files).not.toContain('src');
    const doors = Object.values(JSON.parse(read('./package.json')).exports).map((door) => door.default ?? door);
    expect(doors.filter((path) => path.includes('route'))).toEqual([]);
    for (const barrel of ['./src/agent/index.ts', './src/links/index.ts', './src/session/index.ts']) expect(read(barrel)).not.toContain('routeIntent');
  });

  it('ships one public package and keeps the build workspaces, agent demo and docs site private', () => {
    const install = section('Status and install');
    expect(install).toContain('The agent demo and docs site are private applications.');
    expect(notYet).not.toContain('Not on npm');
    expect(install).not.toContain('None is on npm');
    const { workspaces } = JSON.parse(read('./package.json'));
    expect(workspaces).toEqual(['ui', 'studio', 'bridges/vega-lite']);
    const manifest = JSON.parse(read('./package.json'));
    expect(manifest.private).not.toBe(true);
    expect(manifest.publishConfig.access).toBe('public');
    for (const name of ['agent', 'data', 'ui/bar', 'ui/context', 'studio/report', 'studio/workspace', 'vega-lite']) {
      expect(manifest.exports['./' + name]).toBeDefined();
      expect(install).toContain('`vizfootprint/' + name + '`');
    }
    for (const dir of [...workspaces, 'demo-agent', 'docs-site']) {
      expect(JSON.parse(read(`./${dir}/package.json`)).private).toBe(true);
    }
  });
});
