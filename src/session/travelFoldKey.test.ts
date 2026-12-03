/**
 * `./travelFoldKey.ts` on its own: two inputs share a key only when the fold
 * would be the same question, and an input it cannot tell apart has no key.
 *
 * | case | key |
 * |---|---|
 * | the same inputs, keys written in another order | equal |
 * | marks in another order, or repeated | equal |
 * | another table, physical table, slot, clause value, extent or version | different |
 * | `1` against `'1'`, `null` against `NaN`, a Date against its ISO text | different |
 * | a clause value that is a Map, a RegExp, a function or a symbol (two with one description are two values) | a fresh key each time, shared with nothing (folded on its own) |
 * | an object with no prototype | keyed like a plain object |
 */
import { describe, expect, it } from 'vitest';
import type { PredicateClause } from '../data/index.js';
import { travelFoldKey, type TravelFoldInputs } from './travelFoldKey.js';

const base: TravelFoldInputs = { table: 't', physical: 't', slots: [], clause: { kind: 'point', field: 'cat', value: 'c1' }, grow: undefined, versions: { t: null } };
const withValue = (value: unknown): TravelFoldInputs => ({ ...base, clause: { kind: 'point', field: 'cat', value } as PredicateClause });

describe('travelFoldKey', () => {
  it('equal inputs share a key, whatever order their keys or marks were written in', () => {
    expect(travelFoldKey({ ...base, clause: { value: 'c1', field: 'cat', kind: 'point' } as PredicateClause })).toBe(travelFoldKey(base));
    expect(travelFoldKey({ ...base, grow: { to: 9, marks: [5, 3, 5] } })).toBe(travelFoldKey({ ...base, grow: { to: 9, marks: [3, 5] } }));
  });

  it('any input that changes the fold changes the key', () => {
    const k = travelFoldKey(base);
    for (const other of [
      { ...base, table: 'u' },
      { ...base, physical: 'derived:t' },
      { ...base, slots: [['x', 'x#2'] as const] },
      withValue('c2'),
      { ...base, grow: { to: 9, marks: [] } },
      { ...base, grow: { to: 9, marks: [4] } },
      { ...base, versions: { t: 'v2' } },
    ]) expect(travelFoldKey(other)).not.toBe(k);
  });

  it('a value is keyed with its type', () => {
    expect(travelFoldKey(withValue(1))).not.toBe(travelFoldKey(withValue('1')));
    expect(travelFoldKey(withValue(null))).not.toBe(travelFoldKey(withValue(Number.NaN)));
    const d = new Date(0);
    expect(travelFoldKey(withValue(d))).not.toBe(travelFoldKey(withValue(d.toISOString())));
    expect(travelFoldKey(withValue(new Date(0)))).toBe(travelFoldKey(withValue(d)));
    expect(travelFoldKey(withValue([1, 2]))).not.toBe(travelFoldKey(withValue({ 0: 1, 1: 2 })));
  });

  it('a value it cannot tell apart gets a key nothing shares; an object with no prototype is a plain record', () => {
    const m = new Map();
    expect(travelFoldKey(withValue(m))).not.toBe(travelFoldKey(withValue(m)));
    expect(travelFoldKey(withValue(/x/))).toMatch(/^unshared:/);
    expect(travelFoldKey(withValue(() => 1))).toMatch(/^unshared:/);
    expect(travelFoldKey(withValue(Symbol('a')))).not.toBe(travelFoldKey(withValue(Symbol('a'))));
    const one = Symbol('a');
    expect(travelFoldKey(withValue(one))).toMatch(/^unshared:/);
    const bare = Object.assign(Object.create(null) as object, { a: 1 });
    expect(travelFoldKey(withValue(bare))).toBe(travelFoldKey(withValue({ a: 1 })));
  });
});
