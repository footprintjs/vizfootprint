// @vitest-environment jsdom
/**
 * THE ROUND TRIP, PER CHART: what a chart answers for a mark is the box of the
 * element it drew for that mark, on the page. The oracle reads the drawn
 * element's own attributes (`cx`/`cy`/`r`, `x`/`y`/`width`/`height`) and lays
 * them on the page by hand; the chart answers from its scales. jsdom lays out
 * nothing, so each test places the chart's SVG on the page (`lay`).
 *
 * | chart     | scales asked                     | marks asked                          |
 * |-----------|----------------------------------|--------------------------------------|
 * | scatter   | linear x/y, log x                | every point by a row id              |
 * | line      | numbers, dates, band, log y      | every point by a row id; dots off    |
 * | histogram | linear, log, dated edges         | every bin by `x0` and by a row id    |
 * | bar       | band x, linear counts            | every bar by category and row id; grouped |
 * | table     | none                             | every row by its id: its first cell in view |
 * | heatmap   | number or date x, band of rows y | every cell by its bucket and its row |
 * | box plot  | band x, number or date y         | every box by its category            |
 * | network   | none                             | every node by its id                 |
 * | map       | none                             | every region by its name             |
 */
import { describe, expect, it, afterEach } from 'vitest';
import { Suspense, startTransition, useState, type ReactElement } from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { locatePort, type LocatePort, type Place, type ScreenBox } from '../../contract/locate.js';
import { createScheduler, manual } from '../../scheduler/index.js';
import { evenSlices } from '../markLayers/index.js';
import { VizScatter, PAD as SCATTER_PAD } from '../VizScatter.js';
import { VizLine } from '../VizLine.js';
import { VizHistogram } from '../VizHistogram.js';
import { VizBar } from '../VizBar.js';
import { VizTable } from '../VizTable.js';
import { VizHeatmap } from '../VizHeatmap.js';
import { VizBoxPlot, type BoxPlotDatum } from '../VizBoxPlot.js';
import { VizNetwork, type NetworkNode } from '../VizNetwork.js';
import { VizMap, type GeoFeature, type GeoFeatureCollection } from '../VizMap.js';
import type { LocateQuestion } from '../../contract/locate.js';

afterEach(cleanup);

const LEFT = 100;
const TOP = 50;
const SCALE = 2;

/** Put the chart's SVG on the page at (LEFT, TOP), drawn at SCALE times its viewBox. */
function lay(container: HTMLElement, selector = 'svg'): SVGSVGElement {
  const svg = container.querySelector<SVGSVGElement>(selector)!;
  const [, , w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number];
  svg.getBoundingClientRect = () => ({ left: LEFT, top: TOP, width: w * SCALE, height: h * SCALE }) as DOMRect;
  return svg;
}

/** The oracle: a drawn element's own box, laid on the page by hand. */
function drawnBox(el: Element): ScreenBox {
  const n = (name: string): number => Number(el.getAttribute(name));
  const [x, y, w, h] = el.tagName === 'circle' ? [n('cx') - n('r'), n('cy') - n('r'), 2 * n('r'), 2 * n('r')] : [n('x'), n('y'), n('width'), n('height')];
  return { left: LEFT + x * SCALE, top: TOP + y * SCALE, width: w * SCALE, height: h * SCALE };
}

function expectBox(place: Place, box: ScreenBox): void {
  if (!place.found || place.kind !== 'box') throw new Error(`expected a box, got ${JSON.stringify(place)}`);
  for (const side of ['left', 'top', 'width', 'height'] as const) expect(place.box[side]).toBeCloseTo(box[side], 6);
}

const row = (port: LocatePort, id: string): Place => port.locate({ kind: 'mark', mark: { by: 'row', id } });

describe('scatter', () => {
  const data = [1, 3, 7, 20, 55].map((v, i) => ({ id: `p${i}`, x: v, y: 10 - i, rowIds: [`r${i}`] }));

  it.each([['linear', undefined], ['log', { transform: { x: 'log' as const } }]])('every point by a row id is its dot (%s x)', (_, domain) => {
    const port = locatePort();
    const { container } = render(<VizScatter data={data} locate={port} {...(domain === undefined ? {} : { domain })} />);
    lay(container);
    const dots = [...container.querySelectorAll('circle.vzf-dot')];
    expect(dots).toHaveLength(5);
    dots.forEach((dot, i) => expectBox(row(port, `r${i}`), drawnBox(dot)));
  });

  it('a value stands on its axis: x on the plot floor, y on the axis edge (left, or right)', () => {
    const port = locatePort();
    const view = render(<VizScatter data={data} locate={port} width={500} height={300} />);
    lay(view.container);
    const at = (p: Place) => (p.found && p.kind === 'position' ? p.point : undefined);
    const x = at(port.locate({ kind: 'value', channel: 'x', value: 20 }))!;
    expect(x.y).toBeCloseTo(TOP + (300 - SCATTER_PAD.b) * SCALE);
    expect(at(port.locate({ kind: 'value', channel: 'y', value: 8 }))!.x).toBeCloseTo(LEFT + SCATTER_PAD.l * SCALE);
    // the point's own centre is where its x value and its y value meet
    const dot = drawnBox(view.container.querySelectorAll('circle.vzf-dot')[3]!);
    expect(x.x).toBeCloseTo(dot.left + dot.width / 2);
    expect(at(port.locate({ kind: 'value', channel: 'y', value: 7 }))!.y).toBeCloseTo(dot.top + dot.height / 2);
    view.rerender(<VizScatter data={data} locate={port} width={500} height={300} axisSide="right" />);
    expect(at(port.locate({ kind: 'value', channel: 'y', value: 8 }))!.x).toBeCloseTo(LEFT + (500 - SCATTER_PAD.l) * SCALE);
  });

  it('a point a logarithm cannot place is held but not drawn; a point past the drawn slices is not drawn yet', async () => {
    const port = locatePort();
    const logged = render(<VizScatter data={[...data, { id: 'z', x: 0, y: 1, rowIds: ['zero'] }]} domain={{ transform: { x: 'log' } }} locate={port} />);
    lay(logged.container);
    expect(row(port, 'zero')).toMatchObject({ found: false, reason: 'not-drawn' });
    expect(row(port, 'nobody')).toMatchObject({ found: false, reason: 'no-mark' });
    expect(port.locate({ kind: 'mark', mark: { by: 'category', category: 'A' } })).toMatchObject({ found: false, reason: 'not-answered' });
    logged.unmount();

    const frames = manual();
    const scheduler = createScheduler({ frames });
    const many = Array.from({ length: 7 }, (_, i) => ({ id: `q${i}`, x: i, y: i, rowIds: [`q${i}`] }));
    const sliced = render(<VizScatter data={many} locate={port} draw={{ slices: evenSlices({ whole: 4, size: 2 }), scheduler: () => scheduler, now: () => frames.now() }} />);
    lay(sliced.container);
    expect(row(port, 'q1').found).toBe(true);
    expect(row(port, 'q6')).toMatchObject({ found: false, reason: 'not-drawn-yet', words: 'the row "q6" has no place on screen: the mark is not drawn yet.' });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
    for (let frame = 0; frame < 4; frame++) await act(async () => { frames.runSlice(); await Promise.resolve(); await Promise.resolve(); });
    expectBox(row(port, 'q6'), drawnBox(sliced.container.querySelectorAll('circle.vzf-dot')[6]!));
  });

  it('a chart refused for room draws no plot, and a chart of no size is not laid out', () => {
    const port = locatePort();
    const tiny = render(<VizScatter data={data} locate={port} width={60} height={40} />);
    expect(tiny.container.querySelector('svg.vzf-scatter')).toBeNull();
    expect(row(port, 'r0')).toMatchObject({ found: false, reason: 'no-plot' });
    tiny.unmount();
    render(<VizScatter data={data} locate={port} />);
    expect(row(port, 'r0')).toMatchObject({ found: false, reason: 'not-laid-out' });
  });
});

