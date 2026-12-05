// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as Fixture from './frame.fixture.js';

declare const chart: typeof Fixture;
const chrome = process.env['VZF_CHROME'];
const css = readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');
const longName = 'Long series name across the entire narrow chart';

async function gesture(page: Page, x: number, y: number) {
  await page.mouse.click(x, y);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(18, y, { steps: 6 });
  await page.mouse.up();
  return page.evaluate(() => chart.received());
}

describe.skipIf(chrome !== undefined && !existsSync(chrome))('line-end captions on a mounted upper layer', () => {
  let browser: Browser;
  let script: string;
  beforeAll(async () => {
    const bundle = await build({ entryPoints: [fileURLToPath(new URL('./frame.fixture.ts', import.meta.url))],
      bundle: true, write: false, format: 'iife', globalName: 'chart', jsx: 'automatic',
      define: { 'process.env.NODE_ENV': '"production"' } });
    script = bundle.outputFiles[0]!.text;
    browser = await chromium.launch({ executablePath: chrome });
  });
  afterAll(async () => { await browser?.close(); });

  it.each([180, 520])('passes a tap and drag through the word to the same layer at %i px', async width => {
    const page = await browser.newPage();
    try {
      await page.setContent('<main class="vzf"></main>');
      await page.addStyleTag({ content: css });
      await page.addScriptTag({ content: script });
      await page.evaluate(w => chart.draw(w, true), width);
      const north = page.locator('[data-layer="over"] text.vzf-line-end-label').filter({ hasText: /^North$/ });
      const point = await north.evaluate(el => {
        const box = el.getBoundingClientRect();
        const path = document.querySelector<SVGPathElement>('[data-layer="under"] .vzf-line-path')!;
        const end = path.getPointAtLength(path.getTotalLength()).matrixTransform(path.getScreenCTM()!);
        const x = box.left + box.width / 2, y = end.y;
        return { x, y, withinText: y >= box.top && y <= box.bottom, hitsPath: document.elementFromPoint(x, y) === path };
      });
      expect(point).toMatchObject({ withinText: true, hitsPath: true });
      const on = await gesture(page, point.x, point.y);
      await page.evaluate(w => chart.draw(w, false), width);
      expect(on).toEqual(await gesture(page, point.x, point.y));
      expect(on).toMatchObject([
        { layer: 'under', emission: { encoding: { field: 'series', kind: 'point' }, rawValue: 'North' } },
        { layer: 'under', emission: { encoding: { field: 'step', kind: 'interval' } } },
      ]);
    } finally { await page.close(); }
  });

  it.each([180, 520])('fits complete captions in both writing directions at %i px', async width => {
    const page = await browser.newPage();
    try {
      await page.setContent('<main class="vzf"></main>');
      await page.addStyleTag({ content: css });
      await page.addScriptTag({ content: script });
      const boxes = async (dir: string) => page.evaluate(([w, direction]) => {
        document.querySelector('main')!.dir = direction;
        chart.draw(w, true);
        const svg = document.querySelector<SVGSVGElement>('[data-layer="over"] svg.vzf-line')!;
        const dots = [...svg.querySelectorAll<SVGCircleElement>('.vzf-line-dot')].map(el => el.cx.baseVal.value);
        const labels = [...svg.querySelectorAll<SVGTextElement>('.vzf-line-end-label')].filter(el => getComputedStyle(el).visibility === 'visible');
        return { description: svg.getAttribute('aria-description'), labels: labels.map(el => {
          const b = el.getBBox();
          return { name: el.textContent, x: b.x, width: b.width, fits: b.x >= Math.min(...dots) && b.x + b.width <= Math.max(...dots) };
        }) };
      }, [width, dir] as const);
      const ltr = await boxes('ltr');
      expect(ltr.description).toContain(longName);
      expect(ltr.labels.map(label => label.name)).toEqual(width === 180 ? ['North', 'South'] : ['North', 'South', longName]);
      expect(ltr.labels.every(label => label.fits)).toBe(true);
      expect(await boxes('rtl')).toEqual(ltr);
    } finally { await page.close(); }
  });
  it('keeps the complete name accessible when its glyph extends outside a tight slot', async () => {
    const page = await browser.newPage();
    try {
      await page.setContent('<main class="vzf"></main>');
      await page.addStyleTag({ content: css });
      await page.addScriptTag({ content: script });
      for (const width of [89, 180]) {
        await page.evaluate(w => chart.drawSingle(w, '🟡'), width);
        const label = page.locator('text.vzf-line-end-label');
        const box = await label.evaluate(el => {
          const b = (el as SVGTextElement).getBBox();
          return { x: b.x, visibility: getComputedStyle(el).visibility };
        });
        // Glyph overhang varies with the installed font. Assert the decision against its actual ink.
        expect(box.visibility).toBe(box.x < 52 ? 'hidden' : 'visible');
        expect(await page.locator('svg.vzf-line').getAttribute('aria-description')).toContain('🟡');
        if (width === 180) expect(box.visibility).toBe('visible');
      }
    } finally { await page.close(); }
  });

});
