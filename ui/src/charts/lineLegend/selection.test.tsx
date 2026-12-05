// @vitest-environment jsdom
import { fireEvent, render, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { VizLine, type BandLinePoint } from '../VizLine.js';
import { VizFrame } from '../VizFrame.js';
import { lineSeriesControls } from '../lineSelection/controls.js';

const encoding = { x: 'slot', y: 'score', color: 'team' };
const points: BandLinePoint[] = [true, false].flatMap((value, index) =>
  ['A', 'B', 'C'].map((category, offset) => ({
    category, series: String(value), seriesValue: value, value: index * 5 + offset,
  })),
);
const point = (rawValue: unknown, field = 'team') => ({ rawValue, encoding: { kind: 'point', field } });

function pointer(el: Element, type: string, x: number) {
  fireEvent(el, new MouseEvent(type, { bubbles: true, clientX: x }));
}

it('routes a legend pointer or key once, with one focus target per drawn series', () => {
  const emit = vi.fn();
  const { container } = render(<VizLine data={points} encoding={encoding} selectSeries onEmit={emit} />);
  const legend = container.querySelector('.vzf-line-legend')!;
  const negative = within(container).getByRole('button', { name: 'Select series false' });
  expect(legend.contains(negative)).toBe(true);
  expect(within(container).getAllByRole('button', { name: 'Select series false' })).toHaveLength(1);
  const swatch = negative.querySelector('rect')!;
  pointer(swatch, 'pointerdown', 95);
  pointer(container.querySelector('svg')!, 'pointerup', 95);
  fireEvent.click(swatch);
  expect(emit.mock.calls).toEqual([[point(false)]]);
  fireEvent.keyDown(negative, { key: 'Enter' });
  fireEvent.keyDown(negative, { key: ' ' });
  expect(emit.mock.calls).toEqual([[point(false)], [point(false)], [point(false)]]);
  const mark = container.querySelector('.vzf-line-series[data-vzf-series="false"] circle')!;
  pointer(mark, 'pointerdown', 95);
  pointer(container.querySelector('svg')!, 'pointerup', 95);
  expect(emit.mock.calls.at(-1)).toEqual([point(false)]);
});

it('keeps an ambiguous legend entry inert and preserves the ordinary plot tap and brush', () => {
  const data = [...points,
    { category:'A', series:'7', seriesValue:7, value:12 },
    { category:'B', series:'7', seriesValue:'7', value:13 },
  ];
  const emit = vi.fn();
  const { container } = render(<VizLine data={data} encoding={encoding} selectSeries onEmit={emit} />);
  const legend = container.querySelector('.vzf-line-legend')!;
  const ambiguous = [...legend.querySelectorAll('text')].find(node => node.textContent === '7')!;
  expect(within(container).queryByRole('button', { name: 'Select series 7' })).toBeNull();
  const svg = container.querySelector('svg')!;
  pointer(ambiguous, 'pointerdown', 90);
  pointer(svg, 'pointerup', 90);
  fireEvent.click(ambiguous);
  expect(emit).not.toHaveBeenCalled();

  pointer(svg, 'pointerdown', 95);
  pointer(svg, 'pointerup', 95);
  expect(emit.mock.calls).toEqual([[point('A', 'slot')]]);
  pointer(svg, 'pointerdown', 53);
  pointer(svg, 'pointerup', 515);
  expect(emit.mock.calls).toEqual([
    [point('A', 'slot')],
    [{ rawValue: { values: ['A','B','C'] }, encoding: { kind: 'match', field: 'slot' } }],
  ]);
});

it('retains the default legend markup and the plotted focus target when its key is hidden', () => {
  const emit = vi.fn();
  const { container, rerender } = render(<VizLine data={points} encoding={encoding} onEmit={emit} />);
  const legacy = container.innerHTML;
  expect(container.querySelector('.vzf-line-legend')?.getAttribute('aria-hidden')).toBe('true');
  rerender(<VizLine data={points} encoding={encoding} selectSeries={false} onEmit={emit} />);
  expect(container.innerHTML).toBe(legacy);
  rerender(<VizLine data={points} encoding={encoding} selectSeries legend={false} onEmit={emit} />);
  expect(container.querySelector('.vzf-line-series[data-vzf-series="false"]')).toBe(within(container).getByRole('button',{name:'Select series false'}));
});

it('keeps the one focus stop on the listed frame key and the unlisted stop on its plot', () => {
  const emit = vi.fn();
  const controls = lineSeriesControls('team', points, undefined, emit);
  const { container } = render(<VizFrame layers={[{
    layerId: 'trend', kind: 'line', seriesKey: { names: ['false'], actions: controls.legendActions(['false']) },
    render: draw => <VizLine {...draw} data={points} encoding={encoding} selectSeries legend={false} onEmit={emit} />,
  }]}/>);
  const negative = within(container).getByRole('button',{name:'Select series false'});
  expect(container.querySelector('.vzf-frame-keys')?.contains(negative)).toBe(true);
  expect(container.querySelector('.vzf-line-series[data-vzf-series="true"]')).toBe(within(container).getByRole('button',{name:'Select series true'}));
  fireEvent.click(negative);
  expect(emit.mock.calls).toEqual([[point(false)]]);
});
