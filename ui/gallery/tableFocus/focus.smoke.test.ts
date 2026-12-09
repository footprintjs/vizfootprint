// @vitest-environment node
/**
 * The table's ONE TAB STOP in real headless Chromium, where the browser's own
 * focus handling runs (jsdom has none of it: no focus moves on removal, no
 * blur on a click on the page). See README.md.
 *
 * | case                                                  | answer                                                                 |
 * |-------------------------------------------------------|------------------------------------------------------------------------|
 * | a row holds focus; the host's data drops it           | focus is on the row that took the stop (r4), the one row at tabindex 0 |
 * | focus put down on the page; the host drops that row   | focus stays on the page (`body`); one row at tabindex 0 (r4)           |
 * | Tab into the table, then ArrowDown ×2, Home, End      | r1, r2, r3, r1, r6: focus is where the keys say, one row at tabindex 0 |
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
/** Tall enough that the table, the buttons and the blank area all stay on screen: no point measured is scrolled. */
const VIEWPORT = { width: 600, height: 900 };

/** What holds focus, as a failure should say it: the element's tag, its row (by its accessible name) and its tabindex. */
const active = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    return { tag: el?.tagName ?? null, row: el?.getAttribute('aria-label') ?? (el?.id || null), tabindex: el?.getAttribute('tabindex') ?? null };
  });

/** Every row at `tabindex="0"`, by its name. */
const stops = (page: Page) => page.evaluate(() => [...document.querySelectorAll('tbody tr[tabindex="0"]')].map((tr) => tr.getAttribute('aria-label')));

/** A row's locator, by its id. */
const row = (page: Page, id: string) => page.locator(`tbody tr[aria-label^="row ${id}"]`);

/** Two frames and a task: React has committed the host's update and run its effects. */
const settle = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 0)))));

describe.skipIf(chrome !== undefined && !existsSync(chrome))('the table is one tab stop, and focus follows it, in a real browser', () => {
  let browser: Browser;
  let script: string;
  const errors: string[] = [];

  beforeAll(async () => {
    const bundle = await build({
      entryPoints: [fileURLToPath(new URL('./page.fixture.tsx', import.meta.url))],
      bundle: true, write: false, format: 'iife', globalName: 'table', jsx: 'automatic',
      // development React: it is what warns about a bad update or a duplicate key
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
    // a blank, unfocusable area below the table: a click there puts focus down on the page
    await page.setContent('<style>body{margin:0}#blank{height:300px}</style><main class="vzf"></main><div id="blank"></div>');
    await page.addStyleTag({ content: css });
    await page.addScriptTag({ content: script });
    await page.evaluate(() => table.mount());
    await settle(page);
    expect(await page.locator('tbody tr').count()).toBe(6);
    return page;
  }

  /** Every point measured stays inside the viewport. */
  async function onScreen(page: Page, selector: string): Promise<void> {
    const box = await page.locator(selector).boundingBox();
    expect(box, `${selector} has a box`).not.toBeNull();
    expect(box!.y >= 0 && box!.y + box!.height <= VIEWPORT.height, `${selector} on screen: ${JSON.stringify(box)}`).toBe(true);
  }

  it('a row holds focus and the host drops it: focus moves to the row that took the stop', async () => {
    const page = await open();
    try {
      await onScreen(page, 'tbody tr[aria-label^="row r6"]');
      await row(page, 'r3').focus();
      expect(await active(page)).toEqual({ tag: 'TR', row: 'row r3', tabindex: '0' });
      await page.evaluate(() => table.keep(['r1', 'r2', 'r4', 'r5', 'r6']));
      await settle(page);
      expect(await active(page)).toEqual({ tag: 'TR', row: 'row r4', tabindex: '0' });
      expect(await stops(page)).toEqual(['row r4']);
      expect(errors).toEqual([]);
    } finally { await page.close(); }
  });

  it('focus put down on the page, then the host drops the row that held it: focus stays on the page', async () => {
    const page = await open();
    try {
      await onScreen(page, '#blank');
      await row(page, 'r3').focus();
      expect(await active(page)).toEqual({ tag: 'TR', row: 'row r3', tabindex: '0' });
      await page.locator('#blank').click();
      expect(await active(page)).toEqual({ tag: 'BODY', row: null, tabindex: null });
      await page.evaluate(() => table.keep(['r1', 'r2', 'r4', 'r5', 'r6']));
      await settle(page);
      expect(await active(page)).toEqual({ tag: 'BODY', row: null, tabindex: null });
      expect(await stops(page)).toEqual(['row r4']);
      expect(errors).toEqual([]);
    } finally { await page.close(); }
  });

  it('Tab enters on the first row; ArrowDown twice, Home and End put focus where they say', async () => {
    const page = await open();
    try {
      await onScreen(page, 'tbody tr[aria-label^="row r6"]');
      await page.locator('#before').focus();
      await page.keyboard.press('Tab');
      expect(await active(page)).toEqual({ tag: 'TR', row: 'row r1', tabindex: '0' });
      const steps: [string, string][] = [['ArrowDown', 'row r2'], ['ArrowDown', 'row r3'], ['Home', 'row r1'], ['End', 'row r6']];
      for (const [key, name] of steps) {
        await page.keyboard.press(key);
        expect(await active(page), `after ${key}`).toEqual({ tag: 'TR', row: name, tabindex: '0' });
        expect(await stops(page), `after ${key}`).toEqual([name]);
      }
      // and one more Tab leaves the table in one press
      await page.keyboard.press('Tab');
      expect(await active(page)).toEqual({ tag: 'BUTTON', row: 'after', tabindex: null });
      expect(errors).toEqual([]);
    } finally { await page.close(); }
  });
});
