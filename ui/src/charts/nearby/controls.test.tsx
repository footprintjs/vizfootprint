// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createPointIndex, type PointIndexFactory } from 'vizfootprint/interaction';
import { createDashboardContext, DashboardContextProvider } from '../../chartContext/index.js';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { VizScatter } from '../VizScatter.js';
import { picker, emitPick, pickOrigin, selectedKeys } from './selection.js';
import { pickRegion as region, tracePick as trace } from 'vizfootprint/selection';

polyfillPointerEvent();
afterEach(cleanup);
const data = [
  [10, 10],
  [70, 10],
  [10, 70],
  [20, 20],
].map(([x, y], i) => ({ id: 'mark-' + i, rowIds: ['key-' + i], x: x!, y: y! }));
const chart = { width: 500, height: 300, viewId: 'dots', data, domain: { x: [0, 100], y: [0, 100] } as const };
const config = { createIndex: createPointIndex, field: 'id' };
const control = { name: /Select by|Inspect by/ };

it('guards against incomplete identities on a background press, including when no selection can be emitted', () => {
  const onEmit = vi.fn();
  const r = render(
    <VizScatter {...chart} data={[{ id: 'bare', x: 50, y: 50 }]} nearby={config} onEmit={onEmit} />,
  );
  const dot = r.container.querySelector('.vzf-dot')!;
  const at = { clientX: +dot.getAttribute('cx')! + 4, clientY: +dot.getAttribute('cy')!, pointerId: 1 };
  const svg = dot.closest('svg')!;
  fireEvent.pointerDown(svg, at);
  fireEvent.pointerUp(svg, at);
  expect(r.getByRole('status').textContent).toContain('unavailable');
  expect(onEmit).not.toHaveBeenCalled();
  const slider = r.getByRole('slider', control);
  fireEvent.focus(slider);
  expect(slider.getAttribute('aria-valuetext')).toContain('bare');
  fireEvent.blur(slider);
  const result = { markIds: ['a'], rowIds: ['1'] };
  for (const cells of [() => [], () => ['wrong'], () => undefined, () => [NaN]]) {
    expect(emitPick({ ...config, cells }, 'nearest', result, { onEmit })).toBe('Unavailable');
  }
  expect(emitPick(config, 'nearest', result, {})).toBe('Unavailable');
  expect(emitPick(config, 'nearest', result, { onEmit, ready: false })).toBe('Unavailable');
  expect(onEmit).not.toHaveBeenCalled();
  expect(
    selectedKeys('id', {
      selfClauseId: 'v',
      resolve: 'intersect',
      clauses: new Map([
        ['v', { field: 'id', kind: 'match', predicate: () => false, value: { values: ['1'], exclude: true } }],
      ]),
    }),
  ).toBeUndefined();
  expect(pickOrigin(undefined, 1)).toBeUndefined();
  expect(pickOrigin('Select by box · 1 marks · 2 rows', 1)).toBeUndefined();
});

