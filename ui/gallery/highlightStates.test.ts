// @vitest-environment jsdom
/**
 * The gallery's `/highlight` figures draw what the page says they draw: a bar
 * chart, a histogram and a bar chart under a host palette, each in the three
 * states, in both themes. (What the PIXELS look like is for a person at
 * `npm run gallery:ui` → http://localhost:5177/highlight; this pins the markup.)
 *
 * | state   | bar (4 bars)                              | histogram (5 bins)                         |
 * |---------|-------------------------------------------|--------------------------------------------|
 * | none    | no share element; labels 40, 30, 22, 9    | no share element; labels 4, 9, 14, 11, 6   |
 * | known   | `12 of 40`, `30 of 30`, `0 of 22`, `1 of 9`; three solid parts | `1 of 4` … ; four solid parts |
 * | unknown | `12 of 40`, `? of 30`, `? of 22`, `? of 9`; three hatched; the count in the chart's name, no note drawn | `1 of 4`, `? of 9`, `14 of 14`, `? of 11`, `? of 6`; three hatched; the same |
 *
 * Under them, in each theme, THE HARD PLACES FOR A HATCH, one histogram of
 * eight bins (seven not known) three times:
 *
 * | place | what the page does                                                     | what is pinned here                                              |
 * |-------|------------------------------------------------------------------------|------------------------------------------------------------------|
 * | whole | pads the chart down to a whole pixel, from where the layout put it     | 0px of padding from a top of 0, 0.75px from a top of 121.25      |
 * | half  | pads it to half a pixel below a whole one                              | 0.5px from a top of 0, 0px from 121.5, 0.25px from 121.25        |
 * | frame | a `<ChartFrame>` in a box of 322.66 by 257.5px                         | the chart is handed 323 by 258 (what the frame measures), in that box |
 *
 * The page's own line heights are the stylesheet's: no `line-height` is
 * written on the page, so a chart may stand on a fraction of a pixel.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { FRAME_BOX, HARD_PLACES, HighlightStates, STATES } from './highlightStates.js';

/** jsdom has no layout: say what a browser would measure for the frame's box (323 by 258, the whole numbers nearest 322.66 by 257.5). */
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(() => 323);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => 258);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The figures mount one microtask after the page commits (see `Figure`). */
const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

const labels = (el: Element): (string | null)[] => [...el.querySelectorAll('.vzf-barval')].map((t) => t.textContent);
const count = (el: Element, selector: string): number => el.querySelectorAll(selector).length;

