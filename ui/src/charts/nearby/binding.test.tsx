// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { createPointIndex } from 'vizfootprint/interaction';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { useNearbyMarks, type NearbyOptions } from './index.js';

polyfillPointerEvent();
afterEach(cleanup);

const marks = () => [
  { id: 'first', x: 5, y: 5, rowIds: ['r'] },
  { id: 'second', x: 10, y: 10, rowIds: ['q', undefined] },
  { id: 'duplicate', x: 200, y: 200 },
  { id: 'duplicate', x: 201, y: 201 },
  { id: 'hidden', x: NaN, y: 5 },
];

function Dots({ options, fallthrough }: { options?: NearbyOptions; fallthrough: () => void }) {
  const nearby = useNearbyMarks(options, marks);
  return (
    <svg {...nearby.capture} onPointerUp={ev => { if (!nearby.onDotTap(ev.target)) fallthrough(); }}>
      <circle data-vzf-nearby="first"><title>first</title></circle>
      <circle data-vzf-nearby="hidden" />
    </svg>
  );
}

const down = { pointerId: 1, clientX: 5, clientY: 5 };

it('allows a renderer to keep its own blank tap and to disable the binding', () => {
  const onPick = vi.fn();
  const options = { createIndex: createPointIndex, onPick };
  const fallthrough = vi.fn();
  const { container, rerender } = render(<Dots options={options} fallthrough={fallthrough} />);
  const svg = container.querySelector('svg')!;
  const title = container.querySelector('title')!;
  fireEvent.pointerDown(svg, down);
  fireEvent.pointerUp(svg, down);
  expect(fallthrough).toHaveBeenCalledTimes(1);
  expect(onPick).not.toHaveBeenCalled();
  fireEvent.pointerDown(title, down);
  fireEvent.pointerMove(title, { ...down, clientX: 6 });
  fireEvent.pointerUp(title, down);
  expect(onPick).toHaveBeenCalledWith({ markIds: ['first'], rowIds: ['r'] });
  const hidden = container.querySelector('[data-vzf-nearby="hidden"]')!;
  fireEvent.pointerDown(hidden, down);
  fireEvent.pointerUp(hidden, down);
  // A stale or unprojectable ID takes the same path as a blank tap.
  expect(fallthrough).toHaveBeenCalledTimes(2);
  expect(onPick).toHaveBeenCalledTimes(1);
  rerender(<Dots fallthrough={fallthrough} />);
  fireEvent.pointerDown(title, down);
  fireEvent.pointerUp(title, down);
  expect(fallthrough).toHaveBeenCalledTimes(3);
  expect(onPick).toHaveBeenCalledTimes(1);
});

it('rejects ambiguous or unprojectable IDs and reports partial source identity as unknown', () => {
  const bind = vi.fn();
  const onPick = vi.fn();
  const options = { createIndex: createPointIndex, onPick, bind, k: 2 };
  render(<Dots options={options} fallthrough={vi.fn()} />);
  const byId = bind.mock.calls[0]![0];
  expect(byId('hidden')).toBe(false);
  expect(byId('duplicate')).toBe(false);
  expect(onPick).not.toHaveBeenCalled();
  expect(byId('first')).toBe(true);
  expect(onPick).toHaveBeenCalledWith({ markIds: ['first', 'second'], rowIds: undefined });
});

it('respects primary ownership and suppresses a moved or cancelled press', () => {
  const onPick = vi.fn();
  const options = { createIndex: createPointIndex, onPick };
  const { container } = render(<Dots options={options} fallthrough={vi.fn()} />);
  const dot = container.querySelector('circle')!;
  fireEvent.pointerDown(dot, { ...down, button: 2 });
  fireEvent.pointerUp(dot, down);
  fireEvent.pointerDown(dot, down);
  fireEvent.pointerMove(dot, { ...down, clientY: 9 });
  fireEvent.pointerUp(dot, down);
  fireEvent.pointerDown(dot, down);
  fireEvent.pointerCancel(dot, down);
  fireEvent.pointerUp(dot, down);
  expect(onPick).not.toHaveBeenCalled();
  fireEvent.pointerDown(dot, down);
  fireEvent.pointerCancel(dot, { ...down, pointerId: 2 });
  fireEvent.pointerUp(dot, down);
  expect(onPick).toHaveBeenCalledOnce();
});
