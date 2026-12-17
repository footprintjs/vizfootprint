// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { createPointIndex } from 'vizfootprint/interaction';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { createScheduler, manual } from '../../scheduler/index.js';
import { VizLine } from '../VizLine.js';
import { VizScatter } from '../VizScatter.js';
import { evenSlices } from '../markLayers/index.js';

polyfillPointerEvent();
afterEach(cleanup);

const data = [0, 50, 100].map(x => ({ x, y: x, at: x, value: x, id: String(x), rowIds: [String(x)] }));
const nearby = { createIndex: createPointIndex, field: 'id', mode: 'box' as const };

function plot(kind: 'line' | 'scatter', zoom = true) {
  const onEmit = vi.fn(), onWindow = vi.fn(), onPick = vi.fn();
  const props = { width: 500, height: 300, data, onEmit, nearby: { ...nearby, onPick },
    ...(zoom && { onWindow }) };
  const { container } = render(kind === 'line' ? <VizLine {...props}/> : <VizScatter {...props} domain={{ x: [0, 100] }}/>);
  const svg = container.querySelector('svg')!;
  const middle = svg.querySelectorAll('.vzf-dot,.vzf-line-dot')[1]!;
  const at = (dx: number, dy: number, pointerId = 1) => ({
    pointerType: 'touch', pointerId, button: 0,
    clientX: Number(middle.getAttribute('cx')) + dx, clientY: Number(middle.getAttribute('cy')) + dy,
  });
  return { svg, onEmit, onPick, onWindow, at };
}

it.each(['line', 'scatter'] as const)('a second finger turns the %s box into one pinch and the next drag selects normally', kind => {
  const { svg, onEmit, onPick, onWindow, at } = plot(kind);
  const captured = new Set<number>();
  Object.assign(svg, {
    setPointerCapture: (id: number) => captured.add(id),
    hasPointerCapture: (id: number) => captured.has(id),
  });
  expect(svg.getAttribute('data-vzf-drag')).toBe('xy');
  fireEvent.pointerDown(svg, at(-15, -15));
  fireEvent.pointerMove(svg, at(10, 10));
  expect(svg.querySelector('g[pointer-events="none"] rect')).not.toBeNull();
  fireEvent.pointerDown(svg, at(25, 10, 2));
  fireEvent.pointerMove(svg, at(70, 10, 2));
  fireEvent.pointerUp(svg, at(70, 10, 2));
  fireEvent.pointerUp(svg, at(10, 10));
  expect(onWindow).toHaveBeenCalledTimes(1);
  const [lo, hi] = onWindow.mock.calls[0]![0].x;
  expect(hi - lo).toBeCloseTo(25);
  expect(onEmit).not.toHaveBeenCalled();
  expect(onPick).not.toHaveBeenCalled();
  captured.clear();
  fireEvent.pointerDown(svg, at(-2, -40, 3));
  fireEvent.pointerMove(svg, at(-2, 25, 3));
  fireEvent.pointerUp(svg, at(2, 40, 3));
  expect(onEmit).toHaveBeenCalledTimes(1);
  expect(onEmit.mock.calls[0]![0]).toEqual({ encoding: { kind: 'match', field: 'id' }, rawValue: { values: ['50'] } });
  expect(onPick).toHaveBeenCalledTimes(1);
  expect(onWindow).toHaveBeenCalledTimes(1);
});

it.each([true, false])('a second touch then cancellation cannot commit either drag, zoom enabled %s', zoom => {
  const { svg, onEmit, onPick, onWindow, at } = plot('scatter', zoom);
  fireEvent.pointerDown(svg, at(-20, -20));
  fireEvent.pointerDown(svg, at(-15, -15, 2));
  fireEvent.pointerMove(svg, at(15, 15, 2));
  fireEvent.pointerCancel(svg, at(15, 15, 2));
  fireEvent.pointerUp(svg, at(20, 20));
  expect(onWindow).not.toHaveBeenCalled();
  expect(onEmit).not.toHaveBeenCalled();
  expect(onPick).not.toHaveBeenCalled();
});

it('retires a region when the transform disappears and releases the page selection lock', () => {
  const { svg, onEmit, onPick, at } = plot('scatter');
  fireEvent.pointerDown(svg, at(-8, -8));
  const drag = () => svg.dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));
  expect(drag()).toBe(false);
  Object.assign(svg, { getScreenCTM: () => ({ a: 0, b: 0, c: 0, d: 0 }) });
  fireEvent.pointerMove(svg, at(1, 1));
  fireEvent.pointerUp(svg, at(8, 8));
  fireEvent.pointerDown(svg, at(-8, -8));
  fireEvent.pointerUp(svg, at(8, 8));
  expect(drag()).toBe(true);
  expect(onEmit).not.toHaveBeenCalled();
  expect(onPick).not.toHaveBeenCalled();
});

it('cancels a region on lost chart capture, but a dot can hand implicit capture to the chart', () => {
  const { svg, onEmit, at } = plot('scatter', false);
  fireEvent.pointerDown(svg, at(-10, -10));
  fireEvent.lostPointerCapture(svg, at(-10, -10));
  fireEvent.pointerUp(svg, at(10, 10));
  expect(onEmit).not.toHaveBeenCalled();
  fireEvent.pointerDown(svg, at(-10, -10));
  fireEvent.lostPointerCapture(svg.querySelector('.vzf-dot')!, at(-10, -10));
  fireEvent.pointerUp(svg, at(10, 10));
  expect(onEmit).toHaveBeenCalledTimes(1);
});

it('a Ctrl context menu and a zero-length box land nothing', () => {
  const { svg, onEmit, onPick, at } = plot('line');
  const press = { ...at(0, 0), pointerType: 'mouse' };
  fireEvent.pointerDown(svg, { ...press, ctrlKey: true });
  fireEvent.contextMenu(svg, press);
  fireEvent.pointerUp(svg, press);
  fireEvent.pointerDown(svg, press);
  fireEvent.pointerUp(svg, press);
  expect(onEmit).not.toHaveBeenCalled();
  expect(onPick).not.toHaveBeenCalled();
});

it('a completed box cannot request a partial match during a sliced draw', () => {
  const onEmit = vi.fn(), onPick = vi.fn();
  const scheduler = createScheduler({ frames: manual() });
  const draw = { slices: evenSlices({ whole: 2, size: 1 }), scheduler: () => scheduler };
  const { container } = render(<VizScatter width={500} height={300} data={data}
    nearby={{ ...nearby, onPick }} onEmit={onEmit} draw={draw} />);
  const svg = container.querySelector('svg')!;
  expect(svg.querySelectorAll('.vzf-dot')).toHaveLength(1);
  const tap = { pointerType: 'touch', pointerId: 1, button: 0 };
  fireEvent.pointerDown(svg, { ...tap, clientX: 200, clientY: 140 });
  fireEvent.pointerUp(svg, { ...tap, clientX: 10, clientY: 290 });
  expect(onEmit).not.toHaveBeenCalled();
  expect(onPick).not.toHaveBeenCalled();
});
