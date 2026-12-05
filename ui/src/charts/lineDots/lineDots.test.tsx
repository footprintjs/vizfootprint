// @vitest-environment jsdom
/**
 * Case                         | Released                       | With dots
 * Omitted or all               | Every placed mean has a marker | Same markup, path and tooltip
 * None, including singleton    | All markers visible            | No marker or marker tooltip
 * Ends on numbers or dates     | All markers visible            | First and last per series
 * Ends on separated band runs  | All markers visible            | Both ends per run, singleton once
 * Same inputs, changed setting | Brush uses the x axis          | Same selection and path geometry
 */
import { cleanup, fireEvent, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { selectionForView } from '../../contract/selection.js';
import { VizLine, type LinePoint } from '../VizLine.js';

afterEach(cleanup);
const slots = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
const band = [
  ...['a','b','c','e','f','g','i'].map(category => ({ category, value: 1, series: 'first' })),
  { category: 'b', value: 3, series: 'second' },
];
const points = (group: Element) => [...group.querySelectorAll('.vzf-line-dot title')].map(t => t.textContent!.split(' · ')[0]);
const cases = [
  { dots: 'all', first: ['a','b','c','e','f','g','i'], second: ['b'] },
  { dots: 'ends', first: ['a','c','e','g','i'], second: ['b'] },
  { dots: 'none', first: [], second: [] },
] as const;

it.each(cases)('draws $dots dots on each continuous run and series', ({ dots, first, second }) => {
  const { container } = render(<VizLine data={band} domain={{ categories: slots }} dots={dots} />);
  const groups = container.querySelectorAll('.vzf-line-series');
  expect([...groups].map(points)).toEqual([first, second]);
  expect([...groups].map(g => g.querySelectorAll('path').length)).toEqual([2, 0]);
  expect(container.querySelectorAll('circle')).toHaveLength(first.length + second.length);
});

it.each(['number', 'date'] as const)('takes the drawn ends on a sparse %s axis after aggregation', kind => {
  const data: LinePoint[] = [8, 1, 2, 1].map((x, i) => ({
    ...(kind === 'number' ? { at: x } : { date: '2026-04-0' + x }), value: [4, 3, 2, 5][i]!,
  }));
  const chart = render(<VizLine data={data} dots="ends" />);
  const group = chart.container.querySelector('.vzf-line-series')!;
  expect(points(group)).toEqual(kind === 'number' ? ['1', '8'] : ['2026-04-01', '2026-04-08']);
  expect(group.querySelector('circle title')?.textContent).toContain('mean value 4 (2 rows)');
  expect(group.querySelectorAll('path')).toHaveLength(1);
  expect(group.querySelector('path')?.getAttribute('d')?.match(/L/g)).toHaveLength(2);
});

it('explicit all matches ordinary markup, including the selected dot and tooltip', () => {
  const selection = selectionForView([{ viewId: 'line', field: 'slot', kind: 'point', value: 'b' }], 'line');
  const props = { viewId: 'line', dateField: 'slot', selection, data: band, domain: { categories: slots } };
  expect(renderToStaticMarkup(<VizLine {...props} />)).toContain('vzf-line-dot vzf-selected');
  expect(renderToStaticMarkup(<VizLine {...props} dots="all" />)).toBe(renderToStaticMarkup(<VizLine {...props} />));
});

it.each([undefined, 'all', 'ends', 'none'] as const)('lands a tap on the middle slot with dots %s', dots => {
  const emit = vi.fn();
  const { container } = render(<VizLine data={band} width={520} domain={{ categories: slots }} dots={dots} dateField="slot" onEmit={emit} />);
  const svg = container.querySelector('svg.vzf-line')!;
  // Use a MouseEvent with pointer event names so jsdom preserves clientX.
  for (const name of ['pointerdown', 'pointerup']) fireEvent(svg, new MouseEvent(name, { bubbles: true, clientX: 127 }));
  expect(emit).toHaveBeenCalledTimes(1);
  expect(emit.mock.calls[0]![0]).toMatchObject({ encoding: { kind: 'point', field: 'slot' }, rawValue: 'b' });
});
