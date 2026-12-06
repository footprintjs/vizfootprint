// @vitest-environment jsdom
/**
 * THE FLOW BAND WRAPS RATHER THAN GIVE A CHART LESS THAN IT DRAWS IN. A chart given too little width for
 * its plot is refused in words (`charts/refusal`), so a host declares each chart's least width
 * (`CockpitChart.minWidth`, as the chart's refusal names it) and the cockpit's flow band takes the fewest
 * rows in which every chart's weighted share is at least that. The rows share the band's height, so the
 * cockpit still never scrolls, and the mobile carousel never reads them.
 *
 * Before: the gallery's nine charts sat in one row at its 1180 × 640 smoke viewport, 83–104 px each, and
 * the line, histogram, heatmap and box plot were refused for their width (the line asked 194 px).
 *
 * | case                                                                   | before            | after                                          |
 * |------------------------------------------------------------------------|-------------------|------------------------------------------------|
 * | every chart's share already at least its least width                   | one row           | one row, the band as it was (no wrap marks)    |
 * | the gallery at 1180 px: 9 charts, the line's least width 194            | one row, 4 refused| two rows (5 + 4), each share at least its width|
 * | no number of rows gives every chart its width                           | —                 | the rows leaving the fewest short              |
 * | a band not measured (no layout), or no chart declaring a width          | one row           | one row, nothing observed                      |
 * | a cell's place on a wrapped band                                        | —                 | its weighted share less 1 px, its row's height |
 * | another preset (grid, focus)                                            | as it was         | as it was                                      |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { evenRows, flowRows, flowShare, type FlowCell, type FlowRoom } from './flowRows.js';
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

describe('flowRows, the fewest rows that give every chart its width', () => {
  it('keeps one row while every share is already at least its least width', () => {
    expect(flowRows([{ minWidth: 100 }, { minWidth: 100 }], { width: 400, gap: 0, chrome: 0 })).toEqual([2]);
  });

  it('wraps the gallery at 1180 px onto two rows, five then four, and each share there is at least its width', () => {
    expect(flowRows(GALLERY, GALLERY_ROOM)).toEqual([5, 4]);
    // one row less would leave the line 104 px against its 194
    expect(flowShare(GALLERY, 1, GALLERY_ROOM)).toBeLessThan(194);
    const first = GALLERY.slice(0, 5);
    expect(flowShare(first, 1, GALLERY_ROOM)).toBeGreaterThanOrEqual(194);
    first.forEach((c, i) => expect(flowShare(first, i, GALLERY_ROOM)).toBeGreaterThanOrEqual(c.minWidth ?? 0));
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

  it('splits the charts in order as evenly as they go, the first rows taking one more', () => {
    expect(evenRows(9, 2)).toEqual([5, 4]);
    expect(evenRows(7, 3)).toEqual([3, 2, 2]);
    expect(evenRows(4, 4)).toEqual([1, 1, 1, 1]);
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

  it('observes nothing in another preset or with no chart declaring a width, and stops observing when it unmounts', () => {
    const seen = layOut(500, 26);
    const grid = render(<VizCockpit charts={CHARTS} layout={flow('grid')} />);
    expect(band(grid.container).hasAttribute('data-flow-rows')).toBe(false);
    grid.unmount();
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
