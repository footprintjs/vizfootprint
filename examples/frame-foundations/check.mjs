// Run in an installed consumer. All assets stay in memory.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(resolve('package.json'));
const { chromium } = require('playwright-core');
const { build } = require('esbuild');
const bundle = await build({
  stdin: { contents: readFileSync(new URL('host.jsx', import.meta.url), 'utf8'), loader: 'jsx', resolveDir: process.cwd() },
  bundle: true, minify: true, write: false, format: 'esm', jsx: 'automatic', external: ['@duckdb/duckdb-wasm'],
});
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', request => request.abort());
  await page.setContent('<body class="vzf" style="margin:0"><button>Start</button><main style="display:flex;flex-direction:column;width:0;height:330px"></main></body>');
  await page.addStyleTag({ path: require.resolve('vizfootprint-ui/styles.css') });
  await page.addScriptTag({ type: 'module', content: bundle.outputFiles[0].text });
  await page.waitForSelector('.vzf-chart-frame', { state: 'attached' });

  const resize = async (width, height = 330, cockpit = false) => {
    if (width) await page.setViewportSize({ width, height: 600 });
    await page.evaluate(([width, height, cockpit]) => {
      const host = document.querySelector('main');
      host.classList.toggle('vzf-cockpit-cell', cockpit);
      host.style.width = width + 'px';
      host.style.height = height + 'px';
    }, [width, height, cockpit]);
    await page.waitForFunction(([w,h]) => {
      const frame = document.querySelector('.vzf-frame');
      const box = document.querySelector('.vzf-chart-frame');
      return w && h ? frame?.offsetWidth === box.offsetWidth && frame?.offsetHeight === box.offsetHeight : !frame;
    }, [width, height], { timeout: 3000 });
    return page.evaluate(() => window.frameExample.read());
  };
  const read = () => page.evaluate(() => window.frameExample.measures());
  const point = picture => page.evaluate(p => window.frameExample.point(p), picture);
  const ring = page.locator('.vzf-pointer-highlight:not([hidden])');
  assert.deepEqual((await resize(0)).charts, []);
  const wide = await resize(720);
  assert.deepEqual(wide.charts.map(c => c.viewId).sort(), ['regions', 'sales']);
  assert.deepEqual(await resize(320), wide);
  for (const [width, height] of [[0, 330], [320, 0]]) {
    const before = await read();
    assert.equal((await point(before)).display, 'shown');
    assert.equal(await ring.count(), 1);
    assert.deepEqual((await resize(width, height)).charts, []);
    assert.equal(await ring.count(), 0);
    const restored = await resize(320);
    assert.deepEqual(restored.charts, wide.charts);
    assert.equal((await point(before)).reason, 'refresh_context');
    assert.equal((await point(await read())).display, 'shown');
  }
  console.log('F1', browser.version(), 'positive resize, width and height collapse, fresh registration and pointer passed');

  const cdp = await page.context().newCDPSession(page);
  const details = () => page.evaluate(() => window.frameExample.turn().charts.find(c => c.kind === 'frame').details);
  await page.evaluate(() => window.frameExample.weather(true));
  const note = page.locator('.vzf-frame-caption');
  const caution = await note.textContent();
  assert.match(caution, /Heights are not comparable/);
  for (const [width, cockpit] of [[720, false], [320, false], [320, true]]) {
    await resize(width, 330, cockpit);
    const size = await note.evaluate(el => ({
      visible: [el.clientWidth, el.clientHeight], required: [el.scrollWidth, el.scrollHeight],
    }));
    assert.deepEqual(size.visible, size.required);
    const box = await note.boundingBox();
    assert(box.x >= 0 && box.x + box.width <= width);
    const { nodes } = await cdp.send('Accessibility.getFullAXTree');
    assert(nodes.some(n => n.role?.value === 'group' && n.name?.value.includes(caution)));
    assert.deepEqual(await details(), {
      layers: 2, guide: 'per-layer', yScales: 'independent', caution,
      leftLayer: 'temp', leftField: 'temperature', leftUnit: '°C', rightLayer: 'rain', rightField: 'rainfall', rightUnit: 'mm',
    });
    console.log('F2', width, cockpit ? 'cockpit' : 'plain', size, 'full accessible caution and both units');
  }
  await page.evaluate(() => window.frameExample.weather(false));
  assert.equal(await note.count(), 0);
  assert.deepEqual(await details(), {
    layers: 2, guide: 'per-layer', yScales: 'shared',
    leftLayer: 'temp', leftField: 'temperature', leftUnit: '°C', rightLayer: 'feels', rightField: 'apparent', rightUnit: '°C',
  });
  console.log('F2 shared scale, no caution');

  await resize(320);
  for (const decorated of [false, true]) {
    await page.evaluate(on => window.frameExample.decorate(on), decorated);
    const bars = page.locator('.vzf-barrect');
    const [east, west] = await bars.evaluateAll(nodes => nodes.map(node => {
      const { x, y, width, height } = node.getBoundingClientRect();
      return [x + width / 2, y + height / 2];
    }));
    const shade = page.locator('[data-layer="shade"] rect');
    assert.equal(await shade.count(), Number(decorated));
    if (decorated) {
      const bounds = await shade.boundingBox();
      assert.deepEqual(await page.locator('[data-layer="shade"] svg *').evaluateAll(
        nodes => nodes.map(node => getComputedStyle(node).pointerEvents)), ['none', 'none']);
      for (const [x, y] of [east, west]) {
        assert(x > bounds.x && x < bounds.x + bounds.width && y > bounds.y && y < bounds.y + bounds.height);
      }
    }
    assert.equal(await page.evaluate(at => document.elementFromPoint(...at).closest('[data-layer]')?.dataset.layer, east), 'units');
    await page.mouse.click(...east);
    await page.mouse.down();
    await page.mouse.move(...west, { steps: 6 });
    await page.mouse.up();
    await page.getByRole('button', { name: 'Start' }).focus();
    await page.keyboard.press('Tab');
    assert(await bars.first().evaluate(el => el === document.activeElement));
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    const press = { encoding: { kind: 'point', field: 'region' }, rawValue: 'East' };
    const brush = { encoding: { kind: 'match', field: 'region' }, rawValue: { values: ['East', 'West'] } };
    assert.deepEqual(await page.evaluate(() => window.frameExample.events), [press, brush, press, press]);
    assert.equal((await point(await read())).display, 'shown');
    console.log('F3', decorated ? 'decorated' : 'plain', 'click, drag, Tab, Enter, Space and pointer passed');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
