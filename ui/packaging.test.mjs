/**
 * Case                         | 4.0.1                          | Source package
 * Production implementation    | Included                       | Included with styles and source guides
 * Tests, fixtures and helpers  | Included, some reaching outside | Excluded from sources and declarations
 * Public entry points          | Root plus ten subpaths          | The same exports and built entry points
 * The frame scheduler          | Its own entry, used by nothing | Loaded by a big chart with import(): kept out of every ESM bundle, inlined in none
 * The pointer                  | Its own entry, used by nothing | Loaded by a host with import(): its built file holds it, the main entry's does not
 */
import { execFileSync } from 'node:child_process';
import esbuild from 'esbuild';
import { lazyScheduler } from './lazyScheduler.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

it('packs the UI implementation and leaves test-only sources and declarations in the repository', () => {
  const cwd = fileURLToPath(new URL('.', import.meta.url));
  const output = execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd, encoding: 'utf8' });
  const [archive] = JSON.parse(output);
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