describe('line', () => {
  const ids = (i: number) => [`r${i}`];
  const numbers = [1, 2, 4, 8].map((at, i) => ({ at, value: 10 + i * i, rowIds: ids(i) }));
  const dates = ['2024-01-01', '2024-02-01', '2024-03-01'].map((date, i) => ({ date, value: i + 1, rowIds: ids(i) }));
  const bands = ['a', 'b', 'c'].map((category, i) => ({ category, value: i + 2, rowIds: ids(i) }));

  it.each([
    ['numbers', numbers, undefined],
    ['dates', dates, undefined],
    ['band', bands, undefined],
    ['log y', numbers, { transform: { y: 'log' as const } }],
  ])('every point by a row id is its dot (%s)', (_, data, domain) => {
    const port = locatePort();
    const { container } = render(<VizLine data={data} locate={port} {...(domain === undefined ? {} : { domain })} />);
    lay(container);
    const dots = [...container.querySelectorAll('circle.vzf-line-dot')];
    expect(dots).toHaveLength(data.length);
    dots.forEach((dot, i) => expectBox(row(port, `r${i}`), drawnBox(dot)));
  });

  it('reads a date as its ISO string or its epoch, a slot by its name, and refuses the wrong type', () => {
    const port = locatePort();
    const view = render(<VizLine data={dates} locate={port} />);
    lay(view.container);
    const iso = port.locate({ kind: 'value', channel: 'x', value: '2024-02-01' });
    expect(iso).toEqual(port.locate({ kind: 'value', channel: 'x', value: Date.parse('2024-02-01') }));
    expect(port.locate({ kind: 'value', channel: 'x', value: 'not a date' })).toMatchObject({ reason: 'not-placeable' });
    view.rerender(<VizLine data={bands} locate={port} />);
    expect(port.locate({ kind: 'value', channel: 'x', value: 'b' }).found).toBe(true);
    expect(port.locate({ kind: 'value', channel: 'x', value: 'z' })).toMatchObject({ reason: 'outside-domain' });
    expect(port.locate({ kind: 'value', channel: 'x', value: 1 })).toMatchObject({ reason: 'not-placeable' });
    expect(port.locate({ kind: 'mark', mark: { by: 'bin', x0: 1 } })).toMatchObject({ reason: 'not-answered' });
  });

  it('a point with no dot drawn answers the vertex itself; a point a window left out is not drawn', () => {
    const port = locatePort();
    const view = render(<VizLine data={numbers} dots="none" locate={port} />);
    lay(view.container);
    const p = row(port, 'r2');
    expect(p).toMatchObject({ found: true, kind: 'box', box: { width: 0, height: 0 } });
    view.rerender(<VizLine data={numbers} xDomain={[1, 2]} locate={port} />);
    expect(row(port, 'r3')).toMatchObject({ reason: 'not-drawn' });
    expect(row(port, 'nobody')).toMatchObject({ reason: 'no-mark' });
  });
});

describe('histogram', () => {
  const bins = [[0, 10, 4], [10, 20, 9], [20, 40, 2]].map(([x0, x1, count], i) => ({ x0: x0!, x1: x1!, count: count!, rowIds: [`r${i}`] }));
  const logBins = [[1, 10, 3], [10, 100, 5], [100, 1000, 1]].map(([x0, x1, count], i) => ({ x0: x0!, x1: x1!, count: count!, rowIds: [`r${i}`] }));
  const dated = [['2024-01-01', '2024-02-01', 2], ['2024-02-01', '2024-03-01', 6]].map(([x0, x1, count], i) => ({ x0: x0 as string, x1: x1 as string, count: count as number, rowIds: [`r${i}`] }));

  it.each([['linear', bins, undefined], ['log', logBins, { transform: { x: 'log' as const } }], ['dated', dated, undefined]])('every bin by its x0 and by a row id is its bar (%s)', (_, data, domain) => {
    const port = locatePort();
    const { container } = render(<VizHistogram data={data} locate={port} {...(domain === undefined ? {} : { domain })} />);
    lay(container);
    const bars = [...container.querySelectorAll('rect.vzf-histbar')];
    expect(bars).toHaveLength(data.length);
    bars.forEach((bar, i) => {
      expectBox(port.locate({ kind: 'mark', mark: { by: 'bin', x0: data[i]!.x0 } }), drawnBox(bar));
      expectBox(row(port, `r${i}`), drawnBox(bar));
    });
  });

  it('a dated axis reads an ISO edge where its bin begins', () => {
    const port = locatePort();
    const { container } = render(<VizHistogram data={dated} locate={port} />);
    lay(container);
    const second = drawnBox(container.querySelectorAll('rect.vzf-hist-hit')[1]!);
    const at = port.locate({ kind: 'value', channel: 'x', value: '2024-02-01' });
    expect(at.found && at.kind === 'position' && at.point.x).toBeCloseTo(second.left);
    expect(port.locate({ kind: 'value', channel: 'x', value: 'soon' })).toMatchObject({ reason: 'not-placeable' });
  });

  it('a range of edges spans the bins between them, floor to ceiling of the plot', () => {
    const port = locatePort();
    const { container } = render(<VizHistogram data={bins} locate={port} />);
    lay(container);
    const hits = [...container.querySelectorAll('rect.vzf-hist-hit')].map(drawnBox);
    expectBox(port.locate({ kind: 'range', channel: 'x', from: 10, to: 40 }), { left: hits[1]!.left, top: hits[1]!.top, width: hits[2]!.left + hits[2]!.width - hits[1]!.left, height: hits[1]!.height });
    expect(port.locate({ kind: 'range', channel: 'x', from: 10, to: 41 })).toMatchObject({ reason: 'outside-domain' });
  });

  it('a bin a logarithm cannot place is not drawn; overlaid groups answer no bin', () => {
    const port = locatePort();
    const view = render(<VizHistogram data={[{ x0: 0, x1: 1, count: 1, rowIds: ['zero'] }, ...logBins]} domain={{ transform: { x: 'log' } }} locate={port} />);
    lay(view.container);
    expect(port.locate({ kind: 'mark', mark: { by: 'bin', x0: 0 } })).toMatchObject({ reason: 'not-drawn' });
    expect(port.locate({ kind: 'mark', mark: { by: 'category', category: 'a' } })).toMatchObject({ reason: 'not-answered' });
    view.rerender(<VizHistogram data={bins.flatMap((b) => [{ ...b, group: 'g' }, { ...b, group: 'h' }])} groupField="g" locate={port} />);
    expect(port.locate({ kind: 'mark', mark: { by: 'bin', x0: 0 } })).toMatchObject({ reason: 'not-answered' });
  });
});

describe('bar', () => {
  const data = [['East', 3], ['West', 9], ['North', 5]].map(([category, count], i) => ({ category: category as string, count: count as number, rowIds: [`r${i}`] }));

  it('every bar by its category and by a row id is its rect; a category is its band', () => {
    const port = locatePort();
    const { container } = render(<VizBar data={data} locate={port} />);
    lay(container);
    const bars = [...container.querySelectorAll('rect.vzf-barrect')];
    expect(bars).toHaveLength(3);
    bars.forEach((bar, i) => {
      expectBox(port.locate({ kind: 'mark', mark: { by: 'category', category: data[i]!.category } }), drawnBox(bar));
      expectBox(row(port, `r${i}`), drawnBox(bar));
      const middle = port.locate({ kind: 'value', channel: 'x', value: data[i]!.category });
      const box = drawnBox(bar);
      expect(middle.found && middle.kind === 'position' && middle.point.x).toBeCloseTo(box.left + box.width / 2);
      // a count is placed where the bar's top is
      const count = port.locate({ kind: 'value', channel: 'y', value: data[i]!.count });
      expect(count.found && count.kind === 'position' && count.point.y).toBeCloseTo(box.top);
    });
  });

  it('an empty band draws no bar; a bin is not a bar question', () => {
    const port = locatePort();
    const { container } = render(<VizBar data={data} domain={{ categories: ['East', 'South', 'West', 'North'] }} locate={port} />);
    lay(container);
    expect(port.locate({ kind: 'mark', mark: { by: 'category', category: 'South' } })).toMatchObject({ reason: 'no-mark' });
    expect(port.locate({ kind: 'mark', mark: { by: 'category', category: 'Nowhere' } })).toMatchObject({ reason: 'no-mark' });
    expect(port.locate({ kind: 'mark', mark: { by: 'bin', x0: 0 } })).toMatchObject({ reason: 'not-answered' });
    expect(port.locate({ kind: 'value', channel: 'y', value: 1000 })).toMatchObject({ reason: 'outside-domain' });
  });

  it('a grouped band is the box round its drawn bars', () => {
    const port = locatePort();
    const grouped = [{ category: 'East', count: 2, group: 'a' }, { category: 'East', count: 6, group: 'b' }, { category: 'West', count: 4, group: 'a' }];
    const { container } = render(<VizBar data={grouped} groupField="g" locate={port} />);
    lay(container);
    const east = [...container.querySelectorAll('rect.vzf-barrect')].slice(0, 2).map(drawnBox);
    const right = Math.max(...east.map((b) => b.left + b.width));
    const bottom = Math.max(...east.map((b) => b.top + b.height));
    const top = Math.min(...east.map((b) => b.top));
    expectBox(port.locate({ kind: 'mark', mark: { by: 'category', category: 'East' } }), { left: east[0]!.left, top, width: right - east[0]!.left, height: bottom - top });
    cleanup();
    const withEmpty = locatePort();
    lay(render(<VizBar data={grouped} groupField="g" domain={{ categories: ['East', 'South', 'West'] }} locate={withEmpty} />).container);
    expect(withEmpty.locate({ kind: 'mark', mark: { by: 'category', category: 'South' } })).toMatchObject({ reason: 'no-mark' });
  });
});

