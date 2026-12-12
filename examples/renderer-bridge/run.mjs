/** Run from an isolated installed directory. See README.md. No server or live services required. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';

const html = readFileSync('page.html', 'utf8');
const css = readFileSync(new URL(import.meta.resolve('vizfootprint-ui/styles.css')), 'utf8');
const size = bytes => ({ bytes: Buffer.byteLength(bytes), gzip: gzipSync(bytes, { level: 9 }).length });

async function bundle(renderer, screen) {
  const { outputFiles } = await build({
    entryPoints: ['dashboard.js'], bundle: true, minify: true, write: false, jsx: 'automatic',
    external: ['@duckdb/duckdb-wasm'], // Optional lazy database is never called in this host.
    define: { WITH_SCREEN: JSON.stringify(screen) },
    alias: { 'example-renderer': resolve(renderer) },
  });
  return outputFiles[0].text;
}

async function checks(page) {
  const read = () => page.evaluate(() => window.demo.read());
  const before = await read();
  assert.equal(before.ok, true, JSON.stringify(before));
  assert.deepEqual(before.marks.map(m => [m.chart, m.label, m.measure, m.outline]),
    [19, 34, 23, 42, 7, 12, 4, 5].map((count, i) => [i < 4 ? 'c1' : 'c2', ['East','West','South','North'][i%4], count, 'none']));
  assert(!JSON.stringify(before).includes('private-'));
  const contextBytes = Buffer.byteLength(JSON.stringify(before));
  const west = page.locator('section').nth(1).locator('svg [role=button][aria-pressed]').nth(1);
  await page.locator('#read').press('Enter');
  assert.equal(await page.locator('output').textContent(), 'West had the most returns (12).');
  await page.locator('#point').press('Enter');
  assert.equal(await page.locator('output').textContent(), 'Highlighted. Selection unchanged.');
  assert(await west.evaluate(el => {
    const box = document.querySelector('.vzf-pointer-highlight:not([hidden])').getBoundingClientRect();
    return document.elementFromPoint(box.left + box.width/2, box.top + box.height/2) === el;
  }));
  assert.equal((await read()).marks.filter(m => m.outline !== 'none').length, 0);
  await west.press('Enter');
  assert.deepEqual((await read()).marks.filter(m => m.outline === 'selected').map(m => [m.chart, m.label]), [['c2','West']]);
  await west.press('Space');
  assert.equal((await read()).marks.filter(m => m.outline !== 'none').length, 0);

  const controls = await page.evaluate(async () => {
    const d = window.demo;
    const page = await d.read({ chart:'c2', offset:1, limit:2 });
    const old = await d.read();
    const point = ({ snapshot, marks }) => d.point(snapshot, marks[5].mark);
    d.update();
    const stale = await point(old);
    const fresh = await d.read();
    const cover = document.createElement('div');
    cover.style.cssText = 'position:fixed;inset:0;background:white;z-index:10000';
    document.body.append(cover);
    const obscured = await point(fresh);
    cover.remove();
    const granted = await d.read();
    d.revoke();
    const revoked = await point(granted);
    const denied = await d.read();
    d.restore();
    return {
      page: page.marks.map(m => m.measure), afterUpdate: fresh.marks[0].measure,
      stale: stale.reason, obscured: obscured.reason, revoked: revoked.reason, denied: denied.reason,
    };
  });
  assert.deepEqual(controls, { page:[12,4], afterUpdate:20, stale:'refresh_context', obscured:'not-seen', revoked:'refresh_context', denied:'unavailable' });
  return { contextBytes, point: 'c2 West', keys: ['Enter','Space'], ...controls };
}

async function timing() {
  const d = window.demo;
  const results = {};
  const check = value => { if (!value.ok) throw Error(value.reason); return value; };
  for (const operation of d.read ? ['read', 'point', 'redraw'] : ['redraw']) {
    const first = d.read && check(await d.read());
    const run = operation === 'read' ? async () => check(await d.read())
      : operation === 'point' ? async () => check(await d.point(first.snapshot, first.marks[5].mark))
      : () => { d.update(); return document.body.offsetHeight; };
    const samples = [];
    for (let i = 0; i < 35; i++) {
      const start = performance.now();
      for (let j = 0; j < 10; j++) await run();
      if (i >= 5) samples.push((performance.now() - start) / 10);
    }
    samples.sort((a,b) => a-b);
    results[operation] = { medianMs: +((samples[14] + samples[15]) / 2).toFixed(3), p95Ms: +samples[28].toFixed(3) };
  }
  return results;
}

const show = process.argv[2];
if (show) assert(['native', 'visx', 'highcharts'].includes(show));
const browser = await chromium.launch({
  headless: !show, ...(process.env.CHROME && { executablePath: process.env.CHROME }),
});
try {
  const results = { node: process.version, chromium: browser.version(), css: size(css), renderers: {} };
  for (const renderer of ['native.jsx', 'visx.jsx', 'highcharts.js']) {
    if (show && !renderer.startsWith(show + '.')) continue;
    const plain = await bundle(renderer, false);
    const script = await bundle(renderer, true);
    const page = await browser.newPage({ viewport: { width: 1050, height: 810 } });
    const errors = [];
    page.on('pageerror', error => { errors.push(String(error)); console.error(error); });
    let baseline;
    if (!show) {
      await page.setContent(html);
      await page.addStyleTag({ content: css });
      await page.addScriptTag({ content: plain });
      await page.evaluate(() => document.fonts.ready);
      baseline = (await page.evaluate(timing)).redraw;
      await page.goto('about:blank');
    }
    await page.setContent(html);
    await page.addStyleTag({ content: css });
    await page.addScriptTag({ content: script });
    await page.evaluate(() => document.fonts.ready);
    assert.deepEqual(errors, []);
    if (show) { await page.waitForEvent('close', { timeout: 0 }); break; }
    const controls = await checks(page);
    const timings = await page.evaluate(timing);
    const teardown = await page.evaluate(async () => {
      const d = window.demo;
      const pending = {};
      if (d.zoom) {
        d.zoom();
        const zoom = await d.read({ chart: 'c1' });
        pending.zoom = zoom.marks.map(m => m.label);
        pending.omitted = zoom.charts[0].omitted;
        d.pending();
        pending.beforeRedraw = (await d.read()).reason;
      }
      d.remove();
      const absent = await d.read();
      d.close();
      return { ...pending, unmounted: absent.reason, disposed: (await d.read()).reason };
    });
    assert.deepEqual(teardown, {
      ...(renderer === 'highcharts.js' && { zoom: ['West', 'South'], omitted: 2, beforeRedraw: 'unavailable' }),
      unmounted:'unavailable', disposed:'closed',
    });
    assert.deepEqual(errors, []);
    results.renderers[renderer] = { plain: size(plain), connected: size(script), controls, plainRedraw: baseline, timings, teardown };
    await page.close();
  }
  if (!show) console.log(JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
