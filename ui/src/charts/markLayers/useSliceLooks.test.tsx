// @vitest-environment jsdom
/**
 * Layers 2 and 3 as a chart holds them (`useSliceLooks.ts`).
 *
 * | case                                              | answer                                                          |
 * |---------------------------------------------------|-----------------------------------------------------------------|
 * | no selection (`null`)                             | nothing on any slice, and no mark is asked                      |
 * | a selection                                       | one byte a mark for a slice it touches; `undefined` for the rest |
 * | the same selection function on another render     | the very same answer                                            |
 * | a new selection that leaves a slice as it was     | that slice keeps the very array it had                          |
 * | a new selection that clears a slice               | `undefined` for it                                              |
 * | another plan                                      | decided afresh                                                  |
 * | nothing hovered                                   | no hover, and the index is never built                          |
 * | a hover                                           | the hovered marks by slice, the index built once and kept       |
 * | the same hover in a new port object               | the very same answer                                            |
 * | other data (`rowIdsOf`)                           | a new index                                                     |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import { hoverPort, type HoverPort } from '../hover/index.js';
import type { RowIdsOf } from './rowIndex.js';
import { evenSlices, type SlicePlan } from './slices.js';
import { useSliceHovers, useSliceSelections } from './useSliceLooks.js';

afterEach(cleanup);

const plan = evenSlices({ whole: 0, size: 2 }).plan([5]);

describe('useSliceSelections', () => {
  it('lays nothing on any slice, and asks no mark, when there is no selection', () => {
    const { result } = renderHook(() => useSliceSelections(plan, null));
    expect(result.current).toEqual([undefined, undefined, undefined]);
  });

  it('answers one byte a mark for the slices a selection touches', () => {
    const { result } = renderHook(() => useSliceSelections(plan, (mark) => (mark === 1 ? 1 : mark === 4 ? 2 : 0)));
    expect(result.current).toEqual([Uint8Array.of(0, 1), undefined, Uint8Array.of(2)]);
  });

  it('keeps its answer for the same selection, and a slice its array when a new selection leaves it as it was', () => {
    const odd = (mark: number): number => mark % 2;
    const view = renderHook(({ plan: at, codeOf }: { plan: SlicePlan; codeOf: ((mark: number) => number) | null }) => useSliceSelections(at, codeOf), { initialProps: { plan, codeOf: odd } });
    const first = view.result.current;
    view.rerender({ plan, codeOf: odd });
    expect(view.result.current).toBe(first);

    // marks 1 and 3 as before; mark 4 is new; slice 2 changes, slices 0 and 1 do not
    view.rerender({ plan, codeOf: (mark) => (mark === 4 ? 1 : mark % 2) });
    expect(view.result.current[0]).toBe(first[0]);
    expect(view.result.current[1]).toBe(first[1]);
    expect(view.result.current[2]).toEqual(Uint8Array.of(1));
    expect(first[2]).toBeUndefined();

    // a slice the new selection clears, and one whose codes differ
    view.rerender({ plan, codeOf: (mark) => (mark === 1 ? 2 : 0) });
    expect(view.result.current).toEqual([Uint8Array.of(0, 2), undefined, undefined]);

    // another plan is decided afresh, however equal the codes
    const before = view.result.current;
    const other = evenSlices({ whole: 0, size: 2 }).plan([5]);
    view.rerender({ plan: other, codeOf: (mark) => (mark === 1 ? 2 : 0) });
    expect(view.result.current).toEqual(before);
    expect(view.result.current[0]).not.toBe(before[0]);
  });
});

describe('useSliceHovers', () => {
  const rows = [['a'], ['b'], ['c'], ['a', 'd'], ['e']];
  const reader = () => vi.fn<RowIdsOf>((mark) => rows[mark]);
  const listed = (): number => 0;
  const use = (rowIdsOf: RowIdsOf, port?: HoverPort) =>
    renderHook(({ port: at, rowIdsOf: of }: { port: HoverPort | undefined; rowIdsOf: RowIdsOf }) => useSliceHovers(plan, at, of, listed), { initialProps: { port, rowIdsOf } });

  it('reads no row while nothing is hovered', () => {
    const rowIdsOf = reader();
    const view = use(rowIdsOf);
    expect(view.result.current.hovers.size).toBe(0);
    view.rerender({ port: hoverPort(null), rowIdsOf });
    expect(view.result.current.hovers.size).toBe(0);
    expect(rowIdsOf).not.toHaveBeenCalled();
  });

  it('finds the hovered marks by slice, and builds the index once for the data', () => {
    const rowIdsOf = reader();
    const view = use(rowIdsOf, hoverPort(['a']));
    expect([...view.result.current.hovers].map(([slice, marks]) => [slice, [...marks.keys()]])).toEqual([[0, [0]], [1, [3]]]);
    expect(view.result.current.hovers.get(1)!.get(3)).toEqual({ ids: ['a', 'd'], hovered: 1, rows: 2, listed: true });
    // one read a mark for the index, and one for each of the two hovered marks
    expect(rowIdsOf).toHaveBeenCalledTimes(rows.length + 2);
    const index = view.result.current.index();
    rowIdsOf.mockClear();
    view.rerender({ port: hoverPort(['e']), rowIdsOf });
    expect([...view.result.current.hovers.keys()]).toEqual([2]);
    // only the hovered mark is read: the index is the one it built
    expect(rowIdsOf).toHaveBeenCalledTimes(1);
    expect(view.result.current.index()).toBe(index);
  });

  it('keeps its answer for the same hover sets in a new port object', () => {
    const rowIdsOf = reader();
    const port = hoverPort(['a']);
    const view = use(rowIdsOf, port);
    const first = view.result.current.hovers;
    view.rerender({ port: { ...port, say: () => {} }, rowIdsOf });
    expect(view.result.current.hovers).toBe(first);
  });

  it('builds a new index for other data', () => {
    const view = use(reader(), hoverPort(['a']));
    const index = view.result.current.index();
    view.rerender({ port: hoverPort(['a']), rowIdsOf: (mark) => [`row ${String(mark)}`] });
    expect(view.result.current.index()).not.toBe(index);
    expect(view.result.current.hovers.size).toBe(0);
  });

  it('reads a mark by its list alone with no row count', () => {
    const { result } = renderHook(() => useSliceHovers(plan, hoverPort(['b']), (mark) => rows[mark]));
    expect(result.current.hovers.get(0)!.get(1)).toEqual({ ids: ['b'], hovered: 1, rows: 1, listed: true });
  });
});
