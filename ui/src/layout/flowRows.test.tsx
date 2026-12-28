// @vitest-environment jsdom
/**
 * THE FLOW BAND WRAPS RATHER THAN GIVE A CHART LESS THAN IT DRAWS IN. A chart given too little width for
 * its plot is refused in words (`charts/refusal`), so a host declares each chart's least width
 * (`CockpitChart.minWidth`, as the chart's refusal names it) and the cockpit's flow band searches every split
 * of its charts, in order, into contiguous rows: the fewest charts short, then the fewest rows, then the
 * largest smallest slack (share less least width), then the split whose last row starts latest. The rows
 * share the band's height, so the cockpit still never scrolls, and the mobile carousel never reads them.
 *
 * Before: the gallery's nine charts sat in one row at its 1180 × 640 smoke viewport, 83–104 px each, and
 * the line, histogram, heatmap and box plot were refused for their width (the line asked 194 px).
 *
 * | case                                                                   | before            | after                                          |
 * |------------------------------------------------------------------------|-------------------|------------------------------------------------|
 * | every chart's share already at least its least width                   | one row           | one row, the band as it was (no wrap marks)    |
 * | the gallery at 1180 px: 9 charts, the line's least width 194            | one row, 4 refused| two rows (4 + 5), each share at least its width|
 * | a wide chart first, three narrow after (reviewer, round five)           | (even splits: 4 rows) | [1, 3]: two rows                           |
 * | weights 10, 1, 1 at 400 px, each least width 100 (reviewer)             | (even splits: 3 rows) | [1, 2]: two rows                           |
 * | two splits with the fewest rows                                         | —                 | the one whose tightest chart has most to spare |
 * | 600 random bands of up to 8 charts against a brute force                | —                 | the brute force's split, row count and slack   |
 * | no number of rows gives every chart its width                           | —                 | the rows leaving the fewest short              |
 * | more than MAX_FLOW_CELLS charts                                         | —                 | one row, not searched                          |
 * | a band not measured (no layout), or no chart declaring a width          | one row           | one row, nothing observed                      |
 * | a cell's place on a wrapped band                                        | —                 | its weighted share less 1 px, its row's height |
 * | the focus preset                                                        | as it was         | as it was (its rail draws scaled thumbnails)   |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { betterSplit, flowRows, flowShare, MAX_FLOW_CELLS, type FlowCell, type FlowRoom } from './flowRows.js';
import { VizCockpit, type CockpitChart } from './VizCockpit.js';
import type { LayoutView } from '../adapter/types.js';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The gallery's band at its smoke viewport: 1151 px wide, 16 px gaps, 26 px of cell chrome. */
const GALLERY_ROOM: FlowRoom = { width: 1151, gap: 16, chrome: 26 };
const GALLERY: readonly FlowCell[] = [
  { weight: 3, minWidth: 96 },
  { weight: 3, minWidth: 194 },
  { weight: 2.5, minWidth: 76 },
  { weight: 2.5 },
  { weight: 2.5, minWidth: 104 },
  { weight: 2.5, minWidth: 100 },
  { weight: 2.5, minWidth: 88 },
  { weight: 2.5 },
  { weight: 2.5 },
];

/** A split weighed by the rule the file states, worked out here from each chart's share: `lengths` is its row lengths in order. */
function scoreSplit(cells: readonly FlowCell[], lengths: readonly number[], room: FlowRoom): Parameters<typeof betterSplit>[0] {
  const starts = lengths.map((_, row) => lengths.slice(0, row).reduce((sum, length) => sum + length, 0));
  const spare = lengths.flatMap((length, row) => {
    const charts = cells.slice(starts[row], starts[row]! + length);
    return charts.flatMap(({ minWidth }, at) => (minWidth === undefined ? [] : [flowShare(charts, at, room) - minWidth]));
  });
  return { short: spare.filter((px) => px < 0).length, rows: lengths.length, slack: Math.min(Number.POSITIVE_INFINITY, ...spare) };
}

