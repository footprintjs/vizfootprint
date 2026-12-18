// Run from the built package root. The only origin is fulfilled here with installed files.
import assert from 'node:assert/strict';
import { cpus } from 'node:os';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { record } from '../source.mjs';

const { outputFiles: [bundle] } = await build({
  entryPoints: ['bench/execution/input-page.mjs'], bundle: true, format: 'esm', write: false, minify: true,
  define: { 'process.env.NODE_ENV': '"production"' }, logOverride: { 'ignored-bare-import': 'silent' },
});
const browser = await chromium.launch();
const deadline = setTimeout(() => { void browser.close(); }, 60_000);
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error));
  await page.route('**/*', route => {
    const { origin, pathname } = new URL(route.request().url());
    if (origin !== 'https://local.test') return route.abort();
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Interaction</title>' });
    if (pathname === '/input.js') return route.fulfill({ contentType: 'text/javascript', body: bundle.text });
    if (/^\/dist\/(execution|interaction)\/(?:[\w-]+\/)*[\w-]+\.js$/.test(pathname)) {
      return route.fulfill({ contentType: 'text/javascript', path: pathname.slice(1) });
    }
    return route.abort();
  });
  await page.goto('https://local.test/');
  const cores = await page.evaluate(async () => {
    window.bench = await import('/input.js');
    return navigator.hardwareConcurrency;
  });
  const passes = 7;
  record({ chromium: browser.version(), node: process.version, processor: cpus()[0].model, cores, passes, warmup: 1 });
  await page.mouse.move(40, 40);
  for (let pass = 0; pass <= passes; pass++) {
    for (const strategy of pass % 2 ? ['sliced', 'inline'] : ['inline', 'sliced']) {
      const started = page.waitForEvent('console', message => message.text() === 'job-start');
      const job = page.evaluate(strategy => window.bench.input(strategy), strategy);
      await started;
      await page.mouse.down();
      await page.mouse.up();
      const sample = await job;
      if (pass) record({ workload: 'input', pass, ...sample });
    }
  }
  const scatter = await page.evaluate(passes => window.bench.scatter(passes), passes);
  assert.equal(scatter.length, 2 * passes);
  assert.deepEqual(errors, []);
  for (const sample of scatter) record({ workload: 'scatter', ...sample });
} finally { clearTimeout(deadline); await browser.close(); }
