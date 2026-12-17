// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createPointIndex } from 'vizfootprint/interaction';
import { VizScatter } from '../charts/VizScatter.js';
import { polyfillPointerEvent } from '../contract/pointerEvent.coverage.helpers.js';
import { svgPoint } from './svgPoint.js';

polyfillPointerEvent();
afterEach(cleanup);
const props = {
  data: [{ id: 'a', x: 20, y: 25 }, { id: 'b', x: 80, y: 75 }],
  width: 400, height: 300, domain: { x: [0, 100], y: [0, 100] },
} as const;

const matrix = (a: number, b: number, c: number, d: number, e: number, f: number) =>
  () => ({ inverse: () => ({ a, b, c, d, e, f }) }) as DOMMatrix;
const turn = matrix(0, -1, 1, 0, 0, 300);
const start = { clientX: 150, clientY: 118 };
const finish = { clientX: 150, clientY: 316 };

it.each([true, false])('keeps the same interval through a rotation, reflow and side gutters (nearby %s)', enabled => {
  const onPick = vi.fn(), onEmit = vi.fn();
  const nearby = enabled ? { createIndex: createPointIndex, onPick } : undefined;
  const { container } = render(<VizScatter {...props} nearby={nearby} onEmit={onEmit} />);
  const svg = container.querySelector('svg')!;
  svg.getScreenCTM = turn;
  fireEvent.pointerDown(svg, start);
  fireEvent.pointerMove(svg, finish);
  fireEvent.pointerUp(svg, finish);
  expect(onEmit).toHaveBeenCalledExactlyOnceWith({ encoding: { kind: 'interval', field: 'x' }, rawValue: [20, 80] });
  onEmit.mockClear();
  fireEvent.pointerDown(svg, start);
  // Reflow while held. The chart now occupies a centred 400×300 inside a 600×300 box.
  svg.getScreenCTM = () => null;
  svg.getBoundingClientRect = () => ({ width: 600, height: 300, left: 50, top: 50 }) as DOMRect;
  fireEvent.pointerUp(svg, { clientX: 466, clientY: 200 });
  expect(onEmit).toHaveBeenCalledExactlyOnceWith({ encoding: { kind: 'interval', field: 'x' }, rawValue: [20, 80] });
  expect(onPick).not.toHaveBeenCalled();
});

it('keeps the exact inclusive endpoints of a translated 1.5× plot', () => {
  const onEmit = vi.fn();
  const { container } = render(<VizScatter {...props} onEmit={onEmit} />);
  const svg = container.querySelector('svg')!;
  svg.getScreenCTM = () => ({ a: 1.5, b: 0, c: 0, d: 1.5, e: 50, f: 50 }) as DOMMatrix;
  fireEvent.pointerDown(svg, { clientX: 227, clientY: 286 });
  fireEvent.pointerUp(svg, { clientX: 524, clientY: 286 });
  expect(onEmit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ rawValue: [20, 80] }));
});

it('reads the whole inverse once per box event, including a nested translation, rotation and scale', () => {
  const onEmit = vi.fn();
  const { container } = render(<VizScatter {...props} brushAxis="xy" onEmit={onEmit} />);
  const svg = container.querySelector('svg')!;
  const ctm = vi.fn(matrix(0, -0.5, 0.25, 0, -5, 300));
  svg.getScreenCTM = ctm;
  fireEvent.pointerDown(svg, { clientX: 207, clientY: 492 });
  fireEvent.pointerUp(svg, { clientX: 445, clientY: 1284 });
  expect(ctm).toHaveBeenCalledTimes(2);
  expect(onEmit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ rawValue: [[20, 80], [25, 75]] }));
});

it('undoes an offset viewBox with independent aspect scaling when the matrix is unavailable', () => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '50 -40 400 300');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.getBoundingClientRect = () => ({ width: 800, height: 300, left: 40, top: 50 }) as DOMRect;
  expect(svgPoint({ currentTarget: svg, clientX: 60, clientY: 90 })).toEqual({ x: 60, y: 0 });
});

it('a singular transform cannot start, commit, clear or pick, including mid-drag, zoom, pan and touch', () => {
  const onPick = vi.fn(), onEmit = vi.fn(), onWindow = vi.fn();
  const { container } = render(<VizScatter {...props} nearby={{ createIndex: createPointIndex, onPick }} onEmit={onEmit} onWindow={onWindow} />);
  const svg = container.querySelector('svg')!;
  const singular = () => { throw Error('not invertible'); };
  for (const [a, d] of [[0, 1], [1, 0]]) {
    svg.getScreenCTM = () => ({ a, b: 0, c: 0, d, e: 0, f: 0 }) as DOMMatrix;
    fireEvent.pointerDown(svg, start);
    fireEvent.pointerUp(svg, finish);
  }
  for (const modifiers of [{}, { shiftKey: true }, { pointerType: 'touch' }]) {
    const down = { ...start, ...modifiers };
    svg.getScreenCTM = singular;
    fireEvent.pointerDown(svg, down);
    svg.getScreenCTM = turn;
    fireEvent.pointerDown(svg, down);
    svg.getScreenCTM = matrix(NaN, NaN, NaN, NaN, NaN, NaN);
    fireEvent.pointerMove(svg, { ...finish, ...modifiers });
    fireEvent.pointerUp(svg, { ...finish, ...modifiers });
  }
  svg.getScreenCTM = turn;
  fireEvent.pointerDown(svg, start);
  svg.getScreenCTM = singular;
  fireEvent.pointerUp(svg, finish);
  fireEvent.wheel(svg, { ...finish, ctrlKey: true, deltaY: -200 });
  expect(container.querySelector('.vzf-window-clip')).toBeNull();
  expect(onEmit).not.toHaveBeenCalled();
  expect(onPick).not.toHaveBeenCalled();
  expect(onWindow).not.toHaveBeenCalled();
});
