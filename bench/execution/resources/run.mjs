import { record } from '../../source.mjs';
/** From the built checkout: node bench/execution/resources/run.mjs */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';

const here = name => new URL(name, import.meta.url);
const { outputFiles: [bundle] } = await build({
  entryPoints: [fileURLToPath(here('measure.mjs'))], bundle: true, write: false, format: 'esm', minify: true,
  define: { 'process.env.NODE_ENV': '"production"' }, logOverride: { 'ignored-bare-import': 'silent' },
});

// Cross-origin isolation enables only the test's checkpoint. All requests stay local.
const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };
const browser = await chromium.launch({ args: ['--enable-precise-memory-info'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error));
  await page.route('**/*', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ headers, contentType: 'text/html', body: '<!doctype html><title>Resources</title>' });
    let body;
    if (path === '/measure.js') body = bundle.text;
    else if (path === '/pause.mjs') body = await readFile(here('pause.mjs'));
    else if (/^\/dist\/(execution|interaction)\/(?:[\w-]+\/)*[\w-]+\.js$/.test(path)) body = await readFile(here('../../..' + path));
    else return route.abort();
    return route.fulfill({ headers, contentType: 'text/javascript', body });
  });
  await page.goto('https://dense.test/');
  await page.evaluate(async () => { window.probe = await import('/measure.js'); });
  const devtools = await page.context().newCDPSession(page);
  const output = [{ chromium: browser.version(), node: process.version, workload: 'shuffled bucket envelope' }];
  for (const mode of ['sync', 'inline', 'sliced', 'worker']) {
    await devtools.send('HeapProfiler.collectGarbage');
    output.push(await page.evaluate(m => window.probe.memory(m), mode));
  }
  for (const action of ['release', 'abort', 'supersede']) {
    output.push(await page.evaluate(a => window.probe.duringCompute(a), action));
  }
  if (errors.length) throw errors[0];
  for (const row of output) record(row);
} finally {
  await browser.close();
}
