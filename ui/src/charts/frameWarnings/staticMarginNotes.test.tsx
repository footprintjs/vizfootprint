// @vitest-environment jsdom
/**
 * Static HTML has one render and no layout effect, so a chart must know how many note lines it draws
 * BEFORE it lays out its plot. Every chart asks `noteRoom` (the one owner) with the notes it decided from
 * its data and the spans it was given, so the markup a server sends already has every line above the plot.
 *
 * | chart (renderToString) | notices in the case                | 4.9.0 / first fix-first head        | after                       |
 * |------------------------|------------------------------------|-------------------------------------|-----------------------------|
 * | scatter                | x and y outside                    | 2nd line y=23, plot top 18          | every line above the plot   |
 * | scatter                | log, zero guide, outside           | 2nd and 3rd lines inside the plot   | every line above the plot   |
 * | bar                    | outside, crowded                   | 2nd line y=25, plot top 20          | every line above the plot   |
 * | band line              | log, zero guide, outside, crowded  | lines 2–4 inside the plot           | every line above the plot   |
 * | histogram              | log, outside                       | 2nd line inside the plot            | every line above the plot   |
 * | heatmap                | log, outside                       | 2nd line inside the plot            | every line above the plot   |
 * | box plot               | outside (one line: it has one kind) | top margin                          | top margin                  |
 */
import { expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import type { ReactElement } from 'react';
import { VizScatter } from '../VizScatter.js';
import { VizLine } from '../VizLine.js';
import { VizBar } from '../VizBar.js';
import { VizHistogram } from '../VizHistogram.js';
import { VizBoxPlot } from '../VizBoxPlot.js';
import { VizHeatmap } from '../VizHeatmap.js';

const bands = Array.from({ length: 40 }, (_, i) => ({ category: `c${String(i)}`, value: i, count: i + 1 }));

const CASES: { chart: string; element: ReactElement; lines: number }[] = [
  { chart: 'scatter, x and y outside', lines: 2, element: <VizScatter width={360} height={300} data={[{ id: 'a', x: 20, y: 30 }, { id: 'b', x: 90, y: 3 }]} domain={{ x: [0, 50], y: [0, 10] }} /> },
  { chart: 'scatter, log, zero guide, outside', lines: 3, element: <VizScatter width={360} height={300} data={[{ id: 'a', x: 20, y: -3 }, { id: 'b', x: 30, y: 100 }]}
    domain={{ x: [12, 48], y: [1, 5], transform: { y: 'log' }, zeroGuide: { x: true } }} /> },
  { chart: 'bar, outside and crowded', lines: 2, element: <VizBar width={360} height={300} field="shelf" data={bands} domain={{ y: [0, 5] }} /> },
  { chart: 'band line', lines: 4, element: <VizLine width={360} height={300} dateField="shelf" data={bands} domain={{ y: [1, 10], transform: { y: 'log' }, zeroGuide: { y: true } }} /> },
  { chart: 'histogram', lines: 2, element: <VizHistogram width={360} height={300} field="v" data={[{ x0: 0, x1: 1, count: 2 }, { x0: 1, x1: 10, count: 5 }]} domain={{ x: [1, 5], transform: { x: 'log' } }} /> },
  { chart: 'heatmap', lines: 2, element: <VizHeatmap width={360} height={300} data={[{ x0: 0, x1: 1, y: 'a', count: 2 }, { x0: 1, x1: 10, y: 'a', count: 5 }]} domain={{ x: [1, 5], transform: { x: 'log' } }} /> },
  { chart: 'box plot', lines: 1, element: <VizBoxPlot width={360} height={300} data={[{ category: 'A', q1: 2, median: 3, q3: 4, whiskerLo: 1, whiskerHi: 12, outliers: [], count: 4 }]} domain={{ y: [0, 5] }} /> },
];

/** The top of the plot: where its y axis, its pointer targets or its cells begin (a mark past its bounds is drawn above it). */
function plotTop(svg: Element): number {
  const ys = [...svg.querySelectorAll('[data-axis-orient] line.vzf-axis, rect[class$="-hit"], rect.vzf-heatcell')].flatMap(el => ['y', 'y1', 'y2'].map(name => el.getAttribute(name)))
    .filter((v): v is string => v !== null).map(Number).filter(Number.isFinite);
  return Math.min(...ys);
}

it.each(CASES)('$chart: in static markup, all $lines note line(s) stand above the plot', ({ element, lines }) => {
  // the server's markup, parsed and never rendered: no React effect runs on it
  const host = document.createElement('div');
  host.innerHTML = renderToString(element);
  const svg = host.querySelector('svg.vzf-chart')!;
  const notes = [...svg.querySelectorAll('text[class$="-note"]')].filter(n => n.getAttribute('class') !== 'vzf-map-note');
  expect(notes).toHaveLength(lines);
  const top = plotTop(svg);
  for (const note of notes) expect(Number(note.getAttribute('y'))).toBeLessThanOrEqual(top - 4);
});
