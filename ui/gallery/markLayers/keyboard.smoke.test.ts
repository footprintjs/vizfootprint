// @vitest-environment node
/**
 * The keyboard path and the pointer over a line chart and a scatter that draw
 * in slices, in real headless Chromium, on the page's own frame scheduler
 * (`requestAnimationFrame`): what jsdom cannot show. See README.md.
 *
 * | case                                   | answer                                                                                 |
 * |----------------------------------------|----------------------------------------------------------------------------------------|
 * | the first frame of a big draw          | the first slice, `aria-busy`, and the progress in the name and in the picture          |
 * | the last slice                         | every point; no `aria-busy`, no note; the live region says all points are drawn        |
 * | the focus order                        | before → series a → series b → the line's brush (one "Select a range of at" button: it can emit, and nothing is in force) → the charts' axis labels → after: no point is a tab stop, and the scatter, which cannot emit, has no brush |
 * | focus on a series                      | the chart says the series' rows; the host shows them: its dots and its path are lit, and its name says `all 60 rows hovered` |
 * | the arrow keys                         | move no focus, say nothing and select nothing: these charts have no arrow-key path     |
 * | the pointer on a dot of the OTHER series, focus held | the dot's row is said and lit; the focused series is not lit           |
 * | the pointer leaves                     | the focused series is said and lit again                                               |
 * | Enter on a series                      | one selection is emitted for it                                                        |
 * | focus held while the chart draws       | the focused element is the same node through every slice, and each slice arrives lit   |
 * | reduced motion                         | the draw is the same; nothing animates in either setting                               |
 * | the line's brush button under the pointer | computed `pointer-events: none`; the point at a dot inside its box is the dot        |
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as Fixture from './page.fixture.js';

declare const charts: typeof Fixture;
const chrome = process.env['VZF_CHROME'];
const css = readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');

/** What has focus, in a word. */
const focused = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const el = document.activeElement!;
    return el.id || el.getAttribute('aria-label') || el.textContent || el.tagName;
  });

const LINE = 'svg.vzf-line';
/** The first series' button while it holds the focus and the host shows its hover. */
const HELD = 'Select series a — all 60 rows hovered';
const SCATTER = 'svg.vzf-scatter';