describe('the gallery highlight page', () => {
  it('draws three states of three charts in each of two themes, and each state is what its heading says — and React warns of nothing', async () => {
    const warned = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container } = render(createElement(HighlightStates));
    await settled();
    expect(warned.mock.calls).toEqual([]);
    warned.mockRestore();
    const blocks = [...container.querySelectorAll('[data-theme-block]')];
    expect(blocks.map((b) => b.getAttribute('data-theme-block'))).toEqual(['light', 'dark']);
    expect(blocks.map((b) => b.parentElement!.getAttribute('data-theme'))).toEqual(['light', 'dark']);
    expect(STATES.map((s) => s.id)).toEqual(['none', 'known', 'unknown']);
    for (const block of blocks) {
      const figure = (name: string): Element => block.querySelector(`[data-figure="${name}"]`)!;
      expect(count(block, '[data-figure]')).toBe(9);
      expect(count(block, '[data-figure] svg.vzf-chart')).toBe(9);

      // NONE: the ordinary chart
      for (const chart of ['bar', 'histogram', 'palette']) expect(count(figure(`${chart}-none`), '[class^="vzf-share"]')).toBe(0);
      expect(labels(figure('bar-none'))).toEqual(['40', '30', '22', '9']);
      expect(labels(figure('histogram-none'))).toEqual(['4', '9', '14', '11', '6']);

      // KNOWN: every mark has its muted total; a part above zero is solid and ends at a level line
      expect(labels(figure('bar-known'))).toEqual(['12 of 40', '30 of 30', '0 of 22', '1 of 9']);
      expect([count(figure('bar-known'), '.vzf-share-context'), count(figure('bar-known'), '.vzf-share-part'), count(figure('bar-known'), '.vzf-share-level'), count(figure('bar-known'), '.vzf-share-unknown')]).toEqual([4, 3, 3, 0]);
      expect(labels(figure('histogram-known'))).toEqual(['1 of 4', '3 of 9', '14 of 14', '0 of 11', '2 of 6']);
      expect([count(figure('histogram-known'), '.vzf-share-context'), count(figure('histogram-known'), '.vzf-share-part'), count(figure('histogram-known'), '.vzf-share-unknown')]).toEqual([5, 4, 0]);
      expect(count(figure('bar-known'), '.vzf-outside-note')).toBe(0);

      // UNKNOWN: hatched, `?`, and one counted sentence in the chart's name; none in the picture
      expect(labels(figure('bar-unknown'))).toEqual(['12 of 40', '? of 30', '? of 22', '? of 9']);
      expect([count(figure('bar-unknown'), '.vzf-share-unknown'), count(figure('bar-unknown'), '.vzf-share-part')]).toEqual([3, 1]);
      expect(count(figure('bar-unknown'), '.vzf-outside-note')).toBe(0);
      expect(figure('bar-unknown').querySelector('svg.vzf-chart')!.getAttribute('aria-label')).toBe('count by category — highlighted part not known for 3 of 4 bars');
      expect(labels(figure('histogram-unknown'))).toEqual(['1 of 4', '? of 9', '14 of 14', '? of 11', '? of 6']);
      expect([count(figure('histogram-unknown'), '.vzf-share-unknown'), count(figure('histogram-unknown'), '.vzf-share-part')]).toEqual([3, 2]);
      expect(count(figure('histogram-unknown'), '.vzf-outside-note')).toBe(0);
      expect(figure('histogram-unknown').querySelector('svg.vzf-chart')!.getAttribute('aria-label')).toBe('histogram of price — highlighted part not known for 3 of 5 bins');

      // the host palette: the part and its total in the bar's own colour, the level line in ink
      const yellow = figure('palette-known').querySelector('.vzf-share-part')!;
      expect(yellow.getAttribute('fill')).toBe('#ffd400');
      expect(figure('palette-known').querySelector('.vzf-share-context')!.getAttribute('stroke')).toBe('#ffd400');
      expect(figure('palette-known').querySelector('.vzf-share-level')!.getAttribute('stroke')).toBe('var(--vzf-ink)');
    }
  });

  it('THE HARD PLACES: the same eight bins, seven not known, on a whole pixel, half a pixel down, and in a ChartFrame whose box is not a whole number of pixels', async () => {
    const top = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
    const paddings = (at: number): (string | undefined)[] => {
      top.mockImplementation(() => ({ top: at }) as DOMRect);
      const { container, unmount } = render(createElement(HighlightStates));
      const read = ['whole', 'half'].map((id) => (container.querySelector(`[data-hard-place="${id}"] > div`) as HTMLElement).style.paddingTop);
      unmount();
      return read;
    };
    // whatever stands above, the chart lands on a whole pixel, or half a pixel under one
    expect(paddings(0)).toEqual(['0px', '0.5px']);
    expect(paddings(121.5)).toEqual(['0.5px', '0px']);
    expect(paddings(121.25)).toEqual(['0.75px', '0.25px']);
    top.mockRestore();

    const { container } = render(createElement(HighlightStates));
    await settled();
    expect(HARD_PLACES.map((p) => p.id)).toEqual(['whole', 'half', 'frame']);
    for (const mode of ['light', 'dark']) {
      const row = container.querySelector(`[data-theme-block="${mode}"] [data-hard-places="${mode}"]`)!;
      expect([...row.querySelectorAll('[data-hard-place]')].map((f) => f.getAttribute('data-hard-place'))).toEqual(['whole', 'half', 'frame']);
      for (const place of row.querySelectorAll('[data-hard-place]')) {
        // one chart each: eight muted totals, seven of them hatched, and the count in its name
        expect([count(place, 'svg.vzf-chart'), count(place, '.vzf-share-context'), count(place, '.vzf-share-unknown'), count(place, '.vzf-share-part')]).toEqual([1, 8, 7, 0]);
        expect(place.querySelector('svg.vzf-chart')!.getAttribute('aria-label')).toBe('histogram of price — highlighted part not known for 7 of 8 bins');
      }
      const viewBox = (id: string): string | null => row.querySelector(`[data-hard-place="${id}"] svg.vzf-chart`)!.getAttribute('viewBox');
      expect([viewBox('whole'), viewBox('half')]).toEqual(['0 0 340 250', '0 0 340 250']);
      // the frame: its box is the fractions, the chart is handed the whole numbers the frame measures
      const frame = row.querySelector('[data-hard-place="frame"] [data-vzf="chart-frame"]')!;
      expect(FRAME_BOX).toEqual({ width: '322.66px', height: '257.5px' });
      expect([(frame.parentElement as HTMLElement).style.width, (frame.parentElement as HTMLElement).style.height]).toEqual(['322.66px', '257.5px']);
      expect(viewBox('frame')).toBe('0 0 323 258');
    }
    // the page writes no line height of its own: a chart stands where the stylesheet's type puts it
    expect([...container.querySelectorAll<HTMLElement>('[data-page="highlight"] *')].filter((el) => el.style.lineHeight !== '')).toEqual([]);
  });

  it('unmounting the page unmounts every renderer it mounted, and one unmounted before its figures drew mounts none', async () => {
    const warned = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container, unmount } = render(createElement(HighlightStates));
    const hosts = [...container.querySelectorAll('[data-figure] > div')];
    expect(hosts).toHaveLength(18);
    await settled();
    for (const host of hosts) expect(host.childElementCount).toBe(1);
    unmount();
    await settled();
    for (const host of hosts) expect(host.childElementCount).toBe(0);

    const early = render(createElement(HighlightStates));
    const earlyHosts = [...early.container.querySelectorAll('[data-figure] > div')];
    early.unmount();
    await settled();
    for (const host of earlyHosts) expect(host.childElementCount).toBe(0);
    expect(warned.mock.calls).toEqual([]);
    warned.mockRestore();
  });
});
