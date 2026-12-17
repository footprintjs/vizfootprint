import { expect, it } from 'vitest';
import { pickKeys, pickRegion, tracePick, type PickKeyState } from '../index.js';

const marks = [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 3, y: 4 }, { id: 'c', x: 6, y: 1 }];
const initial: PickKeyState = { mode: 'nearest', marks, path: [], index: 0 };

it('keeps navigation local and leaves modified or unavailable commands to the host', () => {
  for (const key of ['ArrowLeft', 'ArrowUp', 'Home']) {
    expect(pickKeys(initial, { key })).toEqual({ kind: 'move', index: 0 });
  }
  for (const key of ['ArrowRight', 'ArrowDown']) {
    expect(pickKeys(initial, { key, repeat: true })).toEqual({ kind: 'move', index: 1 });
    expect(pickKeys({ ...initial, index: 2 }, { key })).toEqual({ kind: 'move', index: 2 });
  }
  expect(pickKeys(initial, { key: 'End' })).toEqual({ kind: 'move', index: 2 });
  for (const mod of ['altKey', 'ctrlKey', 'metaKey']) {
    expect(pickKeys(initial, { key: 'End', [mod]: true })).toBeUndefined();
  }
  expect(pickKeys(initial, { key: 'Tab' })).toBeUndefined();
  expect(pickKeys({ ...initial, marks: [] }, { key: 'Enter' })).toBeUndefined();
  expect(pickKeys({ ...initial, index: 3 }, { key: 'Enter' })).toBeUndefined();
});

it('requires explicit permission to clear and consumes repeats without a second activation', () => {
  const selected = { ...initial, canClear: true };
  for (const key of ['Backspace', 'Delete']) {
    expect(pickKeys(initial, { key })).toBeUndefined();
    expect(pickKeys(selected, { key, shiftKey: true })).toBeUndefined();
    expect(pickKeys(selected, { key })).toEqual({ kind: 'clear' });
    expect(pickKeys(selected, { key, repeat: true })).toEqual({ kind: 'consume' });
  }
  expect(pickKeys(selected, { key: 'Escape' })).toEqual({ kind: 'preview' });
  expect(pickKeys(initial, { key: ' ' })).toEqual({ kind: 'pick', target: 'a' });
  expect(pickKeys(initial, { key: 'Enter', repeat: true })).toEqual({ kind: 'consume' });
});

it('uses the preview vertices when closing a lasso, box or radius', () => {
  const path = marks.slice(0, 2);
  for (const mode of ['lasso', 'box'] as const) {
    const state = { ...initial, mode };
    expect(pickKeys(state, { key: 'Enter' })).toMatchObject({ kind: 'preview', message: 'Choose another vertex' });
    expect(pickKeys(state, { key: ' ' })).toMatchObject({ kind: 'preview', message: 'Vertex 1' });
    expect(pickKeys({ ...state, path, index: 2 }, { key: 'Enter' })).toEqual({
      kind: 'pick', target: pickRegion(mode, mode === 'box' ? [marks[0]!, marks[2]!] : marks),
    });
  }
  expect(pickKeys({ ...initial, mode: 'radius' }, { key: ' ' })).toEqual({
    kind: 'pick', target: { mode: 'radius', center: marks[0], radius: 12 },
  });
  expect(pickRegion('radius', path)).toMatchObject({ radius: 5 });
  expect(pickRegion('radius', [])).toBeUndefined();
  expect(tracePick('lasso', path, path[1]!)).toBe(path);
  const long = Array.from({ length: 512 }, (_, x) => ({ x, y: 1 }));
  expect(tracePick('lasso', long, marks[0]!)).toEqual([...long.slice(0, 511), marks[0]]);
});

it('recovers keyboard navigation after shrinkage, without activating a different mark', () => {
  const stale = { ...initial, marks: marks.slice(0, 2), index: 5, canClear: true };
  for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'End']) {
    expect(pickKeys(stale, { key })).toEqual({ kind: 'move', index: 1 });
  }
  expect(pickKeys(stale, { key: 'Home' })).toEqual({ kind: 'move', index: 0 });
  expect(pickKeys(stale, { key: 'Escape' })).toEqual({ kind: 'preview' });
  expect(pickKeys(stale, { key: 'Backspace' })).toEqual({ kind: 'clear' });
  expect(pickKeys({ ...stale, marks: [] }, { key: 'Escape' })).toEqual({ kind: 'preview' });
  expect(pickKeys({ ...stale, index: -8 }, { key: 'ArrowRight' })).toEqual({ kind: 'move', index: 0 });
  expect(pickKeys({ ...stale, index: NaN }, { key: 'ArrowRight' })).toEqual({ kind: 'move', index: 0 });
  for (const key of ['Enter', ' ']) expect(pickKeys(stale, { key })).toBeUndefined();
});