it.each(['radius', 'box', 'lasso'] as const)(
  'supports keyboard %s with anchors, cancellation and a visible focus after resize',
  (mode) => {
    const onEmit = vi.fn();
    // The keyboard cursor holds row identities. Its search adapter gets geometry alone.
    const queries: string[][] = [];
    const createIndex: PointIndexFactory = (points, options) => {
      const index = createPointIndex(points, options);
      return {
        ...index,
        radius(center, distance) {
          queries.push(Object.keys(center));
          return index.radius(center, distance);
        },
        lasso(vertices) {
          queries.push(...vertices.map(vertex => Object.keys(vertex)));
          return index.lasso(vertices);
        },
        box(bounds) {
          queries.push(Object.keys(bounds));
          return index.box(bounds);
        },
      };
    };
    const draw = (width: number) => (
      <VizScatter {...chart} width={width} nearby={{ ...config, mode, createIndex }} onEmit={onEmit} />
    );
    const r = render(draw(500));
    const slider = r.getByRole('slider', control);
    const press = (key: string) => fireEvent.keyDown(slider, { key });
    fireEvent.focus(slider);
    press('End');
    expect(slider.getAttribute('aria-valuetext')).toContain('key-3');
    r.rerender(draw(520));
    expect(slider.getAttribute('aria-valuetext')).toContain('key-0');
    fireEvent.keyDown(slider, { key: 'Enter', altKey: true });
    fireEvent.keyDown(slider, { key: 'Enter', repeat: true });
    press('q');
    slider.setAttribute('aria-disabled', 'true');
    press('Enter');
    slider.removeAttribute('aria-disabled');
    if (mode !== 'radius') {
      press('Enter');
      expect(r.getByRole('status').textContent).toContain('another vertex');
      press('Escape');
      press(' ');
      press('ArrowRight');
      if (mode === 'lasso') {
        press(' ');
        press('ArrowRight');
        expect(r.container.querySelector('polygon[fill-rule="evenodd"]')).toBeTruthy();
      } else press('End');
    }
    expect(onEmit).not.toHaveBeenCalled();
    press('Enter');
    expect(onEmit).toHaveBeenCalledTimes(1);
    expect(queries).toEqual(mode === 'box' ? [['left', 'top', 'right', 'bottom']]
      : mode === 'lasso' ? [['x', 'y'], ['x', 'y'], ['x', 'y']] : [['x', 'y']]);
    expect(onEmit.mock.calls[0]![0].rawValue.values).toEqual(
      mode === 'lasso' ? data.map((d) => d.rowIds[0]) : mode === 'box' ? ['key-0', 'key-3'] : ['key-0'],
    );
    fireEvent.blur(slider);
  },
);

it.each([true, false])(
  'describes inspection without session writes or row data when includeHover is %s',
  (includeHover) => {
    const context = createDashboardContext({ includeHover, includeValues: false });
    const bind = vi.fn();
    const onPick = vi.fn();
    const r = render(
      <DashboardContextProvider context={context}>
        <VizScatter {...chart} nearby={{ createIndex: createPointIndex, bind, onPick }} />
      </DashboardContextProvider>,
    );
    const snapshot = () => context.read().charts[0]!;
    const send = (id: string) =>
      act(() => {
        bind.mock.calls.at(-1)![0](id);
      });
    const start = context.read();
    send('mark-0');
    expect(snapshot().details?.inspectedMarks).toBe(includeHover ? 1 : undefined);
    const first = context.read();
    send('mark-0');
    expect(context.read()).toBe(first);
    send('mark-1');
    expect(snapshot().details?.inspectionRevision).toBe(includeHover ? 2 : undefined);
    expect(snapshot().selections).toEqual([]);
    expect(JSON.stringify(snapshot())).not.toContain('key-');
    expect(onPick).toHaveBeenCalledTimes(3);
    send('gone');
    expect(snapshot().details?.inspectedBy).toBeUndefined();
    expect(context.read().charts).toEqual(start.charts);
    if (includeHover) expect(context.read().revision).toBeGreaterThan(first.revision);
    else expect(context.read()).toBe(start);
    r.unmount();
  },
);

it('allows a geometry-only adapter and rejects malformed groups as a whole', () => {
  const onPick = vi.fn();
  for (const hits of [[NaN], [1.5], [-1], [1, 4], [2, 2], [0, 1, 2, 3, 4], [2, 3]]) {
    const createIndex: PointIndexFactory = (points, opts) => {
      expect(Object.keys(points[0]!)).toEqual(['x', 'y']);
      expect(opts.strategy).toBe('grid');
      const { box, radius, lasso } = createPointIndex(points, opts);
      return { nearest: () => hits, box, radius, lasso };
    };
    const options = { createIndex, strategy: 'grid' as const, onPick };
    picker(() => data, undefined, options)('mark-1', options);
  }
  expect(onPick).toHaveBeenCalledTimes(1);
  expect(onPick.mock.calls[0]![0].rowIds).toEqual(['key-2', 'key-3']);
});

it('bounds the preview and the query to the same 512 vertices', () => {
  const start = Array.from({ length: 512 }, (_, x) => ({ x, y: x }));
  const end = { x: 900, y: 800 };
  const path = trace('lasso', start, end);
  expect(path).toHaveLength(512);
  expect(path.at(-1)).toEqual(end);
  expect(region('lasso', path)).toEqual({ mode: 'lasso', vertices: path });
  expect(region('nearest', path)).toBeUndefined();
});
