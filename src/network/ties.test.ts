import { describe, expect, it } from 'vitest';
import { oneNodePerDate, sameKey, tiesOf } from './ties.js';

const ENDS = ['from', 'to'] as const;

describe('tiesOf', () => {
  it('reads one tie per row, in row order, a repeated edge and an edge to itself included', () => {
    const rows = [{ from: 'b', to: 'a' }, { from: 'a', to: 'b' }, { from: 'a', to: 'b' }, { from: 'c', to: 'c' }];
    expect(tiesOf(rows, ENDS)).toEqual([['b', 'a'], ['a', 'b'], ['a', 'b'], ['c', 'c']]);
    expect(tiesOf(rows, ['to', 'from'])[0]).toEqual(['a', 'b']); // the order the columns are named in
    expect(tiesOf([], ENDS)).toEqual([]);
  });

  it('leaves out a row that misses either end, and keeps every falsy key', () => {
    expect(tiesOf([{ from: 'a', to: null }, { from: null, to: 'a' }, { from: 'a' }, { to: 'a' }, {}], ENDS)).toEqual([]);
    expect(tiesOf([{ from: 0, to: '' }, { from: false, to: NaN }], ENDS)).toEqual([[0, ''], [false, NaN]]);
  });

  it('reads own cells only: a column the row does not hold is a missing end', () => {
    expect(tiesOf([{ from: 'a' }], ['from', 'constructor'])).toEqual([]);
  });
});

describe('sameKey', () => {
  it('agrees with a Map key and a Set member for every pair', () => {
    const keys = [0, -0, 1, '1', '', false, 'false', true, NaN, 'NaN', null, undefined, 'a'];
    for (const a of keys) for (const b of keys) expect(sameKey(a, b), `${String(a)} and ${String(b)}`).toBe(new Set([a]).has(b));
  });
});

describe('oneNodePerDate', () => {
  const day = (n: number) => new Date(Date.UTC(2026, 2, n));
  const ENDS_OF_A_TIE: readonly [string, string] = ['from', 'to'];

  it('hands on one object per moment, at either end', () => {
    const { rows } = oneNodePerDate([{ from: day(1), to: day(2) }, { from: day(2), to: day(1) }], ENDS_OF_A_TIE);
    const [first, second] = tiesOf(rows, ENDS_OF_A_TIE);
    expect(first).toEqual([day(1), day(2)]);
    expect(sameKey(first![0], second![1]) && sameKey(first![1], second![0])).toBe(true);
    expect(sameKey(first![0], first![1])).toBe(false);
  });

  it('brings an asked date, or ISO text that names one, to the object the rows hold, and any other key to itself', () => {
    const { rows, nodeOf } = oneNodePerDate([{ from: day(1), to: 'a' }], ENDS_OF_A_TIE);
    for (const asked of [day(1), day(1).toISOString(), '2026-03-01']) expect(nodeOf(asked)).toBe(rows[0]!.from);
    for (const asked of ['a', 1, null, undefined, '2026-03-09']) expect(nodeOf(asked)).toBe(asked);
  });

  it('gives an invalid date no node, and leaves a text end as text', () => {
    const { rows, nodeOf } = oneNodePerDate([{ from: day(1), to: new Date(NaN) }, { from: day(1), to: '2026-03-01' }], ENDS_OF_A_TIE);
    expect(tiesOf(rows, ENDS_OF_A_TIE)).toEqual([[day(1), '2026-03-01']]);
    const invalid = new Date(NaN);
    expect(nodeOf(invalid)).toBe(invalid);
  });

  it('hands rows without a date on as they are', () => {
    const rows = [{ from: '2026-03-01', to: 'a' }];
    const out = oneNodePerDate(rows, ENDS_OF_A_TIE);
    expect(out.rows).toBe(rows);
    expect(out.nodeOf('2026-03-01')).toBe('2026-03-01');
  });

  it('finds a text end by the moment it names, as DuckDB hands its dates back, and the same text before any other', () => {
    const [short, full] = ['2026-03-01', '2026-03-01T00:00:00.000Z'];
    const { nodeOf } = oneNodePerDate([{ from: 'a', to: short }, { from: full, to: '2026-03-02T00:00:00.000Z' }], ENDS_OF_A_TIE);
    expect([nodeOf(day(1)), nodeOf(short), nodeOf(full), nodeOf('2026-03-01T00:00Z')]).toEqual([short, short, full, short]);
    expect([nodeOf(day(2)), nodeOf('2026-03-02')]).toEqual(Array(2).fill('2026-03-02T00:00:00.000Z'));
    const absent = day(3);
    expect(nodeOf(absent)).toBe(absent);
  });

  it('finds the end with the very same text before the date of that moment, in either row order', () => {
    for (const text of ['2026-03-01', '2026-03-01T00:00:00.000Z']) {
      const rows = [{ from: day(1), to: 'a' }, { from: text, to: 'b' }];
      for (const order of [rows, [...rows].reverse()]) {
        const { nodeOf } = oneNodePerDate(order, ENDS_OF_A_TIE);
        expect(nodeOf(text)).toBe(text);
        for (const other of [day(1), '2026-03-01T00:00Z']) expect(nodeOf(other)).toBe(rows[0]!.from);
      }
    }
  });

  it('hands a date that is not a plain one on as it is, for the door to refuse', () => {
    class ZonedDate extends Date {}
    const zoned = new ZonedDate(day(1));
    const { rows } = oneNodePerDate([{ from: zoned, to: 'a' }], ENDS_OF_A_TIE);
    expect(tiesOf(rows, ENDS_OF_A_TIE)[0]![0]).toBe(zoned);
  });
});
