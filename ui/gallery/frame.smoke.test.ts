// @vitest-environment node
/**
 * Playwright smoke over the FRAME page — real headless Chromium, the real
 * scripted session. It proves the five things a stack of layers has to get
 * right, and that no unit test can prove because they are about pixels:
 *
 *   - ONE guide for the stack (the frame's), and no layer drawing its own;
 *   - ONE band order: the same category is the same slot in both bar layers, and
 *     a slot the second layer has no rows for stays EMPTY;
 *   - ONE margin box: the bar layers' plot rectangles are the same rectangle, so
 *     equal counts are equal heights;
 *   - a LINE ON THE BAND: the third layer's x is the category column, so each of
 *     its points sits at the bars' slot centre for that category — in PAGE
 *     pixels, across two charts with different margins of their own;
 *   - a click on the SECOND layer lands a real commit through that layer's own
 *     callback bundle;
 *   - the keyboard brush of an UPPER layer (a line that can emit) is no pointer
 *     target: its "Select a range" button, as large as the plot, computes
 *     `pointer-events: none` though the frame gives an upper layer's shapes the
 *     pointer, and the point at a bar beneath it is the bar; each figure has one
 *     such stop per line layer, by name;
 *
 * and, on the page's SECOND figure, the two-axis frame: two y axes, one at
 * each edge, x drawn once, the frame's own sentence naming both fields — the
 * words that make two scales a figure and not a trick — and the INK matching
 * the scale: each line and its own axis painted in one hue the frame handed
 * them, which only a real browser can confirm (the hue travels as a CSS
 * variable the stylesheet spends, so nothing but a computed style sees it).
 *
 * and, on the page's THIRD figure, the bars-plus-line one: the bars holding the
 * FIRST scale (their count axis on the LEFT, ticked from ZERO, its baseline the
 * frame's own x) with the mean rating on the right, the band drawn once beneath
 * both, the sentence naming both scales, and the ink matching them here too —
 * the bars in the left hue because nothing else names them.
 *
 * Every selector is scoped to its figure (`[data-figure=…]`): the three frames
 * share one page, and a count over the whole page would be a count of none of
 * them.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright-core';
import { existsSync } from 'node:fs';
import { startGallery } from './serve.mjs';

const CHROME = process.env['VZF_CHROME']; // unset ⇒ playwright-core launches the headless shell it installed

/** The first figure — three layers, one guide. */
const ONE = '[data-figure="one-guide"]';
/** The second figure — two lines, two scales. */
const TWO = '[data-figure="two-scales"]';
/** The third figure — bars on the left, a line on the right. */
const THREE = '[data-figure="bar-left"]';

/** Every bar of one layer: its accessible name (category + count) and where it sits. */
const barsOf = (page: Page, layerId: string): Promise<{ label: string; x: number; height: number }[]> =>
  page.locator(`${ONE} [data-layer="${layerId}"] rect.vzf-barrect`).evaluateAll((els) =>
    els.map((el) => ({ label: el.getAttribute('aria-label') ?? '', x: Number(el.getAttribute('x')), height: Number(el.getAttribute('height')) })),
  );