describe('table', () => {
  const data = [{ id: 'a', n: 1 }, { id: 'b', n: 2 }];

  /**
   * Lay the table out by hand, as a browser lays it: its scroll frame at (10, 20), 200 × `height` px of client
   * area, rows of 30 px and cells of the widths given, the frame scrolled `scrollLeft` px sideways and by its own
   * `scrollTop` down (read each time a box is asked). The header is 24 px, and as the stylesheet makes it
   * (`.vzf-table thead th { position: sticky; top: 0 }`) its CELLS stick to the frame's top while the `thead`'s
   * own box scrolls away with the rows.
   */
  function layTable(container: HTMLElement, widths: readonly number[], scrollLeft = 0, height = 100): HTMLElement {
    const frame = container.querySelector<HTMLElement>('.vzf-table-scroll')!;
    frame.getBoundingClientRect = () => ({ left: 10, top: 20, width: 200, height }) as DOMRect;
    for (const [name, value] of [['clientLeft', 0], ['clientTop', 0], ['clientWidth', 200], ['clientHeight', height]] as const) Object.defineProperty(frame, name, { value, configurable: true });
    const total = widths.reduce((a, b) => a + b, 0);
    container.querySelector('thead')!.getBoundingClientRect = () => ({ left: 10 - scrollLeft, top: 20 - frame.scrollTop, width: total, height: 24 }) as DOMRect;
    [...container.querySelectorAll('thead th')].forEach((th, j) => {
      const left = 10 - scrollLeft + widths.slice(0, j).reduce((a, b) => a + b, 0);
      th.getBoundingClientRect = () => ({ left, top: 20, width: widths[j]!, height: 24 }) as DOMRect;
    });
    [...container.querySelectorAll('tbody tr')].forEach((tr, i) => {
      const top = (): number => 20 + 24 + i * 30 - frame.scrollTop;
      tr.getBoundingClientRect = () => ({ left: 10 - scrollLeft, top: top(), width: total, height: 30 }) as DOMRect;
      [...tr.querySelectorAll('td')].forEach((td, j) => {
        const left = 10 - scrollLeft + widths.slice(0, j).reduce((a, b) => a + b, 0);
        td.getBoundingClientRect = () => ({ left, top: top(), width: widths[j]!, height: 30 }) as DOMRect;
      });
    });
    return frame;
  }

  it('a row is its first cell in view, in the order drawn; a table has no scale', () => {
    const port = locatePort();
    const { container } = render(<VizTable data={data} columns={['id', 'n']} sort={{ field: 'n', dir: 'desc' }} locate={port} />);
    layTable(container, [80, 80]);
    // sorted descending: the first drawn row is `b`, just under the header
    expect(row(port, 'b')).toEqual({ found: true, kind: 'box', box: { left: 10, top: 44, width: 80, height: 30 } });
    expect(row(port, 'a')).toEqual({ found: true, kind: 'box', box: { left: 10, top: 74, width: 80, height: 30 } });
    expect(row(port, 'z')).toMatchObject({ reason: 'no-mark' });
    expect(port.locate({ kind: 'value', channel: 'x', value: 1 })).toMatchObject({ reason: 'no-scale' });
    expect(port.locate({ kind: 'mark', mark: { by: 'category', category: 'a' } })).toMatchObject({ reason: 'not-answered' });
  });

  it('in a wide table scrolled sideways the place is the first cell the frame shows, cut to it, never the row\'s middle', () => {
    const port = locatePort();
    const { container } = render(<VizTable data={data} columns={['id', 'n']} locate={port} />);
    // the row is 600 px wide in a frame of 200, scrolled 350 px right: the first cell (0–300) is out of sight, the second (300–600) shows 250–600
    layTable(container, [300, 300], 350);
    expect(row(port, 'a')).toEqual({ found: true, kind: 'box', box: { left: 10, top: 44, width: 200, height: 30 } });
  });

  it('scrolled down, a row under the stuck header cells is covered: measured on the cells, not on the thead that scrolled away', () => {
    const port = locatePort();
    const many = Array.from({ length: 20 }, (_, i) => ({ id: `r${i}`, n: i }));
    const { container } = render(<VizTable data={many} columns={['id', 'n']} sort={null} locate={port} />);
    const frame = layTable(container, [80, 80], 0, 100);
    frame.scrollTop = 200;
    // the thead's own box now stands at −180..−156, while its cells stay at 20..44; r5 stands at 44 + 150 − 200 = −6..24, wholly under them
    expect(row(port, 'r5')).toMatchObject({ found: false, reason: 'scrolled-out', words: 'the row "r5" has no place on screen: the mark is scrolled out of the chart\'s view.' });
    // r6 stands at 24..54: only its part below the header (44..54) is seen
    expect(row(port, 'r6')).toEqual({ found: true, kind: 'box', box: { left: 10, top: 44, width: 80, height: 10 } });
  });

  it('locate is a pure read: a row out of the frame is scrolled-out and nothing scrolls; only reveal scrolls, vertically', () => {
    const port = locatePort();
    const many = Array.from({ length: 6 }, (_, i) => ({ id: `r${i}`, n: i }));
    const { container } = render(<VizTable data={many} columns={['id', 'n']} sort={null} locate={port} />);
    const frame = layTable(container, [80, 80], 0, 100);
    // r4 stands at 44 + 120 = 164..194, below the view (44..120)
    expect(row(port, 'r4')).toMatchObject({ found: false, reason: 'scrolled-out' });
    expect(row(port, 'r4')).toMatchObject({ found: false, reason: 'scrolled-out' });
    expect(frame.scrollTop).toBe(0);
    // reveal moves the frame the least that shows it whole, and it ends at the view's foot
    port.reveal!({ kind: 'mark', mark: { by: 'row', id: 'r4' } });
    expect(frame.scrollTop).toBe(74);
    expect(row(port, 'r4')).toEqual({ found: true, kind: 'box', box: { left: 10, top: 90, width: 80, height: 30 } });
    // r0 is now under the header: scrolled-out until revealed, then just below the header
    expect(row(port, 'r0')).toMatchObject({ reason: 'scrolled-out' });
    port.reveal!({ kind: 'mark', mark: { by: 'row', id: 'r0' } });
    expect(frame.scrollTop).toBe(0);
    expect(row(port, 'r0')).toEqual({ found: true, kind: 'box', box: { left: 10, top: 44, width: 80, height: 30 } });
    // a row the table does not hold, or a question that names no row, reveals nothing
    port.reveal!({ kind: 'mark', mark: { by: 'row', id: 'zz' } });
    port.reveal!({ kind: 'mark', mark: { by: 'category', category: 'r4' } });
    port.reveal!({ kind: 'value', channel: 'x', value: 1 });
    expect(frame.scrollTop).toBe(0);
  });

  it('a row is found by the one reading of a row id: the number 7 is the row "7"', () => {
    const port = locatePort();
    const { container } = render(<VizTable data={[{ id: 7, n: 1 }, { id: true, n: 2 }]} columns={['n']} locate={port} />);
    layTable(container, [80]);
    expect(row(port, '7')).toMatchObject({ found: true });
    // a cell that is not text or a finite number names no row
    expect(row(port, 'true')).toMatchObject({ reason: 'no-mark' });
    expect(port.locate({ kind: 'mark', mark: { by: 'row', id: Number.NaN as unknown as string } })).toMatchObject({ reason: 'no-mark' });
  });

  it('rows named by integers: found by the number or its text; minus zero is 0; a number past 2^53 - 1 names no row', () => {
    const port = locatePort();
    const ask = (id: unknown): Place => port.locate({ kind: 'mark', mark: { by: 'row', id: id as string } });
    const rows = [{ id: 101, n: 1 }, { id: -7, n: 2 }, { id: -0, n: 3 }, { id: 9007199254740992, n: 4 }, { id: 12n, n: 5 }];
    const { container } = render(<VizTable data={rows} columns={['n']} locate={port} />);
    layTable(container, [80], 0, 400);
    for (const id of [101, '101', -7, '-7', 0, -0, '0', 12, 12n, '12']) expect(ask(id), String(id)).toMatchObject({ found: true });
    for (const id of [9007199254740992, '9007199254740992', '1e2', '-0']) expect(ask(id), String(id)).toMatchObject({ reason: 'no-mark' });
  });

  it('a frame with no room is not laid out; an empty table holds no row', () => {
    const port = locatePort();
    const view = render(<VizTable data={data} columns={['id']} locate={port} />);
    expect(row(port, 'a')).toMatchObject({ reason: 'not-laid-out' });
    view.rerender(<VizTable data={[]} columns={['id']} locate={port} />);
    expect(row(port, 'a')).toMatchObject({ reason: 'no-mark' });
  });
});

