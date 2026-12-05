// @vitest-environment node
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium, type Browser } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as Fixture from './chart.fixture.js';

declare const chart: typeof Fixture;
const chrome = process.env['VZF_CHROME'];

describe.skipIf(chrome !== undefined && !existsSync(chrome))('vertical brush in a letterboxed SVG', () => {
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

  it.each([[178, 298], [298, 178]])('reads data values from screen y %i to %i', async (from, to) => {
    const page = await browser.newPage();
    try {
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      // A 400 × 302 viewBox centered inside 400 × 502 has 100 px of letterboxing at each end.
      await page.setContent('<style>body{margin:0}svg{display:block;width:400px;height:502px}</style><main></main>');
      await page.addScriptTag({ content: script });
      await page.evaluate(() => chart.mount());
      await page.locator('svg.vzf-scatter').waitFor();
      await page.mouse.move(200, from);
      await page.mouse.down();
      await page.mouse.move(200, to);
      await page.mouse.up();
      expect(errors).toEqual([]);
      expect(await page.evaluate(() => chart.emissions)).toEqual([{ rawValue: [2.5,7.5], encoding: { kind:'interval', field:'price' } }]);
    } finally { await page.close(); }
  });
});
