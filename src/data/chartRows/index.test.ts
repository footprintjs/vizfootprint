import { describe, expect, it } from 'vitest';
import { aggregateChartRows, observationReader } from './index.js';

describe('raw chart rows', () => {
  const rows = Object.freeze([{ desk: 'A', ms: -5, id: 1 }, { desk: 'A', ms: 0, id: 'b' },
    { desk: 'B', ms: 10 }, { desk: 'B', ms: null }, { desk: null, ms: 10 }, { desk: 'D', ms: '7' }]);

  it('counts rows without a y column and keeps the input order and typed identifiers', () => {
    const result = aggregateChartRows(rows, { x: 'desk' });
    expect(result.data.map(item => [item.category, item.count])).toEqual([['A', 2], ['B', 2], ['D', 1]]);
    expect(result.omitted).toBe(1);
    expect(result.data[0]!.rowIds).toEqual(['1', 'b']);
  });

  it('groups only finite values and reports omissions without filling with zero', () => {
    const xy = { x: 'desk', y: 'ms' };
    expect(aggregateChartRows(rows, xy)).toMatchObject({
      aggregate: 'mean', omitted: 3, data: [{ count: -2.5, rowCount: 2 }, { count: 10, rowCount: 1 }],
    });
    expect(aggregateChartRows(rows, { ...xy, aggregate: 'count' }).data[1]!.count).toBe(1);
    expect(aggregateChartRows([1e16, 1, -1e16].map(ms => ({ desk: 0, ms })), { ...xy, aggregate: 'sum' })
      .data[0]).toMatchObject({ category: '0', cell: 0, count: 1 });
    expect(aggregateChartRows([{}], { x: 'constructor' }).data).toEqual([]);
  });

  it('rejects ambiguous categories and unsupported requests at the boundary', () => {
    expect(() => aggregateChartRows([{ a: 1 }, { a: '1' }], { x: 'a' })).toThrow(/Ambiguous/);
    expect(() => observationReader({ x: '' })).toThrow();
    expect(() => observationReader({ x: 'a', aggregate: 'sum' })).toThrow();
    expect(() => observationReader({ x: 'a', y: 'b', aggregate: 'auto' as 'sum' })).toThrow();
  });
});

it('rejects overflows and counts unusable positions before grouping', () => {
  const data = [NaN, NaN, ' ', ' ', 0, false].map(x => ({ x }));
  expect(aggregateChartRows(data, { x: 'x' })).toMatchObject({
    omitted: 4, data: [{ cell: 0, count: 1 }, { cell: false, count: 1 }],
  });
  const high = { x: 1, y: Number.MAX_VALUE };
  expect(() => aggregateChartRows([high, high], { x: 'x', y: 'y', aggregate: 'sum' })).toThrow(/overflow/);
});