describe('a chart given no port', () => {
  it('renders the same markup as with one, and attaches nothing; with one, it detaches on unmount', () => {
    const port = locatePort();
    const attached: number[] = [];
    const counted: LocatePort = { locate: port.locate, attach: (l) => { attached.push(1); return port.attach(l); } };
    const charts = [
      (p?: LocatePort) => <VizScatter data={[{ id: 'a', x: 1, y: 2, rowIds: ['a'] }]} locate={p} />,
      (p?: LocatePort) => <VizLine data={[{ at: 1, value: 2 }, { at: 2, value: 3 }]} locate={p} />,
      (p?: LocatePort) => <VizHistogram data={[{ x0: 0, x1: 1, count: 2 }]} locate={p} />,
      (p?: LocatePort) => <VizBar data={[{ category: 'a', count: 2 }]} locate={p} />,
      (p?: LocatePort) => <VizTable data={[{ id: 'a' }]} columns={['id']} locate={p} />,
      (p?: LocatePort) => <VizHeatmap data={[{ x0: 0, x1: 1, y: 'a', count: 2 }]} locate={p} />,
      (p?: LocatePort) => <VizBoxPlot data={[box('a', 1)]} locate={p} />,
      (p?: LocatePort) => <VizNetwork nodes={[{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 1, y: 1 }]} edges={[]} keyField="id" locate={p} />,
      (p?: LocatePort) => <VizMap geo={{ type: 'FeatureCollection', features: [square('a', 0, 0, 1, 1)] }} coordinates="planar" regionField="state" data={[]} locate={p} />,
    ];
    for (const chart of charts) {
      const without = render(chart()).container.innerHTML;
      cleanup();
      const withPort = render(chart(counted));
      expect(withPort.container.innerHTML).toBe(without);
      withPort.unmount();
      expect(port.locate({ kind: 'value', channel: 'x', value: 1 })).toMatchObject({ reason: 'not-mounted' });
    }
    expect(attached).toHaveLength(charts.length);
  });
});

// ── the review's cases, each kept as a regression test ─────────────────────────

describe('only the committed render answers', () => {
  it('a transition React holds back (a sibling suspends) leaves the chart on the page answering; dropping the port there does not throw', async () => {
    const port = locatePort();
    const one = [{ category: 'A', count: 3 }];
    const three = [{ category: 'A', count: 3 }, { category: 'B', count: 5 }, { category: 'C', count: 2 }];
    const never = new Promise<never>(() => undefined);
    function Stall({ on }: { readonly on: boolean }): null {
      if (on) throw never;
      return null;
    }
    type State = { readonly data: typeof three; readonly locate?: LocatePort; readonly stall: boolean };
    let show: (next: State) => void = () => undefined;
    function Host() {
      const [state, set] = useState<State>({ data: one, locate: port, stall: false });
      show = set;
      return <Suspense fallback={<p>waiting</p>}><VizBar data={state.data} locate={state.locate} /><Stall on={state.stall} /></Suspense>;
    }
    const { container } = render(<Host />);
    lay(container);
    const a = { kind: 'mark', mark: { by: 'category', category: 'A' } } as const;
    const before = port.locate(a);
    expectBox(before, drawnBox(container.querySelector('rect.vzf-barrect')!));

    await act(async () => { startTransition(() => show({ data: three, locate: port, stall: true })); });
    // the page still shows the one-band chart, and so does the answer
    expect(container.querySelectorAll('rect.vzf-barrect')).toHaveLength(1);
    expect(port.locate(a)).toEqual(before);
    expect(port.locate({ kind: 'mark', mark: { by: 'category', category: 'C' } })).toMatchObject({ found: false, reason: 'no-mark' });

    await act(async () => { startTransition(() => show({ data: three, stall: true })); });
    expect(port.locate(a)).toEqual(before);
  });
});

describe('no place ever holds a number that is not finite', () => {
  it('a scatter point at x NaN or Infinity is drawn at no place, so it has none', () => {
    const port = locatePort();
    const data = [{ id: 'a', x: 1, y: 2, rowIds: ['a'] }, { id: 'b', x: 3, y: 4, rowIds: ['b'] }, { id: 'n', x: Number.NaN, y: 2, rowIds: ['nan'] }, { id: 'i', x: Number.POSITIVE_INFINITY, y: 2, rowIds: ['inf'] }];
    lay(render(<VizScatter data={data} locate={port} />).container);
    expect(row(port, 'nan')).toMatchObject({ found: false, reason: 'not-drawn' });
    expect(row(port, 'inf')).toMatchObject({ found: false, reason: 'not-drawn' });
    expect(row(port, 'a').found).toBe(true);
  });

  it('a line point whose value is NaN is drawn at no place, so it has none', () => {
    const port = locatePort();
    lay(render(<VizLine data={[{ at: 1, value: 1, rowIds: ['a'] }, { at: 2, value: Number.NaN, rowIds: ['nan'] }, { at: 3, value: 2, rowIds: ['b'] }]} locate={port} />).container);
    expect(row(port, 'nan')).toMatchObject({ found: false, reason: 'not-drawn' });
    expect(row(port, 'b').found).toBe(true);
  });
});

describe('a row asked by a number is the row its marks name by its text', () => {
  const ask = (port: LocatePort, id: unknown): Place => port.locate({ kind: 'mark', mark: { by: 'row', id: id as string } });

  it('a scatter point and a bar whose rows are named "7" and "-7" are found by 7 and -7; a number past 2^53 - 1 finds none', () => {
    const points = [{ id: 'a', x: 1, y: 2, rowIds: ['7'] }, { id: 'b', x: 3, y: 4, rowIds: ['-7'] }];
    const scatter = locatePort();
    const one = render(<VizScatter data={points} locate={scatter} />);
    lay(one.container);
    const dots = [...one.container.querySelectorAll('circle.vzf-dot')];
    expectBox(ask(scatter, 7), drawnBox(dots[0]!));
    expectBox(ask(scatter, -7), drawnBox(dots[1]!));
    expect(ask(scatter, 9007199254740992)).toMatchObject({ reason: 'no-mark' });
    one.unmount();
    const bars = locatePort();
    const two = render(<VizBar data={[{ category: 'East', count: 2, rowIds: ['7', '-7'] }]} locate={bars} />);
    lay(two.container);
    const rect = two.container.querySelector('rect.vzf-barrect')!;
    expectBox(ask(bars, -7), drawnBox(rect));
    expectBox(ask(bars, 7n), drawnBox(rect));
    expect(ask(bars, Number.NaN)).toMatchObject({ reason: 'no-mark' });
  });
});

describe('a grouped bar asked by a row id answers that row\'s own bar', () => {
  it('each row is the rect drawn for its datum, never the band around them', () => {
    const port = locatePort();
    const grouped = [{ category: 'East', count: 2, group: 'a', rowIds: ['ea'] }, { category: 'East', count: 6, group: 'b', rowIds: ['eb'] }, { category: 'West', count: 4, group: 'a', rowIds: ['wa'] }];
    const { container } = render(<VizBar data={grouped} groupField="g" locate={port} />);
    lay(container);
    const rects = [...container.querySelectorAll('rect.vzf-barrect')];
    expect(rects).toHaveLength(3);
    ['ea', 'eb', 'wa'].forEach((id, i) => expectBox(row(port, id), drawnBox(rects[i]!)));
    expect(row(port, 'nobody')).toMatchObject({ reason: 'no-mark' });
  });

  it('a row the chart holds but drew no bar for is not drawn; a row beside an empty band is still found', () => {
    const port = locatePort();
    const twice = [{ category: 'East', count: 3, rowIds: ['e1'] }, { category: 'East', count: 4, rowIds: ['e2'] }, { category: 'West', count: 1, rowIds: ['w'] }];
    const { container } = render(<VizBar data={twice} domain={{ categories: ['South', 'East', 'West'] }} locate={port} />);
    lay(container);
    expect(row(port, 'e2')).toMatchObject({ reason: 'not-drawn' });
    expect(row(port, 'w').found).toBe(true);
  });
});

describe('a scale the chart did not draw is not a scale', () => {
  it('an empty histogram draws no bin and no edge: x and y have no scale, unless a frame declared the domain', () => {
    const port = locatePort();
    const view = render(<VizHistogram data={[]} locate={port} />);
    lay(view.container);
    expect(view.container.querySelectorAll('text.vzf-tick')).toHaveLength(0);
    expect(port.locate({ kind: 'value', channel: 'x', value: 0.5 })).toMatchObject({ found: false, reason: 'no-scale' });
    expect(port.locate({ kind: 'value', channel: 'y', value: 0 })).toMatchObject({ found: false, reason: 'no-scale' });
    view.rerender(<VizHistogram data={[]} domain={{ x: [0, 10], y: [0, 5] }} locate={port} />);
    expect(port.locate({ kind: 'value', channel: 'x', value: 5 }).found).toBe(true);
    expect(port.locate({ kind: 'value', channel: 'y', value: 1 }).found).toBe(true);
  });
});

