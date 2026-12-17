// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { createPointIndex } from 'vizfootprint/interaction';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { VizLine } from '../VizLine.js';
import { lineMarks } from './nearby.js';
import type { NearbyPickById } from '../nearby/index.js';

polyfillPointerEvent();
afterEach(cleanup);

const data = [
  { at: 1, value: 8, rowIds: ['a'] },
  { at: 1, value: 4, rowIds: ['b'] },
  { at: 2, value: 6, rowIds: ['c'] },
  { at: 3, value: 6, rowIds: ['d'] },
];
const chart = { data, width: 480, height: 280, domain: { x: [0, 4], y: [0, 10] } } as const;
const here = (dot: Element) => ({
  pointerId: 3, clientX: Number(dot.getAttribute('cx')), clientY: Number(dot.getAttribute('cy')),
});
function tap(dot: Element, target = dot) {
  fireEvent.pointerDown(target, here(dot));
  fireEvent.pointerUp(target, here(dot));
}

it('anchors at the visible mean, keeps equal distances, and leaves blank taps and drags to the brush', () => {
  const onPick = vi.fn(), onEmit = vi.fn(), createIndex = vi.fn(createPointIndex);
  const { container } = render(<VizLine {...chart} onEmit={onEmit}
    nearby={{ createIndex, onPick, strategy: 'grid', maxDistance: 500, k: 2 }} />);
  const dots = [...container.querySelectorAll('.vzf-line-dot')];
  const svg = container.querySelector('svg')!;
  expect(dots).toHaveLength(3);
  expect(createIndex).not.toHaveBeenCalled();
  tap(dots[1]!);
  expect(createIndex.mock.calls[0]![1]).toEqual({ strategy: 'grid' });
  expect(onPick.mock.calls[0]![0].rowIds).toEqual(['c', 'a', 'b', 'd']);
  expect(onEmit).not.toHaveBeenCalled();
  tap(dots[1]!, svg);
  expect(onEmit.mock.calls[0]![0].rawValue).toBeNull();
  fireEvent.pointerDown(dots[0]!, here(dots[0]!));
  fireEvent.pointerMove(svg, here(dots[2]!));
  fireEvent.pointerUp(svg, here(dots[2]!));
  expect(onEmit.mock.calls[1]![0].rawValue).not.toBeNull();
  expect(onPick).toHaveBeenCalledTimes(1);
});

it('retires old targets and indexes only painted endpoints with complete source identities', () => {
  const onPick = vi.fn();
  let choose: NearbyPickById | null = null;
  const nearby = { createIndex: createPointIndex, onPick, bind: (fn: NearbyPickById | null) => { choose = fn; } };
  const { container, rerender } = render(<VizLine {...chart} nearby={nearby} />);
  const first = container.querySelector('.vzf-line-dot')!;
  const firstId = first.getAttribute('data-vzf-nearby')!;
  const middle = container.querySelectorAll('.vzf-line-dot')[1]!.getAttribute('data-vzf-nearby')!;
  const old = choose!;
  expect(old(middle)).toBe(true);
  rerender(<VizLine {...chart} nearby={nearby} dots="ends" data={[{ at: 1, value: 8 }, ...data.slice(1)]} />);
  expect(old(middle)).toBe(false);
  expect(choose!(middle)).toBe(false);
  expect(choose!(firstId)).toBe(true);
  expect(onPick.mock.calls[1]![0].rowIds).toBeUndefined();
  rerender(<VizLine {...chart} nearby={nearby} dots="none" />);
  expect(choose!(firstId)).toBe(false);
});

it('leaves a series tap in charge of its own marks', () => {
  const onPick = vi.fn(), onEmit = vi.fn();
  const split = data.map(p => ({ ...p, series: 'total' }));
  const { container } = render(<VizLine {...chart} data={split} encoding={{ color: 'group' }} selectSeries
    onEmit={onEmit} nearby={{ createIndex: createPointIndex, onPick }} />);
  const dot = container.querySelector('.vzf-line-dot')!;
  expect(dot.hasAttribute('data-vzf-nearby')).toBe(false);
  tap(dot);
  expect(onPick).not.toHaveBeenCalled();
  expect(onEmit).toHaveBeenCalledTimes(1);
});

it('never includes a missing, unpositioned or still pending dot', () => {
  const p = { key: 'A', at: 1, section: 0, mean: 4, ids: ['a'], n: 1, allContributorsNamed: true };
  const points = [p, { ...p, mean: NaN }, { ...p, at: NaN }, { ...p, at: 2, key: 'B' }];
  const shown = lineMarks([{ name: 'north', points }], [{ marked: () => true }], 3, { x: x => x, y: y => y });
  expect(shown).toEqual([{ id: '["north",0,"A"]', x: 1, y: 4, rowIds: ['a'] }]);
});

it('distinguishes a multi-row contributor from missing identities at the same position', () => {
  const onPick = vi.fn();
  const nearby = { createIndex: createPointIndex, onPick };
  const input = [{ at: 1, value: 2, rowIds: ['a', 'b'] }, data[2]!];
  const { container, rerender } = render(<VizLine {...chart} data={input} nearby={nearby} />);
  const pick = () => tap(container.querySelector('.vzf-line-dot')!);
  pick();
  expect(onPick.mock.calls[0]![0].rowIds).toEqual(['a', 'b']);
  rerender(<VizLine {...chart} data={[...input, { at: 1, value: 3 }]} nearby={nearby} />);
  pick();
  expect(onPick.mock.calls[1]![0].rowIds).toBeUndefined();
});

it('retires a keyboard command on a new view or field even at identical coordinates', () => {
  let choose: NearbyPickById | null = null;
  const onPick = vi.fn();
  const nearby = { createIndex: createPointIndex, onPick, bind: (fn: NearbyPickById | null) => { choose = fn; } };
  const { container, rerender } = render(<VizLine {...chart} nearby={nearby} viewId="east" />);
  const id = container.querySelector('.vzf-line-dot')!.getAttribute('data-vzf-nearby')!;
  const east = choose!;
  rerender(<VizLine {...chart} nearby={nearby} viewId="west" />);
  const west = choose!;
  expect(east(id)).toBe(false);
  rerender(<VizLine {...chart} nearby={nearby} viewId="west" valueField="other" />);
  expect(west(id)).toBe(false);
  expect(choose!(id)).toBe(true);
  expect(onPick).toHaveBeenCalledTimes(1);
});

it('does not hand a held nearby press to the band selection on a mode change', () => {
  const onPick = vi.fn(), onEmit = vi.fn();
  const band = { data: [{ category: 'a', value: 4 }, { category: 'b', value: 8 }], width: 480, height: 280, onEmit };
  const { container, rerender } = render(<VizLine {...band} nearby={{ createIndex: createPointIndex, onPick }} />);
  const dot = container.querySelector('.vzf-line-dot')!;
  const svg = dot.closest('svg')!;
  fireEvent.pointerDown(dot, here(dot));
  rerender(<VizLine {...band} />);
  fireEvent.pointerUp(svg, here(dot));
  expect(onPick).not.toHaveBeenCalled();
  expect(onEmit).not.toHaveBeenCalled();
  tap(dot);
  expect(onEmit).toHaveBeenCalledOnce();
});
