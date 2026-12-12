// After building core and UI, run node test/native-mark-browser/run.mjs.
// Pass --source to use the local UI sources against the built core.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';

const source = process.argv.includes('--source');
const bundle = await build({
  entryPoints: ['test/native-mark-browser/charts.jsx'], jsx: 'automatic',
  bundle: true, format: 'esm', minify: true, write: false, external: ['@duckdb/duckdb-wasm'],
  alias: source ? {
    'vizfootprint-ui/pointer': resolve('ui/src/pointer/index.ts'),
    'vizfootprint-ui': resolve('ui/src/index.ts'),
  } : {},
});
const css = readFileSync(source ? 'ui/src/styles.css' : new URL(import.meta.resolve('vizfootprint-ui/styles.css')), 'utf8');
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const results = { chromium: browser.version(), source, tests: [], frames: [] };
  for (const width of [1280, 375]) {
    const page = await browser.newPage({ viewport: { width, height: 812 }, isMobile: width === 375, hasTouch: width === 375 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><main class="vzf"></main>');
    await page.addStyleTag({ content: css });
    await page.addScriptTag({ type: 'module', content: bundle.outputFiles[0].text });
    assert.equal(await page.evaluate(() => innerWidth), width);
    const tests = await page.evaluate(() => window.verify());
    results.tests.push(...tests.map(row => ({ width, ...row })));
    const frame = await page.evaluate(() => window.verifyFrames());
    results.frames.push({ width, ...frame });
    assert.deepEqual(frame, {
      kinds: ['bar', 'frame', 'line', 'line'], noParent: true, missingLayer: true,
      charts: ['Base', 'Top', 'Groups'], leaked: false,
      overlap: true, baseHit: 'shown', topHit: 'shown', hidden: 'not-seen', grouped: 'shown',
      emitted: 0, selected: 2, packet: 'full', next: 'delta',
      retired: 'refresh_context', revoked: 'refresh_context',
    });
    await page.close();
    assert.deepEqual(errors, []);
  }
  console.log(JSON.stringify(results, null, 2));
  assert.equal(results.tests.length, 16);
  for (const row of results.tests) {
    assert(row.shown === 'shown' && row.exactHit && row.emitted === 0 && !row.leaked && row.covered === 'not-seen', JSON.stringify(row));
  }
} finally {
  await browser.close();
}