describe('a date is placed only when it is a date', () => {
  const dates = ['2024-01-01', '2024-02-01', '2024-03-31'].map((date, i) => ({ date, value: i + 1 }));

  it.each(['2024-02-30', '2024-02-31', '2023-02-29', 'March 3, 2024', '2024', '2024-13-01', '2024-01-01T25:00'])('%s is not placeable on a dated line', (value) => {
    const port = locatePort();
    lay(render(<VizLine data={dates} locate={port} />).container);
    expect(port.locate({ kind: 'value', channel: 'x', value })).toMatchObject({ found: false, reason: 'not-placeable' });
  });

  it('a day that exists is placed where its epoch is: a leap day, and a date with a time', () => {
    const port = locatePort();
    lay(render(<VizLine data={dates} locate={port} />).container);
    expect(port.locate({ kind: 'value', channel: 'x', value: '2024-02-29' })).toEqual(port.locate({ kind: 'value', channel: 'x', value: Date.UTC(2024, 1, 29) }));
    expect(port.locate({ kind: 'value', channel: 'x', value: '2024-03-01T12:00Z' })).toEqual(port.locate({ kind: 'value', channel: 'x', value: Date.UTC(2024, 2, 1, 12) }));
  });

  it('a dated histogram refuses a day that does not exist', () => {
    const port = locatePort();
    lay(render(<VizHistogram data={[{ x0: '2024-02-01', x1: '2024-03-15', count: 2 }]} locate={port} />).container);
    expect(port.locate({ kind: 'value', channel: 'x', value: '2024-02-30' })).toMatchObject({ reason: 'not-placeable' });
    expect(port.locate({ kind: 'value', channel: 'x', value: '2024-03-01' }).found).toBe(true);
  });
});

describe('a question that names its field', () => {
  const scatter = [1, 3, 7].map((v, i) => ({ id: `p${i}`, x: v, y: 10 - i, rowIds: [`r${i}`] }));
  const line = [1, 2, 4].map((at, i) => ({ at, value: 10 + i, rowIds: [`r${i}`] }));
  const bins = [[0, 10, 4], [10, 20, 9]].map(([x0, x1, count]) => ({ x0: x0!, x1: x1!, count: count! }));
  const bars = [['East', 3], ['West', 9]].map(([category, count]) => ({ category: category as string, count: count as number }));

  // chart, the field each channel shows, a value on x and one on y that each chart can place
  const CHARTS: readonly (readonly [string, (port: LocatePort) => ReactElement, string, string | undefined, number | string, number | string])[] = [
    ['scatter', (port) => <VizScatter data={scatter} xField="price" yField="weight" locate={port} />, 'price', 'weight', 3, 9],
    ['line', (port) => <VizLine data={line} dateField="day" valueField="sales" locate={port} />, 'day', 'sales', 2, 11],
    ['histogram', (port) => <VizHistogram data={bins} field="age" locate={port} />, 'age', undefined, 10, 4],
    ['bar', (port) => <VizBar data={bars} field="region" locate={port} />, 'region', undefined, 'West', 3],
    ['heatmap', (port) => <VizHeatmap data={[{ x0: 0, x1: 10, y: 'East', count: 1 }, { x0: 10, x1: 20, y: 'West', count: 2 }]} xField="price" yField="region" locate={port} />, 'price', 'region', 10, 'West'],
    ['box plot', (port) => <VizBoxPlot data={[box('East', 1), box('West', 5)]} xField="region" yField="price" locate={port} />, 'region', 'price', 'West', 4],
  ];

  it.each(CHARTS)('%s: the field its channel shows is answered as a question without one; another field, or one on a count, is other-field', (_, chart, xField, yField, xValue, yValue) => {
    const port = locatePort();
    const { container } = render(chart(port));
    lay(container);
    expect(port.locate({ kind: 'value', channel: 'x', value: xValue, field: xField })).toEqual(port.locate({ kind: 'value', channel: 'x', value: xValue }));
    expect(port.locate({ kind: 'value', channel: 'x', value: xValue, field: xField })).toMatchObject({ found: true });
    expect(port.locate({ kind: 'range', channel: 'x', from: xValue, to: xValue, field: xField })).toMatchObject({ found: true });
    expect(port.locate({ kind: 'value', channel: 'x', value: xValue, field: 'other' })).toEqual({
      found: false, reason: 'other-field', words: `the x value ${typeof xValue === 'string' ? `"${xValue}"` : xValue} of "other" has no place on screen: the chart does not show that field there.`,
    });
    expect(port.locate({ kind: 'range', channel: 'x', from: xValue, to: xValue, field: 'other' })).toMatchObject({ reason: 'other-field' });
    if (yField === undefined) expect(port.locate({ kind: 'value', channel: 'y', value: yValue, field: 'count' })).toMatchObject({ reason: 'other-field' });
    else expect(port.locate({ kind: 'value', channel: 'y', value: yValue, field: yField })).toEqual(port.locate({ kind: 'value', channel: 'y', value: yValue }));
    expect(port.locate({ kind: 'value', channel: 'y', value: yValue })).toMatchObject({ found: true });
  });

  it('a bar named by its category and field: found while the band shows that field, other-field once it shows another', () => {
    const port = locatePort();
    const view = render(<VizBar data={bars} field="region" locate={port} />);
    lay(view.container);
    const west = { kind: 'mark', mark: { by: 'category', category: 'West', field: 'region' } } as const;
    expect(port.locate(west)).toEqual(port.locate({ kind: 'mark', mark: { by: 'category', category: 'West' } }));
    expect(port.locate(west)).toMatchObject({ found: true });
    view.rerender(<VizBar data={bars} field="shop" locate={port} />);
    lay(view.container);
    expect(port.locate(west)).toEqual({ found: false, reason: 'other-field', words: 'the category "West" of "region" has no place on screen: the chart does not show that field there.' });
  });

  it('a table answers a field question as it answers any value: it draws no scale', () => {
    const port = locatePort();
    render(<VizTable data={[{ id: 'a' }]} columns={['id']} locate={port} />);
    expect(port.locate({ kind: 'value', channel: 'x', value: 1, field: 'id' })).toMatchObject({ reason: 'no-scale' });
  });
});

// ── the heatmap, the box plot, the network and the map ─────────────────────────

/** A box plot summary around a centre: quartiles one either side, whiskers two. */
function box(category: string, at: number): BoxPlotDatum {
  return { category, q1: at - 1, median: at, q3: at + 1, whiskerLo: at - 2, whiskerHi: at + 2, outliers: [], count: 5 };
}

/** A planar square region, its corners at (x0, y0) and (x1, y1). */
function square(name: string, x0: number, y0: number, x1: number, y1: number): GeoFeature {
  return { type: 'Feature', properties: { name }, geometry: { type: 'Polygon', coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] } };
}

