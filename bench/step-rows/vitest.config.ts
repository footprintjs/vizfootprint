import { defineConfig } from 'vitest/config';
import { vizfootprintAliases } from '../../vitest.alias.mjs';

// The step-phrase read timing: run on purpose (`npm run bench:step-rows`), never in the suite — its work
// grows with the row count, which a test may not do (BUILD-RULES 4a).
export default defineConfig({
  resolve: { alias: vizfootprintAliases, dedupe: ['react', 'react-dom'] },
  test: {
    root: new URL('../..', import.meta.url).pathname,
    include: ['bench/step-rows/*.timing.tsx'],
    environment: 'jsdom',
    testTimeout: 600_000,
  },
});
