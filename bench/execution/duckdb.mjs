import { record } from '../source.mjs';
/** Exercise the actual browser WASM worker. Resolve every asset from the locked install. */
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';

const {
  outputFiles: [source],
} = await build({
  stdin: {
    contents: `import {buildDashboard} from 'vizfootprint/def'; globalThis.make = buildDashboard;`,
    resolveDir: process.cwd(),
  },
  platform: 'browser',
  bundle: true,
  format: 'esm',
  write: false,
});
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const requests = [];
  const workers = [];
  page.on('worker', (worker) => workers.push(new Promise((resolve) => worker.once('close', resolve))));
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.href === 'https://local.test/')
      return route.fulfill({
        contentType: 'text/html',
        body: '<script type="module" src="/test.js"></script>',
      });
    if (url.href === 'https://local.test/test.js')
      return route.fulfill({
        contentType: 'text/javascript',
        body: source.text,
      });
    const name = url.pathname.split('/').pop();
    if (!/^duckdb-(browser-)?(eh|mvp)(\.wasm|\.worker\.js)$/.test(name)) return route.abort();
    requests.push(name);
    return route.fulfill({
      path: resolve('node_modules/@duckdb/duckdb-wasm/dist', name),
      headers: { 'Access-Control-Allow-Origin': '*' },
      contentType: name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript',
    });
  });
  await page.goto('https://local.test/');
  const result = await page.evaluate(async () => {
    const app = globalThis.make(
      {
        actors: { signal: { actor: 'user' } },
        data: {
          a: { engine: 'wasm', rows: [{ x: 0 }] },
          b: { engine: 'wasm', rows: [{ x: 17 }] },
        },
      },
      { wasmLimits: { maxConcurrentOperations: 1, maxFallbackBytes: 0 } },
    );
    try {
      const view = app.createSession();
      const values = [];
      for (const table of ['b', 'a']) {
        const answer = await view.viewQuery({ table, columns: ['x'] });
        if (!answer.ok) throw new Error(app.notes.join(' ') + JSON.stringify(answer));
        values.push(answer.rows[0].x);
      }
      // All schemas are now warm. Only the first SELECT may enter the single slot.
      const [active, refused, find] = await Promise.all([
        view.viewQuery({ table: 'a', columns: ['x'] }),
        view.viewQuery({ table: 'b', columns: ['x'] }),
        view.findInView({ table: 'b', columns: ['x'], text: '17', from: 0, direction: 'forward' }),
      ]);
      if (!active.ok || refused.ok || find.ok) throw Error('Unexpected SQL admission');
      const fresh = await view.viewQuery({ table: 'b', columns: ['x'] });
      if (!fresh.ok) throw Error('SQL slot failed to reopen');
      values.push(fresh.rows[0].x);
      return { engines: app.engines, values, busy: [refused.engineReason, find.engineReason] };
    } finally {
      await app.close();
      await app.close();
    }
  });
  assert.deepEqual(result, { engines: { a: 'wasm', b: 'wasm' }, values: [17, 0, 17], busy: ['backend-busy', 'backend-busy'] });
  assert.equal(workers.length, 1);
  let timer;
  try {
    await Promise.race([
      workers[0],
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('Worker still active')), 5000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
  record({ chromium: browser.version(), requests, ...result, workersClosed: workers.length });
} finally {
  await browser.close();
}
