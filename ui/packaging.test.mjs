/**
 * Case                         | 4.0.1                          | Release package
 * Production implementation    | Included                       | Built modules, styles, declarations and selected guides
 * Tests, fixtures and helpers  | Included, some reaching outside | Excluded from sources and declarations
 * Public entry points          | Root plus ten subpaths          | The same exports and built entry points
 * The frame scheduler          | Its own entry, used by nothing | Loaded by a big chart with import(): kept out of every ESM bundle, inlined in none
 * The pointer                  | Its own entry, used by nothing | Loaded by a host with import(): its built file holds it, the main entry's does not
 * Release identity             | 0.0.0, no LICENSE in the archive | One public version and one root LICENSE for all entries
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
let packed;
const dryPack = (cwd) => {
  if (packed) return packed;
  const env = { ...process.env, npm_config_cache: cache, npm_config_update_notifier: 'false' };
  const [archive] = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd, encoding: 'utf8', env, maxBuffer: 4 * 1024 * 1024 }));
  packed = archive;
  return archive;
};

it('packs every built UI module, style and declaration while leaving source and maps in the checkout', () => {
  const cwd = fileURLToPath(new URL('.', import.meta.url));
  const archive = dryPack(join(cwd, '..'));
  const paths = archive.files.map(file => file.path).filter(p => p.startsWith('ui/')).map(p => p.slice(3));
  const outputs = ['dist', 'types'].flatMap(dir => readdirSync(join(cwd, dir), { recursive: true, withFileTypes: true }))
    .filter(entry => entry.isFile() && !entry.name.endsWith('.map'))
    .map(entry => relative(cwd, join(entry.parentPath, entry.name)).split(sep).join('/'));
  expect(paths).toEqual(expect.arrayContaining(['dist/screen.cjs', 'dist/screen.js', 'types/screen/index.d.ts']));
  expect(paths).toContain('src/binding/README.md');
  expect(paths).toEqual(expect.arrayContaining(['dist/history.js', 'types/history/index.d.ts', 'src/history/README.md']));
  for (const adapter of ['index', 'highcharts', 'visx', 'd3', 'echarts']) {
    const output = adapter === 'index' ? 'binding' : 'binding-' + adapter;
    expect(paths).toEqual(expect.arrayContaining(['dist/' + output + '.js', 'types/binding/' + adapter + '.d.ts']));
  }
  expect(paths.filter(path => /^(?:dist|types)\//.test(path)).sort()).toEqual(outputs.sort());
  expect(paths.filter(path => path.startsWith('src/') && !path.endsWith('.md'))).toEqual([]);
  expect(paths.filter(path => /\.(?:test|fixture|coverage\.helpers)\./.test(path))).toEqual([]);
}, 30_000);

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

it('ships all private workspaces under the root license and manifest', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
  const license = readFileSync(join(root, 'LICENSE'), 'utf8');
  const archive = dryPack(root);
  expect(archive.version).toBe(version);
  expect(archive.filename).toBe(`vizfootprint-${version}.tgz`);
  const files = archive.files.map(file => file.path);
  expect(files.filter(file => file.endsWith('package.json'))).toEqual(['package.json']);
  expect(files.filter(file => /\.(?:test|fixture|coverage\.helpers)\./.test(file))).toEqual([]);
  expect(files).toEqual(expect.arrayContaining(['LICENSE', 'ui/dist/vizfootprint-ui.js',
    'studio/dist/report.js', 'bridges/vega-lite/dist/index.js', 'bridges/vega-lite/dist/index.d.ts']));
  for (const dir of ['ui', 'studio', 'bridges/vega-lite']) {
    const input = JSON.parse(readFileSync(join(root, dir, 'package.json'), 'utf8'));
    expect(input.private).toBe(true);
    expect(input.version).toBe(version);
    expect(readFileSync(join(root, dir, 'LICENSE'), 'utf8'), dir).toBe(license);
    expect(files).toContain(dir + '/README.md');
  }
}, 30_000);

it('loads the bridge with Node directly, outside the test runner’s TypeScript loader', () => {
  const cwd = fileURLToPath(new URL('..', import.meta.url));
  execFileSync(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { validateVegaLiteSpec } from 'vizfootprint/vega-lite';
    assert.match(import.meta.resolve('vizfootprint/vega-lite'), /\\/dist\\/index\\.js$/);
    const result = validateVegaLiteSpec({
      mark: 'circle',
      params: [{ name: 'picked', select: { type: 'point', fields: ['id'] } }],
      encoding: { x: { field: 'amount', type: 'quantitative' } },
    });
    assert.equal(result.ok, true);
    assert.equal(result.gated.point.field, 'id');
  `], { cwd, env: { ...process.env, NODE_OPTIONS: '' } });
});

it('reads only the definition entry from the screen source and no chart components', async () => {
  const cwd = fileURLToPath(new URL('.', import.meta.url));
  const result = await esbuild.build({
    entryPoints: [join(cwd, 'src/screen/index.ts')], format: 'esm', platform: 'neutral',
    bundle: true, minify: true, write: false, metafile: true, external: ['vizfootprint', 'vizfootprint/*'],
  });
  const [entry] = Object.values(result.metafile.outputs);
  expect([...new Set(entry.imports.map(item => item.path))]).toEqual(['vizfootprint/def']);
  expect(result.outputFiles[0].text).not.toMatch(/\b(document|window|HTMLElement|ReactDOM)\b/);
  expect(Object.keys(entry.inputs).some(path => path.endsWith('.tsx'))).toBe(false);
  expect(entry.exports).toEqual(expect.arrayContaining([
    'applyDashboardUpdate', 'measuredInstructions', 'vizScreenToolsMenu', 'stepWords', 'recordWords',
  ]));
});

it('resolves proposal and screen contracts from a server without a browser or React', () => {
  execFileSync(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { createRequire, registerHooks } from 'node:module';
    const require = createRequire(import.meta.url);
    registerHooks({
      resolve(specifier, context, next) {
        if (/^react(?:-dom)?(?:\\/|$)/.test(specifier)) throw Error('Unexpected runtime dependency');
        return next(specifier, context);
      }
    });
    assert.match(require.resolve('vizfootprint/dashboard-charts'), /\\.cjs$/);
    const common = require('vizfootprint/dashboard-charts');
    const esm = await import('vizfootprint/dashboard-charts');
    assert.deepEqual(common.CHART_REFUSALS, esm.CHART_REFUSALS);
    assert.equal(common.chartWhy('compare'), esm.chartWhy('compare'));
    const { screenForServer } = await import('./skills/vizfootprint/examples/server.mjs');
    const server = screenForServer();
    assert.equal(server.tools.length, 2);
    const input = { kind: 'full', charts: [], omittedCharts: 0, revision: 1 };
    const first = server.rebuild(undefined, input);
    assert.equal(first.revision, 1);
    assert.equal(server.rebuild(first, {kind:'delta', changed:[], base:1, revision:2}).revision, 2);
    assert.equal(server.rebuild(first, {kind:'delta', changed:[], base:0, revision:2}), undefined);
  `], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { ...process.env, NODE_OPTIONS: '' },
  });
});
