/**
 * A PAGE CAN ASK FOR A RECORD WITHOUT AN ENGINE. A bundler decides that, so a bundler is asked, as in
 * `../calculations/engine/firstDownload.test.ts`: everything that `vizfootprint/record` reaches, at once or later, is this library's own
 * code and foottrace.
 */
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { expect, it } from 'vitest';

it('the door reaches foottrace and no other package: no FootPrintJS, and no DuckDB', async () => {
  const { metafile: { inputs, outputs } } = await build({
    absWorkingDir: fileURLToPath(new URL('../../', import.meta.url)), entryPoints: ['src/record/index.ts'], bundle: true, format: 'esm',
    platform: 'browser', outdir: 'record', write: false, metafile: true, logLevel: 'silent',
  });
  const packages = Object.keys(inputs).flatMap((file) => /(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(file)?.[1] ?? []);
  expect([...new Set(packages)]).toEqual(['foottrace']);
  expect(Object.values(outputs).flatMap(({ imports }) => imports)).toEqual([]); // and nothing is left for the page to find
});
