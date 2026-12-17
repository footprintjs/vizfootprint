// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createPointIndex } from 'vizfootprint/interaction';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { locatePort } from '../../contract/locate.js';
import { hoverPort } from '../hover/index.js';
import { createScheduler, manual } from '../../scheduler/index.js';
import { evenSlices } from '../markLayers/index.js';
import { VizScatter, type VizScatterProps } from '../VizScatter.js';

polyfillPointerEvent();
afterEach(cleanup);

const data = [
  { id: 'A', x: 20, y: 20, rowIds: ['01'] },
  { id: 'B', x: 20, y: 20, rowIds: ['1', '01'] },
  { id: 'C', x: 80, y: 80, rowIds: ['3'] },
  { id: 'off', x: 120, y: 80, rowIds: ['4'] },
];
const chart: VizScatterProps = { width: 400, height: 300, domain: { x: [0, 100], y: [0, 100] }, data };
const here = (dot: Element, dx = 0) => ({
  pointerId: 1, clientX: Number(dot.getAttribute('cx')) + dx, clientY: Number(dot.getAttribute('cy')),
});
function tap(at: Element, target: Element, dx = 0) {
  fireEvent.pointerDown(target, here(at, dx));
  fireEvent.pointerUp(target, here(at, dx));
}
const both = { markIds: ['A', 'B'], rowIds: ['01', '1'] };

it('indexes only on demand, in drawing units, preserving exact identities and all nearest ties', () => {
  const onPick = vi.fn();
  const createIndex = vi.fn(createPointIndex);
  const onEmit = vi.fn();
  const { container } = render(<VizScatter {...chart} onEmit={onEmit} nearby={{ createIndex, onPick }} />);
  const dot = container.querySelector('.vzf-dot')!;
  const svg = dot.closest('svg')!;
  fireEvent.pointerMove(dot, here(dot));
  expect(createIndex).not.toHaveBeenCalled();
  tap(dot, svg, 6);
  expect(onPick).toHaveBeenCalledWith(both);
  tap(dot, dot, 2);
  expect(onPick).toHaveBeenCalledTimes(2);
  expect(createIndex).toHaveBeenCalledTimes(1);
  expect(createIndex.mock.calls[0]![0]).toHaveLength(3);
  expect(onEmit).not.toHaveBeenCalled();
  tap(dot, svg, 19);
  expect(onPick).toHaveBeenCalledTimes(2);
  expect(onEmit).toHaveBeenCalledWith(expect.objectContaining({ rawValue: null }));
});

it.each(['x', 'y', 'xy'] as const)('preserves %s dragging from a dot, including cancellation', (brushAxis) => {
  const onEmit = vi.fn();
  const onPick = vi.fn();
  const { container } = render(<VizScatter {...chart} brushAxis={brushAxis} onEmit={onEmit} nearby={{ createIndex: createPointIndex, onPick }} />);
  const dot = container.querySelector('.vzf-dot')!;
  const svg = dot.closest('svg')!;
  const to = { ...here(dot, 40), clientY: here(dot).clientY - 40 };
  fireEvent.pointerDown(dot, here(dot));
  fireEvent.pointerCancel(svg, here(dot));
  fireEvent.pointerUp(svg, here(dot));
  expect(onEmit).not.toHaveBeenCalled();
  fireEvent.pointerDown(dot, here(dot));
  fireEvent.pointerMove(svg, to);
  fireEvent.pointerUp(svg, to);
  expect(onEmit).toHaveBeenCalledTimes(1);
  expect(onEmit.mock.calls[0]![0].rawValue).not.toBeNull();
  expect(onPick).not.toHaveBeenCalled();
});

it('retires a press and keyboard commands across filters, projection changes and unmount', () => {
  const bind = vi.fn();
  const onPick = vi.fn();
  const nearby = { createIndex: createPointIndex, bind, onPick, strategy: 'grid' as const, maxDistance: 0 };
  const { container, rerender, unmount } = render(<VizScatter {...chart} nearby={nearby} />);
  const dot = container.querySelector('.vzf-dot')!;
  const svg = dot.closest('svg')!;
  const original = bind.mock.calls[0]![0];
  expect(original('off')).toBe(false);
  expect(original('A')).toBe(true);
  expect(onPick).toHaveBeenCalledWith(both);
  fireEvent.pointerDown(dot, here(dot));
  rerender(<VizScatter {...chart} nearby={nearby} data={data.slice(1)} />);
  fireEvent.pointerUp(svg, here(dot));
  expect(original('B')).toBe(false);
  const filtered = bind.mock.calls.at(-1)![0];
  expect(filtered('A')).toBe(false);
  expect(onPick).toHaveBeenCalledTimes(1);
  expect(filtered('B')).toBe(true);
  expect(onPick).toHaveBeenLastCalledWith({ markIds: ['B'], rowIds: ['1', '01'] });
  rerender(<VizScatter {...chart} window={{ x: [50, 100] }} nearby={nearby} />);
  expect(filtered('B')).toBe(false);
  const zoomed = bind.mock.calls.at(-1)![0];
  expect(zoomed('B')).toBe(false);
  unmount();
  expect(zoomed('C')).toBe(false);
  expect(bind).toHaveBeenLastCalledWith(null);
});

