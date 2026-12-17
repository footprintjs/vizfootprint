import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(resolve('package.json'));
const { chromium } = require('playwright-core');
const { build } = require('esbuild');
const bundle = await build({
  stdin: { contents: readFileSync(new URL('orders.jsx', import.meta.url), 'utf8'), loader: 'jsx', resolveDir: process.cwd() },
  bundle: true, minify: true, write: false, format: 'iife', globalName: 'orders', jsx: 'automatic',
  external: ['@duckdb/duckdb-wasm'], logOverride: { 'empty-import-meta': 'silent' },
});
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(5000);
  const site = 'https://example.invalid/';
  await page.route('**/*', route => route.request().url() === site
    ? route.fulfill({ contentType: 'text/html', body: '<!doctype html><main class="vzf"></main>' })
    : route.abort());
  await page.goto(site);
  await page.addStyleTag({ path: require.resolve('vizfootprint/ui/styles.css') });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const first = await page.evaluate(() => orders.start());
  const read = () => page.evaluate(() => orders.read());
  const receive = () => page.evaluate(() => orders.receive());
  const changed = async expected => {
    const update = await receive();
    assert.equal(update.kind, 'delta');
    assert.deepEqual(update.changed.map(c => c.chart.viewId).sort(), expected);
  };
  const check = async (bars, steps) => {
    await page.waitForFunction(n => document.querySelectorAll('section .vzf-barrect').length === n, bars);
    assert.equal(await page.evaluate(() => orders.steps()), steps);
    assert.equal(await page.locator('output').textContent(), 'All years · 6 orders');
    assert.deepEqual(errors, []);
  };
  await check(3, 1);
  const start = await read();
  assert.equal(start.charts.length, 3);
  assert.equal((await receive()).kind, 'full');
  const bin = page.locator('[data-bucket]').last();
  await bin.focus();
  assert.equal(await page.locator('[data-vzf-preview="viewer"]').count(), 3);
  assert.equal(await page.evaluate(() => orders.pointAtFirstBin()), true);
  assert.equal(await page.locator('[data-vzf-preview="guide"]').count(), 2);
  await page.evaluate(() => orders.endPoint());
  assert.equal(await page.locator('[data-vzf-preview="viewer"]').count(), 3);
  await check(3, 1);
  assert.deepEqual(await read(), start);
  await changed([]);
  console.log('A bin and two members, temporary guide, restored focus, unchanged context and history');

  await bin.press('Enter');
  await check(2, 2);
  const selected = await read();
  assert.notDeepEqual(selected.charts, start.charts);
  await changed(['details', 'sizes']);
  const year = page.getByRole('slider', { name: 'Year' });
  await year.press('ArrowRight');
  assert.equal(await year.getAttribute('aria-valuetext'), '2025 (preview)');
  await check(2, 2);
  assert.deepEqual(await read(), selected);
  await changed([]);
  await year.press('Enter');
  await check(1, 3);
  assert.notDeepEqual((await read()).charts, selected.charts);
  await changed(['details', 'sizes']);
  console.log('Three authorized charts, two changed per selection, no changes during previews');
  await page.evaluate(id => orders.seek(id), first);
  await check(3, 3);
  assert.equal(await year.getAttribute('aria-valuetext'), '2024');
  assert.deepEqual((await read()).charts, start.charts);
  await changed(['details', 'sizes']);
  await page.evaluate(() => orders.close());
  assert.deepEqual((await read()).charts, []);
  console.log('Detail bars 3 → 2 → 1 → 3, all-year count 6, history 1 → 2 → 3 → 3, replay and teardown');
} finally {
  await browser.close();
}
