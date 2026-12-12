// Run node test/native-mark-browser/selection.mjs after building core, UI and Studio.
// --source uses local UI and Studio entries against the built core.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';

const source = process.argv.includes('--source');
const bundle = await build({
  entryPoints: ['test/native-mark-browser/selection.jsx'], jsx: 'automatic',
  bundle: true, format: 'esm', minify: true, write: false, external: ['@duckdb/duckdb-wasm'],
  alias: source ? {
    'vizfootprint-studio/desk': resolve('studio/src/desk/index.ts'),
    'vizfootprint-ui/pointer': resolve('ui/src/pointer/index.ts'),
    'vizfootprint-ui/editor': resolve('ui/src/editor/index.ts'),
    'vizfootprint-ui/story': resolve('ui/src/story/index.ts'),
    'vizfootprint-ui': resolve('ui/src/index.ts'),
  } : {},
});
const css = readFileSync(source ? 'ui/src/styles.css' : new URL(import.meta.resolve('vizfootprint-ui/styles.css')), 'utf8');
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  for (const width of [1280, 375]) {
    const page = await browser.newPage({ viewport: { width, height: 812 }, isMobile: width === 375, hasTouch: width === 375 });
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0"><main></main>');
    await page.addStyleTag({ content: css });
    await page.addScriptTag({ type: 'module', content: bundle.outputFiles[0].text });
    const strip = page.locator('[data-vzf="selection-chips"]');
    const button = name => strip.getByRole('button', { name, exact: true });
    // The phone can scroll between cells. Only their horizontal positions may change.
    const boxes = () => page.locator('[data-vzf="cockpit-charts"], .vzf-chart-frame').evaluateAll(elements =>
      elements.map(el => {
        const { y, width, height } = el.getBoundingClientRect();
        return [y, width, height];
      }));
    const bar = page.getByRole('button', { name: 'select A (2)' });
    const line = page.locator('svg.vzf-line');
    await line.waitFor();
    await bar.waitFor();
    const empty = button('No active selections');
    await empty.waitFor();
    const initial = await boxes();
    assert.equal(initial.length, 3);
    const stable = async () => {
      assert.deepEqual(await boxes(), initial);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    };
    await bar.click();
    await button('In force, 1 selection').waitFor();
    await stable();
    assert.equal(await button('Clear all').count(), 0);
    await line.scrollIntoViewIfNeeded();
    const [start, end, y] = await line.evaluate(svg => {
      const dots = svg.querySelectorAll('.vzf-line-dot');
      const box = svg.getBoundingClientRect();
      return [dots[0].getBoundingClientRect().left, dots[2].getBoundingClientRect().right, box.y + box.height / 2];
    });
    await page.mouse.move(start, y);
    await page.mouse.down();
    await page.mouse.move(end, y, { steps: 8 });
    await page.mouse.up();
    const toggle = button('In force, 2 selections');
    await toggle.waitFor();
    await stable();
    const details = strip.getByRole('region', { name: 'Selection details' });
    assert.match(await details.innerText(), /2026-03-07 10:20:30 – 12:20:30 UTC/);
    await toggle.press('Enter');
    assert.match(await details.innerText(), /2026-03-07T10:20:30\.000Z – 2026-03-07T12:20:30\.000Z/);
    await stable();
    await details.press('Escape');
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert(await toggle.evaluate(el => el === document.activeElement));
    assert.equal(await page.evaluate(() => window.clearTarget(['trend'])), 'selection-clear');
    assert.equal(await page.evaluate(() => window.clearTarget('all')), 'selection-clear-all');
    await stable();
    await button('Clear all').press('Enter');
    await empty.waitFor();
    await stable();
    // Clear all is one commit. One step back must restore both selections.
    const rail = page.getByRole('slider', { name: 'Step in view' });
    assert.equal(await rail.getAttribute('aria-valuenow'), '3');
    await rail.press('ArrowLeft');
    await toggle.waitFor();
    await stable();
    await rail.press('ArrowRight');
    await empty.waitFor();
    await stable();
    assert.deepEqual(errors, []);
    console.log({ chromium: browser.version(), width, source, initial });
    await page.close();
  }
} finally {
  await browser.close();
}
