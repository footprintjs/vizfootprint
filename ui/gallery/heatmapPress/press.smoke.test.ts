// @vitest-environment node
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium, type Browser } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as Fixture from './chart.fixture.js';

declare const chart: typeof Fixture;
const chrome = process.env['VZF_CHROME'];

describe.skipIf(chrome !== undefined && !existsSync(chrome))('a heatmap cell pressed in a browser', () => {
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

  it('lands the bucket as the bins count it, outlines the cell in force, and a press on it clears', async () => {
    const page = await browser.newPage();
    try {
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.setContent('<style>body{margin:0}svg{display:block;width:420px;height:240px}</style><main></main>');
      await page.addScriptTag({ content: script });
      await page.evaluate(() => chart.mount());
      const first = page.locator('[data-cell="0|Formal"]');
      await first.waitFor();
      await first.click();
      expect(await page.evaluate(() => chart.emissions.at(-1))).toEqual({ rawValue: [[0, { exclusive: 50 }], 'Formal'], encoding: { kind: 'cell', fields: ['price', 'kind'] } });
      await page.locator('rect.vzf-heatcell.vzf-selected[data-cell="0|Formal"]').waitFor();
      expect(await first.getAttribute('aria-pressed')).toBe('true');
      // the keyboard path presses the same cell again: the cell clears
      await first.focus();
      await page.keyboard.press('Enter');
      expect(await page.evaluate(() => chart.emissions.at(-1))).toEqual({ rawValue: null, encoding: { kind: 'cell', fields: ['price', 'kind'] } });
      // the last column keeps its top edge
      await page.locator('[data-cell="50|Casual"]').click();
      expect(await page.evaluate(() => chart.emissions.at(-1))).toEqual({ rawValue: [[50, 100], 'Casual'], encoding: { kind: 'cell', fields: ['price', 'kind'] } });
      expect(errors).toEqual([]);
    } finally { await page.close(); }
  });
});
