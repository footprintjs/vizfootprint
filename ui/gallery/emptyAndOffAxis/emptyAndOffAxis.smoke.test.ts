// @vitest-environment node
/**
 * IN A REAL BROWSER: AN EMPTY CHART SAYS WHY AND DRAWS NO MADE-UP AXIS; A RANGE PAST THE DRAWN AXIS IS
 * REACHED, MOVED AND CLEARED BY THE KEYBOARD.
 *
 * Case | What is checked
 * a scatter with no rows | no tick text; the note says "nothing is drawn: no rows" and is laid out inside the chart; the chart's name says it
 * a scatter with a range past the axis | the marker is laid out inside the chart; Tab reaches the thumb; an arrow moves it in data units, said "beyond the drawn axis"; Enter lands the said value with the other bound exact; Delete clears
 * a histogram with a range past the axis | the thumb takes focus; two arrows inwards land a bucket edge, the far bound exact
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as Fixture from './chart.fixture.js';

declare const chart: typeof Fixture;
const chrome = process.env['VZF_CHROME'];

describe.skipIf(chrome !== undefined && !existsSync(chrome))('empty charts and ranges past the drawn axis', () => {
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

  const open = async (mount: 'mountEmpty' | 'mountOffAxis'): Promise<[Page, string[]]> => {
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setContent('<style>body{margin:0}svg{display:block}</style><main></main>');
    await page.addScriptTag({ content: script });
    await page.evaluate((name) => chart[name](), mount);
    return [page, errors];
  };

  it('a scatter with no rows draws no tick, and its note is inside the chart', async () => {
    const [page, errors] = await open('mountEmpty');
    try {
      await page.locator('svg.vzf-scatter').waitFor();
      expect(await page.locator('text.vzf-tick').count()).toBe(0);
      expect(await page.locator('svg.vzf-scatter').getAttribute('aria-label')).toContain('nothing is drawn: no rows');
      const note = page.locator('text.vzf-empty-note');
      expect(await note.locator('title').textContent()).toBe('nothing is drawn: no rows');
      const [box, svg] = await Promise.all([note.boundingBox(), page.locator('svg.vzf-scatter').boundingBox()]);
      expect(box!.x).toBeGreaterThanOrEqual(svg!.x);
      expect(box!.x + box!.width).toBeLessThanOrEqual(svg!.x + svg!.width);
      expect(box!.y + box!.height).toBeLessThanOrEqual(svg!.y + svg!.height);
      expect(errors).toEqual([]);
    } finally { await page.close(); }
  });

  it('a scatter’s range past the axis: the marker is inside the chart; Tab, an arrow, Enter, then Delete', async () => {
    const [page, errors] = await open('mountOffAxis');
    try {
      const scatter = page.locator('svg.vzf-scatter');
      await scatter.waitFor();
      const [marker, svg] = await Promise.all([scatter.locator('.vzf-brush-beyond').boundingBox(), scatter.boundingBox()]);
      expect(marker!.x + marker!.width).toBeLessThanOrEqual(svg!.x + svg!.width);
      expect(marker!.height).toBeGreaterThan(0);
      // the thumbs are the first tab stops on the page
      await page.keyboard.press('Tab');
      const from = scatter.locator('[data-edge="x-from"]');
      expect(await from.evaluate((el) => el === document.activeElement)).toBe(true);
      await page.keyboard.press('ArrowLeft');
      const text = await from.getAttribute('aria-valuetext');
      expect(text).toMatch(/, beyond the drawn axis$/);
      const now = Number(await from.getAttribute('aria-valuenow'));
      expect(now).toBeLessThan(60);
      await page.keyboard.press('Enter');
      await page.keyboard.press('Delete');
      expect(await page.evaluate(() => chart.emissions)).toEqual([
        { rawValue: [now, 70], encoding: { kind: 'interval', field: 'x' } },
        { rawValue: null, encoding: { kind: 'interval', field: 'x' } },
      ]);
      expect(errors).toEqual([]);
    } finally { await page.close(); }
  });

  it('a histogram’s range past the axis: two arrows inwards land a bucket edge, the far bound exact', async () => {
    const [page, errors] = await open('mountOffAxis');
    try {
      const histogram = page.locator('svg.vzf-histogram');
      await histogram.waitFor();
      const from = histogram.locator('[data-edge="x-from"]');
      await from.focus();
      // one stop at a time: the last edge (30), then the one before it
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('ArrowLeft');
      expect(Number(await from.getAttribute('aria-valuenow'))).toBe(20);
      await page.keyboard.press('Enter');
      expect(await page.evaluate(() => chart.emissions)).toEqual([{ rawValue: [20, 60], encoding: { kind: 'interval', field: 'x' } }]);
      expect(errors).toEqual([]);
    } finally { await page.close(); }
  });
});
