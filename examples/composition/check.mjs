// Run from an installed consumer. Hold the real composition chunk until the fallback is checked.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, resolve } from 'node:path';

const require = createRequire(resolve('package.json'));
const { chromium } = require('playwright-core');
const { build } = require('esbuild');
const bundle = await build({
  stdin: { contents: readFileSync(new URL('host.jsx', import.meta.url), 'utf8'), loader: 'jsx', resolveDir: process.cwd() },
  bundle: true, minify: true, write: false, format: 'esm', jsx: 'automatic',
  splitting: true, outdir: 'memory', entryNames: 'entry',
});
const scripts = new Map(bundle.outputFiles.map(file => [basename(file.path), file.contents]));
const chunk = [...scripts.keys()].find(name => name.startsWith('compose-'));
assert.ok(chunk, 'composition must load separately');
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const { promise: pending, resolve: load } = Promise.withResolvers();
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 770 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const site = 'https://example.invalid/';
  const requested = page.waitForRequest(site + chunk);
  await page.route('**/*', async route => {
    const url = route.request().url();
    if (url === site) return route.fulfill({ contentType: 'text/html',
      body: '<!doctype html><meta charset="utf-8"><body class="vzf" style="margin:0"><main></main><script type="module" src="entry.js"></script>' });
    const file = url.slice(site.length);
    if (!url.startsWith(site) || !scripts.has(file)) return route.abort();
    if (file === chunk) await pending;
    return route.fulfill({ contentType: 'application/javascript', body: Buffer.from(scripts.get(file)) });
  });
  await page.goto(site, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ path: require.resolve('vizfootprint/ui/styles.css') });
  const read = () => page.evaluate(() => window.composition.read());
  const draw = update => page.evaluate(next => window.composition.draw(next), update);
  const receive = () => page.evaluate(() => window.composition.receive());
  const point = request => page.evaluate(req => window.composition.point(req), request);
  const partial = async () => {
    const screen = await read();
    assert.deepEqual(screen.charts.map(c => c.viewId), ['trips']);
    assert.equal(screen.omittedCharts, 2);
    await assert.rejects(receive(), /View unavailable/);
  };
  await Promise.all([requested, page.getByText('Loading comparison').waitFor()]);
  await partial();
  load();
  const observed = page.getByRole('group', { name: 'Observed', exact: true });
  const expected = page.getByRole('group', { name: 'Expected', exact: true });
  await observed.waitFor();
  assert.equal(await observed.locator('line').count(), 3);
  assert.equal(await observed.locator('circle').count(), 3);
  assert.equal(await expected.locator('path').count(), 4);
  const first = await receive();
  assert.equal(first.packet.kind, 'full');
  assert.deepEqual(first.descriptions, await read());
  assert.deepEqual(first.descriptions.charts.map(c => c.kind).sort(), ['bar', 'custom', 'custom']);
  assert.equal(first.descriptions.omittedCharts, 0);
  assert.equal(first.picture.marks.length, 7);
  assert.deepEqual(first.picture.charts.map(c => [c.title, c.omitted]), [['Observed', 1], ['Expected', 0]]);
  assert.ok(first.picture.marks.some(m => m.label === 'East' && m.measure === 0));
  assert.ok(!JSON.stringify(first).includes('route-'));
  console.log(browser.version(), 'shared provider, lazy load, two series, zero, missing value and guide passed');

  function north({ picture }, title) {
    const chart = picture.charts.find(c => c.title === title).chart;
    const mark = picture.marks.find(m => m.chart === chart && m.label === 'North').mark;
    return { snapshot: picture.snapshot, mark };
  }
  const ring = page.locator('.vzf-pointer-highlight:not([hidden])');
  async function shown(request, target) {
    assert.equal((await point(request)).display, 'shown');
    const [a, b] = await Promise.all([ring.boundingBox(), target.boundingBox()]);
    assert.ok(Math.abs(a.x + a.width / 2 - b.x - b.width / 2) < 2);
    assert.ok(Math.abs(a.y + a.height / 2 - b.y - b.height / 2) < 2);
  }
  const old = north(first, 'Expected');
  await shown(old, expected.locator('path').first());
  await draw({ north: 6 });
  assert.equal((await point(old)).reason, 'refresh_context');
  const second = await receive();
  assert.equal(second.packet.kind, 'delta');
  assert.deepEqual(second.packet.changed, []);
  assert.equal(second.measurements.kind, 'delta');
  assert.deepEqual(second.measurements.changes.map(m => [m.label, m.measure]), [['North', 6]]);
  assert.equal((await point(old)).reason, 'refresh_context');
  const updated = north(second, 'Observed');
  await shown(updated, observed.locator('circle').first());
  console.log('fixed-scale measurement delta, stale refusal, diamond and dot landing passed');

  const button = observed.getByRole('button', { name: 'North · 6 min' });
  await button.focus();
  assert.equal(await page.locator('[data-vzf-preview="viewer"]').count(), 2);
  await button.press('Enter');
  assert.equal(await button.getAttribute('aria-pressed'), 'true');
  const selected = await receive();
  assert.deepEqual(selected.packet.changed.map(c => c.chart.details.selected), ['North']);
  assert.deepEqual(selected.measurements.changes.map(m => m.outline), ['selected']);
  await draw({ width: 170 });
  assert.equal((await point(north(selected, 'Observed'))).reason, 'refresh_context');
  await partial();
  await draw({ width: 360 });
  assert.equal((await receive()).measurements.kind, 'full');

  // A tooltip or accessible name cannot replace a visible route label on a phone.
  const plot = page.getByRole('group', { name: /^Waiting time/ });
  const labels = () => plot.locator('text').evaluateAll(nodes => nodes.flatMap(node => {
    const outer = node.ownerSVGElement.getBoundingClientRect();
    const box = node.getBoundingClientRect();
    if (!node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) ||
        !box.width || !box.height || box.left < outer.left || box.right > outer.right ||
        box.top < outer.top || box.bottom > outer.bottom) return [];
    return [(node.textContent ?? '').trim()];
  }));
  await draw({ width: 240 });
  const narrow = await labels();
  console.log('240px visible plot text', narrow);
  await draw({ width: 360, forecasts: false });
  const empty = (await labels()).join(' ');
  console.log('No forecasts visible plot text', empty);
  assert.equal(await expected.locator('path').count(), 0);
  const surviving = await receive();
  assert.match(empty, /Expected/);
  assert.match(empty, /No values/);
  assert.match(empty, /4 omitted/);
  assert.deepEqual(surviving.picture.charts.map(c => [c.title, c.omitted]), [['Observed', 1], ['Expected', 4]]);
  assert.deepEqual(surviving.picture.marks.map(m => [m.label, m.measure]), [['North', 6], ['East', 0], ['South', 8]]);
  await shown(north(surviving, 'Observed'), observed.locator('circle').first());
  assert.match(narrow[0], /^1 omitted/);
  for (const name of ['Observed', 'Expected', 'North', 'South', 'East', 'West']) {
    assert.ok(narrow.includes(name), 'Missing visible label ' + name);
  }
  console.log('narrow category and layer names, empty series and live sibling pointing passed');
  await page.evaluate(() => window.composition.close());
  assert.deepEqual((await read()).charts, []);
  assert.equal((await read()).omittedCharts, 0);
  assert.deepEqual(errors, []);
  console.log('linked focus, keyboard selection, collapse, recovery and unmount passed');
} finally {
  load();
  await browser.close();
}
