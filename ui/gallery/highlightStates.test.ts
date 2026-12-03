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
 */
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { HighlightStates, STATES } from './highlightStates.js';

afterEach(cleanup);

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
      expect(count(block, 'svg.vzf-chart')).toBe(9);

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
