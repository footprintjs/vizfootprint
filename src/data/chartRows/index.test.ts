import { describe, expect, it } from 'vitest';
import { aggregateChartRows, cellLabels, observationReader } from './index.js';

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

  it('rejects unsupported requests at the boundary', () => {
    expect(() => observationReader({ x: '' })).toThrow();
    expect(() => observationReader({ x: 'a', aggregate: 'sum' })).toThrow();
    expect(() => observationReader({ x: 'a', y: 'b', aggregate: 'auto' as 'sum' })).toThrow();
  });
});

describe('date categories', () => {
  const count = (cells: readonly unknown[]) => aggregateChartRows(cells.map((at, id) => ({ id, at })), { x: 'at' });

  it('groups Date objects by their moment and keeps the label of a single date', () => {
    const { data, omitted } = count([new Date(0), new Date(1000), new Date(0), new Date(NaN)]);
    expect(omitted).toBe(1);
    expect(data.map(d => [d.category, d.count, d.rowIds])).toEqual([
      [String(new Date(0)), 2, ['0', '2']], [String(new Date(1000)), 1, ['1']],
    ]);
  });

  it('writes dates in full when their short labels would be the same', () => {
    expect(count([new Date(1), new Date(2), new Date(1), 'other']).data.map(d => [d.category, d.count])).toEqual([
      ['1970-01-01T00:00:00.001Z', 2], ['1970-01-01T00:00:00.002Z', 1], ['other', 1],
    ]);
  });

  it('leaves out a date beside text that prints alike, and keeps the text that does not', () => {
    expect(count([new Date(0), String(new Date(0)), new Date(0).toISOString()])).toMatchObject({
      data: [{ category: String(new Date(0)), cell: String(new Date(0)) }], omitted: 2, leftOut: { ambiguous: 2 },
    });
    expect(count([new Date(0), '0']).data).toHaveLength(2);
  });
});

it('leaves out a sum that is too large and counts unusable positions before grouping', () => {
  const data = [NaN, NaN, ' ', ' ', 0, false].map(x => ({ x }));
  expect(aggregateChartRows(data, { x: 'x' })).toMatchObject({
    omitted: 4, data: [{ cell: 0, count: 1 }, { cell: false, count: 1 }],
  });
  const high = { x: 1, y: Number.MAX_VALUE };
  const fits = { x: 2, y: 3 };
  const total = (rows: readonly object[]) => aggregateChartRows(rows, { x: 'x', y: 'y', aggregate: 'sum' });
  expect(total([high, fits, high])).toMatchObject({
    data: [{ category: '2', count: 3 }], omitted: 2, leftOut: { noValue: 0, notANumber: 0, ambiguous: 0, overflow: 1 },
  });
  expect(total([high, high])).toMatchObject({ data: [], omitted: 2, leftOut: { overflow: 1 } });
});

describe('a label stands for one value', () => {
  it('leaves out and counts the rows of 1 beside "1", and draws the rest', () => {
    const cells = [1, 'a', '1', 1, null, true, 'true', 'a'];
    expect(aggregateChartRows(cells.map(x => ({ x })), { x: 'x' })).toMatchObject({
      data: [{ category: 'a', count: 2 }], omitted: 6, leftOut: { noValue: 1, notANumber: 0, ambiguous: 5, overflow: 0 },
    });
  });

  it('reads a value that no row draws as no rival for the label', () => {
    const rows = [{ x: 1, y: 2 }, { x: '1', y: null }, { x: '1', y: 'text' }];
    expect(aggregateChartRows(rows, { x: 'x', y: 'y' })).toMatchObject({
      data: [{ category: '1', cell: 1, count: 2 }], omitted: 2, leftOut: { noValue: 1, notANumber: 1, ambiguous: 0 },
    });
  });

  it('knows a value by its type, and an object or a date by what it holds', () => {
    const big = [10n, 11n, 10n, 10];
    expect(aggregateChartRows(big.map(x => ({ x })), { x: 'x' })).toMatchObject({ data: [{ category: '11' }], leftOut: { ambiguous: 3 } });
    const lists = [['a', 'b'], ['a', 'b'], ['a,b']];
    expect(aggregateChartRows(lists.slice(0, 2).map(x => ({ x })), { x: 'x' }).data).toMatchObject([{ category: 'a,b', count: 2 }]);
    expect(aggregateChartRows(lists.map(x => ({ x })), { x: 'x' })).toMatchObject({ data: [], leftOut: { ambiguous: 3 } });
    // a cell no JSON writer takes is still told from one that reads differently
    expect(aggregateChartRows([[1n], [2n]].map(x => ({ x })), { x: 'x' }).data).toHaveLength(2);
    expect(aggregateChartRows([0, -0].map(x => ({ x })), { x: 'x' }).data).toHaveLength(1);
  });

  it('writes dates in full where cells print alike, and gives no label to a cell it was not asked about', () => {
    const day = new Date(0);
    const short = cellLabels([day, 1, '1']);
    expect([day, new Date(0), 1, '1', 'a'].map(short)).toEqual(['1970-01-01T00:00:00.000Z', '1970-01-01T00:00:00.000Z', undefined, undefined, undefined]);
    expect(cellLabels([day, String(day)])(day)).toBe('1970-01-01T00:00:00.000Z');
  });
});
