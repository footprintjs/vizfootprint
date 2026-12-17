// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { createPointIndex } from 'vizfootprint/interaction';
import { createDashboardContext, DashboardContextProvider } from '../../chartContext/index.js';
import { VizLine, type LinePoint } from '../VizLine.js';
import type { NearbyPickById } from '../nearby/index.js';

afterEach(cleanup);

const paths = (el: Element) => [...el.querySelectorAll('.vzf-line-path')]
  .map(p => p.getAttribute('d')!.match(/[ML]/g)!.join(''));
const dots = (el: Element) => [...el.querySelectorAll('.vzf-line-dot')];

for (const kind of ['numbers', 'dates', 'band']) {
  for (const missing of [NaN, 0, -3]) {
    it(`breaks the ${kind} path at ${missing} and binds only the four drawn endpoints`, () => {
      const data: LinePoint[] = [10, 20, missing, 30, 40].map((value, i) => ({
        ...(kind === 'numbers' ? { at: i } : kind === 'dates' ? { date: '2026-12-0' + (i + 1) } : { category: 'slot' + i }),
        value, rowIds: ['row' + i],
      }));
      const context = createDashboardContext();
      const onPick = vi.fn();
      let choose: NearbyPickById | null = null;
      const { container } = render(<DashboardContextProvider context={context}>
        <VizLine data={data} dots="ends" domain={Number.isNaN(missing) ? {} : { transform: { y: 'log' } }}
          nearby={{ createIndex: createPointIndex, onPick, k: 1, bind(fn) { choose = fn; } }} />
      </DashboardContextProvider>);
      expect(paths(container)).toEqual(['ML', 'ML']);
      expect(dots(container)).toHaveLength(4);
      expect(context.read().charts[0]).toMatchObject({ marks: 4, omitted: 1, details: { dots: 'ends' } });
      for (const dot of dots(container)) expect(choose!(dot.getAttribute('data-vzf-nearby')!)).toBe(true);
      expect(onPick.mock.calls.map(([pick]) => pick.rowIds)).toEqual([['row0'], ['row1'], ['row3'], ['row4']]);
      const words = container.querySelector('svg')!.getAttribute('aria-label');
      expect(words).toContain(Number.isNaN(missing) ? 'no value to draw' : 'logarithm');
    });
  }
}

it('preserves zero on linear axes and separates only the series with missing observations', () => {
  const data = [
    ...[10, 20, 0, 30, 40].map((value, at) => ({ at, value, series: 'level' })),
    ...[10, NaN, 12, 13, NaN].map((value, at) => ({ at, value, series: 'sparse' })),
  ];
  const { container, rerender } = render(<VizLine data={data} dots="ends" />);
  const groups = container.querySelectorAll('.vzf-line-series');
  expect(paths(groups[0]!)).toEqual(['MLLLL']);
  expect(dots(groups[0]!)).toHaveLength(2);
  expect(paths(groups[1]!)).toEqual(['ML']);
  expect(dots(groups[1]!)).toHaveLength(3);
  rerender(<VizLine data={data} dots="none" domain={{ transform: { y: 'log' } }} />);
  expect(dots(container)).toHaveLength(0);
  expect(paths(container)).toEqual(['ML', 'ML', 'ML']);
});

it('keeps real endpoints under clipping and never offers a clipped or missing mark', () => {
  let choose: NearbyPickById | null = null;
  const data = [1, 2, 0, 4, 5].map((value, at) => ({ at, value, rowIds: [String(at)] }));
  const { container } = render(<VizLine data={data} dots="ends" domain={{ transform: { y: 'log' } }} window={{ x: [1, 3] }}
    nearby={{ createIndex: createPointIndex, onPick: vi.fn(), bind(fn) { choose = fn; } }} />);
  expect(paths(container)).toEqual(['ML', 'ML']);
  expect(dots(container).map(dot => choose!(dot.getAttribute('data-vzf-nearby')!))).toEqual([false, true, true, false]);
  expect(choose!('[null,0,"2"]')).toBe(false);
});
