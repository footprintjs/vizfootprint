// @vitest-environment jsdom
/**
 * AN EMPTY CHART DRAWS NO MADE-UP AXIS (`../primitives/nothingDrawn.tsx`).
 *
 * Each kind, empty each way, with and without a span the host gave. The expected ticks and sentences are
 * written out by hand below: the oracle is this table, not the chart's own rule.
 *
 * Kind | Empty how | Host span | Ticks | Says
 * scatter | no rows / every row filtered / every cell not a number / a logarithm places none | none | none | why, in its name and in the plot
 * scatter | no rows | x 0–10, y 0–5 | the host's round values | why
 * scatter | a window recorded, no rows | window x 0–10 | x only, over the window | why
 * line | no rows / filtered / no date it can read / no number | none | none | why
 * line | no rows | y 0–5 | the value axis's round values (a run's x ticks are its points) | why
 * histogram | no rows / filtered / a logarithm places no bin | none, or x 0–100 | none (its ticks are bin edges) | why
 * bar (count axis drawn) | no rows / filtered / no value | none | none | why
 * bar (count axis drawn) | no rows | ceiling 0–20 | the host's round values | why
 * Every one keeps its frame (an axis line) and its axis titles.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { VizScatter } from './VizScatter.js';
import { VizLine } from './VizLine.js';
import { VizHistogram } from './VizHistogram.js';
import { VizBar } from './VizBar.js';
import type { UndrawnRows } from '../contract/marks/types.js';
import { locatePort, type LocatePort } from '../contract/locate.js';

afterEach(cleanup);

const NONE: UndrawnRows = { filtered: 0, noValue: 0, notANumber: 0, outside: 0 };
const FILTERED: UndrawnRows = { ...NONE, filtered: 4 };

interface Case {
  readonly name: string;
  readonly draw: () => JSX.Element;
  readonly ticks: readonly string[];
  /** What the chart's accessible name says after its own title. */
  readonly says: string;
  /** The visible words in the plot. */
  readonly shows: string;
  readonly titles: readonly string[];
}

