/**
 * ONE list: how `vizfootprint/<door>` resolves INSIDE this checkout.
 *
 * The exports map in `package.json` points every door at `dist/` — built JS
 * beside built `.d.ts` — because that is what a consumer outside this checkout
 * resolves, and what `tsc` must read for the ui package to stop emitting the
 * library's own types under its name. See PACKAGING.md.
 *
 * A TEST run may not resolve there, for two reasons that are both load-bearing:
 *
 *   - coverage is enforced at 100% over `src/**`, and a test that loaded
 *     `dist/` would credit none of it;
 *   - `dist/` is a SECOND copy of every module. A test file that imported the
 *     fixture from `src` and the builder from `dist` would be holding two
 *     libraries — two commit-id counters, two registries — and the failure
 *     would read as a bug in the library rather than in the resolution.
 *
 * Resolve core imports through DOORS. For the UI, Studio and Vega-Lite
 * workspaces, derive the public subpaths from the declaration paths in the
 * root manifest, using the same mapping as the guide generator.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { typedEntries } from './scripts/guides/entries.mjs';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'src');

/**
 * Core door → the source module the exports map's `dist/` twin is built from.
 *
 * EXPORTED so the two resolutions can be compared rather than trusted:
 * `packaging.test.mjs` reads this list and the `exports` map and fails if they
 * name different doors. The key is the subpath after `vizfootprint/` (`'.'` for
 * the root); the value is the path under `src/` the exports map's
 * `dist/<same>.js` is built from.
 */
export const DOORS = {
  '.': 'agent/index.ts',
  agent: 'agent/index.ts',
  'dashboard-charts': 'dashboardCharts/index.ts',
  browser: 'browser/index.ts',
  session: 'session/index.ts',
  def: 'def/index.ts',
  analysis: 'analysis/index.ts',
  source: 'source/index.ts',
  'source/file': 'source/file.ts',
  live: 'live/index.ts',
  data: 'data/index.ts',
  cause: 'cause/index.ts',
  meaning: 'meaning/index.ts',
  interaction: 'interaction/index.ts',
  selection: 'selection/index.ts',
  mosaic: 'mosaic/index.ts',
  prose: 'prose/index.ts',
  log: 'log/index.ts',
  branches: 'branches/index.ts',
  renderer: 'renderer/index.ts',
  mcp: 'mcp/index.ts',
};

// Anchored, and specific-before-general: a bare prefix alias would rewrite
// `vizfootprint/source/file` through the `vizfootprint/source` entry.
export const vizfootprintAliases = Object.entries(DOORS).map(([door, file]) => ({
  find: door === '.' ? /^vizfootprint$/ : new RegExp(`^vizfootprint/${door}$`),
  replacement: path.join(SRC, file),
}));

// Public subpaths of the private build workspaces resolve to source too.
// Internal workspace names used by integration tests still resolve to dist.
const manifest = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
for (const entry of typedEntries(manifest)) {
  if (!entry.path.startsWith('src/')) {
    vizfootprintAliases.push({
      find: new RegExp('^' + entry.name + '$'),
      replacement: path.resolve(SRC, '..', entry.path),
    });
  }
}

export default vizfootprintAliases;