describe('flowRows, the fewest rows that give every chart its width', () => {
  it('keeps one row while every share is already at least its least width', () => {
    expect(flowRows([{ minWidth: 100 }, { minWidth: 100 }], { width: 400, gap: 0, chrome: 0 })).toEqual([2]);
  });

  it('wraps the gallery at 1180 px onto two rows, four then five, and each share there is at least its width', () => {
    expect(flowRows(GALLERY, GALLERY_ROOM)).toEqual([4, 5]);
    // one row would leave the line 104 px against its 194
    expect(flowShare(GALLERY, 1, GALLERY_ROOM)).toBeLessThan(194);
    // both [5, 4] and [4, 5] fit; [4, 5] leaves the line 81 px to spare where [5, 4] leaves it 22
    expect(scoreSplit(GALLERY, [5, 4], GALLERY_ROOM)).toMatchObject({ short: 0, rows: 2 });
    expect(scoreSplit(GALLERY, [5, 4], GALLERY_ROOM).slack).toBeCloseTo(21.6, 1);
    expect(scoreSplit(GALLERY, [4, 5], GALLERY_ROOM).slack).toBeCloseTo(80.8, 1);
  });

  it('takes the rows leaving the fewest charts short when no number of rows gives every chart its width', () => {
    // a 300 px chart never fits a 200 px band; one row also leaves the 120 px chart short, two rows do not
    expect(flowRows([{ minWidth: 300 }, { minWidth: 120 }], { width: 200, gap: 0, chrome: 0 })).toEqual([1, 1]);
    // equally short at every count: the fewest rows
    expect(flowRows([{ minWidth: 300 }, {}], { width: 200, gap: 0, chrome: 0 })).toEqual([2]);
  });

  it('is one row with no band measured, and nothing with no charts', () => {
    expect(flowRows(GALLERY)).toEqual([9]);
    expect(flowRows(GALLERY, { width: 0, gap: 16, chrome: 26 })).toEqual([9]);
    expect(flowRows([], GALLERY_ROOM)).toEqual([]);
  });

  it('searches every contiguous split, not only even ones: the reviewer\'s two bands take two rows', () => {
    const room = (width: number): FlowRoom => ({ width, gap: 0, chrome: 0 });
    // even splits found no fit short of four rows; the wide chart alone, then the three narrow ones, fits in two
    expect(flowRows([{ minWidth: 400 }, { minWidth: 100 }, { minWidth: 100 }, { minWidth: 100 }], room(500))).toEqual([1, 3]);
    // a heavy chart first: even splits needed three rows; it alone, then the two light ones, fits in two
    expect(flowRows([{ weight: 10, minWidth: 100 }, { weight: 1, minWidth: 100 }, { weight: 1, minWidth: 100 }], room(400))).toEqual([1, 2]);
  });

  it('between splits with the fewest rows, takes the one whose tightest chart has the most to spare, then the latest last row', () => {
    const room: FlowRoom = { width: 300, gap: 0, chrome: 0 };
    // [1, 2] gives the 140 px chart 150 (10 spare); [2, 1] gives it 150 too: the smallest slack is 10 either way,
    // so the split whose last row starts later wins
    const cells: FlowCell[] = [{ minWidth: 100 }, { minWidth: 140 }, { minWidth: 100 }];
    expect(scoreSplit(cells, [1, 2], room).slack).toBe(10);
    expect(scoreSplit(cells, [2, 1], room).slack).toBe(10);
    expect(flowRows(cells, room)).toEqual([2, 1]);
    // a wide chart first: only [1, 2] fits in two rows
    const loose: FlowCell[] = [{ minWidth: 200 }, { minWidth: 120 }, { minWidth: 120 }];
    // [1, 2]: 300 − 200 = 100, 150 − 120 = 30 → slack 30; [2, 1]: 150 − 200 < 0, short — so [1, 2]
    expect(flowRows(loose, room)).toEqual([1, 2]);
    expect(betterSplit({ short: 0, rows: 2, slack: 30 }, { short: 0, rows: 2, slack: 10 })).toBe(true);
    expect(betterSplit({ short: 0, rows: 3, slack: 99 }, { short: 0, rows: 2, slack: 0 })).toBe(false);
    expect(betterSplit({ short: 1, rows: 1, slack: 99 }, { short: 0, rows: 4, slack: 0 })).toBe(false);
  });

  it('is the brute force\'s answer over every contiguous split, for 600 random bands of up to 8 charts', () => {
    // a seeded generator (mulberry32), so a failure names its case and reruns the same
    let seed = 0x5eed;
    const random = (): number => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    /** Every split of n charts into contiguous rows: the row lengths. */
    const splits = (n: number): number[][] =>
      n === 0 ? [[]] : Array.from({ length: n }, (_, i) => i + 1).flatMap((first) => splits(n - first).map((rest) => [first, ...rest]));
    for (let trial = 0; trial < 600; trial++) {
      const n = 1 + Math.floor(random() * 8);
      const cells: FlowCell[] = Array.from({ length: n }, () => ({
        weight: 1 + Math.floor(random() * 5),
        ...(random() < 0.8 ? { minWidth: 40 + Math.floor(random() * 300) } : {}),
      }));
      const room: FlowRoom = { width: 200 + Math.floor(random() * 1000), gap: Math.floor(random() * 20), chrome: Math.floor(random() * 30) };
      const best = splits(n).reduce((a, b) => (betterSplit(scoreSplit(cells, b, room), scoreSplit(cells, a, room)) ? b : a));
      const got = flowRows(cells, room);
      const want = scoreSplit(cells, best, room);
      const have = scoreSplit(cells, got, room);
      const named = `trial ${String(trial)}: ${JSON.stringify({ cells, room })}`;
      expect(got.reduce((a, b) => a + b, 0), named).toBe(n);
      expect({ short: have.short, rows: have.rows }, named).toEqual({ short: want.short, rows: want.rows });
      expect(have.slack, named).toBeCloseTo(want.slack, 9);
    }
  });

  it('does not search a band of more than MAX_FLOW_CELLS charts: one row', () => {
    const many: FlowCell[] = Array.from({ length: MAX_FLOW_CELLS + 1 }, () => ({ minWidth: 500 }));
    expect(flowRows(many, GALLERY_ROOM)).toEqual([MAX_FLOW_CELLS + 1]);
  });
});

