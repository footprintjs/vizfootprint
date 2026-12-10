// @vitest-environment node
/**
 * A TABLE ROW'S PLACE IS A CELL IN VIEW, in real headless Chromium, where the
 * table is laid out and scrolled as a person sees it. See README.md.
 *
 * | case                                                      | answer                                                                     |
 * |-----------------------------------------------------------|----------------------------------------------------------------------------|
 * | frame scrolled to the far right; ask r20 (below the frame) | `scrolled-out`, and nothing scrolled; after `reveal`, scrolled down, not sideways, the middle a cell of r20 in the frame, under no header |
 * | frame scrolled back to the left; ask r2                    | the middle is r2's first cell                                              |
 * | a press at the middle of the answer for r20                | r20 is selected, and nothing else                                          |
 * | scrolled down: a row wholly under the stuck header cells   | `scrolled-out` (the `thead`'s own box has scrolled away; its `th` cells have not) |
 * | scrolled down: a row partly under them                      | its part below them; the middle is that row's cell, never a `th`; a press there selects that row and does not sort |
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
    // the header cells are what stick (`thead th { position: sticky }`), so their bottom is the header's on screen
    const headerBottom = Math.max(...[...frame.querySelectorAll('thead th')].map((th) => th.getBoundingClientRect().bottom));
    const inView = x > rect.left + frame.clientLeft && x < rect.left + frame.clientLeft + frame.clientWidth && y > headerBottom && y < rect.top + frame.clientTop + frame.clientHeight;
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

  it('scrolled to the far right, a row below the frame: scrolled-out and nothing moves; revealed, scrolled down and not sideways, its middle a cell of that row in view', async () => {
    const page = await open();
    try {
      const far = await page.evaluate(() => {
        const frame = document.querySelector<HTMLElement>('.vzf-table-scroll')!;
        frame.scrollLeft = frame.scrollWidth;
        return frame.scrollLeft;
      });
      expect(far).toBeGreaterThan(0);
      const out = await ask(page, 'r20');
      expect(out.place, JSON.stringify(out)).toMatchObject({ found: false, reason: 'scrolled-out' });
      expect(out.scrollTop).toBe(0);
      expect(out.scrollLeft).toBe(far);
      await page.evaluate(() => table.reveal('r20'));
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
      await page.evaluate(() => table.reveal('r20'));
      const seen = await ask(page, 'r20');
      if (!seen.place.found || seen.place.kind !== 'box') throw new Error(JSON.stringify(seen));
      const { box } = seen.place;
      await page.mouse.click(box.left + box.width / 2, box.top + box.height / 2);
      await settle(page);
      expect(await page.evaluate(() => table.emitted.map((e) => e.rawValue))).toEqual(['r20']);
      expect(errors).toEqual([]);
    } finally { await page.close(); }
  });

  it('scrolled down, a row under the stuck header cells: wholly under is scrolled-out; partly under is its part below them, and a press there selects the row and does not sort', async () => {
    const page = await open();
    try {
      // scroll down until one row stands across the header's bottom edge: then the row above it is wholly under the header
      const rows = await page.evaluate(() => {
        const frame = document.querySelector<HTMLElement>('.vzf-table-scroll')!;
        const headerBottom = (): number => Math.max(...[...frame.querySelectorAll('thead th')].map((th) => th.getBoundingClientRect().bottom));
        for (let top = 200; top < 400; top += 7) {
          frame.scrollTop = top;
          const edge = headerBottom();
          const all = [...frame.querySelectorAll('tbody tr')];
          const across = all.findIndex((tr) => { const r = tr.getBoundingClientRect(); return r.top < edge - 4 && r.bottom > edge + 4; });
          if (across > 0) {
            const thead = frame.querySelector('thead')!.getBoundingClientRect();
            return { covered: all[across - 1]!.getAttribute('aria-label')!.slice(4), across: all[across]!.getAttribute('aria-label')!.slice(4), edge, theadBottom: thead.bottom, scrollTop: frame.scrollTop };
          }
        }
        throw new Error('no row stands across the header');
      });
      // the case the stuck cells make: the thead's own box has scrolled up out of the frame, its cells have not
      expect(rows.theadBottom, JSON.stringify(rows)).toBeLessThan(rows.edge);
      const covered = await ask(page, rows.covered);
      expect(covered.place, JSON.stringify({ rows, covered })).toMatchObject({ found: false, reason: 'scrolled-out' });
      const seen = await ask(page, rows.across);
      expect(seen.place, JSON.stringify({ rows, seen })).toMatchObject({ found: true, kind: 'box' });
      expect(seen.row, JSON.stringify({ rows, seen })).toBe(`row ${rows.across}`);
      expect(seen.inView, JSON.stringify({ rows, seen })).toBe(true);
      expect(seen.scrollTop, 'asking moved the frame').toBe(rows.scrollTop);
      if (!seen.place.found || seen.place.kind !== 'box') throw new Error(JSON.stringify(seen));
      const { box } = seen.place;
      const sortBefore = await page.evaluate(() => [...document.querySelectorAll('thead th')].map((th) => th.getAttribute('aria-sort')));
      await page.mouse.click(box.left + box.width / 2, box.top + box.height / 2);
      await settle(page);
      expect(await page.evaluate(() => table.emitted.map((e) => e.rawValue))).toEqual([rows.across]);
      expect(await page.evaluate(() => [...document.querySelectorAll('thead th')].map((th) => th.getAttribute('aria-sort')))).toEqual(sortBefore);
      expect(errors).toEqual([]);
    } finally { await page.close(); }
  });
});