it('limits queries to committed slices and never infers a row ID from a mark name', async () => {
  const frames = manual();
  const scheduler = createScheduler({ frames });
  const draw = { slices: evenSlices({ whole: 2, size: 1 }), scheduler: () => scheduler };
  const onPick = vi.fn();
  const bind = vi.fn();
  const nearby = { createIndex: createPointIndex, onPick, bind, k: 3, maxDistance: Infinity };
  const rows = [data[0]!, data[1]!, { id: 'C', x: 80, y: 80 }];
  render(<VizScatter {...chart} data={rows} draw={draw} nearby={nearby} />);
  const first = bind.mock.calls[0]![0];
  expect(first('B')).toBe(false);
  expect(first('A')).toBe(true);
  expect(onPick).toHaveBeenCalledWith({ markIds: ['A'], rowIds: ['01'] });
  await act(async () => { await Promise.resolve(); });
  for (let i = 0; i < 2; i++) await act(async () => { frames.runSlice(); });
  expect(first('A')).toBe(false);
  expect(bind.mock.calls.at(-1)![0]('A')).toBe(true);
  expect(onPick).toHaveBeenLastCalledWith({ markIds: ['A', 'B', 'C'], rowIds: undefined });
});

it('inverts the full screen transform and refuses taps outside the plot even with unlimited reach', () => {
  const onPick = vi.fn();
  const createIndex = vi.fn(createPointIndex);
  const nearby = { createIndex, onPick, maxDistance: Infinity };
  const { container } = render(<VizScatter {...chart} nearby={nearby} />);
  const dot = container.querySelector('.vzf-dot')!;
  const svg = dot.closest('svg')!;
  const { clientX, clientY } = here(dot);
  Object.defineProperty(svg, 'getScreenCTM', { value: () => ({ inverse: () => ({ a: 0, b: 1, c: -1, d: 0, e: 500, f: -50 }) }) });
  const point = { pointerId: 1, clientX: clientY + 50, clientY: 500 - clientX };
  fireEvent.pointerDown(svg, point);
  fireEvent.pointerUp(svg, point);
  expect(onPick).toHaveBeenCalledWith(both);
  const outside = { ...point, clientY: 500 };
  fireEvent.pointerDown(svg, outside);
  fireEvent.pointerUp(svg, outside);
  expect(onPick).toHaveBeenCalledTimes(1);
  expect(Object.keys(createIndex.mock.calls[0]![0][0]!)).toEqual(['x', 'y']);
});

it('never substitutes neighbors when an agent targets a hidden, excluded or missing exact row', () => {
  const onPick = vi.fn();
  const createIndex = vi.fn(createPointIndex);
  const bind = vi.fn();
  const nearby = { createIndex, onPick, bind, maxDistance: Infinity };
  const locate = locatePort();
  const rows = [{ ...data[0]!, rowIds: ['occluded'] }, ...data.slice(1), { id: 'broken', x: Number.NaN, y: 12, rowIds: ['broken'] }];
  const { container, rerender } = render(<VizScatter {...chart} data={rows} nearby={nearby} locate={locate} />);
  const svg = container.querySelector('svg')!;
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 300 }) as DOMRect;
  const row = (id: string) => locate.locate({ kind: 'mark', mark: { by: 'row', id } });
  expect(row('01')).toMatchObject({ found: true });
  expect(row('occluded')).toMatchObject({ found: false, reason: 'not-answered' });
  expect(row('4')).toMatchObject({ found: false, reason: 'outside-domain' });
  expect(row('missing')).toMatchObject({ found: false, reason: 'no-mark' });
  expect(createIndex).not.toHaveBeenCalled();
  const pick = bind.mock.calls[0]![0];
  expect(pick('broken')).toBe(false);
  expect(onPick).not.toHaveBeenCalled();
  rerender(<VizScatter {...chart} data={rows} nearby={nearby} locate={locate} hover={hoverPort(['01'])} />);
  expect(pick('A')).toBe(true);
  expect(createIndex).toHaveBeenCalledOnce();
  rerender(<VizScatter {...chart} data={rows} nearby={nearby} width={44} height={32} />);
  expect(pick('A')).toBe(false);
  expect(bind.mock.calls.at(-1)![0]('A')).toBe(false);
});

it('stops reading pointer geometry after a completed drag', () => {
  const onPick = vi.fn();
  const onEmit = vi.fn();
  const { container } = render(<VizScatter {...chart} nearby={{ createIndex: createPointIndex, onPick }} onEmit={onEmit} />);
  const dot = container.querySelector('.vzf-dot')!;
  const svg = dot.closest('svg')!;
  const measure = vi.fn(() => null);
  Object.defineProperty(svg, 'getScreenCTM', { value: measure });
  fireEvent.pointerDown(dot, here(dot));
  fireEvent.pointerUp(svg, here(dot, 40));
  expect(onEmit).toHaveBeenCalledOnce();
  measure.mockClear();
  fireEvent.pointerMove(svg, here(dot));
  expect(measure).not.toHaveBeenCalled();
  expect(onPick).not.toHaveBeenCalled();
});

it('cancels a held pick when nearby mode ends, then accepts a fresh tap', () => {
  const onPick = vi.fn(), onEmit = vi.fn();
  const { container, rerender } = render(<VizScatter {...chart} onEmit={onEmit}
    nearby={{ createIndex: createPointIndex, onPick }} />);
  const dot = container.querySelector('.vzf-dot')!;
  const svg = dot.closest('svg')!;
  fireEvent.pointerDown(dot, here(dot));
  rerender(<VizScatter {...chart} onEmit={onEmit} />);
  fireEvent.pointerUp(svg, here(dot));
  expect(onPick).not.toHaveBeenCalled();
  expect(onEmit).not.toHaveBeenCalled();
  tap(dot, svg);
  expect(onEmit).toHaveBeenCalledOnce();
});
