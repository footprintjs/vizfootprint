// @vitest-environment node
import { readFileSync, existsSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { chromium, type Browser } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { VizScatter } from '../src/charts/VizScatter.js';

const chrome = process.env['VZF_CHROME'];
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const words = 'Budget goal: 40k to 50k (touches the edge of the y axis)';

describe.skipIf(chrome !== undefined && !existsSync(chrome))('a reference at the edge of a fixed scatter axis', () => {
  let browser: Browser;
  beforeAll(async () => { browser = await chromium.launch({ executablePath: chrome }); });
  afterAll(async () => { await browser?.close(); });

  it.each([320, 560])('keeps the full label within a %i px chart', async width => {
    const page = await browser.newPage();
    try {
      const data = [20_000, 30_000, 40_000].map((y, x) => ({ id: String(x), x, y }));
      const markup = renderToStaticMarkup(<VizScatter width={width} height={340} data={data}
        domain={{ y: [20_000, 40_000], yTarget: { label: 'Budget goal', range: [40_000, 50_000] } }} />);
      await page.setContent('<main class="vzf">' + markup + '</main>');
      await page.addStyleTag({ content: css });
      const label = page.locator('.vzf-y-target-label');
      expect(await label.textContent()).toBe(words);
      expect(await page.locator('svg[aria-label]').getAttribute('aria-label')).toContain(words);
      const lines = await label.evaluate(el => {
        const svg = el.closest('svg')!.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(el);
        return Array.from(range.getClientRects(), line => ({
          inside: line.left >= svg.left && line.right <= svg.right && line.top >= svg.top && line.bottom <= svg.bottom,
          height: line.height,
        }));
      });
      expect(lines.length).toBeGreaterThanOrEqual(width === 320 ? 2 : 1);
      expect(lines.every(line => line.inside && line.height > 0)).toBe(true);
      expect(await page.locator('.vzf-y-target').count()).toBe(0);
    } finally {
      await page.close();
    }
  });
});