describe.skipIf(chrome !== undefined && !existsSync(chrome))('a chart that draws in slices, under the keyboard and the pointer', () => {
  let browser: Browser;
  let script: string;
  const errors: string[] = [];

  beforeAll(async () => {
    const bundle = await build({
      entryPoints: [fileURLToPath(new URL('./page.fixture.tsx', import.meta.url))],
      bundle: true, write: false, format: 'iife', globalName: 'charts', jsx: 'automatic',
      // development React: it is what warns about a bad update or a duplicate key
      define: { 'process.env.NODE_ENV': '"development"' },
    });
    script = bundle.outputFiles[0]!.text;
    browser = await chromium.launch({ executablePath: chrome });
  }, 120_000);
  afterAll(async () => { await browser?.close(); });

  async function open(reducedMotion: 'reduce' | 'no-preference' = 'no-preference'): Promise<Page> {
    // tall enough for the whole page (two charts of 392 px and two buttons): a page that scrolled when the focus
    // reached its last stop would still be moving under a pointer aimed at a point measured a moment before
    const page = await browser.newPage({ viewport: { width: 600, height: 900 }, reducedMotion });
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text()); });
    await page.setContent('<style>body{margin:0}</style><main class="vzf"></main>');
    await page.addStyleTag({ content: css });
    await page.addScriptTag({ content: script });
    return page;
  }

  it.each(['no-preference', 'reduce'] as const)('says it is drawing from the first frame to the last, and animates nothing (motion: %s)', async (motion) => {
    const page = await open(motion);
    try {
      // read in the task that mounted it: no frame has run yet
      const first = await page.evaluate(() => {
        charts.mount(60);
        const line = document.querySelector('svg.vzf-line')!;
        return {
          busy: line.getAttribute('aria-busy'),
          name: line.getAttribute('aria-label'),
          note: line.querySelector('.vzf-drawing-note')?.textContent,
          dots: line.querySelectorAll('circle.vzf-line-dot').length,
          scatter: document.querySelector('svg.vzf-scatter')!.getAttribute('aria-label'),
          moving: document.getAnimations().length,
        };
      });
      expect(first).toEqual({
        busy: 'true', name: 'value over at — drawing: 20 of 120 points', note: 'drawing: 20 of 120 points', dots: 20,
        scatter: 'scatter of y against x — drawing: 20 of 60 points', moving: 0,
      });
      await page.locator(`${LINE}:not([aria-busy])`).waitFor();
      await page.locator(`${SCATTER}:not([aria-busy])`).waitFor();
      expect(await page.locator(`${LINE} circle.vzf-line-dot`).count()).toBe(120);
      expect(await page.locator(`${SCATTER} circle.vzf-dot`).count()).toBe(60);
      expect(await page.locator('.vzf-drawing-note').count()).toBe(0);
      expect(await page.locator(LINE).getAttribute('aria-label')).toBe('value over at');
      expect((await page.locator('.vzf-live-region').textContent())!.trim()).toMatch(/^all (120|60) points are drawn$/);
      // a slice is in place when it appears: nothing moves, and its group takes no transition
      expect(await page.evaluate(() => [document.getAnimations().length, getComputedStyle(document.querySelector('.vzf-mark-slice')!).transitionDuration])).toEqual([0, '0s']);
    } finally { await page.close(); }
  });

  it('walks the keyboard path: the focus order, the arrow keys, Enter, and what is said and lit', async () => {
    const page = await open();
    try {
      await page.evaluate(() => charts.mount(60));
      await page.locator(`${LINE}:not([aria-busy])`).waitFor();
      await page.locator(`${SCATTER}:not([aria-busy])`).waitFor();
      await page.locator('#before').focus();

      // THE FOCUS ORDER: no point is a tab stop, in either chart
      const order: string[] = [];
      for (let stop = 0; stop < 8; stop++) {
        await page.keyboard.press('Tab');
        order.push(await focused(page));
      }
      // (a focused series is hovered by the host's echo, and its name says so: that is what a screen reader reads at the stop)
      expect(order).toEqual([
        'Select series a — all 60 rows hovered', 'Select series b — all 60 rows hovered',
        // the line's keyboard brush: with nothing in force, one control that starts a range
        'Select a range of at',
        'Encode the x axis (currently at)', 'Encode the y axis (currently value)',
        'Encode the x axis (currently x)', 'Encode the y axis (currently y)',
        'after',
      ]);
      for (let stop = 0; stop < 7; stop++) await page.keyboard.press('Shift+Tab');
      expect(await focused(page)).toBe(HELD);

      // FOCUS ON A SERIES says its rows, and the host shows them: the series' dots and its path are lit
      const seriesA = Array.from({ length: 60 }, (_, at) => `a${String(at)}`);
      expect(await page.evaluate(() => charts.said.at(-1))).toEqual(seriesA);
      const lit = (): Promise<{ dots: string[]; paths: (string | null)[] }> =>
        page.evaluate(() => ({
          dots: [...document.querySelectorAll('svg.vzf-line circle.vzf-hovered')].map((dot) => dot.querySelector('title')!.textContent!.split(' · ').slice(0, 2).join(' ')),
          paths: [...document.querySelectorAll('svg.vzf-line g.vzf-line-series')].map((series) => series.querySelector('path')!.getAttribute('data-hovered')),
        }));
      let now = await lit();
      expect(now.dots).toHaveLength(60);
      expect(now.dots.every((dot) => dot.endsWith(' a'))).toBe(true);
      expect(now.paths).toEqual(['all', null]);

      // THE ARROW KEYS move no focus, say nothing and select nothing
      const before = await page.evaluate(() => charts.said.length);
      for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp']) await page.keyboard.press(key);
      expect(await focused(page)).toBe(HELD);
      expect(await page.evaluate(() => [charts.said.length, charts.emissions.length])).toEqual([before, 0]);

      // THE POINTER ON A DOT OF THE OTHER SERIES, with the focus where it is
      const dot = page.locator(`${LINE} g.vzf-line-series`).nth(1).locator('circle.vzf-line-dot').nth(30);
      const box = (await dot.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await expect.poll(() => page.evaluate(() => charts.said.at(-1))).toEqual(['b30']);
      now = await lit();
      expect(now.dots).toEqual(['30 b']);
      expect(now.paths).toEqual([null, 'some']);
      // the focus is where it was, and its name no longer says it is hovered
      expect(await focused(page)).toBe('Select series a');
      // …AND AWAY: the focused series is said and lit again
      await page.mouse.move(2, 2);
      await expect.poll(() => page.evaluate(() => charts.said.at(-1))).toEqual(seriesA);
      now = await lit();
      expect(now.dots).toHaveLength(60);
      expect(now.paths).toEqual(['all', null]);

      // ENTER selects the focused series: one emission, for its value
      await page.keyboard.press('Enter');
      const emitted = await page.evaluate(() => charts.emissions);
      expect(emitted).toHaveLength(1);
      expect(JSON.stringify(emitted[0]!.encoding)).toContain('"field":"series"');
      expect(JSON.stringify(emitted[0]!.rawValue)).toContain('"a"');

      // the scatter's points are reached by the pointer, and say their own row
      const point = (await page.locator(`${SCATTER} circle.vzf-dot`).nth(45).boundingBox())!;
      await page.mouse.move(point.x + point.width / 2, point.y + point.height / 2);
      await expect.poll(() => page.evaluate(() => charts.said.at(-1))).toEqual(['p45']);
      expect(await page.locator(`${SCATTER} circle.vzf-hovered`).evaluateAll((dots) => dots.map((d) => d.querySelector('title')!.textContent))).toEqual(['p45 · x 45 · y 7 · hovered']);
    } finally { await page.close(); }
  });

  it('keeps the focused series through a draw, and each slice of it arrives lit', async () => {
    const page = await open();
    try {
      // focus the first series in the task that mounts the chart: its group is there from the first slice
      const start = await page.evaluate(() => {
        charts.mount(3000);
        const series = document.querySelector<SVGGElement>('svg.vzf-line g.vzf-line-series')!;
        series.setAttribute('data-held', 'yes');
        series.focus();
        return { busy: document.querySelector('svg.vzf-line')!.getAttribute('aria-busy'), dots: series.querySelectorAll('circle').length, said: charts.said.at(-1)?.length };
      });
      expect(start).toEqual({ busy: 'true', dots: 20, said: 3000 });
      // midway: every dot drawn so far is lit, none is plain, and the chart still says it is drawing
      const midway = await page.evaluate(() => new Promise<{ busy: string | null; dots: number; lit: number; held: boolean }>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => {
          const series = document.querySelector('svg.vzf-line g.vzf-line-series')!;
          resolve({
            busy: document.querySelector('svg.vzf-line')!.getAttribute('aria-busy'),
            dots: series.querySelectorAll('circle').length,
            lit: series.querySelectorAll('circle.vzf-hovered').length,
            held: document.activeElement === series && series.getAttribute('data-held') === 'yes',
          });
        }));
      }));
      expect(midway.busy).toBe('true');
      expect(midway.dots).toBeGreaterThan(20);
      expect(midway.dots).toBeLessThan(3000);
      expect(midway.lit).toBe(midway.dots);
      expect(midway.held).toBe(true);
      await page.locator(`${LINE}:not([aria-busy])`).waitFor({ timeout: 60_000 });
      const end = await page.evaluate(() => {
        const [a, b] = [...document.querySelectorAll('svg.vzf-line g.vzf-line-series')];
        return {
          held: document.activeElement === a && a!.getAttribute('data-held') === 'yes',
          lit: a!.querySelectorAll('circle.vzf-hovered').length,
          other: b!.querySelectorAll('circle.vzf-hovered').length,
          dots: document.querySelectorAll('svg.vzf-line circle.vzf-line-dot').length,
          said: charts.said.length,
        };
      });
      // one word said, at the focus: no slice said anything
      expect(end).toEqual({ held: true, lit: 3000, other: 0, dots: 6000, said: 1 });
    } finally { await page.close(); }
  });

  it('the line’s brush button is a keyboard control and never a pointer target: the point at a dot under it is the dot', async () => {
    const page = await open();
    try {
      await page.evaluate(() => charts.mount(60));
      await page.locator(`${LINE}:not([aria-busy])`).waitFor();
      const seen = await page.evaluate(() => {
        const start = document.querySelector('svg.vzf-line .vzf-brush-start')!;
        const box = start.getBoundingClientRect();
        // a dot of the second series, halfway along: inside the button's box
        const dot = document.querySelectorAll('svg.vzf-line circle.vzf-line-dot')[90]!;
        const r = dot.getBoundingClientRect();
        const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
        const hit = document.elementFromPoint(x, y);
        return {
          name: start.getAttribute('aria-label'),
          pointer: getComputedStyle(start).pointerEvents,
          under: x > box.left && x < box.right && y > box.top && y < box.bottom,
          hit: hit === dot,
        };
      });
      expect(seen).toEqual({ name: 'Select a range of at', pointer: 'none', under: true, hit: true });
    } finally { await page.close(); }
  });

  it('logs no error and no warning', () => {
    expect(errors).toEqual([]);
  });
});
