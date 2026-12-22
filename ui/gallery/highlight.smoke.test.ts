// @vitest-environment node
/**
 * Playwright smoke over the HIGHLIGHT page — real headless Chromium. It holds
 * the one thing no markup test can see: THE PIXELS OF THE HATCH do not depend
 * on where a chart stands or on a scale near 1.
 *
 * The page's "hard places" draw one histogram (eight bins, seven not known)
 * three times in each theme: on a whole pixel, half a pixel down, and in a
 * `<ChartFrame>` whose box is 322.66 by 257.5px (drawn at 0.998 of its size).
 *
 * | at device scale 1 and 2, in each theme                              | a hatch at 45° (`8528557`)                       | held here                         |
 * |---------------------------------------------------------------------|--------------------------------------------------|-----------------------------------|
 * | the page really makes the three places                              | —                                                | tops at .0 and .5; a scale of 0.998 |
 * | mean luma of two hatched marks of ONE chart                         | up to 16 of 255 apart in the frame, at scale 1   | at most 2 apart                   |
 * | mean luma of two hatched marks of the three charts                  | 16 apart: the chart half a pixel down was faint  | at most 2 apart                   |
 * | a hatched mark against the known zero beside it                     | 33 on the faint chart                            | 40 or more apart                  |
 *
 * The numbers the hatch was chosen by are in `src/charts/share/README.md`;
 * this file keeps two placements of them from drifting.
 *
 * THE BROWSER IS LAUNCHED FOR GPU RASTER ({@link GPU_RASTER}). The uneven hatch
 * at 45° is a GPU raster defect: in Chromium's software raster, which the
 * headless shell uses by default, the old hatch passes every evenness line
 * below. In GPU raster this hatch reads 44.7 to 47.4 against the known zero; in
 * software raster at device scale 1 it reads 39.1 to 40.5 (a 1px line is drawn
 * lighter there), so a run that fell back to software raster fails the floor
 * of 40 and says so with its numbers. A hatch at half strength reads 19.4 to
 * 23.8 in both.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { chromium, type Browser } from 'playwright-core';
import { existsSync } from 'node:fs';
import { startGallery } from './serve.mjs';
import { readHatches, type HatchRead } from './hatchPixels.js';

const CHROME = process.env['VZF_CHROME']; // unset ⇒ playwright-core launches the headless shell it installed

/** GPU raster through SwiftShader, so the run needs no graphics card. */
const GPU_RASTER = ['--use-angle=swiftshader', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'];

const spread = (values: readonly number[]): number => Math.max(...values) - Math.min(...values);

describe.skipIf(CHROME !== undefined && !existsSync(CHROME))('the hatch of a part that is not known, in pixels (real headless Chromium)', () => {
  let handle: Awaited<ReturnType<typeof startGallery>>;
  let browser: Browser;

  beforeAll(async () => {
    handle = await startGallery({ port: 0, host: '127.0.0.1' });
    browser = await chromium.launch({ ...(CHROME !== undefined ? { executablePath: CHROME } : {}), headless: true, args: GPU_RASTER });
  }, 180_000);

  afterAll(async () => {
    await browser.close();
    await handle.close();
  });

  it.each([1, 2])('device scale %i: on a whole pixel, half a pixel down and at 0.998 of its size, every hatched mark has the same weight', async (deviceScaleFactor) => {
    const page = await browser.newPage({ viewport: { width: 1180, height: 900 }, deviceScaleFactor });
    const said: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') said.push(m.text());
    });
    page.on('pageerror', (e) => said.push(String(e)));
    await page.goto(`${handle.url}/highlight`);
    await page.waitForFunction(() => document.querySelectorAll('[data-hard-place] svg.vzf-chart').length === 6);
    const png = (await page.screenshot({ type: 'png', fullPage: true })).toString('base64');
    const reads: Record<string, HatchRead[]> = {};
    for (const mode of ['light', 'dark']) reads[mode] = await page.evaluate(readHatches, [png, `[data-hard-places="${mode}"] svg.vzf-chart`] as const);
    // every failure below prints all it read, so a run on another renderer says its own numbers
    const seen = `device scale ${deviceScaleFactor}: ${JSON.stringify(reads, (_key, value: unknown) => (typeof value === 'number' ? Math.round(value * 100) / 100 : value))}`;
    for (const mode of ['light', 'dark']) {
      const read = reads[mode]!;
      expect(read, seen).toHaveLength(3);
      const [whole, half, frame] = read as [HatchRead, HatchRead, HatchRead];
      // the page makes the three places it names
      expect([whole.top % 1, half.top % 1], seen).toEqual([0, 0.5]);
      expect([whole.scale, half.scale], seen).toEqual([1, 1]);
      expect(frame.scale, seen).toBeGreaterThan(0.997);
      expect(frame.scale, seen).toBeLessThan(0.9995);
      for (const chart of read) {
        expect([chart.hatched.length, chart.plain.length], seen).toEqual([7, 1]);
        // ONE strength inside a chart…
        expect(spread(chart.hatched), `${mode}: inside one chart; ${seen}`).toBeLessThanOrEqual(2);
        // …and the hatch is plainly there, on every mark
        for (const mean of chart.hatched) expect(Math.abs(mean - chart.plain[0]!), `${mode}: hatched against known zero; ${seen}`).toBeGreaterThanOrEqual(40);
      }
      // …and one strength wherever the chart stands
      expect(spread(read.flatMap((chart) => chart.hatched)), `${mode}: across the three places; ${seen}`).toBeLessThanOrEqual(2);
    }
    expect(said).toEqual([]);
    await page.close();
  });
});
