// Some server test runners parse even synchronous ESM as CommonJS. Build
// only the stateless recipe and proposal entry from the same compiled code.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import * as esm from '../dist/dashboardCharts/index.js';

const { metafile } = await build({
  entryPoints: ['dist/dashboardCharts/index.js'],
  outfile: 'dist/dashboardCharts/index.cjs',
  bundle: true, format: 'cjs', platform: 'node', target: 'node22',
  packages: 'external', metafile: true,
});
for (const output of Object.values(metafile.outputs)) {
  assert.deepEqual(output.imports, [], 'Chart proposals must load without a host dependency');
}
const cjs = createRequire(import.meta.url)('vizfootprint/dashboard-charts');
assert.deepEqual(Object.keys(cjs).sort(), Object.keys(esm).sort());
assert.deepEqual(cjs.CHART_REFUSALS, esm.CHART_REFUSALS);
for (const goal of ['compare', 'correlation', 'distribution', 'remove']) {
  assert.equal(cjs.chartWhy(goal), esm.chartWhy(goal));
}
