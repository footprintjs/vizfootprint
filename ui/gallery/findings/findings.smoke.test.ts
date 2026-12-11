// @vitest-environment node
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';
import type * as Fixture from './chart.fixture.js';

declare const chart: typeof Fixture;
const chrome = process.env['VZF_CHROME'];
it.skipIf(chrome !== undefined && !existsSync(chrome))('a physical click inside the outlined bar still selects its category', async () => {
  const entry = fileURLToPath(new URL('./chart.fixture.ts', import.meta.url));
  const bundle = await build({ entryPoints: [entry], bundle: true, write: false, format: 'iife', globalName: 'chart', jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' } });
  const browser = await chromium.launch({ executablePath: chrome });
  try {
    const page = await browser.newPage();
    await page.setContent('<main></main>');
    await page.addStyleTag({ path: fileURLToPath(new URL('../../src/styles.css', import.meta.url)) });
    await page.addScriptTag({ content: bundle.outputFiles[0]!.text });
    await page.evaluate(() => chart.mount());
    const outline = page.locator('g[data-annotation-id="one"] rect');
    const box = await outline.boundingBox();
    expect(box).toBeTruthy();
    const x = box!.x + box!.width / 2, y = box!.y + box!.height / 2;
    expect(await page.evaluate(([a,b]) => document.elementFromPoint(a!,b!)?.closest('svg')?.classList.contains('vzf-bar'), [x,y])).toBe(true);
    await page.mouse.click(x, y);
    expect(await page.evaluate(() => chart.emissions.map(e => e.rawValue))).toEqual(['North']);
    expect(await page.getByText('Agent · Larger group').first().isVisible()).toBe(true);
    // Sensitivity control: enabling hit testing on the overlay diverts the same physical click.
    await page.locator('svg:has(g[data-annotation-id])').evaluate(svg => { (svg as SVGSVGElement).style.pointerEvents = 'all'; });
    await page.mouse.click(x, y);
    expect(await page.evaluate(() => chart.emissions.map(e => e.rawValue))).toEqual(['North']);
  } finally { await browser.close(); }
});
