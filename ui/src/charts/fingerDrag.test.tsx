// @vitest-environment jsdom
/**
 * WHOSE A FINGER IS. A chart's root says which drags the chart reads (`data-vzf-drag`), and the stylesheet
 * gives the page every other one (`touch-action`). What a browser then does with a real finger is
 * `../primitives/drag.browser.test.ts`.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { VizBar } from './VizBar.js';
import { VizBoxPlot } from './VizBoxPlot.js';
import { VizHeatmap } from './VizHeatmap.js';
import { VizHistogram } from './VizHistogram.js';
import { VizLine } from './VizLine.js';
import { VizScatter } from './VizScatter.js';

afterEach(cleanup);

type Doors = { readonly onEmit?: () => void; readonly onWindow?: () => void };
const bars = [{ category: 'a', count: 2 }, { category: 'b', count: 3 }];
const bins = [{ x0: 0, x1: 10, count: 2 }, { x0: 10, x1: 20, count: 3 }];
const run = [{ at: 1, value: 2 }, { at: 2, value: 3 }];
const dots = [{ id: '1', x: 1, y: 2 }, { id: '2', x: 3, y: 4 }];
const reads = (chart: JSX.Element): string | null => {
  const { container } = render(<div className="vzf">{chart}</div>);
  const said = container.querySelector('svg.vzf-chart')!.getAttribute('data-vzf-drag');
  cleanup();
  return said;
};

it.each<[string, (doors: Doors) => JSX.Element, string | null]>([
  ['a bar chart reads a run of bars', (doors) => <VizBar data={bars} {...doors} />, 'x'],
  ['a histogram reads a range', (doors) => <VizHistogram data={bins} {...doors} />, 'x'],
  ['a line reads a range', (doors) => <VizLine data={run} {...doors} />, 'x'],
  ['a scatter reads a range on x', (doors) => <VizScatter data={dots} {...doors} />, 'x'],
  ['a scatter on y reads a range up and down', (doors) => <VizScatter data={dots} brushAxis="y" {...doors} />, 'y'],
  ['a scatter with a box reads both ways', (doors) => <VizScatter data={dots} brushAxis="xy" {...doors} />, 'xy'],
  ['a heat map reads presses only', (doors) => <VizHeatmap data={[{ x0: 0, x1: 1, y: 'a', count: 1 }]} {...doors} />, null],
  ['a box plot reads presses only', (doors) => <VizBoxPlot data={[{ category: 'a', q1: 1, median: 2, q3: 3, whiskerLo: 0, whiskerHi: 4, outliers: [], count: 7 }]} {...doors} />, null],
])('%s, and a chart that only shows reads none', (_, chart, drag) => {
  expect(reads(chart({ onEmit: vi.fn() }))).toBe(drag);
  expect(reads(chart({}))).toBeNull();
});

it.each<[string, (doors: Doors) => JSX.Element]>([
  ['line', (doors) => <VizLine data={run} {...doors} />],
  ['scatter', (doors) => <VizScatter data={dots} {...doors} />],
])('a %s that zooms keeps two fingers, beside the drag it reads', (_, chart) => {
  expect(reads(chart({ onWindow: vi.fn() }))).toBe('pinch');
  expect(reads(chart({ onWindow: vi.fn(), onEmit: vi.fn() }))).toBe('x');
});
