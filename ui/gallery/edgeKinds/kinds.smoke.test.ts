// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as Fixture from './page.fixture.js';

declare const shop: typeof Fixture;
declare const page: Awaited<ReturnType<typeof Fixture.open>>;
const chrome = process.env['VZF_CHROME'];
const css = readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');
const SIZES = [{ width: 640, height: 480 }, { width: 320, height: 240 }] as const;
const CASES = (['light', 'dark', 'forced colours'] as const).flatMap((theme) => SIZES.map((size) => ({ theme, size, name: `${theme}, ${size.width} by ${size.height}` })));

describe.skipIf(chrome !== undefined && !existsSync(chrome))('kinds of edges in a browser, one pixel to a pixel', () => {
  let browser: Browser;
  let script: string;
  beforeAll(async () => {
    const bundle = await build({ entryPoints: [fileURLToPath(new URL('./page.fixture.tsx', import.meta.url))],
      bundle: true, write: false, logLevel: 'error', format: 'iife', globalName: 'shop', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"development"' } });
    script = bundle.outputFiles[0]!.text;
    browser = await chromium.launch({ executablePath: chrome });
  }, 120_000);
  afterAll(async () => { await browser?.close(); }, 60_000);

  /** What is painted in a box of the page, as the brightness of each pixel next to that of the page itself. */
  async function inkIn(tab: Page, clip: { x: number; y: number; width: number; height: number }): Promise<readonly number[]> {
    const picture = (await tab.screenshot({ clip })).toString('base64');
    return tab.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const paint = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      paint.drawImage(image, 0, 0);
      const { data: seen } = paint.getImageData(0, 0, image.width, image.height);
      const light = Array.from({ length: seen.length / 4 }, (_, i) => (seen[4 * i]! + seen[4 * i + 1]! + seen[4 * i + 2]!) / 3);
      return light.map((each) => Math.abs(each - light[0]!));
    }, picture);
  }

  it.each(CASES)('shows four lines that differ, in the drawing as in the legend, and selects one by a press: $name', async ({ theme, size }) => {
    const tab = await browser.newPage({ viewport: { width: 700, height: 600 }, deviceScaleFactor: 1 });
    const said: string[] = [];
    tab.on('pageerror', (error) => said.push(error.message));
    tab.on('console', (message) => { if (message.type() === 'error') said.push(message.text()); });
    try {
      if (theme === 'forced colours') await tab.emulateMedia({ forcedColors: 'active', colorScheme: 'dark' });
      await tab.setContent(`<style>body{margin:16px}${css}</style><main></main>`);
      await tab.addScriptTag({ content: script });
      await tab.evaluate(async ([t, s]) => { Object.assign(window, { page: await shop.open(t, s) }); }, [theme === 'dark' ? 'dark' : 'light', size] as const);

      // the same computed line on an edge and on its entry: s0 by hand, s3 by machine, s5 overnight, s11 only planned
      const looks = () => tab.evaluate(() => {
        const look = (line: Element) => { const { strokeWidth, strokeDasharray, stroke } = getComputedStyle(line); return [strokeWidth, strokeDasharray, stroke].join(' '); };
        const edges = [...document.querySelectorAll('[data-edge] .vzf-net-edge path')].map(look);
        const entries = [...document.querySelectorAll('.vzf-net-kinds line')].map(look);
        return { edges: [0, 3, 5, 11].map((i) => edges[i]!), entries: entries.slice(0, 4) };
      });
      const { edges, entries } = await looks();
      expect(edges).toEqual(entries);
      expect(new Set(entries).size).toBe(4);

      // each swatch is really painted, also the thin one: a dash reaches the full ink, and between two dashes there is none
      const swatches = tab.locator('.vzf-net-kinds line'), gaps: number[] = [];
      for (let i = 0; i < 4; i++) {
        const box = (await swatches.nth(i).boundingBox())!;
        const ink = await inkIn(tab, { x: Math.round(box.x), y: Math.floor(box.y) - 2, width: 26, height: 5 });
        // without the first and the last column, where the ends of the line are rounded to a pixel
        const columns = Array.from({ length: 24 }, (_, x) => Math.max(...Array.from({ length: 5 }, (_unused, y) => ink[26 * y + x + 1]!)));
        expect(Math.max(...columns), `swatch ${i}`).toBeGreaterThan(130);
        gaps.push(columns.filter((c) => c < 30).length);
      }
      expect(gaps[0]).toBe(0);
      for (const gap of gaps.slice(1)) expect(gap).toBeGreaterThan(3);

      // the words can be read, and nothing of the legend leaves the frame
      const outside = await tab.evaluate(() => {
        const frame = document.querySelector('svg')!.getBoundingClientRect();
        return [...document.querySelectorAll('.vzf-net-kinds text, .vzf-net-kinds line')].filter((mark) => { const box = mark.getBoundingClientRect(); return box.right > frame.right + 1 || box.bottom > frame.bottom + 1; }).length;
      });
      expect(outside).toBe(0);
      const name = (await tab.locator('.vzf-net-kinds text').first().boundingBox())!;
      expect(Math.max(...await inkIn(tab, { x: Math.floor(name.x) - 1, y: Math.floor(name.y), width: Math.ceil(name.width) + 2, height: Math.ceil(name.height) }))).toBeGreaterThan(120);

      await tab.getByRole('button', { name: 'select By hand' }).click();
      await tab.locator('[data-edge] .vzf-selected').first().waitFor();
      expect(await tab.evaluate(() => page.sent)).toEqual([{ address: 'recipe~steps', emission: { rawValue: 'hand', encoding: { kind: 'point', field: 'how' } } }]);
      expect(await tab.locator('.vzf-net-edge-label').allTextContents()).toEqual(['s0', 's1', 's4', 's10']);
      // a line that is selected is thicker than any that is not, also where the selected one is a light one
      const width = (step: number) => tab.evaluate((i) => Number.parseFloat(getComputedStyle(document.querySelectorAll('[data-edge] .vzf-net-edge path')[i]!).strokeWidth), step);
      const [chosen, normal, light] = [await width(0), await width(3), await width(11)];
      await tab.getByRole('button', { name: 'select Only planned' }).click();
      await tab.locator('[data-edge]:last-child .vzf-selected').waitFor();
      const chosenLight = await width(11);
      expect([light, normal, chosenLight, chosen].every((each, i, all) => i === 0 || each >= all[i - 1]! + 0.7), JSON.stringify([light, normal, chosenLight, chosen])).toBe(true);
      expect(said).toEqual([]);
    } finally { await tab.close(); }
  });

  const MAPS = (['light', 'dark', 'forced colours'] as const).flatMap((theme) => [{ width: 860, height: 820 }, { width: 420, height: 340 }, { width: 300, height: 260 }].map((size) => ({ theme, size, name: `${theme}, ${size.width} by ${size.height}` })));
  it.each(MAPS)('keeps the legend under a map of boxes that scrolls, and both in the exported picture: $name', async ({ theme, size }) => {
    const tab = await browser.newPage({ viewport: { width: 900, height: 900 }, deviceScaleFactor: 1 });
    const said: string[] = [];
    tab.on('pageerror', (error) => said.push(error.message));
    tab.on('console', (message) => { if (message.type() === 'error') said.push(message.text()); });
    try {
      if (theme === 'forced colours') await tab.emulateMedia({ forcedColors: 'active', colorScheme: 'dark' });
      await tab.setContent(`<style>body{margin:16px}${css}</style><main></main>`);
      await tab.addScriptTag({ content: script });
      await tab.evaluate(async ([t, s]) => { Object.assign(window, { page: await shop.openMap(t, s) }); }, [theme === 'dark' ? 'dark' : 'light', size] as const);
      const parts = () => tab.evaluate(() => {
        const at = (what: string) => { const { left, top, width, height } = document.querySelector(what)!.getBoundingClientRect(); return { left, top, width, height }; };
        return { frame: at('.vzf-net-scroll'), legend: at('.vzf-net-below'), map: at('.vzf-net-picture') };
      });
      const { frame, legend, map } = await parts();
      expect(legend.top).toBeCloseTo(frame.top + frame.height, 0);
      expect(frame.height + legend.height).toBeCloseTo(size.height, 0);
      expect(legend.width).toBeCloseTo(size.width, 0);

      // every line on the map is the one its entry shows, and ends in an arrow at a box
      const [edges, entries] = await tab.evaluate(() => ['[data-edge] .vzf-net-edge path', '.vzf-net-below line'].map((what) => [...document.querySelectorAll(what)].map((line) => {
        const { strokeWidth, strokeDasharray, stroke } = getComputedStyle(line);
        return [strokeWidth, strokeDasharray, stroke].join(' ');
      })));
      expect([0, 3, 5, 11, 7, 2].map((i) => edges![i])).toEqual(entries);
      expect(new Set(entries).size).toBe(4);

      // each name can be read, and the map moves under a legend that stays
      const names = tab.locator('.vzf-net-below text');
      for (let i = 0; i < await names.count(); i++) {
        const box = (await names.nth(i).boundingBox())!;
        expect(box.x + box.width, `name ${i}`).toBeLessThanOrEqual(legend.left + legend.width);
        expect(Math.max(...await inkIn(tab, { x: Math.floor(box.x) - 1, y: Math.floor(box.y), width: Math.ceil(box.width) + 2, height: Math.ceil(box.height) })), `name ${i}`).toBeGreaterThan(110);
      }
      await tab.locator('.vzf-net-scroll').evaluate((el) => { el.scrollTo(60, 90); });
      const moved = await parts();
      expect(moved.legend).toEqual(legend);
      if (size.width < 860) expect([map.left - moved.map.left, map.top - moved.map.top].every((by) => by !== 0)).toBe(true);

      await tab.getByRole('button', { name: 'select Only planned' }).click();
      await tab.locator('[data-edge]:last-child .vzf-selected').waitFor();
      expect(await tab.evaluate(() => (window as unknown as { page: Awaited<ReturnType<typeof Fixture.openMap>> }).page.sent.length)).toBe(1);

      // the file holds all of the map and the legend under it, however little of the map the page shows
      const seen = await tab.evaluate(() => {
        document.body.innerHTML = (window as unknown as { page: Awaited<ReturnType<typeof Fixture.openMap>> }).page.file();
        const boxOf = (mark: Element) => { const { left, right, top, bottom } = mark.getBoundingClientRect(); return { left, right, top, bottom }; };
        const [whole] = document.querySelectorAll('body > svg > svg'), [drawing, under] = whole!.children;
        const nodes = [...drawing!.querySelectorAll('text')].filter((text) => ['flour', 'salt', 'toast'].includes(text.textContent!));
        const kinds = [...under!.querySelectorAll('text')].filter((text) => ['By hand', 'no kind given'].includes(text.textContent!));
        return { whole: boxOf(whole!), nodes: nodes.map(boxOf), kinds: kinds.map(boxOf) };
      });
      expect([seen.nodes.length, seen.kinds.length]).toEqual([3, 2]);
      for (const mark of [...seen.nodes, ...seen.kinds]) expect(mark.left >= seen.whole.left && mark.right <= seen.whole.right && mark.top >= seen.whole.top && mark.bottom <= seen.whole.bottom).toBe(true);
      expect(Math.min(...seen.kinds.map(({ top }) => top))).toBeGreaterThan(Math.max(...seen.nodes.map(({ bottom }) => bottom)));
      expect(said).toEqual([]);
    } finally { await tab.close(); }
  });

  // names in letters twice as wide, and more kinds than lines
  const MANY = ['パン屋の朝の仕事', '手', ...Array.from({ length: 10 }, (_, i) => `way ${i}`)];
  it.each([[1, 640], [1, 200], [2, 640], [2, 200]] as const)('keeps every word of the legend apart and inside its frame: text scale %s, %s pixels', async (textScale, width) => {
    const tab = await browser.newPage({ viewport: { width: 700, height: 900 }, deviceScaleFactor: 1 });
    try {
      await tab.setContent(`<style>body{margin:16px}${css}</style><main></main>`);
      await tab.addScriptTag({ content: script });
      const seen = await tab.evaluate(async ([scale, across, how]) => {
        await shop.open('light', { width: across, height: 300 }, { how, textScale: scale });
        const plain = ({ left, right, top, bottom }: DOMRect) => ({ left, right, top, bottom });
        const boxes = (what: string) => [...document.querySelectorAll(what)].map((mark) => ({ text: mark.textContent!, ...plain(mark.getBoundingClientRect()) }));
        return { frame: plain(document.querySelector('svg')!.getBoundingClientRect()), entries: boxes('.vzf-net-kinds > g'), rows: boxes('.vzf-legend-note tspan') };
      }, [textScale, width, MANY] as const);
      expect(seen.entries).toHaveLength(MANY.length);
      expect(seen.rows.map(({ text }) => text).join('')).toBe('12 kinds share the solid line');
      const all = [...seen.entries, ...seen.rows];
      for (const [i, a] of all.entries()) {
        expect(a.left >= seen.frame.left && a.right <= seen.frame.right && a.bottom <= seen.frame.bottom, `${a.text} is inside`).toBe(true);
        // a letter's box is taller than its ink, so two rows may touch by a part of that
        for (const b of all.slice(i + 1)) expect(Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3 * textScale, `${a.text} over ${b.text}`).toBe(false);
      }
    } finally { await tab.close(); }
  });
});