const LOG = 'nothing is drawn: 2 values are not drawn: a logarithmic axis has no place for zero or a negative number';
const CASES: readonly Case[] = [
  { name: 'a scatter with no rows', draw: () => <VizScatter data={[]} />, ticks: [], says: 'scatter of y against x — nothing is drawn: no rows', shows: 'nothing is drawn: no rows', titles: ['x', 'y'] },
  { name: 'a scatter whose rows are all filtered out', draw: () => <VizScatter data={[]} undrawn={FILTERED} />, ticks: [], says: 'scatter of y against x — nothing is drawn: every row is filtered out', shows: 'nothing is drawn: every row is filtered out', titles: ['x', 'y'] },
  {
    name: 'a scatter whose cells are not numbers',
    draw: () => <VizScatter data={[{ id: 'a', x: Number.NaN, y: 1 }, { id: 'b', x: 2, y: Number.NaN }]} />,
    ticks: [],
    says: 'scatter of y against x — nothing is drawn: 2 rows draw nothing: 2 hold a value that cannot be placed as a number',
    shows: 'nothing is drawn: 2 rows draw nothing: 2 hold a value that cannot be placed as a number',
    titles: ['x', 'y'],
  },
  {
    name: 'a scatter a logarithm places nothing of',
    draw: () => <VizScatter data={[{ id: 'a', x: 0, y: 1 }, { id: 'b', x: -1, y: 2 }]} domain={{ transform: { x: 'log' } }} />,
    ticks: [],
    says: 'scatter of y against x — nothing is drawn — 2 values are not drawn: a logarithmic axis has no place for zero or a negative number',
    shows: LOG,
    titles: ['x', 'y'],
  },
  {
    name: 'a scatter with no rows on the host’s domain',
    draw: () => <VizScatter data={[]} domain={{ x: [0, 10], y: [0, 5] }} />,
    ticks: ['0', '2', '4', '6', '8', '10', '0', '1', '2', '3', '4', '5'],
    says: 'scatter of y against x — nothing is drawn: no rows',
    shows: 'nothing is drawn: no rows',
    titles: ['x', 'y'],
  },
  { name: 'a scatter with no rows in a recorded window', draw: () => <VizScatter data={[]} window={{ x: [0, 10] }} />, ticks: ['0', '2', '4', '6', '8', '10'], says: 'scatter of y against x — nothing is drawn: no rows — showing x 0 – 10; nothing is filtered; no mark falls inside this window', shows: 'nothing is drawn: no rows', titles: ['x', 'y'] },
  { name: 'a line with no rows', draw: () => <VizLine data={[]} />, ticks: [], says: 'value over date — nothing is drawn: no rows', shows: 'nothing is drawn: no rows', titles: ['date', 'value'] },
  { name: 'a line whose rows are all filtered out', draw: () => <VizLine data={[]} undrawn={FILTERED} />, ticks: [], says: 'value over date — nothing is drawn: every row is filtered out', shows: 'nothing is drawn: every row is filtered out', titles: ['date', 'value'] },
  {
    name: 'a line with no date it can read',
    draw: () => <VizLine data={[{ date: 'Jan 5 2020', value: 1 }]} />,
    ticks: [],
    says: 'value over date — nothing is drawn — 1 value is not drawn: it cannot be placed as a date (an ISO 8601 date such as 2020-01-05)',
    shows: 'nothing is drawn: 1 value is not drawn: it cannot be placed as a date (an ISO 8601 date such as 2020-01-05)',
    titles: ['date', 'value'],
  },
  {
    name: 'a line whose values are not numbers',
    draw: () => <VizLine data={[{ date: '2026-01-04', value: Number.NaN }, { date: '2026-01-05', value: Number.NaN }]} />,
    ticks: [],
    says: 'value over date — nothing is drawn: 2 rows draw nothing: 2 hold a value that cannot be placed as a number',
    shows: 'nothing is drawn: 2 rows draw nothing: 2 hold a value that cannot be placed as a number',
    titles: ['date', 'value'],
  },
  { name: 'a line with no rows on the host’s value span', draw: () => <VizLine data={[]} domain={{ y: [0, 5] }} />, ticks: ['0', '1', '2', '3', '4', '5'], says: 'value over date — nothing is drawn: no rows', shows: 'nothing is drawn: no rows', titles: ['date', 'value'] },
  { name: 'a histogram with no rows', draw: () => <VizHistogram data={[]} field="price" />, ticks: [], says: 'histogram of price — nothing is drawn: no rows', shows: 'nothing is drawn: no rows', titles: ['price'] },
  { name: 'a histogram whose rows are all filtered out', draw: () => <VizHistogram data={[]} field="price" undrawn={FILTERED} />, ticks: [], says: 'histogram of price — nothing is drawn: every row is filtered out', shows: 'nothing is drawn: every row is filtered out', titles: ['price'] },
  {
    name: 'a histogram a logarithm places no bin of',
    draw: () => <VizHistogram data={[{ x0: -10, x1: 0, count: 2 }, { x0: 0, x1: 10, count: 1 }]} field="price" domain={{ transform: { x: 'log' } }} />,
    ticks: [],
    says: 'histogram of price — nothing is drawn — 2 values are not drawn: a logarithmic axis has no place for zero or a negative number',
    shows: LOG,
    titles: ['price'],
  },
  { name: 'a histogram with no rows on the host’s domain (its ticks are bin edges)', draw: () => <VizHistogram data={[]} field="price" domain={{ x: [0, 100] }} />, ticks: [], says: 'histogram of price — nothing is drawn: no rows', shows: 'nothing is drawn: no rows', titles: ['price'] },
  { name: 'a bar chart with no rows', draw: () => <VizBar data={[]} axes="y" />, ticks: [], says: 'count by category — nothing is drawn: no rows', shows: 'nothing is drawn: no rows', titles: [] },
  { name: 'a bar chart whose rows are all filtered out', draw: () => <VizBar data={[]} axes="y" undrawn={FILTERED} />, ticks: [], says: 'count by category — nothing is drawn: every row is filtered out', shows: 'nothing is drawn: every row is filtered out', titles: [] },
  {
    name: 'a bar chart whose rows hold no category',
    draw: () => <VizBar data={[]} undrawn={{ ...NONE, noValue: 3 }} />,
    ticks: [],
    says: 'count by category — nothing is drawn: 3 rows draw nothing: 3 have no value to draw',
    shows: 'nothing is drawn: 3 rows draw nothing: 3 have no value to draw',
    titles: ['category'],
  },
  { name: 'a bar chart with no rows under the host’s ceiling', draw: () => <VizBar data={[]} axes="y" domain={{ y: [0, 20] }} />, ticks: ['0', '5', '10', '15', '20'], says: 'count by category — nothing is drawn: no rows', shows: 'nothing is drawn: no rows', titles: [] },
];