/** The oracle for a path: the box round every point its `d` attribute draws, laid on the page by hand. */
function pathBox(el: Element): ScreenBox {
  const points = [...el.getAttribute('d')!.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
  // reduced, not spread: a path may hold more points than a call takes arguments
  const lo = (values: number[]): number => values.reduce((a, b) => Math.min(a, b), Infinity);
  const hi = (values: number[]): number => values.reduce((a, b) => Math.max(a, b), -Infinity);
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return { left: LEFT + lo(xs) * SCALE, top: TOP + lo(ys) * SCALE, width: (hi(xs) - lo(xs)) * SCALE, height: (hi(ys) - lo(ys)) * SCALE };
}

const cell = (x: readonly [number | string, number | string] | number | string, y: readonly [number | string, number | string] | number | string, fields: { readonly xField?: string; readonly yField?: string } = {}): LocateQuestion => ({ kind: 'mark', mark: { by: 'cell', x, y, ...fields } });

describe('heatmap', () => {
  // two buckets by two rows; no cell is given for (50–100, Casual), and it is still drawn, empty
  const data = [
    { x0: 0, x1: 50, y: 'Formal', count: 4 },
    { x0: 50, x1: 100, y: 'Formal', count: 1 },
    { x0: 0, x1: 50, y: 'Casual', count: 2 },
  ];

  it('every cell, by its bucket and its row, is the rect drawn for it: an empty cell too, since a press there acts', () => {
    const port = locatePort();
    const { container } = render(<VizHeatmap data={data} locate={port} />);
    lay(container);
    const rects = [...container.querySelectorAll('rect.vzf-heatcell')];
    expect(rects).toHaveLength(4);
    for (const rect of rects) {
      const [x0, y] = rect.getAttribute('data-cell')!.split('|') as [string, string];
      const x1 = Number(x0) + 50;
      expectBox(port.locate(cell([Number(x0), x1], y)), drawnBox(rect));
      // either order of the bucket's ends
      expectBox(port.locate(cell([x1, Number(x0)], y)), drawnBox(rect));
    }
    expect(container.querySelector('rect[data-cell="50|Casual"]')!.getAttribute('class')).toContain('vzf-heatcell-empty');
  });

  it('a value on the bucket axis stands on its floor, a row on its band, and a box spans buckets by rows', () => {
    const port = locatePort();
    const { container } = render(<VizHeatmap data={data} width={500} height={300} locate={port} />);
    lay(container);
    const formal50 = drawnBox(container.querySelector('rect[data-cell="50|Formal"]')!);
    const casual0 = drawnBox(container.querySelector('rect[data-cell="0|Casual"]')!);
    const x = port.locate({ kind: 'value', channel: 'x', value: 50 });
    if (!x.found || x.kind !== 'position') throw new Error(JSON.stringify(x));
    // the cell begins 1 px inside its column's edge
    expect(x.point.x).toBeCloseTo(formal50.left - SCALE);
    const y = port.locate({ kind: 'value', channel: 'y', value: 'Casual' });
    if (!y.found || y.kind !== 'position') throw new Error(JSON.stringify(y));
    expect(y.point.y).toBeCloseTo(casual0.top + casual0.height / 2);
    // the box of both buckets by both rows reaches 1 px past every drawn cell's edge
    expectBox(port.locate({ kind: 'box', x: [0, 100], y: ['Formal', 'Casual'] }), { left: casual0.left - SCALE, top: formal50.top - SCALE, width: formal50.left + formal50.width + SCALE - (casual0.left - SCALE), height: casual0.top + casual0.height + SCALE - (formal50.top - SCALE) });
    expect(port.locate({ kind: 'value', channel: 'y', value: 'Nope' })).toMatchObject({ reason: 'outside-domain' });
  });

  it.each([
    ['a range across two buckets: no one cell holds it', cell([0, 100], 'Formal'), 'no-mark'],
    ['part of a bucket', cell([0, 25], 'Formal'), 'no-mark'],
    ['a bucket outside the axis', cell([200, 300], 'Formal'), 'outside-domain'],
    ['a bucket reaching below the axis', cell([-50, 0], 'Formal'), 'outside-domain'],
    ['texts on a number axis', cell(['a', 'b'], 'Formal'), 'not-placeable'],
    ['a row the chart does not hold', cell([0, 50], 'Nope'), 'no-mark'],
    ['a number for a row: the band names its rows by text', cell([0, 50], 3), 'not-placeable'],
    ['a range of rows', cell([0, 50], ['Formal', 'Casual']), 'no-mark'],
    ['one value for a bucket', cell(25, 'Formal'), 'no-mark'],
    ['a row', { kind: 'mark', mark: { by: 'row', id: 'r1' } }, 'not-answered'],
    ['a category', { kind: 'mark', mark: { by: 'category', category: 'Formal' } }, 'not-answered'],
    ['a bin', { kind: 'mark', mark: { by: 'bin', x0: 0 } }, 'not-answered'],
  ] as const)('%s: %s', (_, question, reason) => {
    const port = locatePort();
    lay(render(<VizHeatmap data={data} locate={port} />).container);
    expect(port.locate(question as LocateQuestion)).toMatchObject({ found: false, reason });
  });

  it('a cell named with its fields is found while x and y show them, and other-field once a channel shows another', () => {
    const port = locatePort();
    const view = render(<VizHeatmap data={data} xField="price" yField="category" locate={port} />);
    lay(view.container);
    const named = cell([0, 50], 'Formal', { xField: 'price', yField: 'category' });
    expect(port.locate(named)).toEqual(port.locate(cell([0, 50], 'Formal')));
    expect(port.locate(named).found).toBe(true);
    view.rerender(<VizHeatmap data={data} xField="price" yField="shop" locate={port} />);
    lay(view.container);
    expect(port.locate(named)).toEqual({ found: false, reason: 'other-field', words: 'the cell x 0 to 50 of "price", y "Formal" of "category" has no place on screen: the chart does not show that field there.' });
  });

  it('a dated bucket is found by its ISO edges or their epochs; a day that does not exist is not placeable', () => {
    const port = locatePort();
    const dated = [{ x0: '2024-01-01', x1: '2024-02-01', y: 'A', count: 3 }, { x0: '2024-02-01', x1: '2024-03-01', y: 'A', count: 1 }];
    const { container } = render(<VizHeatmap data={dated} locate={port} />);
    lay(container);
    const feb = drawnBox(container.querySelector('rect[data-cell="2024-02-01|A"]')!);
    expectBox(port.locate(cell(['2024-02-01', '2024-03-01'], 'A')), feb);
    expectBox(port.locate(cell([Date.UTC(2024, 1, 1), Date.UTC(2024, 2, 1)], 'A')), feb);
    expect(port.locate(cell(['2024-02-01', '2024-02-30'], 'A'))).toMatchObject({ reason: 'not-placeable' });
    expect(port.locate({ kind: 'value', channel: 'x', value: '2024-01-15' }).found).toBe(true);
  });

  it('a numeric bucket axis does not read a date', () => {
    const port = locatePort();
    lay(render(<VizHeatmap data={data} locate={port} />).container);
    expect(port.locate({ kind: 'value', channel: 'x', value: '1970-01-01' })).toMatchObject({ reason: 'not-placeable' });
  });

  it('a bucket a logarithm cannot place is held, not drawn', () => {
    const port = locatePort();
    const logged = [{ x0: 0, x1: 10, y: 'A', count: 1 }, { x0: 10, x1: 100, y: 'A', count: 2 }];
    const { container } = render(<VizHeatmap data={logged} domain={{ transform: { x: 'log' } }} locate={port} />);
    lay(container);
    expect(container.querySelectorAll('rect.vzf-heatcell')).toHaveLength(1);
    expect(port.locate(cell([0, 10], 'A'))).toMatchObject({ reason: 'not-drawn' });
    expectBox(port.locate(cell([10, 100], 'A')), drawnBox(container.querySelector('rect.vzf-heatcell')!));
  });

  it('with no cell the chart draws no scale, unless a frame declared the bucket domain; refused for room, it draws no plot', () => {
    const port = locatePort();
    const view = render(<VizHeatmap data={[]} locate={port} />);
    lay(view.container);
    expect(port.locate({ kind: 'value', channel: 'x', value: 0.5 })).toMatchObject({ reason: 'no-scale' });
    expect(port.locate({ kind: 'value', channel: 'y', value: 'A' })).toMatchObject({ reason: 'no-scale' });
    view.rerender(<VizHeatmap data={[]} domain={{ x: [0, 10] }} locate={port} />);
    expect(port.locate({ kind: 'value', channel: 'x', value: 5 }).found).toBe(true);
    view.rerender(<VizHeatmap data={data} width={60} height={40} locate={port} />);
    expect(port.locate(cell([0, 50], 'Formal'))).toMatchObject({ reason: 'no-plot' });
  });
});

describe('box plot', () => {
  const data = [box('East', 10), box('West', 20), box('North', 15)];

  it('every box, by its category, is the rect drawn from its first quartile to its third; a press in it lands on its column', () => {
    const port = locatePort();
    const { container } = render(<VizBoxPlot data={data} locate={port} />);
    lay(container);
    const boxes = [...container.querySelectorAll('rect.vzf-box')];
    const hits = [...container.querySelectorAll('rect.vzf-box-hit')];
    expect(boxes).toHaveLength(3);
    data.forEach((d, i) => {
      const place = port.locate({ kind: 'mark', mark: { by: 'category', category: d.category } });
      expectBox(place, drawnBox(boxes[i]!));
      if (!place.found || place.kind !== 'box') return;
      const column = drawnBox(hits[i]!);
      const middle = place.box.left + place.box.width / 2;
      expect(middle).toBeGreaterThanOrEqual(column.left);
      expect(middle).toBeLessThanOrEqual(column.left + column.width);
      expect(hits[i]!.getAttribute('data-box')).toBe(d.category);
    });
  });

  it('a value stands on the value axis at the median drawn; a category at its slot middle', () => {
    const port = locatePort();
    const { container } = render(<VizBoxPlot data={data} locate={port} />);
    lay(container);
    const median = container.querySelectorAll('line.vzf-box-median')[1]!;
    const y = port.locate({ kind: 'value', channel: 'y', value: 20 });
    if (!y.found || y.kind !== 'position') throw new Error(JSON.stringify(y));
    expect(y.point.y).toBeCloseTo(TOP + Number(median.getAttribute('y1')) * SCALE);
    const x = port.locate({ kind: 'value', channel: 'x', value: 'West' });
    if (!x.found || x.kind !== 'position') throw new Error(JSON.stringify(x));
    expect(x.point.x).toBeCloseTo(LEFT + (Number(median.getAttribute('x1')) + Number(median.getAttribute('x2'))) / 2 * SCALE);
    expect(port.locate({ kind: 'value', channel: 'y', value: 1e6 })).toMatchObject({ reason: 'outside-domain' });
  });

  it('a dated box plot reads a value as its ISO day; a category it could not place is held, not drawn', () => {
    const port = locatePort();
    const dated: BoxPlotDatum[] = [{ category: 'A', q1: '2024-01-10', median: '2024-01-15', q3: '2024-01-20', whiskerLo: '2024-01-01', whiskerHi: '2024-01-31', outliers: [], count: 4 }, { category: 'B', q1: 'never', median: 'never', q3: 'never', whiskerLo: 'never', whiskerHi: 'never', outliers: [], count: 1 }];
    lay(render(<VizBoxPlot data={dated} locate={port} />).container);
    expect(port.locate({ kind: 'value', channel: 'y', value: '2024-01-15' })).toEqual(port.locate({ kind: 'value', channel: 'y', value: Date.UTC(2024, 0, 15) }));
    expect(port.locate({ kind: 'value', channel: 'y', value: '2024-01-15' }).found).toBe(true);
    expect(port.locate({ kind: 'mark', mark: { by: 'category', category: 'B' } })).toMatchObject({ reason: 'not-drawn' });
    expect(port.locate({ kind: 'mark', mark: { by: 'category', category: 'Z' } })).toMatchObject({ reason: 'no-mark' });
  });

  it('a row, a bin or a cell is not a box plot question; with no box no scale is drawn, unless a frame declared the value domain', () => {
    const port = locatePort();
    const view = render(<VizBoxPlot data={data} locate={port} />);
    lay(view.container);
    expect(row(port, 'r1')).toMatchObject({ reason: 'not-answered' });
    expect(port.locate({ kind: 'mark', mark: { by: 'bin', x0: 0 } })).toMatchObject({ reason: 'not-answered' });
    expect(port.locate(cell('East', 10))).toMatchObject({ reason: 'not-answered' });
    view.rerender(<VizBoxPlot data={[]} locate={port} />);
    expect(port.locate({ kind: 'value', channel: 'x', value: 'East' })).toMatchObject({ reason: 'no-scale' });
    expect(port.locate({ kind: 'value', channel: 'y', value: 1 })).toMatchObject({ reason: 'no-scale' });
    view.rerender(<VizBoxPlot data={[]} domain={{ y: [0, 10] }} locate={port} />);
    expect(port.locate({ kind: 'value', channel: 'y', value: 5 }).found).toBe(true);
  });
});

describe('network', () => {
  const nodes: NetworkNode[] = [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 10, y: 5 }, { id: 'c', x: 4, y: 9 }];
  const edges = [{ source: 'a', target: 'b', sx: 0, sy: 0, tx: 10, ty: 5 }];

  it('every node, by its id, is the circle drawn for it', () => {
    const port = locatePort();
    const { container } = render(<VizNetwork nodes={nodes} edges={edges} keyField="id" nodeRadius={7} locate={port} />);
    lay(container);
    const circles = [...container.querySelectorAll('circle.vzf-dot')];
    expect(circles).toHaveLength(3);
    nodes.forEach((n, i) => expectBox(row(port, n.id), drawnBox(circles[i]!)));
  });

  it('a node a later one covers at its centre is not answered: a press there would act on the other', () => {
    const port = locatePort();
    const { container } = render(<VizNetwork nodes={[...nodes, { id: 'over', x: 0.01, y: 0 }]} edges={[]} keyField="id" locate={port} />);
    lay(container);
    expect(row(port, 'a')).toMatchObject({ found: false, reason: 'not-answered' });
    expectBox(row(port, 'over'), drawnBox(container.querySelectorAll('circle.vzf-dot')[3]!));
    expect(row(port, 'b').found).toBe(true);
  });

  it('a node at no place is not drawn; an id it does not hold is no mark; no value, category or cell has a place', () => {
    const port = locatePort();
    lay(render(<VizNetwork nodes={[...nodes, { id: 'lost', x: Number.NaN, y: 1 }]} edges={edges} keyField="id" locate={port} />).container);
    expect(row(port, 'lost')).toMatchObject({ reason: 'not-drawn' });
    expect(row(port, 'z')).toMatchObject({ reason: 'no-mark' });
    expect(port.locate({ kind: 'value', channel: 'x', value: 1 })).toMatchObject({ reason: 'no-scale' });
    expect(port.locate({ kind: 'mark', mark: { by: 'category', category: 'a' } })).toMatchObject({ reason: 'not-answered' });
    expect(port.locate(cell(1, 2))).toMatchObject({ reason: 'not-answered' });
  });
});

