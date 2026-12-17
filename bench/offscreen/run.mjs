/** Run from the repository after building the package: node bench/offscreen/run.mjs */
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('measure.mjs', import.meta.url))],
  write: false, outdir: 'out', platform: 'browser', format: 'esm', bundle: true, splitting: true, minify: true,
  define: { 'process.env.NODE_ENV': '"production"' }, logOverride: { 'ignored-bare-import': 'silent' },
});
const files = new Map(outputFiles.map(file => ['/' + basename(file.path), file.text]));
const worker = new URL('./dense-worker.js', import.meta.resolve('vizfootprint/ui/dense'));
files.set('/dense-worker.js', await readFile(worker));

// Intercept every request. The shipped module worker and default URL run in Chromium.
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 720 } });
  const errors = [];
  let workers = 0;
  page.on('pageerror', error => errors.push(error));
  page.on('worker', () => { workers++; });
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Dense paint</title><body>' });
    const body = files.get(path);
    return body ? route.fulfill({ contentType: 'text/javascript', body }) : route.abort();
  });
  await page.goto('https://dense.test/');
  const cores = await page.evaluate(async () => {
    window.bench = await import('/measure.js');
    return navigator.hardwareConcurrency;
  });
  const warmups = 2, repeats = 9;
  console.log(JSON.stringify({ chromium: browser.version(), node: process.version, cores, warmups, repeats }));
  for (const n of [10_000, 50_000, 100_000]) {
    for (const workload of ['line', 'scatter']) {
      const before = workers;
      const rows = await page.evaluate(args => window.bench.compare(...args), [workload, n, warmups, repeats]);
      if (errors.length) throw errors[0];
      if (workers !== before + 1) throw Error('Expected one worker for the entire chart lifetime');
      for (const row of rows) console.log(JSON.stringify(row));
    }
  }
} finally {
  await browser.close();
}
