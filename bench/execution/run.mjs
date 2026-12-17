import { record } from '../source.mjs';
/** From the repository root, after building core and UI: node bench/execution/run.mjs */
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const { outputFiles: [bundle] } = await build({
  entryPoints: [fileURLToPath(new URL('measure.mjs', import.meta.url))],
  platform: 'browser', format: 'esm', bundle: true, write: false, minify: true,
  define: { 'process.env.NODE_ENV': '"production"' }, logOverride: { 'ignored-bare-import': 'silent' },
});

// Serve the shipped worker entry and its actual module graph, with no mock transport.
const root = new URL('../../', import.meta.url);
const server = createServer(async ({ url }, response) => {
  if (url === '/') {
    response.writeHead(200, { 'Content-Type': 'text/html' });
    response.end('<!doctype html><title>Chart preparation</title>');
    return;
  }
  try {
    let js;
    if (url === '/dist/execution/browser/measure.js') js = bundle.contents;
    else if (/^\/dist\/(execution|interaction)\/(?:[\w-]+\/)*[\w-]+\.js$/.test(url)) js = await readFile(new URL('.' + url, root));
    if (js) {
      response.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'public, max-age=3600' });
      response.end(js);
      return;
    }
  } catch { /* let a missing build file fail the browser request */ }
  response.writeHead(404).end();
});

server.listen(0, '127.0.0.1');
await once(server, 'listening');
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error));
  await page.goto('http://127.0.0.1:' + server.address().port);
  const cores = await page.evaluate(async () => {
    window.bench = await import('/dist/execution/browser/measure.js');
    return navigator.hardwareConcurrency;
  });
  const repeats = 7;
  record({ chromium: browser.version(), node: process.version, cores, warmups: 1, repeats });
  for (const n of [10_000, 50_000, 100_000]) {
    for (const workload of ['ordered', 'shuffled', 'points']) {
      const rows = await page.evaluate(args => window.bench.compare(...args), [workload, n, repeats]);
      if (errors.length) throw errors[0];
      for (const row of rows) record(row);
    }
  }
} finally {
  await browser?.close();
  server.close();
}
