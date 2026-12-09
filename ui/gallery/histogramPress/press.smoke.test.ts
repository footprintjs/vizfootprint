// @vitest-environment node
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium, type Browser } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as Fixture from './chart.fixture.js';

declare const chart: typeof Fixture;
const chrome = process.env['VZF_CHROME'];

describe.skipIf(chrome !== undefined && !existsSync(chrome))('a histogram bar pressed in a browser', () => {
  let browser: Browser;
  let script: string;
  beforeAll(async () => {
    const bundle = await build({ entryPoints: [fileURLToPath(new URL('./chart.fixture.tsx', import.meta.url))],
      bundle: true, write: false, format: 'iife', globalName: 'chart', jsx: 'automatic',
      define: { 'process.env.NODE_ENV': '"production"' } });
    script = bundle.outputFiles[0]!.text;
    browser = await chromium.launch({ executablePath: chrome });
  });
  afterAll(async () => { await browser?.close(); });

  it('lands the bin rule as a range, draws the left-out end hollow, and keeps it left out when a key moves the other end', async () => {
    const page = await browser.newPage();
    try {
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.setContent('<style>body{margin:0}svg{display:block;width:420px;height:240px}</style><main></main>');
      await page.addScriptTag({ content: script });
      await page.evaluate(() => chart.mount());
      await page.locator('svg.vzf-histogram').waitFor();
      // the plot runs 0 … 100 across 30 … 390 px: 60 is inside the third bar, [50, 75)
      await page.mouse.click(30 + 0.6 * 360, 120);
      expect(await page.evaluate(() => chart.emissions.at(-1))).toEqual({ rawValue: [50, { exclusive: 75 }], encoding: { kind: 'interval', field: 'price' } });
      // the range in force: its top edge, 75, is drawn hollow, at 75's pixel
      const hollow = page.locator('circle.vzf-brush-excluded');
      await hollow.waitFor();
      expect(await hollow.count()).toBe(1);
      expect(Number(await hollow.getAttribute('cx'))).toBeCloseTo(30 + 0.75 * 360);
      expect(await page.locator('rect.vzf-brush').getAttribute('data-excludes')).toBe('high');
      // the keyboard: the left-out end says so, and moving the kept end keeps it left out
      expect(await page.locator('[data-edge="x-to"]').getAttribute('aria-valuetext')).toBe('less than 75');
      await page.locator('[data-edge="x-from"]').focus();
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('Enter');
      expect(await page.evaluate(() => chart.emissions.at(-1))).toEqual({ rawValue: [25, { exclusive: 75 }], encoding: { kind: 'interval', field: 'price' } });
      expect(errors).toEqual([]);
    } finally { await page.close(); }
  });
});
