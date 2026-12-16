// @vitest-environment node
/**
 * A REAL FINGER ON A CHART, in a browser that scrolls: which drags the page keeps and which the chart reads
 * (`data-vzf-drag`, the stylesheet's `touch-action`), and that a drag the page takes over selects nothing and
 * clears nothing. The attribute itself is pinned chart by chart in `fingerDrag.test.tsx`.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

declare const landed: { readonly rawValue: unknown }[];

type Point = { readonly x: number; readonly y: number };
let browser: Awaited<ReturnType<typeof chromium.launch>>;
let page: Awaited<ReturnType<typeof browser.newPage>>;
let bundle: string;

beforeAll(async () => {
  const built = await build({
    stdin: {
      loader: 'tsx', resolveDir: fileURLToPath(new URL('.', import.meta.url)),
      contents: `
        import { createRoot } from 'react-dom/client';
        import { flushSync } from 'react-dom';
        import { useState } from 'react';
        import { VizBar } from './VizBar.js';
        import { VizHistogram } from './VizHistogram.js';
        import { VizLine } from './VizLine.js';
        import { VizScatter } from './VizScatter.js';
        window.landed = [];
        const land = (emission) => { landed.push(emission); };
        const size = { width: 300, height: 200 };
        // a line that draws the range the host holds, as a session's view does
        function Held() {
          const [range, setRange] = useState([2, 4]);
          const clauses = new Map(range === null ? [] : [['line', { clauseId: 'line', kind: 'interval', field: 'at', value: range }]]);
          return <VizLine viewId="line" dateField="at" data={[1, 2, 3, 4, 5].map((at) => ({ at, value: at }))} {...size}
            selection={{ resolve: 'crossfilter', selfClauseId: 'line', clauses }}
            onEmit={(emission) => { land(emission); setRange(emission.rawValue); }} />;
        }
        flushSync(() => createRoot(document.querySelector('main')).render(<>
          <section id="line"><Held /></section>
          <section id="bar"><VizBar data={['a', 'b', 'c'].map((category, i) => ({ category, count: i + 1 }))} {...size} onEmit={land} /></section>
          <section id="box"><VizScatter brushAxis="xy" data={[1, 2, 3].map((n) => ({ id: String(n), x: n, y: n }))} {...size} onEmit={land} /></section>
          <section id="shown"><VizHistogram data={[{ x0: 0, x1: 1, count: 2 }, { x0: 1, x1: 2, count: 3 }]} {...size} /></section>
          <div style={{ height: 2000 }} />
        </>));
      `,
    },
    bundle: true, write: false, format: 'iife', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' },
  });
  bundle = built.outputFiles[0]!.text;
  browser = await chromium.launch({ executablePath: process.env['VZF_CHROME'] });
});
afterAll(() => browser?.close());

beforeEach(async () => {
  await page?.close();
  page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 480 } });
  await page.setContent('<meta name="viewport" content="width=device-width"><main class="vzf"></main>');
  await page.addStyleTag({ content: readFileSync(new URL('../styles.css', import.meta.url), 'utf8') });
  await page.addScriptTag({ content: bundle });
});

/** One finger down in the middle of a chart, moved by `by`, and lifted: through the browser's own input, so it may scroll. */
async function drag(chart: string, by: Point): Promise<{ readonly scrolled: number; readonly landed: unknown[]; readonly band: string | null }> {
  const svg = page.locator(`#${chart} svg.vzf-chart`);
  await svg.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => scrollY);
  const box = (await svg.boundingBox())!;
  const from = { x: box.x + box.width / 2 - by.x / 2, y: box.y + box.height / 2 - by.y / 2 };
  const input = await page.context().newCDPSession(page);
  const at = (share: number): Point[] => [{ x: from.x + by.x * share, y: from.y + by.y * share }];
  await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
  for (let step = 1; step <= 10; step += 1) {
    await input.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(step / 10) });
    await page.waitForTimeout(16);
  }
  // the finger rests before it lifts, so the page is not thrown and stands still for the next one
  await page.waitForTimeout(150);
  await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(100);
  return page.evaluate(([chart, before]) => ({
    scrolled: Math.round(Math.abs(scrollY - (before as number))),
    landed: landed.map((emission) => emission.rawValue),
    band: document.querySelector(`#${chart as string} rect.vzf-brush`)?.getAttribute('width') ?? null,
  }), [chart, before] as const);
}

const UP = { x: 0, y: -80 };
const SIDEWAYS = { x: 120, y: 0 };

it('a finger that goes up over a line scrolls the page, and the range in force stays as it was', async () => {
  const band = await page.locator('#line rect.vzf-brush').getAttribute('width');
  const after = await drag('line', UP);
  expect(after.scrolled).toBeGreaterThan(40);
  expect(after).toMatchObject({ landed: [], band });
});

it('a finger that goes sideways over a line selects a range, and the page stays', async () => {
  const after = await drag('line', SIDEWAYS);
  expect(after.scrolled).toBe(0);
  expect(after.landed).toHaveLength(1);
  expect(after.landed[0]).toEqual([expect.any(Number), expect.any(Number)]);
});

it('a finger that goes up over a bar chart scrolls the page; sideways it selects the bars it crossed', async () => {
  const scrolled = await drag('bar', UP);
  expect(scrolled.scrolled).toBeGreaterThan(40);
  expect(scrolled.landed).toEqual([]);
  const crossed = await drag('bar', SIDEWAYS);
  expect(crossed.scrolled).toBe(0);
  expect(crossed.landed).toHaveLength(1);
});

it('a box is drawn both ways, so over it the page stays', async () => {
  const after = await drag('box', { x: 80, y: -80 });
  expect(after.scrolled).toBe(0);
  expect(after.landed).toHaveLength(1);
});

it('a chart that only shows leaves every finger to the page', async () => {
  const after = await drag('shown', UP);
  expect(after.scrolled).toBeGreaterThan(40);
  expect(after.landed).toEqual([]);
});
