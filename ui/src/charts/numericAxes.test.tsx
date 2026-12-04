// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VizBar, VizBoxPlot, VizFrame, VizHeatmap, VizHistogram, VizLine, VizScatter } from './index.js';
import { tickWords } from '../primitives/numberFormat.js';
afterEach(cleanup);
const ps = (n: number) => n + ' ps';
const volts = (n: number) => n + ' V';
const format = { x: ps, y: volts };
const numeric = [1, 10, 100].map((at, i) => ({ at, value: 10 ** i }));
const bins = [
  { x0: 0, x1: 2, count: 10, y: 'first' },
  { x0: 2, x1: 4, count: 3, y: 'second' },
];
const box = {
  category: 'first',
  q1: 1,
  q3: 3,
  median: 2,
  whiskerLo: 0,
  whiskerHi: 4,
  count: 5,
  outliers: [8],
};
const log = { x: [1, 100] as const, y: [1, 100] as const, transform: { x: 'log', y: 'log' } as const };
const layers = [{ layerId: 'a', kind: 'point' as const, render: () => <g /> }];
const labels = (el: Element, selector: string) =>
  [...el.querySelectorAll(selector)].map((t) => t.textContent);

it.each(['linear', 'log'] as const)(
  'formats live tick values on %s scatter, line and shared frame axes',
  (transform) => {
    const domain = { ...log, transform: { x: transform, y: transform } };
    const charts = [
      <VizScatter
        data={numeric.map((p) => ({ id: String(p.at), x: p.at, y: p.value }))}
        domain={domain}
        tickFormat={format}
      />,
      <VizLine data={numeric} domain={domain} tickFormat={format} />,
      <VizFrame
        layers={layers}
        guide="merged"
        x={{ scale: 'quantitative' }}
        y={{ scale: 'quantitative' }}
        domain={domain}
        tickFormat={format}
      />,
    ];
    for (const chart of charts) {
      const { container } = render(chart);
      for (const [orientation, unit] of [
        ['bottom', ' ps'],
        ['left', ' V'],
      ]) {
        const ticks = labels(container, '[data-axis-orient="' + orientation + '"] .vzf-tick');
        expect(ticks.length).toBeGreaterThan(1);
        expect(ticks.every((t) => t!.endsWith(unit!))).toBe(true);
      }
      expect(container.querySelector('svg[aria-label]')!.getAttribute('aria-label')).toContain('ps');
    }
  },
);

it.each([VizHeatmap, VizHistogram])(
  'formats numeric bucket edges, including the bin’s accessible interval',
  (Chart) => {
    const { container, rerender } = render(<Chart data={bins} tickFormat={format} />);
    expect(labels(container, '.vzf-tick').some((t) => t === '4 ps')).toBe(true);
    expect(container.querySelector('[role="button"]')!.getAttribute('aria-label')).toContain('0 ps–2 ps');
    const fail = vi.fn(() => {
      throw new Error('date tick passed to numeric formatter');
    });
    const dated = [{ x0: '2026-01-01', x1: '2026-01-02', count: 2, y: 'first' }];
    rerender(<Chart data={dated} tickFormat={{ x: fail }} />);
    expect(fail).not.toHaveBeenCalled();
  },
);

it('formats count and box value axes while keeping category names', () => {
  const bar = render(<VizBar data={[{ category: '4', count: 5 }]} axes="y" tickFormat={format} />);
  expect(labels(bar.container, '[data-axis-orient="left"] text')).toContain('0 V');
  expect(bar.container.querySelector('[role="button"]')!.getAttribute('aria-label')).toContain('4');
  const b = render(<VizBoxPlot data={[box]} tickFormat={format} />);
  expect(labels(b.container, '[data-axis-orient="left"] text').every((t) => t!.endsWith(' V'))).toBe(true);
  expect(b.container.querySelector('[role="button"]')!.getAttribute('aria-label')).toContain('median 2 V');
  expect(b.container.querySelector('circle title')!.textContent).toContain('8 V');
});

it('reserves numeric formatters for numeric axes and preserves single tick wording', () => {
  const unused = vi.fn(ps);
  render(
    <VizLine
      data={[
        { date: '2026-01-01', value: 1 },
        { date: '2026-01-02', value: 2 },
      ]}
      tickFormat={{ x: unused }}
    />,
  );
  render(
    <VizLine
      data={[
        { category: '12', value: 1 },
        { category: '20', value: 2 },
      ]}
      tickFormat={{ x: unused }}
    />,
  );
  render(
    <VizFrame
      layers={layers}
      guide="merged"
      x={{ scale: 'temporal' }}
      y={{ scale: 'categorical' }}
      domain={{ x: [0, 86400000], categories: ['123'] }}
      tickFormat={{ x: unused, y: unused }}
    />,
  );
  expect(unused).not.toHaveBeenCalled();
  expect(tickWords('y', volts, [{ label: '5 V' }])).toBe(' — y axis ticks: 5 V');
});

it('drops a middle tick only when the formatted labels need its room', () => {
  const points = [1, 2, 3].map(at => ({ at, value: at }));
  const { container, rerender } = render(<VizLine data={points} width={460} />);
  const ticks = () => labels(container, '[data-axis-orient="bottom"] .vzf-tick');
  expect(ticks()).toEqual(['1', '2', '3']);
  const long = (value: number) => value + ' picoseconds after the starting marker';
  rerender(<VizLine data={points} width={460} tickFormat={{ x: long }} />);
  expect(ticks()).toEqual([long(1), long(3)]);
  expect(container.querySelectorAll('.vzf-line-dot')).toHaveLength(3);
});