// ── the cockpit, with a laid-out band ─────────────────────────────────────────────────────────────

const flow = (preset: LayoutView['preset'] = 'flow'): LayoutView => ({ preset, order: [], focusId: null });
const chart = (id: string, weight: number, minWidth?: number): CockpitChart => ({ id, weight, ...(minWidth === undefined ? {} : { minWidth }), render: () => <svg className="vzf-chart" /> });

/** A ResizeObserver that reports at once (counting the band's observers), and a band laid out `width` px wide with `chrome` px round each frame. */
function layOut(width: number, chrome: number, gap = '16px'): { observers: number; disconnected: number } {
  const seen = { observers: 0, disconnected: 0 };
  // counts only the observers of the band (each chart frame observes its own size too)
  vi.stubGlobal('ResizeObserver', class {
    band = false;
    constructor(readonly cb: () => void) {}
    observe(el: HTMLElement): void { if (el.dataset['vzf'] === 'cockpit-charts') { this.band = true; seen.observers++; } this.cb(); }
    disconnect(): void { if (this.band) seen.disconnected++; }
  });
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.dataset['vzf'] === 'cockpit-charts' ? width : 0; });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
    if (this.classList.contains('vzf-cockpit-cell')) return 200;
    return this.dataset['vzf'] === 'chart-frame' ? 200 - chrome : 0;
  });
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el) => (el instanceof HTMLElement && el.dataset['vzf'] === 'cockpit-charts' ? ({ columnGap: gap } as CSSStyleDeclaration) : real(el)));
  return seen;
}

