/**
 * A RANGE END THAT LEAVES ITS VALUE OUT — the reader, the door rule, the row
 * test, both SQL renderings and the wire reading, against oracles written out
 * by hand (the comparisons each end means) and against the real mosaic-sql
 * factories for the log's byte.
 */
import { describe, expect, it } from 'vitest';
import { and, column, gt, gte, literal, lt, lte } from '@uwdata/mosaic-sql';
import { endIssue, holdsExclusiveEnd, isExclusiveEnd, readEnd, sameRange } from './rangeEnd.js';
import { clauseMatcher, executablePredicateSQL, mosaicDescriptorSQL, notOnePlainValue, resolvePredicateSQL } from './predicate.js';
import { clauseFromWire } from './clauseFromWire.js';
import type { IntervalClause, Row } from './types.js';

const interval = (value: unknown, field = 'v'): IntervalClause => ({ kind: 'interval', field, value: value as IntervalClause['value'] });
const kept = (value: unknown, rows: readonly unknown[]): unknown[] => {
  const test = clauseMatcher(interval(value));
  return rows.filter((v) => test({ v } as Row));
};

describe('the marker and its reader', () => {
  it.each([
    [{ exclusive: 30 }, true],
    [{ exclusive: '2026-01-01' }, true],
    [Object.assign(Object.create(null) as object, { exclusive: 1 }), true],
    [{ exclusive: null }, false],
    [{ exclusive: 1, x: 2 }, false],
    [{ inclusive: 1 }, false],
    [{ exclusive: {} }, false],
    [{ exclusive: [1] }, false],
    // what a saved copy of the record cannot keep is not a marker: a hidden key, a number that is not finite
    [Object.defineProperty({}, 'exclusive', { value: 60, enumerable: false }), false],
    [{ exclusive: Number.NaN }, false],
    [{ exclusive: Number.POSITIVE_INFINITY }, false],
    [{ exclusive: Number.NEGATIVE_INFINITY }, false],
    [Object.create({ exclusive: 60 }) as object, false],
    [Object.defineProperty({}, 'exclusive', { get: () => 1, enumerable: true }), false],
    [new (class Marker { exclusive = 1; })(), false],
    [[1], false],
    [30, false],
    [null, false],
  ])('%j is a marker: %s', (end, marker) => {
    expect(isExclusiveEnd(end)).toBe(marker);
  });

  it('reads an end as kept, left out or absent', () => {
    expect(readEnd(30)).toEqual({ value: 30, exclusive: false });
    expect(readEnd({ exclusive: 30 })).toEqual({ value: 30, exclusive: true });
    expect(readEnd(null)).toBeNull();
    expect(readEnd(undefined)).toBeNull();
    expect(holdsExclusiveEnd([20, 30])).toBe(false);
    expect(holdsExclusiveEnd([20, { exclusive: 30 }])).toBe(true);
  });

  it('reads the value it judged: one read of the slot, never a second one', () => {
    let reads = 0;
    const shifty = new Proxy({ exclusive: 30 }, {
      getOwnPropertyDescriptor: (target, key) => {
        reads += 1;
        return reads === 1 ? Reflect.getOwnPropertyDescriptor(target, key) : { value: 'other', writable: true, enumerable: true, configurable: true };
      },
      get: () => 'a second answer',
    });
    expect(readEnd(shifty)).toEqual({ value: 30, exclusive: true });
    expect(reads).toBe(1);
  });

  it('the door says what a saved copy could not keep, in words true of it', () => {
    expect(endIssue(Object.defineProperty({}, 'exclusive', { value: 60, enumerable: false }))).toBe(
      'an end that leaves its value out holds its value as an ordinary property (enumerable, not a getter), the one a saved copy keeps',
    );
    expect(endIssue(Object.defineProperty({}, 'exclusive', { get: () => 60, enumerable: true }))).toContain('as an ordinary property');
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(endIssue({ exclusive: value })).toBe('an end that leaves its value out holds a finite number — send null alone for no bound on that side');
    }
    for (const end of [Object.create({ exclusive: 60 }) as object, new (class Marker { exclusive = 1; })()]) {
      expect(endIssue(end)).toBe('an end that leaves its value out is a plain object, { exclusive: value }, never one with a prototype of its own (a class instance, or one made by Object.create)');
    }
  });

  it('the door names what an end is instead', () => {
    expect([null, 1, 'a', true, new Date(0), { exclusive: 1 }].map(endIssue)).toEqual([null, null, null, null, null, null]);
    expect(endIssue({ exclusive: null })).toContain('never null');
    expect(endIssue({ exclusive: {} })).toContain('holds one plain value');
    expect(endIssue({ exclusive: 1, x: 2 })).toContain('with no other key');
    expect(endIssue({ inclusive: 1 })).toContain('each bound of a range is one plain value');
    expect(endIssue([1])).toContain('each bound of a range is one plain value');
    expect(notOnePlainValue('interval', [1, { exclusive: 1, x: 1 }])).toMatch(/^the high end of the range: .* — got a record$/);
    expect(notOnePlainValue('interval', [[1], 2])).toMatch(/^the low end of the range: /);
    expect(notOnePlainValue('interval', [1, 2, [3]])).toMatch(/^end 3 of the range: /);
    expect(notOnePlainValue('interval', 'not a pair')).toBeNull();
    expect(notOnePlainValue('interval', [1, { exclusive: 2 }])).toBeNull();
    expect(notOnePlainValue('cell', [[1, { exclusive: 2 }], 'A'])).toBeNull();
    expect(notOnePlainValue('cell', [[1, { exclusive: null }], 'A'])).toContain('a [low, high] pair of range ends');
  });

  it('the same range is the same ends and the same markers, whatever object carries them', () => {
    expect(sameRange([20, { exclusive: 30 }], [20, { exclusive: 30 }])).toBe(true);
    expect(sameRange([null, 30], [null, 30])).toBe(true);
    expect(sameRange([20, 30], [20, { exclusive: 30 }])).toBe(false);
    expect(sameRange([20, 30], [21, 30])).toBe(false);
    expect(sameRange([null, 30], [20, 30])).toBe(false);
    expect(sameRange([20, 30], null)).toBe(false);
    expect(sameRange([20, 30, 40], [20, 30, 40])).toBe(false);
  });
});

