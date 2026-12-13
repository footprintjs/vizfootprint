/*
 * Builds dist/ from the TypeScript source — ESM entries, shared chunks, a script build, the stylesheet and
 * the .d.ts types (atui's pattern; §"Build/test discipline"):
 *   dist/vizfootprint-ui.js       ESM, React + `vizfootprint` externalized  → bundler users
 *   dist/vizfootprint-ui.umd.js   IIFE on window.VizfootprintUI, React from window, library INLINED  → <script>
 *   dist/vizfootprint-ui.css      the stylesheet
 *   dist/chart-<hash>.js         shared by the main entry and charts. Keep these next to the entries.
 *   dist/<entry>.js               each lazily loaded subpath (links, editor, story, scheduler, pointer …), ESM
 *   types/**.d.ts                 declarations, flat and ours only (tsc -p tsconfig.build.json)
 * Run:  npm run build
 */
import esbuild from 'esbuild';
import { chartEntries } from './chartEntries.mjs';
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

// The server imports this contract without React or a browser.
await esbuild.build({
  ...base,
  entryPoints: ['src/screen/index.ts'],
  format: 'esm',
  outfile: 'dist/screen.js',
  external: LIBRARY,
  platform: 'neutral',
  plugins: [lazyScheduler],
});

// Only the prose helpers needed by a linked report.
await esbuild.build({
  ...base,
  entryPoints: ['src/phrases/index.ts'],
  format: 'esm',
  outfile: 'dist/phrases.js',
  external: [...REACT, ...LIBRARY],
  plugins: [lazyScheduler],
});

// the link matrix as its own entry point — an app that never edits links never bundles it
await esbuild.build({
  ...base,
  entryPoints: ['src/links/index.ts'],
  format: 'esm',
  outfile: 'dist/links.js',
  external: [...REACT, ...LIBRARY],
  plugins: [lazyScheduler],
});

// the editor (a side drawer + one chart's editable fields) as its own entry point — an app that never edits a dashboard never bundles it
await esbuild.build({
  ...base,
  entryPoints: ['src/editor/index.ts'],
  format: 'esm',
  outfile: 'dist/editor.js',
  external: [...REACT, ...LIBRARY],
  plugins: [lazyScheduler],
});

// the story bridge (a session's bookmarks as a storydeck post) as its own entry point — pure data, no React; an app that never tells a story never bundles it
await esbuild.build({
  ...base,
  entryPoints: ['src/story/index.ts'],
  format: 'esm',
  outfile: 'dist/story.js',
  external: [...REACT, ...LIBRARY],
  plugins: [lazyScheduler],
});

// The PAGE — the whole dashboard and its data as one HTML file — is its own entry
// for the same reason again: it carries a boot sequence and a payload codec that a
// host exporting a post never needs. (The story-shaped page, with StoryDeck's
// scroll lens, is the app's: `vizfootprint-studio/story`. This package imports no
// StoryDeck — src/storydeckBoundary.test.ts.)
await esbuild.build({
  ...base,
  entryPoints: ['src/story/page/index.ts'],
  format: 'esm',
  outfile: 'dist/story-page.js',
  external: [...REACT, ...LIBRARY],
  plugins: [lazyScheduler],
});

// The PAYLOAD CODEC on its own — the door a BUILD walks through. It is split off
// the page for the reason `source/file` is split off the library's source barrel:
// the page entry above pulls React, and a Vite config runs in plain Node. A build
// tool must be able to write what the page reads without loading a renderer.
await esbuild.build({
  ...base,
  entryPoints: ['src/story/page/payload.ts'],
  format: 'esm',
  outfile: 'dist/story-payload.js',
  external: [...REACT, ...LIBRARY],
  plugins: [lazyScheduler],
});

// The FRAME SCHEDULER (long jobs in time-budgeted slices) as its own entry point:
// framework-free, and lazy by design — a chart with a big draw loads it with a
// dynamic import(), so an app whose charts are small never bundles it. Nothing
// in the root barrel imports it, for the same reason. Every ESM entry above
// keeps that import() as `import("./scheduler.js")`, this very file
// (`lazyScheduler.mjs`); bundled to one file it would be inlined instead.
await esbuild.build({
  ...base,
  entryPoints: ['src/scheduler/index.ts'],
  format: 'esm',
  outfile: 'dist/scheduler.js',
  external: [...REACT, ...LIBRARY],
  plugins: [lazyScheduler],
});

// The POINTER (an arrow that shows an act where it happens) as its own entry
// point: a host that replays a session, runs a tour or shows an agent's steps
// loads it with `await import('vizfootprint-ui/pointer')`. Nothing in the root
// barrel or any other folder imports it (src/layers.test.ts, rule 5), so an app
// that never shows an act never bundles it, and neither does the UMD build.
await esbuild.build({
  ...base,
  entryPoints: ['src/pointer/index.ts'],
  format: 'esm',
  outfile: 'dist/pointer.js',
  external: [...REACT, ...LIBRARY],
  plugins: [lazyScheduler],
});

// The UMD build is the ONE that still inlines the library, and deliberately: a
// <script> tag has no module resolver, so a self-contained file is the whole
// point of this artifact. It takes React from window and everything else from
// inside itself. Anything that resolves imports — a bundler, the demo, Node —
// gets the ESM entries above and one shared library.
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
