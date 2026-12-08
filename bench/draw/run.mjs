/**
 * Draw-bench CLI — `npm run bench:draw` (or `node bench/draw/run.mjs`).
 *
 * Bundles `runner.ts` for Node with esbuild (the bench/layout trick: node cannot
 * import the TypeScript directly), runs it, and removes the bundle. The runner
 * writes `results/<date>.json` and `results/<date>.md`; README.md says what they
 * measure. Never part of the test run: it is slow and its numbers belong to the
 * machine that ran it.
 */
import { rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const bundle = path.join(here, 'runner.bundle.mjs');
await esbuild.build({
  entryPoints: [path.join(here, 'runner.ts')],
  bundle: true,
  outfile: bundle,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  packages: 'external',
});
try {
  const runner = await import(pathToFileURL(bundle).href);
  await runner.main();
} finally {
  rmSync(bundle, { force: true });
}
