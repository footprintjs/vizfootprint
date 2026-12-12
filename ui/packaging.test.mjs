/**
 * Case                         | 4.0.1                          | Source package
 * Production implementation    | Included                       | Included with styles and source guides
 * Tests, fixtures and helpers  | Included, some reaching outside | Excluded from sources and declarations
 * Public entry points          | Root plus ten subpaths          | The same exports and built entry points
 * The frame scheduler          | Its own entry, used by nothing | Loaded by a big chart with import(): kept out of every ESM bundle, inlined in none
 * The pointer                  | Its own entry, used by nothing | Loaded by a host with import(): its built file holds it, the main entry's does not
 * Release identity             | 0.0.0, no LICENSE in the archive | The core's version, and the LICENSE, in the ui, studio and bridge archives
 *
 * npm runs with its own cache in a temporary folder, so a host whose home cache it cannot write still packs.
 */
import { execFileSync } from 'node:child_process';
import esbuild from 'esbuild';
import { lazyScheduler } from './lazyScheduler.mjs';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, expect, it } from 'vitest';

const cache = mkdtempSync(join(tmpdir(), 'vzf-pack-cache-'));
afterAll(() => rmSync(cache, { recursive: true, force: true }));
/** What `npm pack` would put in the archive of the package in `cwd`, without writing it. */
const dryPack = (cwd) => {
  const env = { ...process.env, npm_config_cache: cache, npm_config_update_notifier: 'false' };
  const [archive] = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd, encoding: 'utf8', env }));
  return archive;
};

it('packs the UI implementation and leaves test-only sources and declarations in the repository', () => {
  const cwd = fileURLToPath(new URL('.', import.meta.url));
  const archive = dryPack(cwd);
  const paths = archive.files.map(file => file.path);
  const sources = readdirSync(join(cwd, 'src'), { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && !/\.(?:test|fixture|coverage\.helpers)\./.test(entry.name))
    .map(entry => relative(cwd, join(entry.parentPath, entry.name)).split(sep).join('/'));
  expect(paths.filter(path => path.startsWith('src/')).sort()).toEqual(sources.sort());
  expect(paths.filter(path => /\.(?:test|fixture|coverage\.helpers)\./.test(path))).toEqual([]);
});

it('keeps the frame scheduler a lazy import of its own built file in an ESM bundle, and inlines it without the plugin', async () => {
  const cwd = fileURLToPath(new URL('.', import.meta.url));
  const bundle = async (plugins) => {
    const built = await esbuild.build({
      entryPoints: [join(cwd, 'src/charts/markLayers/drawScheduler.ts')], bundle: true, format: 'esm', write: false, logLevel: 'silent', plugins,
    });
    return built.outputFiles[0].text;
  };
  const lazy = await bundle([lazyScheduler]);
  expect(lazy).toContain('import("./scheduler.js")');
  expect(lazy).not.toContain('function createScheduler');
  // what the plugin is for: one file with no plugin carries the scheduler inside it
  const inlined = await bundle([]);
  expect(inlined).not.toContain('import("./scheduler.js")');
  expect(inlined).toContain('function createScheduler');
  // every ESM entry uses it; the <script> bundle, which has no module resolver, does not
  const script = readFileSync(join(cwd, 'build.mjs'), 'utf8');
  expect(script.match(/plugins: \[lazyScheduler\]/g)).toHaveLength(script.match(/format: 'esm'/g).length);
  expect(script).toMatch(/format: 'iife',[^}]*plugins: \[reactGlobals\]/);
});

it('builds the pointer into its own file, and the main entry\'s built file carries none of it', async () => {
  const cwd = fileURLToPath(new URL('.', import.meta.url));
  // the options build.mjs builds each ESM entry with
  const build = async (entry) => {
    const built = await esbuild.build({
      entryPoints: [join(cwd, entry)], bundle: true, format: 'esm', jsx: 'automatic', minify: true, write: false, logLevel: 'silent', plugins: [lazyScheduler],
      external: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'vizfootprint', 'vizfootprint/*'],
    });
    return built.outputFiles[0].text;
  };
  // two strings minifying keeps: the layer's class, and one of the pointer's sentences
  const MARKS = ['vzf vzf-pointer', 'took the pointer over'];
  const pointer = await build('src/pointer/index.ts');
  for (const mark of MARKS) expect(pointer).toContain(mark);
  const main = await build('src/index.ts');
  for (const mark of MARKS) expect(main).not.toContain(mark);
  expect(main).not.toContain('pointer.js');
});

it('packs the ui, studio and bridge at the core\'s version, each with the LICENSE', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
  const license = readFileSync(join(root, 'LICENSE'), 'utf8');
  for (const dir of ['ui', 'studio', 'bridges/vega-lite']) {
    const archive = dryPack(join(root, dir));
    expect(archive.version, dir).toBe(version);
    expect(archive.filename, dir).toBe(`${archive.name}-${version}.tgz`);
    expect(archive.files.map((file) => file.path), dir).toContain('LICENSE');
    expect(readFileSync(join(root, dir, 'LICENSE'), 'utf8'), dir).toBe(license);
    if (dir === 'bridges/vega-lite') {
      const files = archive.files.map(file => file.path);
      expect(files).toEqual(expect.arrayContaining(['dist/index.js', 'dist/index.d.ts']));
      expect(files.filter(file => /\.(?:test|fixture|coverage\.helpers)\./.test(file))).toEqual([]);
    }
  }
});

it('loads the bridge with Node directly, outside the test runner’s TypeScript loader', () => {
  const cwd = fileURLToPath(new URL('..', import.meta.url));
  execFileSync(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { validateVegaLiteSpec } from 'vizfootprint-vega-lite';
    assert.match(import.meta.resolve('vizfootprint-vega-lite'), /\\/dist\\/index\\.js$/);
    const result = validateVegaLiteSpec({
      mark: 'circle',
      params: [{ name: 'picked', select: { type: 'point', fields: ['id'] } }],
      encoding: { x: { field: 'amount', type: 'quantitative' } },
    });
    assert.equal(result.ok, true);
    assert.equal(result.gated.point.field, 'id');
  `], { cwd, env: { ...process.env, NODE_OPTIONS: '' } });
});
