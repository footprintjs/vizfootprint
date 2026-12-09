// @vitest-environment jsdom
/**
 * AN AXIS PRINTS THE DECLARED LABEL AND UNIT.
 *
 * | case | before | after |
 * |---|---|---|
 * | a column with a declared label and unit | the axis title and the caption named the field (`mass_kg`) | they print "label (unit)" (`Mass (kg)`) |
 * | a column with nothing declared | the field | the field — the markup is byte-for-byte what it was (compared below) |
 * | a declared title longer than its axis | — | cut to its axis with an ellipsis; the whole title in a `<title>` and in the button's name |
 * | a caller's own words (`xLabel`, `label`) | win | still win |
 * | a label of only invisible characters | — | not words: the field stands in (`columnTitle`) |
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { VizScatter } from './VizScatter.js';
import { VizLine } from './VizLine.js';
import { VizHistogram } from './VizHistogram.js';
import { VizBar } from './VizBar.js';
import { VizBoxPlot } from './VizBoxPlot.js';
import { VizHeatmap } from './VizHeatmap.js';
import { axisTitleOf } from './axisTitle.js';
import type { ColumnView } from '../adapter/types.js';

afterEach(cleanup);

const PLAIN: ColumnView[] = [
  { field: 'mass_kg', type: 'number' },
  { field: 'len_cm', type: 'number' },
  { field: 'kind', type: 'string' },
];
const DECLARED: ColumnView[] = [
  { field: 'mass_kg', type: 'number', label: 'Mass', unit: 'kg' },
  { field: 'len_cm', type: 'number', label: 'Length', unit: 'cm' },
  { field: 'kind', type: 'string', label: 'Kind' },
];

/** Each built-in chart, bound to the columns above, drawn with a given column projection. */
const CHARTS: readonly (readonly [string, (columns: readonly ColumnView[] | undefined) => ReactElement, readonly string[]])[] = [
  ['scatter', (columns) => <VizScatter data={[{ id: 'a', x: 1, y: 2 }, { id: 'b', x: 3, y: 5 }]} xField="mass_kg" yField="len_cm" {...(columns === undefined ? {} : { columns })} />, ['Mass (kg)', 'Length (cm)']],
  ['line', (columns) => <VizLine data={[{ date: '2026-04-01', value: 1 }, { date: '2026-04-02', value: 2 }]} dateField="kind" valueField="mass_kg" {...(columns === undefined ? {} : { columns })} />, ['Kind', 'Mass (kg)']],
  ['histogram', (columns) => <VizHistogram data={[{ x0: 0, x1: 5, count: 2 }, { x0: 5, x1: 10, count: 3 }]} field="mass_kg" {...(columns === undefined ? {} : { columns })} />, ['Mass (kg)']],
  ['bar', (columns) => <VizBar data={[{ category: 'a', count: 2 }, { category: 'b', count: 3 }]} field="kind" {...(columns === undefined ? {} : { columns })} />, ['Kind']],
  ['box plot', (columns) => <VizBoxPlot data={[{ category: 'a', q1: 2, median: 3, q3: 4, whiskerLo: 1, whiskerHi: 5, count: 5, outliers: [] }]} xField="kind" yField="mass_kg" {...(columns === undefined ? {} : { columns })} />, ['Kind', 'Mass (kg)']],
  ['heatmap', (columns) => <VizHeatmap data={[{ x0: 0, x1: 5, y: 'a', count: 2 }]} xField="mass_kg" yField="kind" {...(columns === undefined ? {} : { columns })} />, ['Mass (kg)', 'Kind']],
];

const titles = (container: HTMLElement): string[] => [...container.querySelectorAll('.vzf-axis-label')].map((t) => t.firstChild?.textContent ?? '');

describe('a built-in chart titles its axes with the declared label and unit', () => {
  it.each(CHARTS)('%s: with nothing declared, the markup is exactly what it was without the projection', (_name, draw) => {
    const without = render(draw(undefined)).container.innerHTML;
    cleanup();
    expect(render(draw(PLAIN)).container.innerHTML).toBe(without);
  });

  it.each(CHARTS)('%s: the declared words are the axis titles and are in the chart\'s name', (_name, draw, expected) => {
    const { container } = render(draw(DECLARED));
    expect(titles(container)).toEqual(expected);
    const name = container.querySelector('svg')!.getAttribute('aria-label')!;
    for (const words of expected) expect(name).toContain(words);
  });
});

describe('a long declared title is cut to its axis, and kept whole', () => {
  it('cut with an ellipsis, the whole title in a <title> and in the button\'s name', () => {
    const long = 'Average reported concentration across every sampling site and season';
    const columns: ColumnView[] = [{ field: 'c', type: 'number', label: long, unit: 'mg/L' }, { field: 'n', type: 'number' }];
    const { container } = render(<VizScatter data={[{ id: 'a', x: 1, y: 2 }]} xField="c" yField="n" columns={columns} width={300} />);
    const x = container.querySelector('[data-axis-channel="x"]')!;
    const drawn = x.querySelector('.vzf-axis-label')!;
    expect(drawn.querySelector('title')!.textContent).toBe(`${long} (mg/L)`);
    const shown = [...drawn.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('');
    expect(shown.endsWith('…')).toBe(true);
    expect(shown.length).toBeLessThan(long.length);
    expect(x.getAttribute('aria-label')).toBe(`Encode the x axis (currently ${long} (mg/L))`);
    // the y title, short, is drawn whole with no <title>
    expect(container.querySelector('[data-axis-channel="y"] .vzf-axis-label title')).toBeNull();
  });

  it('a caller\'s own words win, and are never cut', () => {
    const long = 'x'.repeat(200);
    const { container } = render(<VizScatter data={[{ id: 'a', x: 1, y: 2 }]} xField="mass_kg" yField="len_cm" columns={DECLARED} xLabel={long} width={300} />);
    expect(titles(container)[0]).toBe(long);
  });
});

describe('axisTitleOf', () => {
  it('finds the column, and reports whether the words were declared', () => {
    expect(axisTitleOf('mass_kg', DECLARED)).toEqual({ text: 'Mass (kg)', declared: true });
    expect(axisTitleOf('mass_kg', PLAIN)).toEqual({ text: 'mass_kg', declared: false });
    expect(axisTitleOf('gone', DECLARED)).toEqual({ text: 'gone', declared: false });
    expect(axisTitleOf('mass_kg', undefined)).toEqual({ text: 'mass_kg', declared: false });
    expect(axisTitleOf('mass_kg', DECLARED, 'mine')).toEqual({ text: 'mine', declared: false });
    expect(axisTitleOf('m', [{ field: 'm', type: 'number', label: '​' }])).toEqual({ text: 'm', declared: false });
    expect(axisTitleOf('m', [{ field: 'm', type: 'number', unit: 'kg' }])).toEqual({ text: 'm (kg)', declared: true });
  });
});
