// @vitest-environment node
/**
 * THE BUILT STORY PAGE IN A REAL BROWSER — headless Chromium, the page's own
 * bytes, at the widths a reader brings: a phone (390), a small tablet (800),
 * a laptop (1024) and a desktop (1280). Two things only a layout can show:
 *
 * | case | before | after |
 * |---|---|---|
 * | the page at each width | at 390 the grid kept two columns: the page scrolled sideways and the histogram and the points were refused (91 and 94 px) | one column below 821 px, two above; no sideways scroll; no chart refused |
 * | the `when` chart's notes | the season's label and the arrowhead sat on the 61-day ladder; the arrow's words on six loans at 33–36 days; the limit's words on four at 15–16 | no note's words and no arrowhead cover a loan's dot, and no arrow's line runs through one, at every width |
 * | the notes' words against each other | — | apart, where the plot is wide enough to hold them side by side (800 and up) |
 *
 * At 390 the `when` plot is about 100 px wide: its two band labels are each
 * about that wide, so they meet each other there, and the wider one is cut at
 * the plot's edge and said to be (the chart's own warning) — never over a loan.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright-core';
import { existsSync } from 'node:fs';
import { buildStoryPage } from './build.mjs';

const CHROME = process.env['VZF_CHROME']; // unset ⇒ playwright-core launches the headless shell it installed
const WIDTHS = [390, 800, 1024, 1280] as const;
/** Where storydeck's phone layout ends: at and below it the scroll lens is one column. */
const PHONE = 820;

/** What the page holds at one width: its scroll, its grid, its refusals, and the `when` chart's notes measured against its dots. */
interface Measured {
  readonly scrollWidth: number;
  readonly innerWidth: number;
  readonly columns: number;
  readonly refusals: readonly string[];
  readonly charts: number;
  readonly dots: number;
  readonly covered: readonly string[];
  readonly wordsMeet: readonly string[];
}

async function measure(page: Page): Promise<Measured> {
  return page.evaluate(() => {
    const notes = document.querySelector('[data-layer="notes"]');
    const dots = [...(notes?.closest('.story-panel')?.querySelectorAll('circle.vzf-dot') ?? [])].map((c) => {
      const b = c.getBoundingClientRect();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2, r: b.width / 2 };
    });
    type Box = { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };
    const onDot = (b: Box, d: (typeof dots)[number]): boolean => d.x + d.r > b.left && d.x - d.r < b.right && d.y + d.r > b.top && d.y - d.r < b.bottom;
    const covered: string[] = [];
    const words: { readonly text: string; readonly box: Box }[] = [];
    for (const g of notes?.querySelectorAll('.vzf-chart-note') ?? []) {
      const text = g.querySelector('text')!;
      const name = text.textContent ?? '';
      words.push({ text: name, box: text.getBoundingClientRect() });
      const parts: [string, Element | null][] = [['words', text], ['arrowhead', g.querySelector('path.vzf-chart-note-head')]];
      for (const [part, el] of parts) {
        if (el === null) continue;
        const n = dots.filter((d) => onDot(el.getBoundingClientRect(), d)).length;
        if (n > 0) covered.push(`${name}: ${String(n)} loan(s) under its ${part}`);
      }
      const line = g.querySelector<SVGLineElement>('line.vzf-chart-note-line');
      if (line !== null) {
        const m = line.getScreenCTM()!;
        const at = (x: number, y: number) => new DOMPoint(x, y).matrixTransform(m);
        const a = at(line.x1.baseVal.value, line.y1.baseVal.value);
        const b = at(line.x2.baseVal.value, line.y2.baseVal.value);
        const [vx, vy] = [b.x - a.x, b.y - a.y];
        const away = (d: (typeof dots)[number]): number => {
          const t = Math.max(0, Math.min(1, ((d.x - a.x) * vx + (d.y - a.y) * vy) / (vx * vx + vy * vy)));
          return Math.hypot(d.x - a.x - t * vx, d.y - a.y - t * vy);
        };
        const n = dots.filter((d) => away(d) < d.r).length;
        if (n > 0) covered.push(`${name}: ${String(n)} loan(s) under its line`);
      }
    }
    const wordsMeet: string[] = [];
    words.forEach((one, i) => words.slice(i + 1).forEach((two) => {
      const meet = one.box.left < two.box.right && two.box.left < one.box.right && one.box.top < two.box.bottom && two.box.top < one.box.bottom;
      if (meet) wordsMeet.push(`${one.text} / ${two.text}`);
    }));
    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      columns: getComputedStyle(document.querySelector('.scrolly')!).gridTemplateColumns.split(' ').length,
      refusals: [...document.querySelectorAll('.vzf-chart-refusal, .story-refusal')].map((e) => e.textContent ?? ''),
      // the three chart boxes (the fourth holds the picture), each drawn at a size
      charts: [...document.querySelectorAll('.story-charts-story .story-panel-box')].filter((box) => (box.querySelector('svg')?.getBoundingClientRect().width ?? 0) > 0).length,
      dots: dots.length,
      covered,
      wordsMeet,
    };
  });
}

describe.skipIf(CHROME !== undefined && !existsSync(CHROME))('the story page in a real browser', () => {
  let browser: Browser;
  const pageErrors: string[] = [];
  const at = new Map<number, Measured>();

  beforeAll(async () => {
    const { html } = await buildStoryPage({ builtAt: '2026-12-06' });
    browser = await chromium.launch({ ...(CHROME !== undefined ? { executablePath: CHROME } : {}), headless: true });
    for (const width of WIDTHS) {
      const page = await browser.newPage({ viewport: { width, height: width <= PHONE ? 844 : 900 } });
      page.on('pageerror', (e) => pageErrors.push(`${String(width)}: ${String(e)}`));
      await page.setContent(html, { waitUntil: 'load' });
      // drawn, or refused: either way the page has answered, and the cases below say which
      await page.waitForFunction(() => (document.querySelectorAll('[data-layer="notes"] .vzf-chart-note').length === 3 && document.querySelectorAll('circle.vzf-dot').length > 0) || document.querySelector('.vzf-chart-refusal, .story-refusal') !== null, undefined, { timeout: 60_000 });
      at.set(width, await measure(page));
      await page.close();
    }
  }, 180_000);

  afterAll(async () => {
    await browser?.close();
  });

  it.each(WIDTHS)('at %i px: no sideways scroll, one column on a phone and two past it, and no chart refused', (width) => {
    const m = at.get(width)!;
    expect([m.scrollWidth <= m.innerWidth, m.columns, m.refusals, m.charts]).toEqual([true, width <= PHONE ? 1 : 2, [], 3]);
  });

  it.each(WIDTHS)('at %i px: no note covers a loan — not its words, not its arrowhead, not its line', (width) => {
    const m = at.get(width)!;
    expect(m.dots).toBe(801);
    expect(m.covered).toEqual([]);
  });

  it.each(WIDTHS.filter((w) => w >= 800))('at %i px: the notes’ words stand apart from each other', (width) => {
    expect(at.get(width)!.wordsMeet).toEqual([]);
  });

  it('the page threw nothing at any width', () => {
    expect(pageErrors).toEqual([]);
  });
});
