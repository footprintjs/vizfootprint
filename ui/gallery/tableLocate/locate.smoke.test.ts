// @vitest-environment node
/**
 * A TABLE ROW'S PLACE IS A CELL IN VIEW, in real headless Chromium, where the
 * table is laid out and scrolled as a person sees it. See README.md.
 *
 * | case                                                      | answer                                                                     |
 * |-----------------------------------------------------------|----------------------------------------------------------------------------|
 * | frame scrolled to the far right; ask r20 (below the frame) | scrolled down, not sideways; the middle is a cell of r20, in the frame, under no header |
 * | frame scrolled back to the left; ask r2                    | the middle is r2's first cell                                              |
 * | a press at the middle of the answer for r20                | r20 is selected, and nothing else                                          |
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as Fixture from './page.fixture.js';

declare const table: typeof Fixture;
const chrome = process.env['VZF_CHROME'];
const css = readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');
const VIEWPORT = { width: 800, height: 600 };

/** Two frames and a task: React has committed and run its effects. */
const settle = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 0)))));

/** Ask where row `id` is, and read what the page holds at the middle of the answer: the row and the column of the cell there, the frame's scroll, and whether the point is inside the frame's view and below its header. */
const ask = (page: Page, id: string) =>
  page.evaluate((asked) => {
    const place = table.locate(asked);
    const frame = document.querySelector<HTMLElement>('.vzf-table-scroll')!;
    if (!place.found || place.kind !== 'box') return { place, row: null, column: -1, inView: false, scrollTop: frame.scrollTop, scrollLeft: frame.scrollLeft };
    const x = place.box.left + place.box.width / 2;
    const y = place.box.top + place.box.height / 2;
    const hit = document.elementFromPoint(x, y);
    const cell = hit?.closest('td') ?? null;
    const rect = frame.getBoundingClientRect();
    const header = frame.querySelector('thead')!.getBoundingClientRect();
    const inView = x > rect.left + frame.clientLeft && x < rect.left + frame.clientLeft + frame.clientWidth && y > header.bottom && y < rect.top + frame.clientTop + frame.clientHeight;
    return { place, row: cell?.parentElement?.getAttribute('aria-label') ?? hit?.tagName ?? null, column: cell === null ? -1 : [...cell.parentElement!.children].indexOf(cell), inView, scrollTop: frame.scrollTop, scrollLeft: frame.scrollLeft };
  }, id);

describe.skipIf(chrome !== undefined && !existsSync(chrome))('a table row is located at a cell a person can see, in a real browser', () => {
  let browser: Browser;
  let script: string;
  const errors: string[] = [];

  beforeAll(async () => {
    const bundle = await build({
      entryPoints: [fileURLToPath(new URL('./page.fixture.tsx', import.meta.url))],
      bundle: true, write: false, format: 'iife', globalName: 'table', jsx: 'automatic',
      define: { 'process.env.NODE_ENV': '"development"' },
    });
    script = bundle.outputFiles[0]!.text;
    browser = await chromium.launch({ executablePath: chrome });
  }, 120_000);
  afterAll(async () => { await browser?.close(); });

  async function open(): Promise<Page> {
    const page = await browser.newPage({ viewport: VIEWPORT });
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text()); });
    await page.setContent('<style>body{margin:0}</style><main class="vzf"></main>');
    await page.addStyleTag({ content: css });
    await page.addScriptTag({ content: script });
    await page.evaluate(() => table.mount());
    await settle(page);
    return page;
  }

  it('scrolled to the far right, a row below the frame: scrolled down and not sideways, its middle a cell of that row in view', async () => {
    const page = await open();
    try {
      const far = await page.evaluate(() => {
        const frame = document.querySelector<HTMLElement>('.vzf-table-scroll')!;
        frame.scrollLeft = frame.scrollWidth;
        return frame.scrollLeft;
      });
      expect(far).toBeGreaterThan(0);
      const seen = await ask(page, 'r20');
      expect(seen.place, JSON.stringify(seen)).toMatchObject({ found: true, kind: 'box' });
      expect(seen.row, JSON.stringify(seen)).toBe('row r20');
      expect(seen.column, JSON.stringify(seen)).toBeGreaterThan(0);
      expect(seen.inView, JSON.stringify(seen)).toBe(true);
      expect(seen.scrollTop).toBeGreaterThan(0);
      expect(seen.scrollLeft).toBe(far);
      expect(errors).toEqual([]);
    } finally { await page.close(); }
  });

  it('scrolled back to the left: the row\'s first cell', async () => {
    const page = await open();
    try {
      await page.evaluate(() => { document.querySelector<HTMLElement>('.vzf-table-scroll')!.scrollLeft = 0; });
      const seen = await ask(page, 'r2');
      expect(seen.row, JSON.stringify(seen)).toBe('row r2');
      expect(seen.column, JSON.stringify(seen)).toBe(0);
      expect(seen.inView, JSON.stringify(seen)).toBe(true);
      expect(errors).toEqual([]);
    } finally { await page.close(); }
  });

  it('a press at the middle of the answer selects that row, and only that row', async () => {
    const page = await open();
    try {
      await page.evaluate(() => { const frame = document.querySelector<HTMLElement>('.vzf-table-scroll')!; frame.scrollLeft = frame.scrollWidth; });
      const seen = await ask(page, 'r20');
      if (!seen.place.found || seen.place.kind !== 'box') throw new Error(JSON.stringify(seen));
      const { box } = seen.place;
      await page.mouse.click(box.left + box.width / 2, box.top + box.height / 2);
      await settle(page);
      expect(await page.evaluate(() => table.emitted.map((e) => e.rawValue))).toEqual(['r20']);
      expect(errors).toEqual([]);
    } finally { await page.close(); }
  });
});
