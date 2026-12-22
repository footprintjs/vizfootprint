import { describe, expect, it } from 'vitest';
import { sameKey, tiesOf } from './ties.js';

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
