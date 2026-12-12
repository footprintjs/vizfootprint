// Run node test/native-mark-browser/desk.mjs after building core, UI and Studio.
// --source tests Studio's public entry directly against the built core and UI.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';

const source = process.argv.includes('--source');
const bundle = await build({
  bundle: true, write: false, format: 'esm', jsx: 'automatic', minify: true,
  external: ['@duckdb/duckdb-wasm'],
  alias: source ? { 'vizfootprint-studio/dashboard-charts': resolve('studio/src/dashboardCharts/index.ts') } : {},
  stdin: { loader: 'jsx', resolveDir: process.cwd(), contents: `
    import { createRoot } from 'react-dom/client';
    import { buildChart } from 'vizfootprint/dashboard-charts';
    import { ChartFrame } from 'vizfootprint-ui';
    import { dashboardChartCells } from 'vizfootprint-studio/dashboard-charts';

    const fields = Array.from({ length: 8 }, (_, i) => ({ field: 'm' + i }));
    const hist = { id: 'hist', title: 'Wait time', goal: 'distribution', bins: 24, measure: { field: 'wait' } };
    const matrix = { id: 'matrix', title: 'Relationships', goal: 'correlation', fields };
    const times = Array.from({ length: 25 }, (_, wait) => ({ wait }));
    const rows = [1, 2, 3].map(n => Object.fromEntries(fields.map(({ field }, i) => [field, i === 7 ? -n : n])));
    window.emissions = [];
    const cells = dashboardChartCells([
      { recipe: hist, data: buildChart(hist, [...times, { wait: null }]) },
      { recipe: matrix, data: buildChart(matrix, rows) },
    ], () => ({ onEmit: e => window.emissions.push(e) }));
    createRoot(document.querySelector('main')).render(cells.map(cell =>
      <section id={cell.id} key={cell.id} style={{ display: 'flex', width: 540, height: 220 }}>
        <ChartFrame>{cell.render}</ChartFrame>
      </section>
    ));
  ` },
});
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const page = await browser.newPage({ viewport: { width: 720, height: 560 } });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setContent('<!doctype html><main class="vzf"></main>');
  await page.addStyleTag({ content: readFileSync(new URL(import.meta.resolve('vizfootprint-ui/styles.css')), 'utf8') });
  await page.addScriptTag({ type: 'module', content: bundle.outputFiles[0].text });

  // Click the painted bar. Its pointer handler uses a separate full-height hit column.
  const first = await page.locator('#hist .vzf-histbar').first().evaluate(bar => {
    const frame = bar.closest('.vzf-chart-frame').getBoundingClientRect();
    const note = document.querySelector('#hist [role="note"]');
    const box = bar.getBoundingClientRect();
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    return { width: frame.width, height: frame.height, x, y, bucket: document.elementFromPoint(x, y).getAttribute('data-bucket'),
      note: note.textContent, noteFits: note.getBoundingClientRect().bottom <= frame.bottom };
  });
  assert.deepEqual([first.width, first.height, first.bucket], [540, 220, '0']);
  await page.mouse.click(first.x, first.y);
  const emissions = await page.evaluate(() => window.emissions);
  assert.deepEqual(emissions, [{ encoding: { kind: 'interval', field: 'wait' }, rawValue: [0, { exclusive: 1 }] }]);
  assert.equal(first.note, '1 of 26 rows omitted');
  assert(first.noteFits);

  // Wheel over the table itself. Avoid locator.click(), which scrolls hidden targets into view.
  const frame = page.locator('#matrix .vzf-chart-frame');
  const region = frame.getByRole('region');
  assert.equal(await region.count(), 1);
  const explanation = await frame.locator('p').boundingBox();
  const last = page.locator('#matrix tbody tr:last-child td').first();
  const box = await region.boundingBox();
  assert((await last.boundingBox()).y > box.y + box.height);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 1200);
  await page.waitForFunction(() => {
    const cell = document.querySelector('#matrix tbody tr:last-child td');
    const rect = cell.getBoundingClientRect();
    const plot = cell.closest('[role="region"]').getBoundingClientRect();
    return rect.bottom <= plot.bottom && cell.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
  });
  const result = await last.evaluate(cell => {
    const rect = cell.getBoundingClientRect();
    const frame = cell.closest('.vzf-chart-frame').getBoundingClientRect();
    return { row: cell.parentElement.querySelector('th').textContent, r: Number(cell.querySelector('strong').title),
      fits: rect.top >= frame.top && rect.bottom <= frame.bottom, pageScroll: window.scrollY };
  });
  assert.deepEqual(result, { row: 'm7', r: -1, fits: true, pageScroll: 0 });
  await page.mouse.wheel(1200, 0);
  await page.waitForFunction(() => document.querySelector('#matrix [role="region"]').scrollLeft > 0);
  const scroll = await region.evaluate(el => ({ left: el.scrollLeft, top: el.scrollTop }));
  assert(scroll.left > 0 && scroll.top > 0);
  assert.deepEqual(await frame.locator('p').boundingBox(), explanation);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ chromium: browser.version(), source, first, emissions, matrix: result, scroll }, null, 2));
} finally {
  await browser.close();
}
