// @vitest-environment jsdom
/**
 * THE GRID KEEPS EQUAL CELLS, AND NEVER GIVES A CHART LESS THAN IT DRAWS IN. Its columns hold the charts row
 * by row; a column holding a declared chart (`CockpitChart.minWidth`) is never narrower than that chart's
 * least width, the rest is shared equally, and when those widths do not fit the grid takes the most columns
 * that do.
 *
 * Before: the gallery's Grid at 1180 × 640 gave each of its five columns a 191 px frame, and the line, which
 * draws in 194, was refused ("191 px wide … too narrow").
 *
 * | case                                                          | before                  | after                                                  |
 * |---------------------------------------------------------------|-------------------------|--------------------------------------------------------|
 * | the gallery's nine charts at 1180 px (line in column 2)       | 5 equal columns, refused| 5 columns, column 2 at least 194 + chrome, rest equal  |
 * | declared widths that do not fit the usual columns             | squeezed                | the most columns that fit (more rows)                  |
 * | not even one column fits                                      | squeezed                | the usual columns; the chart says it is short          |
 * | no band measured, or no width declared                        | equal columns           | equal columns, the same template as before             |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { gridColumns } from './gridColumns.js';
import type { FlowCell, FlowRoom } from './flowRows.js';
import { VizCockpit, type CockpitChart } from './VizCockpit.js';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const GALLERY_ROOM: FlowRoom = { width: 1151, gap: 16, chrome: 26 };
const GALLERY: readonly FlowCell[] = [{ minWidth: 96 }, { minWidth: 194 }, { minWidth: 76 }, {}, { minWidth: 104 }, { minWidth: 100 }, { minWidth: 88 }, {}, {}];

describe('gridColumns', () => {
  it('keeps the gallery\'s five columns at 1180 px, the line\'s column at least its 194 px', () => {
    // nine charts row by row in five columns: column 2 holds the line and the box plot, column 4 the map and the agent chart
    expect(gridColumns(GALLERY, GALLERY_ROOM)).toEqual({ cols: 5, least: [100, 194, 76, 0, 104] });
  });

  it('takes the most columns that fit when the usual ones do not', () => {
    // six 150 px charts usually take three columns (470 px with the gaps); a 400 px band holds two (310), so three rows
    const cells: FlowCell[] = Array.from({ length: 6 }, () => ({ minWidth: 150 }));
    expect(gridColumns(cells, { width: 400, gap: 10, chrome: 0 })).toEqual({ cols: 2, least: [150, 150] });
    // the chrome counts: at 140 px of chrome per cell even two columns (590) do not fit, so one column, six rows
    expect(gridColumns(cells, { width: 400, gap: 10, chrome: 140 })).toEqual({ cols: 1, least: [150] });
  });

  it('keeps the usual columns when not even one fits, and when nothing is measured or declared', () => {
    expect(gridColumns([{ minWidth: 900 }, {}, {}], { width: 400, gap: 0, chrome: 0 })).toEqual({ cols: 2, least: [0, 0] });
    expect(gridColumns(GALLERY)).toEqual({ cols: 5, least: [0, 0, 0, 0, 0] });
    expect(gridColumns(GALLERY, { width: 0, gap: 0, chrome: 0 }).cols).toBe(5);
    expect(gridColumns([{}, {}], GALLERY_ROOM)).toEqual({ cols: 2, least: [0, 0] });
  });
});

describe('the cockpit\'s grid, with a laid-out band', () => {
  const chart = (id: string, minWidth?: number): CockpitChart => ({ id, ...(minWidth === undefined ? {} : { minWidth }), render: () => <svg className="vzf-chart" /> });
  const grid = { preset: 'grid' as const, order: [], focusId: null };
  function layOut(width: number): void {
    vi.stubGlobal('ResizeObserver', class {
      constructor(readonly cb: () => void) {}
      observe(): void { this.cb(); }
      disconnect(): void {}
    });
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.dataset['vzf'] === 'cockpit-charts' ? width : 0; });
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
      if (this.classList.contains('vzf-cockpit-cell')) return 200;
      return this.dataset['vzf'] === 'chart-frame' ? 174 : 0;
    });
  }

  it('gives a declared chart\'s column its least width and the others equal shares', () => {
    layOut(1151);
    const { container } = render(<VizCockpit charts={[chart('a', 300), chart('b'), chart('c'), chart('d')]} layout={grid} />);
    const band = container.querySelector<HTMLElement>('[data-vzf="cockpit-charts"]')!;
    // 16 px gap from the stylesheet is not laid out in jsdom: the gap reads as none; chrome 200 − 174
    expect(band.style.gridTemplateColumns).toBe('minmax(326px, 1fr) minmax(0, 1fr)');
    expect(band.style.gridTemplateRows).toBe('repeat(2, minmax(0, 1fr))');
  });

  it('is the equal grid it always was with no width declared', () => {
    layOut(1151);
    const { container } = render(<VizCockpit charts={[chart('a'), chart('b'), chart('c')]} layout={grid} />);
    expect(container.querySelector<HTMLElement>('[data-vzf="cockpit-charts"]')!.style.gridTemplateColumns).toBe('repeat(2, minmax(0, 1fr))');
  });
});
