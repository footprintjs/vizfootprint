// @vitest-environment jsdom
/**
 * AN EMPTY CHART DRAWS NO MADE-UP AXIS (`../primitives/nothingDrawn.tsx`).
 *
 * Each kind, empty each way, with and without a span the host gave. The expected ticks and sentences are
 * written out by hand below: the oracle is this table, not the chart's own rule.
 *
 * Kind | Empty how | Host span | Ticks | Says
 * scatter | no rows / every row filtered / every cell not a number / a logarithm places none | none | none | why, in its name and in the plot
 * scatter | cells missing, or not numbers (counted apart; on a logarithm too) | none | none | why
 * scatter | no rows | x 0–10, y 0–5 | the host's round values | why
 * scatter | no rows | x 5–5 (a point), or a logarithm's 0–100 | not that axis | why
 * scatter | a window recorded, no rows | window x 0–10 | x only, over the window | why
 * line | no rows / filtered / no date it can read / no number | none | none | why
 * line | no rows | y 0–5 | the value axis's round values (a run's x ticks are its points) | why
 * histogram | no rows / filtered / a logarithm places no bin | none, or x 0–100 | none (its ticks are bin edges) | why
 * bar (count axis drawn) | no rows / filtered / no value | none | none | why
 * bar (count axis drawn) | counts missing, NaN or infinite (counted apart) | none | none | why
 * bar (count axis drawn) | no rows | ceiling 0–0 | none | why
 * bar (count axis drawn) | no rows | ceiling 0–20 | the host's round values | why
 * every empty case | — | — | — | the name is " — " and the very words in the plot; no mark at a NaN position
 * a bar, scatter, line beside drawn marks | a count / coordinate / mean not a number | — | — | that mark not drawn, counted apart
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
import { ViewWarnings } from './frameWarnings/WarningList.js';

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
    says: 'scatter of y against x — nothing is drawn: 2 rows draw nothing: 2 have no value to draw',
    shows: 'nothing is drawn: 2 rows draw nothing: 2 have no value to draw',
    titles: ['x', 'y'],
  },
  {
    name: 'a scatter whose cells are missing or not numbers, counted apart',
    draw: () => <VizScatter data={[{ id: 'a', x: null as unknown as number, y: 1 }, { id: 'b', x: 2, y: undefined as unknown as number }, { id: 'c', x: Number.NEGATIVE_INFINITY, y: 1 }]} />,
    ticks: [],
    says: 'scatter of y against x — nothing is drawn: 3 rows draw nothing: 2 have no value to draw, 1 holds a value that cannot be placed as a number',
    shows: 'nothing is drawn: 3 rows draw nothing: 2 have no value to draw, 1 holds a value that cannot be placed as a number',
    titles: ['x', 'y'],
  },
  {
    name: 'a scatter on a logarithm whose cells are missing: no value, never "zero or a negative number"',
    draw: () => <VizScatter data={[{ id: 'a', x: null as unknown as number, y: 1 }, { id: 'b', x: 0, y: 1 }]} domain={{ transform: { x: 'log' } }} />,
    ticks: [],
    says: 'scatter of y against x — nothing is drawn: 1 value is not drawn: a logarithmic axis has no place for zero or a negative number; 1 row draws nothing: 1 has no value to draw',
    shows: 'nothing is drawn: 1 value is not drawn: a logarithmic axis has no place for zero or a negative number; 1 row draws nothing: 1 has no value to draw',
    titles: ['x', 'y'],
  },
  {
    name: 'a scatter with no rows on a zero-width host domain (a point, not a span)',
    draw: () => <VizScatter data={[]} domain={{ x: [5, 5], y: [0, 5] }} />,
    ticks: ['0', '1', '2', '3', '4', '5'],
    says: 'scatter of y against x — nothing is drawn: no rows',
    shows: 'nothing is drawn: no rows',
    titles: ['x', 'y'],
  },
  {
    name: 'a scatter with no rows on a logarithm whose host domain starts at zero',
    draw: () => <VizScatter data={[]} domain={{ x: [0, 100], y: [1, 100], transform: { x: 'log', y: 'log' } }} />,
    ticks: ['1', '10', '100'],
    says: 'scatter of y against x — nothing is drawn: no rows',
    shows: 'nothing is drawn: no rows',
    titles: ['x', 'y'],
  },
  {
    name: 'a scatter a logarithm places nothing of',
    draw: () => <VizScatter data={[{ id: 'a', x: 0, y: 1 }, { id: 'b', x: -1, y: 2 }]} domain={{ transform: { x: 'log' } }} />,
    ticks: [],
    says: 'scatter of y against x — nothing is drawn: 2 values are not drawn: a logarithmic axis has no place for zero or a negative number',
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
    says: 'value over date — nothing is drawn: 1 value is not drawn: it cannot be placed as a date (an ISO 8601 date such as 2020-01-05)',
    shows: 'nothing is drawn: 1 value is not drawn: it cannot be placed as a date (an ISO 8601 date such as 2020-01-05)',
    titles: ['date', 'value'],
  },
  {
    name: 'a line whose values are not numbers',
    draw: () => <VizLine data={[{ date: '2026-01-04', value: Number.NaN }, { date: '2026-01-05', value: Number.NaN }]} />,
    ticks: [],
    says: 'value over date — nothing is drawn: 2 rows draw nothing: 2 have no value to draw',
    shows: 'nothing is drawn: 2 rows draw nothing: 2 have no value to draw',
    titles: ['date', 'value'],
  },
  { name: 'a line with no rows on the host’s value span', draw: () => <VizLine data={[]} domain={{ y: [0, 5] }} />, ticks: ['0', '1', '2', '3', '4', '5'], says: 'value over date — nothing is drawn: no rows', shows: 'nothing is drawn: no rows', titles: ['date', 'value'] },
  { name: 'a histogram with no rows', draw: () => <VizHistogram data={[]} field="price" />, ticks: [], says: 'histogram of price — nothing is drawn: no rows', shows: 'nothing is drawn: no rows', titles: ['price'] },
  { name: 'a histogram whose rows are all filtered out', draw: () => <VizHistogram data={[]} field="price" undrawn={FILTERED} />, ticks: [], says: 'histogram of price — nothing is drawn: every row is filtered out', shows: 'nothing is drawn: every row is filtered out', titles: ['price'] },
  {
    name: 'a histogram a logarithm places no bin of',
    draw: () => <VizHistogram data={[{ x0: -10, x1: 0, count: 2 }, { x0: 0, x1: 10, count: 1 }]} field="price" domain={{ transform: { x: 'log' } }} />,
    ticks: [],
    says: 'histogram of price — nothing is drawn: 2 values are not drawn: a logarithmic axis has no place for zero or a negative number',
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
  {
    name: 'a bar chart whose counts are missing or not numbers, counted apart',
    draw: () => <VizBar data={[{ category: 'a', count: null as unknown as number }, { category: 'b', count: Number.NaN }, { category: 'c', count: Number.POSITIVE_INFINITY }]} axes="y" />,
    ticks: [],
    says: 'count by category — nothing is drawn: 3 rows draw nothing: 2 have no value to draw, 1 holds a value that cannot be placed as a number',
    shows: 'nothing is drawn: 3 rows draw nothing: 2 have no value to draw, 1 holds a value that cannot be placed as a number',
    titles: [],
  },
  { name: 'a bar chart with no rows on a zero-width host ceiling', draw: () => <VizBar data={[]} axes="y" domain={{ y: [0, 0] }} />, ticks: [], says: 'count by category — nothing is drawn: no rows', shows: 'nothing is drawn: no rows', titles: [] },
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
    // one sentence: the name says the very words drawn in the plot, after its " — "
    expect(says).toContain(` — ${shows}`);
    // and no mark stands at a position that is not a number
    expect([...svg.querySelectorAll('circle, rect, path, text')].filter((el) => [...el.attributes].some((a) => a.value.includes('NaN')))).toEqual([]);
    expect(svg.querySelectorAll('circle.vzf-dot, circle.vzf-line-dot, path.vzf-line-path, rect.vzf-barrect, text.vzf-barval')).toHaveLength(0);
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

describe('a mark at a position that is not a number is never drawn, and is counted in the doors’ words, beside marks that are', () => {
  const nan = (svg: Element): Element[] => [...svg.querySelectorAll('*')].filter((el) => [...el.attributes].some((a) => a.value.includes('NaN')));
  it('a bar: only a finite count draws a bar and a value label; a missing one and one that is not a number are counted apart', () => {
    const { container } = render(<VizBar data={[{ category: 'a', count: null as unknown as number }, { category: 'b', count: Number.NEGATIVE_INFINITY }, { category: 'c', count: 3 }]} />);
    const svg = container.querySelector('svg')!;
    expect(svg.querySelectorAll('rect.vzf-barrect')).toHaveLength(1);
    expect([...svg.querySelectorAll('text.vzf-barval')].map((t) => t.textContent)).toEqual(['3']);
    expect(nan(svg)).toEqual([]);
    expect(svg.getAttribute('aria-label')).toBe('count by category — 2 rows draw nothing: 1 has no value to draw, 1 holds a value that cannot be placed as a number');
    // the two bands stay, as a band with no bar does
    expect([...svg.querySelectorAll('.vzf-tick')].map((t) => t.textContent).filter((t) => /^[abc]$/.test(t!))).toEqual(['a', 'b', 'c']);
  });
  it('a scatter: no circle at a position that is not a number; the missing and the unplaceable counted apart, in one sentence with one noun', () => {
    const { container } = render(<VizScatter data={[{ id: 'a', x: null as unknown as number, y: 1 }, { id: 'b', x: Number.NEGATIVE_INFINITY, y: 2 }, { id: 'c', x: 3, y: 4 }, { id: 'd', x: 5, y: 6 }]} />);
    const svg = container.querySelector('svg')!;
    expect(svg.querySelectorAll('circle.vzf-dot')).toHaveLength(2);
    expect(nan(svg)).toEqual([]);
    expect(svg.getAttribute('aria-label')).toBe('scatter of y against x — 2 rows draw nothing: 1 has no value to draw, 1 holds a value that cannot be placed as a number');
  });
  it.each([
    ['not a number', Number.NEGATIVE_INFINITY, '1 row draws nothing: 1 holds a value that cannot be placed as a number'],
    ['missing (NaN)', Number.NaN, '1 row draws nothing: 1 has no value to draw'],
    ['missing', null, '1 row draws nothing: 1 has no value to draw'],
  ] as const)('a line: a value %s breaks the path, has no dot, and is counted while the line draws (d3’s `line.defined`)', (_how, value, words) => {
    const { container } = render(<VizLine data={[{ at: 1, value: 1 }, { at: 2, value: value as unknown as number }, { at: 3, value: 3 }, { at: 4, value: 4 }]} dots="all" />);
    const svg = container.querySelector('svg')!;
    expect(nan(svg)).toEqual([]);
    expect(svg.querySelectorAll('circle.vzf-line-dot')).toHaveLength(3);
    const d = [...svg.querySelectorAll('path.vzf-line-path')].map((p) => p.getAttribute('d')!).join(' ');
    // The isolated first dot needs no empty path. Only the last two dots connect.
    const [start, end] = [...svg.querySelectorAll('circle.vzf-line-dot')].slice(1)
      .map(dot => `${dot.getAttribute('cx')},${dot.getAttribute('cy')}`);
    expect(d).toBe(`M${start} L${end}`);
    expect(svg.getAttribute('aria-label')).toBe(`value over date — ${words}`);
  });
  it('a line: a missing value is no part of a mean (never averaged in as 0), and every kind is counted in one sentence', () => {
    const { container } = render(<VizLine data={[{ at: 1, value: 4 }, { at: 1, value: null as unknown as number }, { at: 2, value: Number.NaN }, { at: 2, value: 6 }, { at: 3, value: Number.POSITIVE_INFINITY }]} dots="all" />);
    const svg = container.querySelector('svg')!;
    // the means are 4 and 6, the third position holds none
    expect([...svg.querySelectorAll('circle.vzf-line-dot title')].map((t) => t.textContent!.match(/mean value (\S+)/)![1])).toEqual(['4', '6']);
    expect(svg.getAttribute('aria-label')).toBe('value over date — 3 rows draw nothing: 2 have no value to draw, 1 holds a value that cannot be placed as a number');
  });
});

describe('the rows that draw nothing are one sentence, said alike in the name, the margin note and the frame’s warnings', () => {
  const plot = { left: 0, right: 400, top: 0, bottom: 300 };
  it.each([
    ['a scatter', (w?: number, h?: number) => <VizScatter data={[{ id: 'a', x: 1, y: null as unknown as number }, { id: 'b', x: 2, y: 3 }]} {...(w === undefined ? {} : { width: w, height: h })} />, 'scatter of y against x', '1 row draws nothing: 1 has no value to draw'],
    ['a line', (w?: number, h?: number) => <VizLine data={[{ at: 1, value: 1 }, { at: 2, value: Number.NaN }, { at: 3, value: 3 }]} {...(w === undefined ? {} : { width: w, height: h })} />, 'value over date', '1 row draws nothing: 1 has no value to draw'],
  ] as const)('%s', (_kind, draw, title, words) => {
    const alone = render(draw());
    const svg = alone.container.querySelector('svg')!;
    expect(svg.getAttribute('aria-label')).toBe(`${title} — ${words}`);
    expect([...svg.querySelectorAll('.vzf-undated-note')].map((t) => t.textContent)).toEqual([words]);
    cleanup();
    // under a frame's collection, the sentence is the collection's, not the chart's own margin
    const framed = render(<ViewWarnings viewId="v" width={400} height={300} plot={plot}>{(height) => draw(400, height)}</ViewWarnings>);
    expect(framed.container.querySelector('.vzf-view-warnings')!.textContent).toContain(words);
    expect(framed.container.querySelector('.vzf-undated-note')).toBeNull();
  });
});

describe('a scatter is sized by the points it draws, never by a row it does not', () => {
  const yTicks = (container: HTMLElement): string[] => [...container.querySelectorAll('[data-axis-orient="left"] text.vzf-tick')].map((t) => t.textContent!);
  it('a missing y is not read as 0: the one point drawn stands on the plot, and the ticks are its own', () => {
    const { container } = render(<VizScatter data={[{ id: 'a', x: 1, y: null as unknown as number }, { id: 'b', x: 2, y: 3 }]} width={400} height={300} />);
    const dots = [...container.querySelectorAll('circle.vzf-dot')];
    expect(dots).toHaveLength(1);
    const cy = Number(dots[0]!.getAttribute('cy'));
    expect(cy).toBeGreaterThan(0);
    expect(cy).toBeLessThan(300);
    // it ticked 0 – 1.0 and drew the point at cy = -458
    expect(yTicks(container)).not.toContain('0');
    expect(yTicks(container).length).toBeGreaterThan(1);
    expect(yTicks(container).map(Number).every((t) => t > 2 && t < 4)).toBe(true);
  });
  it('a NaN row sizes no axis: the ticks are the drawn point’s', () => {
    const { container } = render(<VizScatter data={[{ id: 'a', x: 2, y: 3 }, { id: 'b', x: Number.NaN, y: 1 }]} width={400} height={300} />);
    // it ticked y 1 – 3, from a row it does not draw
    expect(yTicks(container).length).toBeGreaterThan(1);
    expect(yTicks(container).map(Number).every((t) => t > 2 && t < 4)).toBe(true);
    const alone = render(<VizScatter data={[{ id: 'a', x: 2, y: 3 }]} width={400} height={300} />);
    expect(yTicks(container)).toEqual(yTicks(alone.container));
  });
  it('a host domain still wins', () => {
    const { container } = render(<VizScatter data={[{ id: 'a', x: 1, y: null as unknown as number }, { id: 'b', x: 2, y: 3 }]} domain={{ y: [0, 5] }} width={400} height={300} />);
    expect(yTicks(container)).toEqual(['0', '1', '2', '3', '4', '5']);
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
