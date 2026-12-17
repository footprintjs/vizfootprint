/*
 * Builds dist/ from the TypeScript source — ESM entries, shared chunks, a script build, the stylesheet and
 * the .d.ts types (atui's pattern; §"Build/test discipline"):
 *   dist/vizfootprint-ui.js       ESM, React + `vizfootprint` externalized  → bundler users
 *   dist/vizfootprint-ui.umd.js   IIFE on window.VizfootprintUI, React from window, library INLINED  → <script>
 *   dist/vizfootprint-ui.css      the stylesheet
 *   dist/chart-<hash>.js         shared by the main entry and charts. Keep these next to the entries.
 *   dist/<entry>.js               each lazily loaded subpath (links, editor, story, scheduler, pointer …), ESM
 *   dist/screen.{js,cjs}           self-contained server protocol, ES modules and CommonJS
 *   types/**.d.ts                 declarations, flat and ours only (tsc -p tsconfig.build.json)
 * Run:  npm run build
 */
import esbuild from 'esbuild';
import { chartEntries, standaloneEntries } from './chartEntries.mjs';
import { buildScreen } from './buildScreen.mjs';
import { mkdirSync, copyFileSync, readdirSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { lazyScheduler } from './lazyScheduler.mjs';

mkdirSync('dist', { recursive: true });
copyFileSync('src/styles.css', 'dist/vizfootprint-ui.css');

// The library is authored with the AUTOMATIC JSX runtime, so the UMD bundle must
// resolve `react` AND `react/jsx-runtime` from the page globals. React 18's UMD
// build exposes window.React but NOT a jsx-runtime, so we shim jsx/jsxs/Fragment
// over window.React.createElement.
const reactGlobals = {
  name: 'react-globals',
  setup(b) {
    b.onResolve({ filter: /^react-dom(\/client)?$/ }, (a) => ({ path: a.path, namespace: 'rg-dom' }));
    b.onLoad({ filter: /.*/, namespace: 'rg-dom' }, () => ({ contents: 'module.exports = window.ReactDOM;' }));
    b.onResolve({ filter: /^react$/ }, (a) => ({ path: a.path, namespace: 'rg-react' }));
    b.onLoad({ filter: /.*/, namespace: 'rg-react' }, () => ({ contents: 'module.exports = window.React;' }));
    b.onResolve({ filter: /^react\/jsx-(dev-)?runtime$/ }, (a) => ({ path: a.path, namespace: 'rg-jsx' }));
    b.onLoad({ filter: /.*/, namespace: 'rg-jsx' }, () => ({
      contents: `
        var React = window.React;
        export var Fragment = React.Fragment;
        function split(props, key) {
          var rest = {};
          for (var k in props) if (k !== 'children') rest[k] = props[k];
          if (key !== undefined) rest.key = key;
          return rest;
        }
        export function jsx(type, props, key) {
          return React.createElement(type, split(props, key), props ? props.children : undefined);
        }
        // jsxs = STATIC children (an array, keys not required) — spread them as
        // separate createElement args so React skips its missing-key warning.
        export function jsxs(type, props, key) {
          var children = props && Array.isArray(props.children) ? props.children : [props && props.children];
          return React.createElement.apply(React, [type, split(props, key)].concat(children));
        }
        export var jsxDEV = jsx;
      `,
    }));
  },
};

// The LIBRARY is a dependency now, not a folder up the tree (../../PACKAGING.md).
// Before it had an exports map, `../../../src/*` was the only way in and esbuild
// INLINED it — so dist/ shipped a private copy of vizfootprint's internals under
// this package's name, and two copies of the commit-id counter could meet in one
// app. The ESM bundles externalize it: the app resolves one library, once.
const LIBRARY = ['vizfootprint', 'vizfootprint/*'];
const REACT = ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'];

const base = { bundle: true, jsx: 'automatic', jsxDev: false, minify: true, sourcemap: true, logLevel: 'info' };

// One graph owns the dashboard registry, layer identity and React contexts.
const charts = await esbuild.build({
  ...base,
  ...chartEntries,
  format: 'esm',
  external: [...REACT, ...LIBRARY],
  plugins: [lazyScheduler],
});

// Only retire content-addressed chart chunks left over from a previous build.
for (const file of readdirSync('dist')) {
  if (/^chart-[A-Z0-9]{8}\.js(?:\.map)?$/.test(file) && !Object.hasOwn(charts.metafile.outputs, 'dist/' + file)) {
    unlinkSync('dist/' + file);
  }
}

// The server consumes plain data without loading a chart, React or core.
await buildScreen(base);

// Independent entries still refer to the same optional scheduler at runtime.
for (const { source, output } of standaloneEntries) {
  await esbuild.build({
    ...base,
    entryPoints: [source],
    format: 'esm',
    outfile: output,
    external: [...REACT, ...LIBRARY],
    plugins: [lazyScheduler],
  });
}

// Keep the worker independently fetchable next to every ESM chart chunk.
await esbuild.build({
  ...base, format: 'esm', entryPoints: ['src/dense/offscreen/worker.ts'],
  outfile: 'dist/dense-worker.js', plugins: [lazyScheduler],
});

// The UMD bundle includes the library for a script tag with no module loader.
// All React ESM entries resolve core at the host and share one live instance.
await esbuild.build({
  ...base,
  entryPoints: ['src/index.ts'],
  format: 'iife',
  globalName: 'VizfootprintUI',
  outfile: 'dist/vizfootprint-ui.umd.js',
  plugins: [reactGlobals],
});

// .d.ts (emit-only; own tsconfig so the repo-root tsc is unaffected). This used
// to need four hand-written shim files: the program spanned ../../src for the
// library's types, so tsc's rootDir became the common ancestor and the tree came
// out nested under types/ui/src/ — WITH the library's whole src/ tree beside it,
// published under this package's name. Now that those types arrive as a
// dependency's .d.ts, rootDir is src/ and the emit is flat and ours alone.
execFileSync('tsc', ['-p', 'tsconfig.build.json'], { stdio: 'inherit', shell: process.platform === 'win32' });

console.log('✓ built dist/ + types/');