describe('the row test and both SQL renderings', () => {
  const NUMBERS = [10, 20, 25, 30, 40, Number.NaN, '25'];
  it.each([
    { value: [20, 30], rows: [20, 25, 30], sql: '("v" BETWEEN 20 AND 30)', log: '("v" BETWEEN 20 AND 30)' },
    { value: [20, { exclusive: 30 }], rows: [20, 25], sql: '(("v" >= 20) AND ("v" < 30))' },
    { value: [{ exclusive: 20 }, 30], rows: [25, 30], sql: '(("v" > 20) AND ("v" <= 30))' },
    { value: [{ exclusive: 20 }, { exclusive: 30 }], rows: [25], sql: '(("v" > 20) AND ("v" < 30))' },
    { value: [{ exclusive: 25 }, null], rows: [30, 40], sql: '("v" > 25)' },
    { value: [null, { exclusive: 25 }], rows: [10, 20], sql: '("v" < 25)' },
    { value: [25, null], rows: [25, 30, 40], sql: '("v" >= 25)', log: '("v" BETWEEN 25 AND NULL)' },
    { value: [25, { exclusive: 25 }], rows: [], sql: '(("v" >= 25) AND ("v" < 25))' },
    { value: [{ exclusive: 25 }, { exclusive: 25 }], rows: [], sql: '(("v" > 25) AND ("v" < 25))' },
  ])('$value keeps $rows', ({ value, rows, sql, log }) => {
    expect(kept(value, NUMBERS)).toEqual(rows);
    expect(resolvePredicateSQL(interval(value))).toBe(sql);
    expect(executablePredicateSQL(interval(value))).toBe(sql);
    expect(mosaicDescriptorSQL('interval', 'v', value)).toBe(log ?? sql);
  });

  it('a fraction is written exactly in the statement an engine runs, as every bound is', () => {
    expect(executablePredicateSQL(interval([0.1, { exclusive: 0.3 }]))).toBe('(("v" >= 1e-1) AND ("v" < 3e-1))');
  });

  // CHANGED ON PURPOSE (one rule for two ends): a date end compared as TEXT; it is the moment it names now
  it('date ends: a string end is a moment, matches only moments, and is never a column', () => {
    const value = ['2026-01-01', { exclusive: '2026-02-01' }];
    expect(kept(value, ['2025-12-31', '2026-01-01', '2026-01-31', '2026-02-01', 20260115, '2026-01-31T23:59:59.999999Z', '2026-02-01T00:30:00+01:00'])).toEqual(['2026-01-01', '2026-01-31', '2026-01-31T23:59:59.999999Z', '2026-02-01T00:30:00+01:00']);
    expect(resolvePredicateSQL(interval(value))).toMatch(/ END\) >= 1767225600000000\) AND \(.* END\) < 1769904000000000\)\) END\)$/);
    expect(mosaicDescriptorSQL('interval', 'v', value)).toBe(`(("v" >= '2026-01-01') AND ("v" < '2026-02-01'))`);
    expect(kept([null, { exclusive: '2026-01-01' }], ['2025-12-31', '2026-01-01'])).toEqual(['2025-12-31']);
  });

  it('the log\'s byte is what the real mosaic-sql factories render for the same comparisons', () => {
    const v = column('v');
    expect(mosaicDescriptorSQL('interval', 'v', [20, { exclusive: 30 }])).toBe(String(and(gte(v, literal(20)), lt(v, literal(30)))));
    expect(mosaicDescriptorSQL('interval', 'v', [{ exclusive: 20 }, 30])).toBe(String(and(gt(v, literal(20)), lte(v, literal(30)))));
    expect(mosaicDescriptorSQL('interval', 'v', [{ exclusive: 20 }, null])).toBe(String(and(gt(v, literal(20)))));
    expect(mosaicDescriptorSQL('interval', 'v', ['a', { exclusive: 'b' }])).toBe(String(and(gte(v, literal('a')), lt(v, literal('b')))));
    expect(mosaicDescriptorSQL('cell', ['v', 'w'], [[20, { exclusive: 30 }], 'A'])).toBe(`((("v" >= 20) AND ("v" < 30)) AND ("w" IN ('A')))`);
  });

  it('a cell side that leaves an end out is tested and rendered the same way', () => {
    const cell = { kind: 'cell', fields: ['v', 'w'], value: [[20, { exclusive: 30 }], 'A'] } as const;
    const test = clauseMatcher(cell);
    expect([{ v: 20, w: 'A' }, { v: 30, w: 'A' }, { v: 25, w: 'B' }].map((row) => test(row))).toEqual([true, false, false]);
    expect(resolvePredicateSQL(cell)).toBe(`((("v" >= 20) AND ("v" < 30)) AND ("w" IN ('A')))`);
  });
});

describe('the wire reading', () => {
  it('carries a pair of readable ends verbatim, and reads a pair with an end the door refuses as cleared', () => {
    expect(clauseFromWire('interval', 'v', [20, { exclusive: 30 }])).toEqual(interval([20, { exclusive: 30 }]));
    expect(clauseFromWire('interval', 'v', [20, null])).toEqual(interval([20, null]));
    expect(clauseFromWire('interval', 'v', [20, { exclusive: 30, x: 1 }])).toEqual(interval(null));
    expect(clauseFromWire('interval', 'v', [{ exclusive: null }, 30])).toEqual(interval(null));
  });
});
