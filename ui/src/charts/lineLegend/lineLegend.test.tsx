// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { VizLine, type VizLineProps } from '../VizLine.js';
import { VizFrame } from '../VizFrame.js';
import { framedLineKey } from './frameKey.js';

/**
 * Case                         | 4.3.0              | Explicit option
 * Standalone omitted           | all present names  | identical
 * False / [] / unknown names   | all present names  | no key
 * Subset with repeats          | all present names  | one entry per present name in series order
 * A single requested series    | two-name minimum   | one entry, including its original colour
 */
const data = ['West', 'East', 'North'].flatMap((series, n) =>
  [0, 1].map(at => ({ at, series, value: n * 10 + at })));
const cases: { option?: VizLineProps['legend']; names: string[] }[] = [
  { names: ['West','East','North'] },
  { option: false, names: [] }, { option: [], names: [] }, { option: ['absent'], names: [] },
  { option: ['North','West','North','absent'], names: ['West','North'] },
  { option: ['East'], names: ['East'] },
];

it.each(cases)('shows the requested legend $option while keeping every series', ({ option, names }) => {
  const { container } = render(<VizLine data={data} legend={option} colorOf={name => name === 'East' ? '#456' : '#123'} />);
  const legend = container.querySelector('.vzf-line-legend');
  expect(Array.from(legend?.querySelectorAll('text') ?? [], entry => entry.textContent)).toEqual(names);
  expect(Boolean(legend)).toBe(names.length > 0);
  expect(container.querySelector('svg')!.getAttribute('aria-description')).toBe(
    Array.isArray(option) && names.length ? `Series in legend: ${names.join(', ')}` : null);
  expect(container.querySelectorAll('.vzf-line-series')).toHaveLength(3);
  expect(container.querySelectorAll('.vzf-line-dot')).toHaveLength(6);
  if (names.length === 1) expect(legend!.querySelector('rect')!.getAttribute('fill')).toBe('#456');
});

it('uses only placeable run points for named frame keys and retains a genuine band label', () => {
  const points = [{at: NaN, value:1, series:'bad number'}, {date:'not a date', value:1, series:'bad date'},
    {category:'not a date', value:2, series:'band'}, {at:4, value:1, series:'run'}];
  expect(framedLineKey(points, ['run','bad number','bad date','band']).names).toEqual(['band','run']);
});

it('places a custom frame key outside the plot with the chart’s default ink', () => {
  const { container } = render(<VizFrame layers={[{
    layerId: 'trend', kind: 'line', seriesKey: { names: ['East'] },
    render: draw => <VizLine {...draw} data={data} legend={false} />,
  }]}/>);
  const list = container.querySelector('[aria-label="Series for trend"]')!;
  expect(list.textContent).toBe('East');
  expect(list.querySelector('span')!.style.backgroundColor).toBe('var(--vzf-brand)');
  expect(container.querySelector('.vzf-frame-plot')!.contains(list)).toBe(false);
  expect(container.querySelectorAll('.vzf-line-series')).toHaveLength(3);
});