describe('map', () => {
  // three planar regions side by side; a ring with a lake at its middle; two islands under one name
  const geo: GeoFeatureCollection = {
    type: 'FeatureCollection',
    features: [
      square('Ohio', 0, 0, 10, 10),
      square('Iowa', 10, 0, 20, 10),
      { type: 'Feature' as const, properties: { name: 'Lakeside' }, geometry: { type: 'Polygon' as const, coordinates: [[[20, 0], [30, 0], [30, 10], [20, 10], [20, 0]], [[23, 3], [27, 3], [27, 7], [23, 7], [23, 3]]] } },
      { type: 'Feature' as const, properties: { name: 'Isles' }, geometry: { type: 'MultiPolygon' as const, coordinates: [[[[0, 12], [2, 12], [2, 14], [0, 14], [0, 12]]], [[[8, 18], [10, 18], [10, 20], [8, 20], [8, 18]]]] } },
      { type: 'Feature' as const, properties: { name: 'Nowhere' }, geometry: { type: 'Polygon' as const, coordinates: [] } },
    ],
  };
  const region = (category: string, field?: string): LocateQuestion => ({ kind: 'mark', mark: { by: 'category', category, ...(field === undefined ? {} : { field }) } });

  it('locates and selects the surviving unnamed feature by its original ordinal', () => {
    const port = locatePort();
    const invalid = { ...square('', NaN, 0, 1, 1), properties: {} };
    const valid = { ...square('', 0, 0, 1, 1), properties: {} };
    const picks: unknown[] = [];
    const { container } = render(<VizMap geo={{ type: 'FeatureCollection', features: [invalid, valid] }}
      coordinates="planar" regionField="state" data={[{region: 'region 1', value: 9}, {region: 'region 2', value: 4}]}
      locate={port} onEmit={pick => picks.push(pick)} />);
    lay(container);
    const survivor = container.querySelector('path[data-region="region 2"]')!;
    expect(survivor.getAttribute('aria-label')).toContain('region 2 · 4');
    expectBox(port.locate(region('region 2', 'state')), pathBox(survivor));
    expect(port.locate(region('region 1', 'state'))).toMatchObject({ found: false, reason: 'no-mark' });
    fireEvent.click(survivor);
    expect(picks).toMatchObject([{rawValue: 'region 2', encoding: {field: 'state'}}]);
  });

  it('a region, by its name, is the box round the path drawn for it', () => {
    const port = locatePort();
    const { container } = render(<VizMap geo={geo} coordinates="planar" regionField="state" data={[{ region: 'Ohio', value: 3 }]} locate={port} />);
    lay(container);
    for (const name of ['Ohio', 'Iowa']) expectBox(port.locate(region(name)), pathBox(container.querySelector(`path[data-region="${name}"]`)!));
    expect(port.locate(region('Ohio', 'state'))).toEqual(port.locate(region('Ohio')));
    expect(port.locate(region('Ohio', 'county'))).toMatchObject({ reason: 'other-field' });
  });

  it('a region whose box has its middle off the region (a lake, islands) is not answered: a press there would not act on it', () => {
    const port = locatePort();
    lay(render(<VizMap geo={geo} coordinates="planar" regionField="state" data={[]} locate={port} />).container);
    expect(port.locate(region('Lakeside'))).toMatchObject({ found: false, reason: 'not-answered' });
    expect(port.locate(region('Isles'))).toMatchObject({ found: false, reason: 'not-answered' });
  });

  it('a region another drawn later covers at its middle is not answered; the one on top is', () => {
    const port = locatePort();
    const { container } = render(<VizMap geo={{ type: 'FeatureCollection', features: [square('Under', 0, 0, 10, 10), square('Over', 4, 4, 6, 6)] }} coordinates="planar" regionField="state" data={[]} locate={port} />);
    lay(container);
    expect(port.locate(region('Under'))).toMatchObject({ reason: 'not-answered' });
    expectBox(port.locate(region('Over')), pathBox(container.querySelector('path[data-region="Over"]')!));
  });

  it('a region with no drawn point is not drawn; a name the map does not hold is no mark; no row, value or cell has a place', () => {
    const port = locatePort();
    lay(render(<VizMap geo={geo} regionField="state" data={[]} locate={port} />).container);
    expect(port.locate(region('Nowhere'))).toMatchObject({ reason: 'not-drawn' });
    expect(port.locate(region('Texas'))).toMatchObject({ reason: 'no-mark' });
    expect(row(port, 'Ohio')).toMatchObject({ reason: 'not-answered' });
    expect(port.locate({ kind: 'value', channel: 'x', value: 1 })).toMatchObject({ reason: 'no-scale' });
    expect(port.locate(cell(1, 2))).toMatchObject({ reason: 'not-answered' });
  });
});

