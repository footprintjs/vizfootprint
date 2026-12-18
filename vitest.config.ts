import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';
import { localSuites } from './scripts/testing/localSuites.mjs';
// The doors resolve to SOURCE in a test run and to dist everywhere else —
// vitest.alias.mjs says why, and is the one list all three configs share.
import { vizfootprintAliases } from './vitest.alias.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/**
 * A coverage include, ANCHORED at this file's directory.
 *
 * A relative pattern here is matched loosely: `'src/**'` also matches
 * `<any workspace>/src/**`, so a NEW workspace joined the 100% gate the day it
 * appeared, without ever being named in the list below — measured, not assumed
 * (`studio/` did exactly that). Each workspace's coverage is its own gate, the
 * way `ui/` and the vega-lite bridge already have their own configs; this list
 * is the LIBRARY's, and anchoring is what keeps it to the five trees it names.
 */
const own = (...globs: readonly string[]): string[] => globs.map((g) => path.join(HERE, g));

export default defineConfig({
  plugins: [localSuites()],
  // `dedupe`: this run globs the ui suite too; React is a peer, and one copy is the contract.
  resolve: { alias: vizfootprintAliases, dedupe: ['react', 'react-dom'] },
  test: {
    // `studio/` is the APP layer and runs under its own config (`npm run test:studio`): it resolves
    // `vizfootprint-ui` to the built package, joins StoryDeck to the session, and keeps its own gate.
    exclude: [...configDefaults.exclude, 'studio/**'],
    // Q11 (docs/RESEARCH_STATE.md): the 10k-seeded-sim FDR tests
    // (spikes/x2-fdr/a2-batch-bh-wrong.test.ts) sit close enough to the 5s
    // vitest default under load to be the repo's one reproducible flake risk.
    // Codify a wider ceiling repo-wide. bench/x4/x4.test.ts already sets its
    // own much larger per-test timeout (240_000ms) and is unaffected.
    testTimeout: 30_000,
    // Coverage is enforced at 100% — a drop fails `npm run test:coverage`;
    // unreachable defensive arms carry documented `/* v8 ignore */` comments
    // at the site.
    coverage: {
      include: own('src/**', 'ui/src/**', 'demo/src/**', 'demo-agent/src/**', 'bridges/vega-lite/src/**'),
      // `include: ['src/**']` sweeps in the READMEs that sit beside the code
      // (this repo keeps a small one per feature folder). The v8 provider then
      // tries to parse each as JavaScript when it accounts for uncovered files
      // and prints a PARSE_ERROR stack per file — noise, never a failure. Only
      // source files can carry coverage, so name the ones that cannot.
      exclude: ['**/*.test.*', '**/*.coverage.helpers.*', '**/*.md'],
      thresholds: {
        statements: 100,
        branches: 100,
        functions: 100,
        lines: 100,
      },
    },
  },
});
