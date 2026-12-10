// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useTableSort, type TableSortState } from './useTableSort.js';

const asc = { field: 'id', dir: 'asc' } as const;
const desc = { field: 'id', dir: 'desc' } as const;

it('propagates a writer error and retains the request accepted before it', () => {
  const error = Error('writer declined');
  const writer = vi.fn().mockImplementationOnce(() => {}).mockImplementationOnce(() => { throw error; });
  const { result } = renderHook(() => useTableSort(null, writer));
  result.current.cycle!('id');
  expect(() => result.current.cycle!('id')).toThrow(error);
  result.current.cycle!('id');
  expect(writer.mock.calls).toEqual([[asc], [desc], [desc]]);
});

it('a coalesced full cycle ends at the supplied order, even if that order occurred twice', () => {
  const writer = vi.fn();
  const initialProps: { saved: TableSortState | null } = { saved: null };
  const { result, rerender } = renderHook(({ saved }) => useTableSort(saved, writer), { initialProps });
  for (let i = 0; i < 4; i++) result.current.cycle!('id');
  expect(writer.mock.calls).toEqual([[asc], [desc], [null], [asc]]);
  rerender({ saved: asc });
  rerender({ saved: desc });
  result.current.cycle!('id');
  expect(writer).toHaveBeenLastCalledWith(null);
});

it('drops outstanding requests when a saved view becomes read-only or switches to local sorting', () => {
  const writer = vi.fn();
  type Props = { saved: TableSortState | null | undefined; writer?: typeof writer };
  const { result, rerender } = renderHook(({ saved, writer }: Props) => useTableSort(saved, writer),
    { initialProps: { saved: null, writer } as Props });
  result.current.cycle!('id');
  rerender({ saved: null });
  expect(result.current.cycle).toBeUndefined();
  rerender({ saved: null, writer });
  result.current.cycle!('id');
  rerender({ saved: undefined, writer });
  act(() => result.current.cycle!('id'));
  expect(result.current.sort).toEqual([asc]);
  expect(writer.mock.calls).toEqual([[asc], [asc], [asc]]);
});
