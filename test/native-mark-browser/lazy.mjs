// Run after building the packages. VIZ_CONSUMER can point at an isolated archive install.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';

const bundle = await build({
  stdin: {
    contents: readFileSync(new URL('lazy.jsx', import.meta.url), 'utf8'),
    resolveDir: resolve(process.env.VIZ_CONSUMER ?? '.'), loader: 'jsx', sourcefile: 'lazy.jsx',
  },
  bundle: true, splitting: true, format: 'esm', outdir: 'out', write: false,
  external: ['@duckdb/duckdb-wasm'], minify: true, jsx: 'automatic',
});
const files = new Map(bundle.outputFiles.map(file => [basename(file.path), file.contents]));
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const page = await browser.newPage();
  const errors = [];
  const requests = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.route('**/*', route => {
    const name = new URL(route.request().url()).pathname.slice(1);
    if (!name) return route.fulfill({ contentType: 'text/html', body: '<main></main><script type="module" src="/stdin.js"></script>' });
    if (!files.has(name)) return route.abort();
    requests.push(name);
    return route.fulfill({ contentType: 'text/javascript', body: Buffer.from(files.get(name)) });
  });
  await page.goto('https://charts.test/');
  assert.deepEqual(await page.evaluate(() => window.probe.names()), []);
  const bars = () => requests.filter(name => name.startsWith('bar-'));
  assert.equal(bars().length, 0);
  await page.evaluate(() => window.probe.first());
  await page.waitForFunction(() => window.probe.names().length === 1);
  assert.equal(bars().length, 1);
  assert.deepEqual(await page.evaluate(() => window.probe.pair()), ['right']);
  assert.equal(await page.locator('svg').count(), 2);
  assert.deepEqual(await page.evaluate(() => window.probe.names()), ['left', 'right']);
  await page.evaluate(() => window.probe.close());
  assert.deepEqual(await page.evaluate(() => window.probe.names()), []);
  assert.deepEqual(errors, []);
  console.log(browser.version(), 'Registered 0 → 1 → 2 → 0. Only right changed.', requests);
} finally {
  await browser.close();
}
