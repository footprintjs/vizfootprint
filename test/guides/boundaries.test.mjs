import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { capital, here, read, section, word } from './fixture.mjs';

/** Every non-test source file under a folder: its path from the repository root, and its text. */
const sources = (folder) =>
  readdirSync(here(folder), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(ts|tsx|mjs|js)$/.test(entry.name) && !/\.(test|fixture|helpers)\.[a-z]+$/.test(entry.name))
    .map((entry) => `${entry.parentPath}/${entry.name}`)
    .filter((path) => !/\/(node_modules|dist)\//.test(path))
    .map((path) => ({ path: path.slice(here('./').pathname.length), text: readFileSync(path, 'utf8') }));
/** A statement of the file's own: an example in its comment is none. */
const importsFoottrace = ({ text }) => /^(?:import|export)\b[^;]*?\bfrom\s*['"]foottrace|\b(?:import|require)\(\s*['"]foottrace/m.test(text);

describe('README boundaries', () => {
  const notYet = section('Not yet');
  it('foottrace is used in the places the line names, and imported only where the line says they take it from', () => {
    expect(notYet).toContain('**The log is this library\'s own format.**');
    const files = ['./src', './ui/src', './studio/src', './bridges'].flatMap(sources);
    const ofTheRecord = ({ path }) => path.startsWith('src/record/');
    expect(files.filter(importsFoottrace).filter((file) => !ofTheRecord(file)).map(({ path }) => path)).toEqual(['src/calculations/engine/parts.ts']);
    expect(files.filter(importsFoottrace).some(ofTheRecord)).toBe(true);
    expect(notYet).toContain('[`vizfootprint/record`](src/record/README.md) makes a foottrace record of one path of it when your app asks for one.');
    const readers = /export \{([^}]+)\} from 'foottrace'/.exec(read('./src/calculations/engine/parts.ts'))[1].split(',').map((name) => name.trim());
    const users = files.filter((file) => !file.path.startsWith('src/calculations/engine/') && !ofTheRecord(file) && readers.some((name) => file.text.includes(`${name}(`))).map(({ path }) => path).sort();
    expect(users).toEqual(['src/calculations/scalarProvenance/index.ts', 'src/calculations/trace/index.ts']);
    expect(notYet).toContain(`${capital(word(users.length))} other places read those, \`src/calculations/trace\` and \`src/calculations/scalarProvenance\`.`);
    expect(notYet).toContain('Both take foottrace from `src/calculations/engine`, which loads it with the first calculation.');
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