describe.each(CASES)('$name', ({ draw, ticks, says, shows, titles }) => {
  it('draws no tick but the host’s, keeps its frame and its titles, and says why it is empty', () => {
    const { container } = render(draw());
    const svg = container.querySelector('svg')!;
    expect([...svg.querySelectorAll('text.vzf-tick')].map((t) => t.textContent)).toEqual(ticks);
    expect(svg.querySelectorAll('line.vzf-axis').length).toBeGreaterThan(0);
    expect([...svg.querySelectorAll('.vzf-axis-label')].map((t) => t.firstChild?.textContent)).toEqual(titles);
    expect(svg.getAttribute('aria-label')).toBe(says);
    const note = svg.querySelector('text.vzf-empty-note')!;
    expect(note.querySelector('title')!.textContent).toBe(shows);
    expect(note.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('a chart that draws a mark says nothing of the kind, and ticks its own span', () => {
  it.each([
    ['scatter', () => <VizScatter data={[{ id: 'a', x: 1, y: 2 }]} undrawn={FILTERED} />],
    ['line', () => <VizLine data={[{ date: '2026-01-04', value: 1 }]} undrawn={FILTERED} />],
    ['histogram', () => <VizHistogram data={[{ x0: 0, x1: 10, count: 0 }]} field="price" undrawn={FILTERED} />],
    ['bar', () => <VizBar data={[{ category: 'a', count: 0 }]} axes="y" undrawn={FILTERED} />],
  ] as const)('%s', (_kind, draw) => {
    const { container } = render(draw());
    expect(container.querySelector('.vzf-empty-note')).toBeNull();
    expect(container.querySelector('svg')!.getAttribute('aria-label')).not.toContain('nothing is drawn');
    expect(container.querySelectorAll('text.vzf-tick').length).toBeGreaterThan(0);
  });
});

describe('a placeholder span is no scale for the locate port either (the histogram’s rule, now every chart’s)', () => {
  const lay = (container: HTMLElement): void => {
    const svg = container.querySelector('svg')!;
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 300 }) as DOMRect;
  };
  it.each([
    ['scatter', (port: LocatePort) => <VizScatter data={[]} locate={port} />, (port: LocatePort) => <VizScatter data={[]} domain={{ x: [0, 10], y: [0, 5] }} locate={port} />, ['x', 'y']],
    ['line over numbers', (port: LocatePort) => <VizLine data={[]} locate={port} />, (port: LocatePort) => <VizLine data={[]} domain={{ y: [0, 5] }} locate={port} />, ['y']],
    ['line in a window', (port: LocatePort) => <VizLine data={[]} locate={port} />, (port: LocatePort) => <VizLine data={[{ at: 1, value: Number.NaN }]} window={{ x: [0, 10] }} locate={port} />, ['x']],
    ['bar', (port: LocatePort) => <VizBar data={[]} locate={port} />, (port: LocatePort) => <VizBar data={[]} domain={{ y: [0, 20] }} locate={port} />, ['y']],
  ] as const)('%s', (_kind, bare, given, answered) => {
    const port = locatePort();
    const view = render(bare(port));
    lay(view.container);
    for (const channel of answered) expect(port.locate({ kind: 'value', channel, value: 1 })).toMatchObject({ found: false, reason: 'no-scale' });
    view.rerender(given(port));
    lay(view.container);
    for (const channel of answered) expect(port.locate({ kind: 'value', channel, value: 1 }).found).toBe(true);
  });
});
