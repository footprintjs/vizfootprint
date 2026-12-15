import { expect, it, vi } from 'vitest';
import { memoryRegionAdapter } from './memory.js';

const scope = { source: { id: 'points', version: 'v1' }, key: 'id', field: 'area', selectionRef: 'north' };
const row = { id: 'p1', area: 'A' };

it('keeps stable, binary-sorted labels and distinguishes NULL from a missing field', () => {
  const input = ['a', 'B', 'c', null, 'A'].map((area, i) => ({ area, id: String(i) }));
  const result = memoryRegionAdapter(scope, () => input).count(scope);
  expect(result).toMatchObject({ total: 5, unlocated: 1, data: ['A', 'B', 'a', 'c'].map(region => ({ region, value: 1 })) });
  const get = vi.fn();
  for (const invalid of [{ id: 'p2' }, Object.create({ area: 'B' }, { id: { value: 'p2' } }),
    Object.defineProperty({ id: 'p2' }, 'area', { get }), { id: 1, area: 'A' },
    { id: '\t', area: 'A' }, { id: 'x'.repeat(4097), area: 'A' }, { ...row, area: 'B' }, { ...row, area: null }]) {
    expect(() => memoryRegionAdapter(scope, () => [row, invalid]).count(scope)).toThrow();
  }
  expect(get).not.toHaveBeenCalled();
});

it('counts duplicate rows towards the scan budget and caps region cardinality', () => {
  const read = () => [row, row];
  expect(() => memoryRegionAdapter(scope, read, -1)).toThrow(/budget/);
  expect(() => memoryRegionAdapter(scope, read, 1).count(scope)).toThrow(/budget/);
  const data = Array.from({ length: 4096 }, (_, n) => ({ id: String(n), area: String(n) }));
  const adapter = memoryRegionAdapter(scope, () => data);
  expect(adapter.count(scope)).toMatchObject({ total: 4096 });
  data.push(row);
  expect(() => adapter.count(scope)).toThrow(/Too many/);
});

it('honors cancellation before opening a source and during the scan', () => {
  const controller = new AbortController();
  const read = vi.fn(function* () {
    yield row;
    controller.abort(new Error('stop'));
    yield row;
  });
  const adapter = memoryRegionAdapter(scope, read);
  expect(() => adapter.count(scope, controller.signal)).toThrow('stop');
  expect(() => adapter.count(scope, controller.signal)).toThrow('stop');
  expect(read).toHaveBeenCalledOnce();
});