describe.skipIf(CHROME !== undefined && !existsSync(CHROME))('three layers on one frame (real headless Chromium)', () => {
  let handle: Awaited<ReturnType<typeof startGallery>>;
  let browser: Browser;
  let page: Page;
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  beforeAll(async () => {
    handle = await startGallery({ port: 0, host: '127.0.0.1' });
    browser = await chromium.launch({ ...(CHROME !== undefined ? { executablePath: CHROME } : {}), headless: true });
    page = await browser.newPage({ viewport: { width: 1000, height: 720 } });
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => pageErrors.push(String(e)));
    await page.goto(`${handle.url}/frame`);
    await page.waitForSelector(`${ONE} .vzf-frame [data-layer="top"] rect.vzf-barrect`);
    await page.waitForSelector(`${TWO} .vzf-frame-caption`);
    await page.waitForSelector(`${THREE} [data-layer="count"] rect.vzf-barrect`);
  }, 180_000);

  afterAll(async () => {
    await browser.close();
    await handle.close();
  });

  it('draws ONE guide for the stack — the frame’s, with the band names and the shared ceiling, and no layer drawing its own', async () => {
    expect(await page.locator(`${ONE} .vzf-frame-guide`).count()).toBe(1);
    // no layer drew an axis of its own: every axis line in the figure belongs to the guide
    expect(await page.locator(`${ONE} .vzf-frame-layer .vzf-axis`).count()).toBe(0);
    // textContent, not innerText: an SVG <text> has no inner TEXT box to lay out
    const ticks = await page.locator(`${ONE} .vzf-frame-guide text.vzf-tick`).evaluateAll((els) => els.map((el) => el.textContent));
    expect(ticks).toContain('Casual');
    expect(ticks).toContain('category'); // the merged axis label — the field both layers agree on
    expect(ticks).toContain('rows');
  });

  it('puts the same category over the same SLOT in both layers, and leaves a slot with no rows EMPTY', async () => {
    const all = await barsOf(page, 'all');
    const top = await barsOf(page, 'top');
    expect(all.length).toBeGreaterThan(1);
    // the second layer draws no more slots than the first, and every slot it draws is one of the first's
    expect(top.length).toBeLessThanOrEqual(all.length);
    const slots = new Map(all.map((bar) => [bar.label.split(' (')[0], bar.x]));
    for (const bar of top) expect(slots.get(bar.label.split(' (')[0])).toBe(bar.x);
    // the words say what an empty slot means, so the page never leaves it to be guessed
    expect(await page.locator('.vzf-frame-words').innerText()).toContain('empty');
  });

  it('measures the bar layers off ONE margin box: equal counts are equal heights', async () => {
    const boxes = await page.locator(`${ONE} .vzf-frame-layer`).evaluateAll((els) => els.map((el) => (el as HTMLElement).getBoundingClientRect()).map((r) => ({ left: r.left, top: r.top, width: r.width, height: r.height })));
    expect(boxes).toHaveLength(3);
    // the two bar layers have the same pads, so their boxes coincide exactly; the line's box is offset by ITS pad
    // (a line keeps 52px for its y ticks, a bar 38) — the frame offsets each layer so their PLOT rectangles coincide
    expect(boxes[1]).toEqual(boxes[0]);
    expect(boxes[2]).not.toEqual(boxes[0]);
    const all = await barsOf(page, 'all');
    const top = await barsOf(page, 'top');
    const heightOf = (bars: { label: string; height: number }[], label: string): number | undefined => bars.find((b) => b.label.startsWith(`select ${label} `))?.height;
    // a category whose 4★+ count equals its total count is drawn at exactly the same height in both layers
    for (const bar of top) {
      const category = bar.label.split(' (')[0]!.replace('select ', '');
      if (bar.label === all.find((a) => a.label.split(' (')[0] === `select ${category}`)?.label) expect(bar.height).toBe(heightOf(all, category));
    }
  });

  it('draws the LINE ON THE BAND: each of its points sits at the bars’ slot centre for its category, in page pixels, and its connectors join adjacent slots only', async () => {
    // the bar's slot centre per category, in page pixels — the rect's own box, not its svg attribute
    const slots = await page.locator(`${ONE} [data-layer="all"] rect.vzf-barrect`).evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { category: (el.getAttribute('aria-label') ?? '').replace(/^select (\S+).*$/, '$1'), x: r.left + r.width / 2 };
      }),
    );
    // the line's dot per category, in page pixels — its <title> names the category first
    const dots = await page.locator(`${ONE} [data-layer="good"] circle.vzf-line-dot`).evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { category: (el.querySelector('title')?.textContent ?? '').split(' · ')[0] ?? '', x: r.left + r.width / 2 };
      }),
    );
    expect(dots.length).toBeGreaterThan(1);
    const slotOf = new Map(slots.map((s) => [s.category, s.x]));
    for (const dot of dots) {
      expect(slotOf.has(dot.category), dot.category).toBe(true);
      // a bar's rect is 76% of its slot, centred, so its centre IS the slot centre; the dot is drawn at the same centre
      expect(Math.abs(dot.x - slotOf.get(dot.category)!), dot.category).toBeLessThan(1);
    }
    // the line drew no axis of its own (the guide is the frame's), and at least one connector
    expect(await page.locator(`${ONE} [data-layer="good"] .vzf-axis`).count()).toBe(0);
    expect(await page.locator(`${ONE} [data-layer="good"] path.vzf-line-path`).count()).toBeGreaterThanOrEqual(1);
    // the words say what a line on a band claims — and does not
    expect(await page.locator('.vzf-frame-words').innerText()).toContain('on a band there is no between');
  });

  it('an upper layer’s brush button is no pointer target: the point at a bar beneath it is the bar, and each line layer has one keyboard stop', async () => {
    const seen = await page.evaluate(([one, two, three]) => {
      const beneath = (figure: string, upper: string, lower: string) => {
        const start = document.querySelector(`${figure} [data-layer="${upper}"] .vzf-brush-start`)!;
        const bar = document.querySelector(`${figure} [data-layer="${lower}"] rect.vzf-barrect`)!;
        // `elementFromPoint` answers only inside the viewport, and a figure further down the page is outside it
        bar.scrollIntoView({ block: 'center' });
        const box = start.getBoundingClientRect();
        const r = bar.getBoundingClientRect();
        const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
        return {
          upperLayer: start.closest('[data-layer]')!.classList.contains('vzf-frame-over'),
          pointer: getComputedStyle(start).pointerEvents,
          under: x > box.left && x < box.right && y > box.top && y < box.bottom,
          hit: document.elementFromPoint(x, y) === bar,
        };
      };
      const stops = (figure: string) => [...document.querySelectorAll(`${figure} .vzf-brush-start`)].map((el) => `${el.closest('[data-layer]')!.getAttribute('data-layer')!}: ${el.getAttribute('aria-label')!}`);
      return { one: beneath(one!, 'good', 'top'), three: beneath(three!, 'rating', 'count'), stops: [stops(one!), stops(two!), stops(three!)] };
    }, [ONE, TWO, THREE]);
    const clear = { upperLayer: true, pointer: 'none', under: true, hit: true };
    expect(seen.one).toEqual(clear);
    expect(seen.three).toEqual(clear);
    // a KNOWN FAULT, pinned so a change to it is seen: the two-scale figure's two lines each have a stop of one
    // name, and they act on different layers
    expect(seen.stops).toEqual([
      ['good: Select a range of category'],
      ['price: Select a range of date', 'rating: Select a range of date'],
      ['rating: Select a range of category'],
    ]);
  });

  it('a click on the SECOND layer lands a real commit through that layer’s own bundle', async () => {
    const readout = () => page.locator('.vzf-frame-readout').innerText();
    const commitsNow = async (): Promise<number> => Number((/(\d+) commits/.exec(await readout()) ?? ['', '0'])[1]);
    expect(await readout()).toContain('nothing yet');
    // the scripted session arrives with a log of its own — what this click must add is ONE
    const before = await commitsNow();
    await page.locator(`${ONE} [data-layer="top"] rect.vzf-barrect`).first().click();
    await page.waitForFunction(() => (document.querySelector('.vzf-frame-readout')?.textContent ?? '').includes('"top" layer'));
    // the emit is answered by the session, so the log grows a tick after the readout changes
    await page.waitForFunction((n) => Number((/(\d+) commits/.exec(document.querySelector('.vzf-frame-readout')?.textContent ?? '') ?? ['', '0'])[1]) > n, before);
    expect(await commitsNow()).toBe(before + 1);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  it('the SECOND figure draws two y axes, one at each edge, x once, and the sentence that names both fields', async () => {
    // the frame's own guide, once — the x, and no y of its own (its label is the x field the two lines agree on)
    expect(await page.locator(`${TWO} .vzf-frame-guide`).count()).toBe(1);
    const guideLabels = await page.locator(`${TWO} .vzf-frame-guide .vzf-frame-axislabel`).evaluateAll((els) => els.map((el) => el.textContent));
    expect(guideLabels).toEqual(['week']);
    // exactly two y-axis groups on the figure, one per line, and NO x-axis group on any line — x is the frame's
    const yAxes = await page.locator(`${TWO} .vzf-frame-layer .vzf-axis-group[data-axis-channel="y"]`).evaluateAll((els) =>
      els.map((el) => ({ layer: el.closest('[data-layer]')?.getAttribute('data-layer') ?? '', x: el.getBoundingClientRect().left, text: el.textContent ?? '' })),
    );
    expect(yAxes.map((a) => a.layer)).toEqual(['price', 'rating']);
    expect(await page.locator(`${TWO} .vzf-frame-layer .vzf-axis-group[data-axis-channel="x"]`).count()).toBe(0);
    // one at each edge: the price axis stands left of the plot, the rating axis right of it — in PAGE pixels
    const frameBox = await page.locator(`${TWO} .vzf-frame`).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, mid: r.left + r.width / 2 };
    });
    expect(yAxes[0]!.x).toBeLessThan(frameBox.mid);
    expect(yAxes[1]!.x).toBeGreaterThan(frameBox.mid);
    expect(yAxes[0]!.text).toContain('price');
    expect(yAxes[1]!.text).toContain('rating');
    // the sentence, under the plot and in the accessible label, names both fields — left first
    const caption = await page.locator(`${TWO} .vzf-frame-caption`).innerText();
    expect(caption).toBe('two scales — left is price, right is rating; heights are not comparable across them');
    expect(await page.locator(`${TWO} .vzf-frame`).getAttribute('aria-label')).toContain(caption);
    // and the page's own words say why
    expect(await page.locator(`${TWO} .vzf-frame-words-two`).innerText()).toContain('declaration, never an inference');
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  it('the SECOND figure draws each line and its own axis in ONE hue the frame handed it — two hues, matched, resolved from the shipped stylesheet', async () => {
    /** What one layer's axis, its label and its marks are actually PAINTED — computed, so every `var()` is resolved. */
    const inkOf = (layerId: string): Promise<{ axis: string; tick: string; label: string; mark: string }> =>
      page.locator(`${TWO} [data-layer="${layerId}"]`).evaluate((box) => {
        const vertical = [...box.querySelectorAll('line.vzf-axis')].find((l) => l.getAttribute('x1') === l.getAttribute('x2'))!;
        const tick = [...box.querySelectorAll('text.vzf-tick')][0]!;
        return {
          axis: getComputedStyle(vertical).stroke,
          tick: getComputedStyle(tick).fill,
          label: getComputedStyle(box.querySelector('text.vzf-axis-label')!).fill,
          mark: getComputedStyle(box.querySelector('path.vzf-line-path')!).stroke,
        };
      });
    const price = await inkOf('price');
    const rating = await inkOf('rating');
    // ONE hue per scale: the axis, its ticks, its label and the marks read against it are the same colour
    for (const ink of [price, rating]) {
      expect(ink.axis).toMatch(/^rgb\(/); // a real colour, so the token really ships in the stylesheet
      expect([ink.tick, ink.label, ink.mark]).toEqual([ink.axis, ink.axis, ink.axis]);
    }
    // …and the two scales are two colours, so which line belongs to which edge is on the plot
    expect(price.axis).not.toBe(rating.axis);
    // they are the frame's tokens, not this page's choice: the values `styles.css` defines for the two edges
    const tokens = await page.locator(`${TWO}`).evaluate((el) => {
      const root = el.closest('.vzf') ?? document.documentElement;
      const read = (name: string): string => getComputedStyle(root).getPropertyValue(name).trim();
      return { left: read('--vzf-scale-left'), right: read('--vzf-scale-right') };
    });
    expect(tokens.left).not.toBe('');
    expect(tokens.right).not.toBe(tokens.left);
    // the frame's own x — the axis both scales stand over — stays the ink token, hued by neither
    const xInk = await page.locator(`${TWO} .vzf-frame-guide line.vzf-axis`).first().evaluate((el) => getComputedStyle(el).stroke);
    expect([price.axis, rating.axis]).not.toContain(xInk);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  it('the SECOND figure draws the REAL means — the fixture’s own first week, recounted here, not merely two dots somewhere', async () => {
    // `galleryRows()` (./data.ts), the SAME seeded PRNG, recounted independently: week 2026-04-01's five rows —
    // price [35.97, 54.28, 23.53, 44.63, 40.14] mean 39.71, rating [1.3, 2, 1.1, 1.6, 2.6] mean 1.72 — the numbers
    // `weeklyMeanOf` (./frame.tsx) must have produced for the leftmost dot of each line
    const firstDotTitle = async (layerId: string): Promise<string> => (await page.locator(`${TWO} [data-layer="${layerId}"] circle.vzf-line-dot`).first().locator('title').textContent()) ?? '';
    const meanOf = (title: string): number => Number(/mean \S+ ([\d.]+) /.exec(title)?.[1] ?? NaN);
    const priceTitle = await firstDotTitle('price');
    const ratingTitle = await firstDotTitle('rating');
    expect(priceTitle).toContain('2026-04-01');
    expect(meanOf(priceTitle)).toBe(39.71);
    expect(ratingTitle).toContain('2026-04-01');
    expect(meanOf(ratingTitle)).toBe(1.72);
    // twelve weeks in, one dot each — the host aggregated to ONE row per week, never left it for the chart to guess
    expect(await page.locator(`${TWO} [data-layer="price"] circle.vzf-line-dot`).count()).toBe(12);
    expect(await page.locator(`${TWO} [data-layer="rating"] circle.vzf-line-dot`).count()).toBe(12);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  it('the THIRD figure gives the BARS the first scale: their count axis on the LEFT, the rating on the RIGHT, the band drawn once beneath both', async () => {
    // the figure was drawn, not refused — a stack this renderer will not draw says so in words instead
    expect(await page.locator(`${THREE} .vzf-chart-refusal`).count()).toBe(0);
    // the frame's own guide, once: the band of categories and its label, and no y of its own (both are the layers')
    expect(await page.locator(`${THREE} .vzf-frame-guide`).count()).toBe(1);
    const guideTicks = await page.locator(`${THREE} .vzf-frame-guide text.vzf-tick`).evaluateAll((els) => els.map((el) => el.textContent));
    expect(guideTicks).toContain('Casual');
    expect(guideTicks).toContain('category');
    // the BARS' own axis: a vertical stroke inside the bar layer, left of the plot, ticked from ZERO
    const barAxis = await page.locator(`${THREE} [data-layer="count"] line.vzf-axis`).evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { vertical: el.getAttribute('x1') === el.getAttribute('x2'), left: r.left, width: r.width, height: r.height };
      }),
    );
    // one vertical axis line, and nothing running ACROSS the plot: a bar's zero baseline IS the frame's x
    expect(barAxis.filter((a) => a.vertical && a.height > 4)).toHaveLength(1);
    expect(barAxis.filter((a) => !a.vertical && a.width > 4)).toHaveLength(0);
    const barTicks = await page.locator(`${THREE} [data-layer="count"] text.vzf-tick`).evaluateAll((els) =>
      els.map((el) => ({ text: el.textContent ?? '', y: el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2 })),
    );
    expect(barTicks[0]!.text).toBe('0');
    // READ FROM ZERO, in page pixels: the zero tick sits on the frame's own x axis — the two are one line
    const frameX = await page.locator(`${THREE} .vzf-frame-guide line.vzf-axis`).first().evaluate((el) => el.getBoundingClientRect().top);
    expect(Math.abs(barTicks[0]!.y - frameX)).toBeLessThan(4);
    // the RATING keeps the right edge: its axis label group stands right of the frame's middle, the bars' axis left of it
    const mid = await page.locator(`${THREE} .vzf-frame`).evaluate((el) => el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2);
    const ratingAxis = await page.locator(`${THREE} [data-layer="rating"] .vzf-axis-group[data-axis-channel="y"]`).evaluate((el) => ({ left: el.getBoundingClientRect().left, text: el.textContent ?? '' }));
    expect(ratingAxis.left).toBeGreaterThan(mid);
    expect(ratingAxis.text).toContain('rating');
    expect(barAxis.find((a) => a.vertical && a.height > 4)!.left).toBeLessThan(mid);
    // …and the bar layer draws NO axis label of its own — the frame's sentence is what names the left scale
    expect(await page.locator(`${THREE} [data-layer="count"] .vzf-axis-group`).count()).toBe(0);
    const caption = await page.locator(`${THREE} .vzf-frame-caption`).innerText();
    expect(caption).toBe('two scales — left is count, right is rating; heights are not comparable across them');
    expect(await page.locator(`${THREE} .vzf-frame`).getAttribute('aria-label')).toContain(caption);
    // the page's own words say why the bars may have the left edge and nothing else
    expect(await page.locator(`${THREE} .vzf-frame-words-three`).innerText()).toContain('refused in words');
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  it('the THIRD figure matches the ink to the scale here too — the BARS in the left hue, the line in the right — and a click on a bar lands under its own layer', async () => {
    const ink = await page.locator(THREE).evaluate((section) => {
      const barBox = section.querySelector('[data-layer="count"]')!;
      const vertical = [...barBox.querySelectorAll('line.vzf-axis')].find((l) => l.getAttribute('x1') === l.getAttribute('x2'))!;
      return {
        barAxis: getComputedStyle(vertical).stroke,
        barTick: getComputedStyle(barBox.querySelector('text.vzf-tick')!).fill,
        bar: getComputedStyle(barBox.querySelector('rect.vzf-barrect')!).fill,
        line: getComputedStyle(section.querySelector('[data-layer="rating"] path.vzf-line-path')!).stroke,
        lineAxis: getComputedStyle([...section.querySelectorAll('[data-layer="rating"] line.vzf-axis')].find((l) => l.getAttribute('x1') === l.getAttribute('x2'))!).stroke,
      };
    });
    // ONE hue per scale: the bars, their axis and its ticks are one colour — the bars take it because
    // nothing else names them (no `colorOf` on this figure), which is law 4 reaching a BAR
    expect(ink.barAxis).toMatch(/^rgb\(/);
    expect([ink.barTick, ink.bar]).toEqual([ink.barAxis, ink.barAxis]);
    // …and the line's scale is the other hue, on its own axis and its own marks
    expect(ink.line).toBe(ink.lineAxis);
    expect(ink.line).not.toBe(ink.barAxis);
    // a click on a bar speaks through the "count" layer's own bundle and lands a commit
    const readout = () => page.locator('.vzf-frame-readout-three').innerText();
    const commitsNow = async (): Promise<number> => Number((/(\d+) commits/.exec(await readout()) ?? ['', '0'])[1]);
    const before = await commitsNow();
    await page.locator(`${THREE} [data-layer="count"] rect.vzf-barrect`).first().click();
    await page.waitForFunction(() => (document.querySelector('.vzf-frame-readout-three')?.textContent ?? '').includes('"count" layer'));
    await page.waitForFunction((n) => Number((/(\d+) commits/.exec(document.querySelector('.vzf-frame-readout-three')?.textContent ?? '') ?? ['', '0'])[1]) > n, before);
    expect(await commitsNow()).toBe(before + 1);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