const band = (root: ParentNode): HTMLElement => root.querySelector('[data-vzf="cockpit-charts"]')!;
const cellOf = (root: ParentNode, id: string): HTMLElement => root.querySelector(`[data-chart="${id}"]`)!;

describe('the cockpit\'s flow band, wrapped by the charts\' least widths', () => {
  const CHARTS = [chart('scatter', 3, 96), chart('line', 3, 194), chart('bar', 2.5, 76), chart('map', 2.5)];

  it('wraps onto the rows that give every chart its width, each cell placed by its weighted share and its row\'s height', () => {
    layOut(500, 26);
    const { container } = render(<VizCockpit charts={CHARTS} layout={flow()} />);
    // one row: the line's share is (500 − 48) × 3/11 − 26 ≈ 97 px, short of 194; two rows of two give it 194
    expect(band(container).getAttribute('data-flow-rows')).toBe('2');
    const line = cellOf(container, 'line').style;
    expect(line.getPropertyValue('--vzf-flow-grow')).toBe('3');
    expect(line.getPropertyValue('--vzf-flow-basis')).toBe('calc((100% - 16px) * 0.5 - 1px)');
    expect(line.getPropertyValue('--vzf-flow-height')).toBe('calc((100% - 16px) / 2)');
    const map = cellOf(container, 'map').style;
    expect(map.getPropertyValue('--vzf-flow-basis')).toBe('calc((100% - 16px) * 0.5 - 1px)');
  });

  it('stays the one weighted row it always was while every chart has its width', () => {
    layOut(2000, 26);
    const { container } = render(<VizCockpit charts={CHARTS} layout={flow()} />);
    expect(band(container).hasAttribute('data-flow-rows')).toBe(false);
    expect(cellOf(container, 'line').getAttribute('style')).toBeNull();
    expect(band(container).style.gridTemplateColumns).toBe('minmax(0, 3fr) minmax(0, 3fr) minmax(0, 2.5fr) minmax(0, 2.5fr)');
  });

  it('observes nothing in Focus or with no chart declaring a width, and stops observing when it unmounts', () => {
    const seen = layOut(500, 26);
    const focus = render(<VizCockpit charts={CHARTS} layout={flow('focus')} />);
    expect(band(focus.container).hasAttribute('data-flow-rows')).toBe(false);
    focus.unmount();
    const plain = render(<VizCockpit charts={CHARTS.map(({ minWidth: _m, ...c }) => c)} layout={flow()} />);
    expect(band(plain.container).hasAttribute('data-flow-rows')).toBe(false);
    plain.unmount();
    expect(seen.observers).toBe(0);
    const wrapping = render(<VizCockpit charts={CHARTS} layout={flow()} />);
    expect(seen.observers).toBe(1);
    wrapping.unmount();
    expect(seen.disconnected).toBe(1);
  });

  it('reads a gap it cannot parse as none, and a chart with no weight as weight 1', () => {
    layOut(400, 26, 'normal');
    const unweighted = (id: string, minWidth: number): CockpitChart => ({ id, minWidth, render: () => <svg className="vzf-chart" /> });
    const { container } = render(<VizCockpit charts={[unweighted('line', 300), unweighted('bar', 150)]} layout={flow()} />);
    expect(cellOf(container, 'line').style.getPropertyValue('--vzf-flow-grow')).toBe('1');
    // no gap: one row gives each 200 − 26 = 174, short of the line's 300; two rows give 374 and 374
    expect(band(container).getAttribute('data-flow-rows')).toBe('2');
    expect(cellOf(container, 'line').style.getPropertyValue('--vzf-flow-height')).toBe('calc((100% - 0px) / 2)');
  });

  it('does not observe where there is no ResizeObserver: one row', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    const { container } = render(<VizCockpit charts={CHARTS} layout={flow()} />);
    expect(band(container).hasAttribute('data-flow-rows')).toBe(false);
  });
});
