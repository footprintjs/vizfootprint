// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createPointIndex } from 'vizfootprint/interaction';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { VizScatter } from '../VizScatter.js';
import { VizLine } from '../VizLine.js';

polyfillPointerEvent();
afterEach(cleanup);

const data = [{ id: 'dot', x: 50, y: 50, rowIds: ['row'] }];
const chart = { width: 500, height: 300, domain: { x: [0, 100], y: [0, 100] } as const, data };
const nearby = { createIndex: createPointIndex, field: 'id' };
const at = { pointerId: 1, clientX: 100, clientY: 100 };

it.each([
  ['x', 3, 40],
  ['y', 40, 3],
  ['xy', 40, 0],
  ['xy', 0, 40],
] as const)('keeps the %s brush clear after a %i × %i release, even with unbounded search', (brushAxis, x, y) => {
  const onPick = vi.fn(), onEmit = vi.fn();
  const { container } = render(<VizScatter {...chart} onEmit={onEmit} brushAxis={brushAxis}
    nearby={{ ...nearby, maxDistance: Infinity, onPick }} />);
  const svg = container.querySelector('svg')!;
  const release = { ...at, clientX: at.clientX + x, clientY: at.clientY + y };
  fireEvent.pointerDown(svg, at);
  fireEvent.pointerMove(svg, release);
  fireEvent.pointerUp(svg, release);
  expect(onPick).not.toHaveBeenCalled();
  const encoding = brushAxis === 'xy' ? { kind: 'cell', fields: ['x', 'y'] } : { kind: 'interval', field: brushAxis };
  expect(onEmit.mock.calls).toEqual([[{ rawValue: null, encoding }]]);
});

it('keeps the ordinary clear when the picture changed under a press or a background tap found no marks', () => {
  const onPick = vi.fn(), onEmit = vi.fn();
  const props = { ...chart, onEmit, nearby: { ...nearby, onPick } };
  const { container, rerender } = render(<VizScatter {...props} />);
  const dot = container.querySelector('.vzf-dot')!;
  const svg = dot.closest('svg')!;
  const center = { ...at, clientX: Number(dot.getAttribute('cx')), clientY: Number(dot.getAttribute('cy')) };
  fireEvent.pointerDown(dot, center);
  rerender(<VizScatter {...props} data={[{ ...data[0]!, id: 'replacement' }]} />);
  fireEvent.pointerUp(svg, center);
  fireEvent.pointerDown(svg, at);
  fireEvent.pointerUp(svg, at);
  expect(onPick).not.toHaveBeenCalled();
  const clear = { rawValue: null, encoding: { kind: 'interval', field: 'x' } };
  expect(onEmit.mock.calls).toEqual([[clear], [clear]]);
});

it('a malformed nearest result cannot clear or replace the current selection', () => {
  const onPick = vi.fn(), onEmit = vi.fn();
  const createIndex = () => ({ ...createPointIndex([]), nearest: () => [-1] });
  const { container } = render(<VizScatter {...chart} nearby={{ ...nearby, onPick, createIndex }} onEmit={onEmit} />);
  const svg = container.querySelector('svg')!;
  fireEvent.pointerDown(svg, at);
  fireEvent.pointerUp(svg, at);
  expect(onPick).not.toHaveBeenCalled();
  expect(onEmit).not.toHaveBeenCalled();
});

it('rejects invalid options before gestures on both charts, without constructing the index', () => {
  const createIndex = vi.fn(createPointIndex);
  for (const invalid of [
    { k: 0 }, { k: 257 }, { k: 1.5 },
    { maxDistance: -1 }, { maxDistance: NaN }, { maxDistance: '12' as never },
    { strategy: 'random' as never }, { mode: 'random' as never }, { createIndex: null as never },
  ]) {
    const options = { createIndex, ...invalid };
    expect(() => renderToStaticMarkup(<VizScatter {...chart} nearby={options} />)).toThrow(/Expected|Unknown/);
    expect(() => renderToStaticMarkup(<VizLine data={[{ at: 1, value: 2 }]} nearby={options} />)).toThrow(/Expected|Unknown/);
  }
  renderToStaticMarkup(<VizScatter {...chart} nearby={{ createIndex, k: 256, maxDistance: 0 }} />);
  expect(createIndex).not.toHaveBeenCalled();
});
