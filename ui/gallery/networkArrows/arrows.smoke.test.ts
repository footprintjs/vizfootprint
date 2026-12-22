// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as Fixture from './page.fixture.js';

declare const shop: typeof Fixture;
const chrome = process.env['VZF_CHROME'];
const css = readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');
const SIZES = [{ width: 640, height: 480 }, { width: 320, height: 240 }] as const;
const CASES = (['light', 'dark'] as const).flatMap((theme) => SIZES.map((size) => ({ theme, size, name: `${theme}, ${size.width} by ${size.height}` })));

describe.skipIf(chrome !== undefined && !existsSync(chrome))('a network with arrows in a browser', () => {
  let browser: Browser;
  let script: string;
  beforeAll(async () => {
    const bundle = await build({ entryPoints: [fileURLToPath(new URL('./page.fixture.tsx', import.meta.url))],
      bundle: true, write: false, logLevel: 'error', format: 'iife', globalName: 'shop', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"development"' } });
    script = bundle.outputFiles[0]!.text;
    browser = await chromium.launch({ executablePath: chrome });
  }, 120_000);
  afterAll(async () => { await browser?.close(); });

  /** One page, which must stay free of errors and of React's warnings. */
  async function on(work: (page: Page) => Promise<void>) {
    const page = await browser.newPage({ viewport: { width: 700, height: 600 } });
    const said: string[] = [];
    page.on('pageerror', (error) => said.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') said.push(message.text()); });
    try {
      await page.setContent(`<style>body{margin:16px}${css}</style><main></main>`);
      await page.addScriptTag({ content: script });
      await work(page);
      expect(said).toEqual([]);
    } finally { await page.close(); }
  }

  /** Where a line is halfway, and which way is straight across it, in pixels of the page. */
  const halfway = (page: Page, line: number) => page.evaluate((i) => {
    const path = document.querySelectorAll('[data-edge]')[i]!.querySelector('path')!;
    const at = path.getScreenCTM()!, half = path.getTotalLength() / 2;
    const [a, b] = [path.getPointAtLength(half - 1).matrixTransform(at), path.getPointAtLength(half + 1).matrixTransform(at)];
    const long = Math.hypot(b.x - a.x, b.y - a.y);
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, across: { x: (a.y - b.y) / long, y: (b.x - a.x) / long } };
  }, line);

  it.each(CASES)('presses a node, a line from 11 px beside it, and walks the keyboard: $name', async ({ theme, size }) => on(async (page) => {
    await page.evaluate(async ([t, s]) => { Object.assign(window, { bakery: await shop.session(t, s) }); }, [theme, size] as const);
    const last = () => page.evaluate(() => (window as unknown as { bakery: Awaited<ReturnType<typeof Fixture.session>> }).bakery.sent.at(-1));
    expect(await page.locator('.vzf-net-edge polygon').count()).toBe(12);

    await page.locator('[data-node="dough"] .vzf-dot').click();
    expect(await last()).toEqual({ address: 'recipe~items', emission: { rawValue: 'dough', encoding: { kind: 'point', field: 'item' } } });
    await page.locator('[data-node="dough"] .vzf-selected').waitFor();
    // a press shows no focus ring; flour to starter runs down the left side, and nothing is nearer there
    const outline = () => page.locator('svg').evaluate((svg) => getComputedStyle(svg).outlineStyle);
    expect([await page.locator('.vzf-net-ring').count(), await outline()]).toEqual([0, 'none']);
    const { x, y, across } = await halfway(page, 0);
    await page.mouse.click(x + 11 * across.x, y + 11 * across.y);
    expect(await last()).toEqual({ address: 'recipe~steps', emission: { rawValue: 's0', encoding: { kind: 'point', field: 'step' } } });
    await page.locator('[data-edge] .vzf-selected').waitFor();

    // the line can be told from what is behind it, in either theme
    const contrast = await page.evaluate(() => {
      const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
      const light = (color: string) => {
        paint.fillStyle = color;
        paint.fillRect(0, 0, 1, 1);
        const [r, g, b] = [...paint.getImageData(0, 0, 1, 1).data].map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const behind = light(getComputedStyle(document.querySelector('.vzf')!).backgroundColor);
      return ['.vzf-net-edge path', '.vzf-net-edge polygon', '.vzf-net-nodes .vzf-dot'].map((mark) => {
        const style = getComputedStyle(document.querySelector(mark)!);
        const own = light(style.fill === 'none' ? style.stroke : style.fill);
        return (Math.max(own, behind) + 0.05) / (Math.min(own, behind) + 0.05);
      });
    });
    for (const against of contrast) expect(against).toBeGreaterThanOrEqual(3);

    // one tab stop after the picker, and a ring that shows where the arrow keys are
    await page.locator('select').focus();
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement!.getAttribute('role'))).toBe('application');
    await page.keyboard.press('Home');
    expect([await page.locator('.vzf-net-ring').count(), await outline()]).toEqual([1, 'solid']);
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  }));

  it.each(CASES)('keeps the boxes of a host inside the frame, and captions the edge in hand only: $name', async ({ theme, size }) => on(async (page) => {
    await page.evaluate(([t, s]) => shop.boxes(t, s), [theme, size] as const);
    await page.locator('[data-node="Toast"]').waitFor();
    const outside = await page.evaluate(() => {
      const frame = document.querySelector('svg')!.getBoundingClientRect();
      return [...document.querySelectorAll('[data-node] rect, [data-edge] path')].filter((mark) => {
        const box = mark.getBoundingClientRect();
        return box.left < frame.left || box.right > frame.right || box.top < frame.top || box.bottom > frame.bottom;
      }).length;
    });
    expect(outside).toBe(0);
    const captions = () => page.locator('.vzf-net-edge-label').allTextContents();
    expect(await captions()).toEqual([]);
    const { x, y } = await halfway(page, 0);
    await page.mouse.move(x, y);
    await page.locator('.vzf-net-edge-label').waitFor();
    expect(await captions()).toEqual(['mix']);
    expect(await page.locator('svg').evaluate((svg) => getComputedStyle(svg).cursor)).toBe('pointer');
    await page.mouse.move(0, 0);
    await page.locator('.vzf-net-edge-label').waitFor({ state: 'detached' });
  }));

  it('moves nothing where a reader asked for less motion, and takes the system colours where they are forced', async () => on(async (page) => {
    await page.evaluate(async (s) => { await shop.session('dark', s); }, SIZES[0]);
    const seen = () => page.evaluate(() => {
      const system = document.body.appendChild(document.createElement('i'));
      system.style.color = 'CanvasText';
      const [line, node] = [document.querySelector('.vzf-net-edge')!, document.querySelector('.vzf-net-nodes .vzf-dot')!];
      return { fades: getComputedStyle(document.querySelector('.vzf-net-body')!).transitionDuration, line: getComputedStyle(line).stroke === getComputedStyle(system).color, node: getComputedStyle(node).fill === getComputedStyle(system).color };
    });
    expect(await seen()).toMatchObject({ fades: '0.15s', line: false, node: false });
    await page.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'active' });
    expect(await seen()).toEqual({ fades: '0s', line: true, node: true });
    // the ring of the keyboard too, around a node and along a line
    await page.locator('select').focus();
    await page.keyboard.press('Tab');
    const ring = (at: string) => page.locator(`${at} .vzf-net-ring`).evaluate((mark) => {
      const system = document.body.appendChild(document.createElement('i'));
      system.style.color = 'Highlight';
      return getComputedStyle(mark).stroke === getComputedStyle(system).color;
    });
    expect(await ring('.vzf-net-nodes')).toBe(true);
    for (let i = 0; i < 9 && await page.locator('.vzf-net-links .vzf-net-ring').count() === 0; i++) await page.keyboard.press(i % 2 ? 'ArrowRight' : 'ArrowDown');
    expect(await ring('.vzf-net-links')).toBe(true);
  }));
});