// ── a press at the middle of the answered box acts on the mark: the review's cases, each kept ───────────────

describe('a mark drawn outside the plot is outside the domain; a mark another covers at its middle is not answered', () => {
  it('heatmap: buckets past a frame domain are outside it, the one inside is found', () => {
    const port = locatePort();
    const data = [{ x0: 0, x1: 50, y: 'A', count: 1 }, { x0: 50, x1: 100, y: 'A', count: 2 }, { x0: 200, x1: 300, y: 'A', count: 3 }];
    const { container } = render(<VizHeatmap data={data} domain={{ x: [0, 50] }} locate={port} />);
    lay(container);
    expect(port.locate(cell([200, 300], 'A'))).toMatchObject({ found: false, reason: 'outside-domain' });
    expect(port.locate(cell([50, 100], 'A'))).toMatchObject({ found: false, reason: 'outside-domain' });
    expectBox(port.locate(cell([0, 50], 'A')), drawnBox(container.querySelector('rect[data-cell="0|A"]')!));
  });

  it('heatmap: a bucket a later, narrower bucket is drawn over at its middle is not answered; the one on top is found', () => {
    const port = locatePort();
    const { container } = render(<VizHeatmap data={[{ x0: 0, x1: 100, y: 'A', count: 1 }, { x0: 40, x1: 60, y: 'A', count: 2 }]} locate={port} />);
    lay(container);
    expect(port.locate(cell([0, 100], 'A'))).toMatchObject({ found: false, reason: 'not-answered' });
    expectBox(port.locate(cell([40, 60], 'A')), drawnBox(container.querySelector('rect[data-cell="40|A"]')!));
  });

  it('box plot: a box past a frame domain is outside it', () => {
    const port = locatePort();
    const far: BoxPlotDatum = { category: 'A', q1: 100, median: 150, q3: 200, whiskerLo: 90, whiskerHi: 210, outliers: [], count: 5 };
    lay(render(<VizBoxPlot data={[far, box('B', 5)]} domain={{ y: [0, 10] }} locate={port} />).container);
    expect(port.locate({ kind: 'mark', mark: { by: 'category', category: 'A' } })).toMatchObject({ found: false, reason: 'outside-domain' });
    expect(port.locate({ kind: 'mark', mark: { by: 'category', category: 'B' } }).found).toBe(true);
  });

  it('box plot: in slots narrower than a box, the next box is drawn over this one\'s column, so only the last box is answered', () => {
    const port = locatePort();
    const many = Array.from({ length: 150 }, (_, i) => box(`c${i}`, 5));
    const { container } = render(<VizBoxPlot data={many} locate={port} />);
    lay(container);
    expect(container.querySelectorAll('rect.vzf-box')).toHaveLength(150);
    for (const d of many.slice(0, -1)) expect(port.locate({ kind: 'mark', mark: { by: 'category', category: d.category } }), d.category).toMatchObject({ found: false, reason: 'not-answered' });
    expectBox(port.locate({ kind: 'mark', mark: { by: 'category', category: 'c149' } }), drawnBox(container.querySelectorAll('rect.vzf-box')[149]!));
  });

  it('network: a node past a frame domain is outside it', () => {
    const port = locatePort();
    lay(render(<VizNetwork nodes={[{ id: 'in', x: 0.5, y: 0.5 }, { id: 'far', x: 50, y: 50 }]} edges={[]} keyField="id" domain={{ x: [0, 1], y: [0, 1] }} locate={port} />).container);
    expect(row(port, 'far')).toMatchObject({ found: false, reason: 'outside-domain' });
    expect(row(port, 'in').found).toBe(true);
  });

  it('network: a node a later one covers at its centre is not answered, whichever of the two is asked by the id under the press', () => {
    const port = locatePort();
    const { container } = render(<VizNetwork nodes={[{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 10, y: 10 }, { id: 'a2', x: 0, y: 0 }]} edges={[]} keyField="id" locate={port} />);
    lay(container);
    expect(row(port, 'a')).toMatchObject({ found: false, reason: 'not-answered' });
    expectBox(row(port, 'a2'), drawnBox(container.querySelectorAll('circle.vzf-dot')[2]!));
  });

  it('map: a region of 200,000 points is found, and the answer does not throw', () => {
    const port = locatePort();
    const n = 200_000;
    const ring = Array.from({ length: n }, (_, i) => [Math.cos((2 * Math.PI * i) / n), Math.sin((2 * Math.PI * i) / n)] as [number, number]);
    const { container } = render(<VizMap geo={{ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'Round' }, geometry: { type: 'Polygon', coordinates: [ring] } }] }} coordinates="planar" regionField="state" data={[]} locate={port} />);
    lay(container);
    const place = port.locate({ kind: 'mark', mark: { by: 'category', category: 'Round' } });
    expectBox(place, pathBox(container.querySelector('path[data-region="Round"]')!));
  });
});

describe('overlapping dots: a press lands on the dot drawn last', () => {
  it('scatter: a dot a later dot covers at its centre is not answered; the one on top is', () => {
    const port = locatePort();
    const data = [{ id: 'a', x: 1, y: 1, rowIds: ['under'] }, { id: 'b', x: 1.001, y: 1, rowIds: ['over'] }, { id: 'c', x: 9, y: 9, rowIds: ['alone'] }];
    const { container } = render(<VizScatter data={data} locate={port} />);
    lay(container);
    expect(row(port, 'under')).toMatchObject({ found: false, reason: 'not-answered' });
    expectBox(row(port, 'over'), drawnBox(container.querySelectorAll('circle.vzf-dot')[1]!));
    expect(row(port, 'alone').found).toBe(true);
  });

  it('line: a dot another dot covers is not answered; a vertex with no dot under it is the line itself', () => {
    const port = locatePort();
    const view = render(<VizLine data={[{ at: 1, value: 1, rowIds: ['under'] }, { at: 1.00001, value: 1, rowIds: ['over'] }, { at: 2, value: 3, rowIds: ['next'] }]} locate={port} />);
    lay(view.container);
    expect(view.container.querySelectorAll('circle').length).toBeGreaterThan(0);
    expect(row(port, 'under')).toMatchObject({ found: false, reason: 'not-answered' });
    expect(row(port, 'over').found).toBe(true);
    expect(row(port, 'next').found).toBe(true);
    // with no dot drawn, each vertex is the line itself: nothing covers it
    view.rerender(<VizLine data={[{ at: 1, value: 1, rowIds: ['under'] }, { at: 1.00001, value: 1, rowIds: ['over'] }, { at: 2, value: 3, rowIds: ['next'] }]} dots="none" locate={port} />);
    lay(view.container);
    expect(row(port, 'under').found).toBe(true);
  });
});

it('a supplied heatmap tile with an unknown count has no painted or pressable rectangle', () => {
  const port = locatePort();
  const rows = [
    { x0: 0, x1: 2, y: 'A', count: 0 },
    { x0: 2, x1: 4, y: 'A', count: 2 },
    { x0: 2, x1: 4, y: 'B', count: 1 },
    { x0: 0, x1: 2, y: 'B', count: NaN },
  ];
  const { container, rerender } = render(<VizHeatmap data={rows} locate={port} />);
  lay(container);
  expect(container.querySelector('[data-cell="0|B"]')).toBeNull();
  expect(port.locate(cell([0, 2], 'B'))).toMatchObject({ found: false, reason: 'not-drawn' });
  expectBox(port.locate(cell([0, 2], 'A')), drawnBox(container.querySelector('[data-cell="0|A"]')!));
  rerender(<VizHeatmap data={[...rows, { x0: 0, x1: 2, y: 'B', count: 0 }]} locate={port} />);
  expect(container.querySelector('[data-cell="0|B"]')).not.toBeNull();
});
