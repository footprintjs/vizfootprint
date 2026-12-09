/*
 * THE FRAME SCHEDULER STAYS LAZY IN THE BUILT BUNDLES. A chart with a big draw
 * loads it with `import('../../scheduler/index.js')` (src/charts/markLayers).
 * esbuild, bundling to one file, would inline that module and the laziness
 * with it, so every app would carry the scheduler. This plugin keeps the
 * dynamic import as an import of the scheduler's own built file, which stands
 * beside every other entry in dist/: `import("./scheduler.js")`. An app's
 * bundler splits it there; an app whose charts are small never loads it.
 *
 * Only a DYNAMIC import is kept out. The UMD bundle does not use this plugin:
 * a <script> tag has no module resolver, so that file carries the scheduler
 * inside itself.
 */
export const lazyScheduler = {
  name: 'lazy-scheduler',
  setup(build) {
    build.onResolve({ filter: /\/scheduler\/index\.js$/ }, (args) =>
      args.kind === 'dynamic-import' ? { path: './scheduler.js', external: true } : undefined,
    );
  },
};
