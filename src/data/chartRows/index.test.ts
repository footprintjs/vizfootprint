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

  it('knows a number, a text and a boolean by type and value', () => {
    const big = [10n, 11n, 10n, 10];
    expect(aggregateChartRows(big.map(x => ({ x })), { x: 'x' })).toMatchObject({ data: [{ category: '11' }], leftOut: { ambiguous: 3 } });
    expect(aggregateChartRows([0, -0].map(x => ({ x })), { x: 'x' }).data).toHaveLength(1);
  });

  it('knows any object but a date only by itself, whatever it prints', () => {
    const bars = (cells: readonly unknown[]) => {
      const { data, leftOut } = aggregateChartRows(cells.map((x, i) => ({ x, v: 2 * i + 1 })), { x: 'x', y: 'v' });
      return [data.map(d => [d.category, d.count]), leftOut.ambiguous];
    };
    // values JSON writes alike, under labels of their own
    expect(bars([[NaN], [null]])).toEqual([[['NaN', 1], ['[null]', 3]], 0]);
    expect(bars([/a/, /b/])).toEqual([[['/a/', 1], ['/b/', 3]], 0]);
    expect(bars([[1n], [2n]])).toEqual([[['1', 1], ['2', 3]], 0]);
    // different values under one label: none is drawn, and none is added to another
    for (const alike of [
      [new Map([[1, 2]]), new Map([[3, 4]])], [new Set([1]), new Set([2])], [[1n], ['1']], [{ a: undefined }, {}], [['a', 'b'], ['a', 'b']], [['a', 'b'], 'a,b'],
    ]) expect(bars(alike)).toEqual([[], 2]);
    // a value always has a name to see: one that prints as nothing is written in full
    expect(bars([[], { toString: () => ' ', kind: 'odd' }])).toEqual([[['[]', 1], ['{"kind":"odd"}', 3]], 0]);
    expect(bars([[], '[]'])).toEqual([[], 2]);
    // an object JavaScript cannot print is named as any other object
    const bare = () => Object.assign(Object.create(null) as object, { a: 1 });
    expect(bars([bare(), 'z'])).toEqual([[['[object Object]', 1], ['z', 3]], 0]);
    expect(bars([bare(), bare()])).toEqual([[], 2]);
    // one list held by two rows is one value
    const list = ['a', 'b'];
    expect(bars([list, list])).toEqual([[['a,b', 2]], 0]);
  });

  it('writes dates in full where cells print alike, and gives no label to a cell it was not asked about', () => {
    const day = new Date(0);
    const short = cellLabels([day, 1, '1']);
    expect([day, new Date(0), 1, '1', 'a'].map(short)).toEqual(['1970-01-01T00:00:00.000Z', '1970-01-01T00:00:00.000Z', undefined, undefined, undefined]);
    expect(cellLabels([day, String(day)])(day)).toBe('1970-01-01T00:00:00.000Z');
  });
});

describe('any mixture of cells', () => {
  /** A small seeded generator (mulberry32): a failing seed runs again by its number. */
  function random(seed: number) {
    let state = seed;
    return (below: number) => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * below);
    };
  }
  const list = ['a', 'b'];
  const when = 1_700_000_000_123;
  /** Every call makes its objects anew, apart from the one list, which rows can share. */
  const CELLS: readonly (() => unknown)[] = [
    () => 1, () => '1', () => 1n, () => [1], () => ['1'], () => [1n], () => 0, () => -0, () => '0', () => true, () => 'true', () => 'a,b',
    () => list, () => ['a', 'b'], () => [NaN], () => [null], () => [], () => '[]', () => Object.create(null) as unknown, () => 'NaN', () => /a/, () => /b/, () => '/a/', () => new Map([[1, 2]]), () => new Map(),
    () => new Set([1]), () => ({}), () => ({ a: 1 }), () => '[object Object]', () => new Error('a'), () => Symbol.for('a'), () => Infinity,
    () => new Date(when), () => new Date(when), () => new Date(when + 1), () => new Date(when + 5000), () => String(new Date(when)),
    () => new Date(when).toISOString(), () => new Date(NaN), () => null, () => undefined, () => NaN, () => ' ',
  ];
  /** The law, written without the code under test. */
  const same = (a: unknown, b: unknown) => a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b;

  const missing = (cell: unknown) => cell === undefined || cell === null || cell === ' ' || Number.isNaN(cell) || (cell instanceof Date && Number.isNaN(cell.getTime()));

  it('puts two rows in one bar only for one value, and every row in one bar or one count', () => {
    let shared = 0;
    let ambiguous = 0;
    for (let seed = 1; seed <= 600; seed++) {
      const next = random(seed);
      const some = Array.from({ length: 2 + next(5) }, () => CELLS[next(CELLS.length)]!);
      const rows = Array.from({ length: 1 + next(20) }, (_, id) => ({ id, x: some[next(some.length)]!(), v: [1, 2, null, '7'][next(8)] ?? 3 }));
      const { data, omitted, leftOut } = aggregateChartRows(rows, { x: 'x', y: 'v' });
      const at = `seed ${seed}`;
      const drawn = data.map(bar => bar.rowIds.map(id => rows[Number(id)]!));
      for (const [i, bar] of drawn.entries()) {
        for (const row of bar) expect(same(row.x, data[i]!.cell), at).toBe(true);
        // no other row to draw holds that value
        expect(rows.filter(row => typeof row.v === 'number' && same(row.x, data[i]!.cell)), at).toEqual(bar);
        if (bar.length > 1) shared++;
      }
      expect(new Set(data.map(bar => bar.category)).size, at).toBe(data.length);
      const behind = drawn.flat();
      expect(new Set(behind).size, at).toBe(behind.length);
      expect(leftOut.noValue + leftOut.notANumber + leftOut.ambiguous, at).toBe(omitted);
      expect(behind.length + omitted, at).toBe(rows.length);
      // a row is ambiguous only beside another value that prints as it does
      const rivals = rows.filter(row => typeof row.v === 'number' && !behind.includes(row) && !missing(row.x));
      expect(rivals, at).toHaveLength(leftOut.ambiguous);
      const print = (cell: unknown) => cell !== null && typeof cell === 'object' && Object.getPrototypeOf(cell) === null ? '[object Object]' : String(cell) || JSON.stringify(cell);
      const texts = (cell: unknown) => cell instanceof Date ? [String(cell), cell.toISOString()] : [print(cell)];
      for (const row of rivals) {
        expect(rows.some(other => !missing(other.x) && !same(other.x, row.x) && texts(other.x).some(text => texts(row.x).includes(text))), at).toBe(true);
      }
      ambiguous += rivals.length;
    }
    expect(shared).toBeGreaterThan(300);
    expect(ambiguous).toBeGreaterThan(300);
  });
});
