// @vitest-environment jsdom
/**
 * A chart used directly has no warning collection above it, so it draws its notices itself: in ONE
 * stack in its top margin, never inside the plot and never over an axis label. With more than one
 * line the top margin grows by the extra lines, so the plot starts below the last one.
 *
 * | chart       | notices in the case                         | 4.9.0                                               | after                          |
 * |-------------|---------------------------------------------|-----------------------------------------------------|--------------------------------|
 * | scatter     | log, zero guide, outside                    | log top-right; the stack's 2nd line inside the plot | one stack above the plot       |
 * | band line   | log, zero guide, outside, crowded           | every line inside the plot, above the x axis        | one stack above the plot       |
 * | bar         | outside, crowded                            | crowded bottom-right over the marks and labels      | one stack above the plot       |
 * | histogram   | log, outside                                | outside one line inside the plot                    | one stack above the plot       |
 * | box plot    | outside                                     | top margin                                          | top margin, plot unchanged     |
 * | heatmap     | log, outside                                | outside one line inside the plot                    | one stack above the plot       |
 * | one line    | any chart                                   | top margin                                          | the plot does not move         |
 */
import { afterEach, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { VizScatter } from '../VizScatter.js';
import { VizLine } from '../VizLine.js';
import { VizBar } from '../VizBar.js';
import { VizHistogram } from '../VizHistogram.js';
import { VizBoxPlot } from '../VizBoxPlot.js';
import { VizHeatmap } from '../VizHeatmap.js';
import { NOTE_STEP } from './MarginNotes.js';

afterEach(cleanup);

const bands = Array.from({ length: 40 }, (_, i) => ({ category: `c${String(i)}`, value: i, count: i + 1 }));

const CASES: { chart: string; element: ReactElement; lines: number }[] = [
  { chart: 'scatter', lines: 3, element: <VizScatter width={360} height={300} data={[{ id: 'a', x: 20, y: -3 }, { id: 'b', x: 30, y: 100 }]}
    domain={{ x: [12, 48], y: [1, 5], transform: { y: 'log' }, zeroGuide: { x: true } }} /> },
  { chart: 'band line', lines: 4, element: <VizLine width={360} height={300} dateField="shelf" data={bands}
    domain={{ y: [1, 10], transform: { y: 'log' }, zeroGuide: { y: true } }} /> },
  { chart: 'bar', lines: 2, element: <VizBar width={360} height={300} field="shelf" data={bands} domain={{ y: [0, 5] }} /> },
  { chart: 'histogram', lines: 2, element: <VizHistogram width={360} height={300} field="v" data={[{ x0: 0, x1: 1, count: 2 }, { x0: 1, x1: 10, count: 5 }]}
    domain={{ x: [1, 5], transform: { x: 'log' } }} /> },
  { chart: 'box plot', lines: 1, element: <VizBoxPlot width={360} height={300} data={[{ category: 'A', q1: 2, median: 3, q3: 4, whiskerLo: 1, whiskerHi: 12, outliers: [], count: 4 }]}
    domain={{ y: [0, 5] }} /> },
  { chart: 'heatmap', lines: 2, element: <VizHeatmap width={360} height={300} data={[{ x0: 0, x1: 1, y: 'a', count: 2 }, { x0: 1, x1: 10, y: 'a', count: 5 }]}
    domain={{ x: [1, 5], transform: { x: 'log' } }} /> },
];

/** The top of the plot: where its y axis, its pointer targets or its cells begin (a mark past its bounds is drawn above it). */
function plotTop(svg: SVGSVGElement): number {
  const ys = [...svg.querySelectorAll('[data-axis-orient] line.vzf-axis, rect[class$="-hit"], rect.vzf-heatcell')].flatMap(el => ['y', 'y1', 'y2'].map(name => el.getAttribute(name)))
    .filter((v): v is string => v !== null).map(Number).filter(Number.isFinite);
  return Math.min(...ys);
}

it.each(CASES)('$chart draws its $lines note line(s) in one left-aligned stack above the plot', ({ element, lines }) => {
  const { container } = render(element);
  const svg = container.querySelector<SVGSVGElement>('svg.vzf-chart')!;
  const notes = [...svg.querySelectorAll('text[class$="-note"]')].filter(n => n.getAttribute('class') !== 'vzf-map-note');
  expect(notes).toHaveLength(lines);
  const xs = new Set(notes.map(n => n.getAttribute('x')));
  expect(xs.size).toBe(1);
  expect(notes.every(n => n.getAttribute('text-anchor') === 'start')).toBe(true);
  const ys = notes.map(n => Number(n.getAttribute('y')));
  expect(ys.map((y, i) => y - ys[0]!)).toEqual(ys.map((_, i) => i * NOTE_STEP));
  expect(Math.max(...ys)).toBeLessThanOrEqual(plotTop(svg) - 4);
});

it('a chart with one note line keeps the plot where it was', () => {
  const one = render(<VizBar width={360} height={300} field="shelf" data={bands.slice(0, 3)} domain={{ y: [0, 2] }} axes="y" />).container;
  const top = plotTop(one.querySelector('svg')!);
  expect(one.querySelectorAll('text.vzf-outside-note')).toHaveLength(1);
  cleanup();
  const none = render(<VizBar width={360} height={300} field="shelf" data={bands.slice(0, 3)} axes="y" />).container;
  expect(plotTop(none.querySelector('svg')!)).toBe(top);
});
