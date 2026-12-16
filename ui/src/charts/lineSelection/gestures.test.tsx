// @vitest-environment jsdom
import { fireEvent, render, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { VizLine } from '../VizLine.js';
import { selectionForView } from '../../contract/selection.js';
import { useSeriesControls } from './controls.js';

const points = [7, '7', false].flatMap((value, i) => ['A', 'B'].map((category, j) =>
  ({ series: String(value), seriesValue: value, value: i * 2 + j, category })));
const encoding = { color: 'team', x: 'slot' };
const pointer = (el: Element, kind: string, clientX: number, ctrlKey = false) => fireEvent(el, new MouseEvent(kind, { bubbles: true, clientX, ctrlKey }));

it('keeps ambiguous marks and their x tap, with a single named control for the other series', () => {
  const emit = vi.fn();
  const { container, getByRole, queryByRole } = render(<VizLine selectSeries encoding={encoding} data={points} onEmit={emit} />);
  const svg = container.querySelector('svg')!;
  expect(queryByRole('button', { name: 'Select series 7' })).toBeNull();
  const group = container.querySelector('.vzf-line-series')!;
  expect(group.querySelectorAll('circle')).toHaveLength(2);
  pointer(group.querySelector('circle')!, 'pointerdown', 85); pointer(svg, 'pointerup', 86);
  expect(emit.mock.lastCall?.[0].encoding).toEqual({ kind: 'point', field: 'slot' });
  fireEvent.keyDown(getByRole('button', { name: 'Select series false' }), { key: 'Enter' });
  expect(emit.mock.lastCall).toEqual([{ rawValue: false, encoding: { kind: 'point', field: 'team' } }]);
});

it('a click on a series is the same click with Ctrl, unless it opened the menu', () => {
  const emit = vi.fn();
  const { container } = render(<VizLine selectSeries encoding={encoding} data={points} onEmit={emit} />);
  const svg = container.querySelector('svg')!;
  const dot = container.querySelector('.vzf-line-series[data-vzf-series="false"] circle')!;
  pointer(dot, 'pointerdown', 150, true); fireEvent.contextMenu(dot); pointer(svg, 'pointerup', 150, true);
  expect(emit).not.toHaveBeenCalled();
  pointer(dot, 'pointerdown', 150, true); pointer(svg, 'pointerup', 151, true);
  expect(emit.mock.calls).toEqual([[{ rawValue: false, encoding: { kind: 'point', field: 'team' } }]]);
});

it('a canceled press never selects a series and a later release cannot complete it', () => {
  const emit = vi.fn();
  const { container } = render(<VizLine selectSeries encoding={encoding} data={points} onEmit={emit} />);
  const svg = container.querySelector('svg')!;
  const dot = container.querySelector('.vzf-line-series[data-vzf-series="false"] circle')!;
  pointer(dot, 'pointerdown', 150); pointer(svg, 'pointercancel', 150); pointer(svg, 'pointerup', 150);
  expect(emit).not.toHaveBeenCalled();
  pointer(dot, 'pointerdown', 85); pointer(svg, 'pointerup', 550);
  expect(emit).toHaveBeenCalledTimes(1);
  expect(emit.mock.lastCall?.[0].encoding).toEqual({ kind: 'match', field: 'slot' });
});

it('draws a controlled exclusion in a read-only component and offers only visible identities', () => {
  const selection = selectionForView([{ viewId: 'v', kind: 'match', field: 'team', value: { values: [false], exclude: true } }], 'v');
  const { container, rerender } = render(<VizLine selectSeries encoding={encoding} data={points} selection={selection} />);
  expect(container.querySelector('.vzf-line-series.vzf-series-excluded')).not.toBeNull();
  expect(container.querySelector('.vzf-line-series[role=button]')).toBeNull();
  const singleton = [{ series: 'only', category: 'A', value: 1 }];
  rerender(<VizLine selectSeries encoding={encoding} data={singleton} dots="none" onEmit={vi.fn()} />);
  expect(container.querySelector('.vzf-line-series[role=button]')).toBeNull();
  rerender(<VizLine selectSeries encoding={encoding} data={singleton} dots="ends" onEmit={vi.fn()} />);
  expect(container.querySelector('.vzf-line-series[aria-label="Select series only"]')).not.toBeNull();
});

it('a completed tap on background or a non-element has no series identity', () => {
  const { result } = renderHook(() => useSeriesControls('team', points, undefined, vi.fn()));
  expect(result.current.tap(new EventTarget())).toBe(false);
  expect(result.current.tap(document.createElement('div'))).toBe(false);
});

it('requires a bound field, an emitter and a currently admitted identity at tap completion', () => {
  const mark = document.createElement('div');
  mark.setAttribute('data-vzf-series', '7');
  const emit = vi.fn();
  const { result, rerender } = renderHook(
    ({ field, callback }: { field?: string; callback?: typeof emit }) => useSeriesControls(field, points, undefined, callback),
    { initialProps: { field: undefined, callback: emit } as { field?: string; callback?: typeof emit } },
  );
  expect(result.current.tap(mark)).toBe(false);
  rerender({ field: 'team' });
  expect(result.current.tap(mark)).toBe(false);
  rerender({ field: 'team', callback: emit });
  expect(result.current.tap(mark)).toBe(false);
  expect(result.current.group(undefined, true)).toEqual({});
  expect(emit).not.toHaveBeenCalled();
});
