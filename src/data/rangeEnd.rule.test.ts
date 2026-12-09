/**
 * THE ONE RULE FOR A RANGE'S TWO ENDS (`./rangeEnd.ts`): every refusal as a
 * value with its sentence, the one read of a caller's range, the comparison of
 * moments, both engines' arms over it, the port's judge, and the words for a
 * date-only end. Oracles are written out by hand.
 */
import { describe, expect, it } from 'vitest';
import { compareInstants, isoInstantOf, microsecondsOf, nanosecondsOf } from '../derive/dates.js';
import { DAY_START, copyCellValues, copyRange, instantOfValue, judgeNewRange, lowAboveHigh, newRangeIssue, readStoredRange, saysItsMoment, storedRangeIssue, type EndNames } from './rangeEnd.js';
import { clauseMatcher, resolvePredicateSQL } from './predicate.js';
import type { IntervalClause, Row } from './types.js';
import { SourceRegistry, builtinSelection, isRejection } from '../selection/index.js';
import { rangeWords } from '../session/orderedHistory/sentence/commitWords.js';

const interval = (value: unknown): IntervalClause => ({ kind: 'interval', field: 'v', value: value as IntervalClause['value'] });
const kept = (value: unknown, rows: readonly unknown[]): unknown[] => rows.filter((v) => clauseMatcher(interval(value))({ v } as Row));
const at = (iso: string): number => Date.parse(iso);

describe('a moment, read by the documented spellings only', () => {
  it.each([
    ['2020-01-05', at('2020-01-05T00:00:00Z'), 0],
    ['2020-01-05T10:30', at('2020-01-05T10:30:00Z'), 0],
    ['2020-01-05 10:30:15', at('2020-01-05T10:30:15Z'), 0],
    ['2020-01-05T10:30:15.5Z', at('2020-01-05T10:30:15.500Z'), 0],
    ['2020-01-05T10:30:15.123456+05:30', at('2020-01-05T05:00:15.123Z'), 456],
    ['2020-01-05T10:30-01:15', at('2020-01-05T11:45:00Z'), 0],
    ['2024-02-29', at('2024-02-29T00:00:00Z'), 0],
    ['0001-01-01', at('0001-01-01T00:00:00Z'), 0],
  ])('%s is the instant it names', (text, ms, us) => {
    expect(isoInstantOf(text)).toEqual({ ms, us });
  });

  it.each(['1', '0', 'Jan 5 2020', '2020-1-5', '2020/01/05', '2020-02-30', '2023-02-29', '0000-01-01', '2020-01-05T24:00', '2020-01-05T10:60', '2020-01-05t10:00', '2020-01-05Z', '2020-01-05T10:00:00.1234567', '2020-01-05T10:00+24:00', ' 2020-01-05', '+002020-01-05'])('%j is not one', (text) => {
    expect(isoInstantOf(text)).toBeNull();
  });

  it('two moments compare by milliseconds, then by the microseconds past them; a SQL literal is exact at any year', () => {
    expect(compareInstants({ ms: 1, us: 999 }, { ms: 2, us: 0 })).toBeLessThan(0);
    expect(compareInstants({ ms: 2, us: 1 }, { ms: 2, us: 0 })).toBeGreaterThan(0);
    expect(compareInstants({ ms: 2, us: 1 }, { ms: 2, us: 1 })).toBe(0);
    expect(microsecondsOf({ ms: 253402300799999, us: 999 })).toBe('253402300799999999');
    expect(microsecondsOf({ ms: -62135596800000, us: 0 })).toBe('-62135596800000000');
  });

  it('a value is a moment when it is a documented string or a real date inside the years one spells', () => {
    expect(instantOfValue('2020-01-05')).toEqual({ ms: at('2020-01-05'), us: 0 });
    expect(instantOfValue(new Date(at('2020-01-05T10:00:00Z')))).toEqual({ ms: at('2020-01-05T10:00:00Z'), us: 0 });
    expect(instantOfValue(new Date(Number.NaN))).toBeNull();
    expect(instantOfValue(new Date(Date.UTC(10000, 0, 1)))).toBeNull();
    expect(instantOfValue(20200105)).toBeNull();
  });
});

describe('every refusal is a value with its sentence', () => {
  const session: EndNames = (k) => `${k === 0 ? 'the low end' : 'the high end'} of the range`;
  it.each([
    [150, 'it is not a pair of two ends'],
    [[1, 2, 3], 'it is not a pair of two ends'],
    [[1], 'it is not a pair of two ends'],
    [[{ exclusive: 1, x: 2 }, 3], 'the low end: an end that leaves its value out is { exclusive: value } with no other key'],
    [[1, [2]], 'the high end: each bound of a range is one plain value, null for no bound, or { exclusive: value } to leave that value out — got an array'],
    [[undefined, 3], 'the low end: each bound of a range is one plain value, null for no bound, or { exclusive: value } to leave that value out — got nothing'],
    [[{ exclusive: 1, x: 2 }, 3], 'with no other key — got a record'],
    [[true, null], 'the low end holds true, which is neither a number nor an ISO date string'],
    [[1, '2020-01-05'], 'one end is a number and the other a date string'],
    [[null, null], 'both ends are null'],
    [[Number.NaN, 3], 'the low end is not a number (NaN) — an end is a finite number, or null for no bound on that side'],
    [[1, Number.POSITIVE_INFINITY], 'the high end is infinite (Infinity) — a bound is a finite number, with null for no bound on that side: [1, null] reads "at least 1"'],
    [[Number.NEGATIVE_INFINITY, { exclusive: 3 }], 'the low end is infinite (-Infinity) — a bound is a finite number, with null for no bound on that side: [null, { exclusive: 3 }] reads "less than 3"'],
    [[{ exclusive: 1 }, Number.POSITIVE_INFINITY], 'the high end is infinite (Infinity) — a bound is a finite number, with null for no bound on that side: [{ exclusive: 1 }, null] reads "more than 1"'],
    [[1e400, null], 'the low end is infinite (Infinity) — a bound is a finite number, with null for no bound on that side'],
    [['Jan 5 2020', null], 'the low end is "Jan 5 2020", which is not a date this library reads — write it in ISO 8601, for example "2020-01-05" or "2020-01-05T10:30:00Z"'],
    [[new Date(Date.UTC(10000, 0, 1)), null], 'the low end is a date outside the years 0001 to 9999'],
    [[5, 2], 'the low end (5) is above the high end (2) — a range runs from its low end up to its high end; swap them'],
    [['2020-01-05T01:00:00+02:00', '2020-01-04T22:00:00Z'], 'the low end ("2020-01-05T01:00:00+02:00") is above the high end ("2020-01-04T22:00:00Z")'],
    [[new Date(Date.UTC(2020, 0, 6)), new Date(Date.UTC(2020, 0, 5))], 'the low end (2020-01-06T00:00:00.000Z) is above the high end (2020-01-05T00:00:00.000Z)'],
  ])('%j: %s', (range, says) => {
    expect(judgeNewRange(range)).toContain(says);
  });

  it('a bigint end says what it is', () => {
    expect(judgeNewRange([10n, 20n])).toBe('the low end: each bound of a range is one plain value, null for no bound, or { exclusive: value } to leave that value out — got a bigint');
  });

  it('a new act\'s rule asked of a pair no door takes says why', () => {
    expect(newRangeIssue('1..3')).toBe('it is not a pair of two ends');
    expect(newRangeIssue([1, { exclusive: 2, x: 1 }])).toBe('the high end: an end that leaves its value out is { exclusive: value } with no other key — got a record');
  });

  it('a door names the ends in its own words; the rule is the same', () => {
    expect(judgeNewRange([5, 2], session)).toBe('the low end of the range (5) is above the high end of the range (2) — a range runs from its low end up to its high end; swap them');
    expect(newRangeIssue([5, 2])).toBe(judgeNewRange([5, 2]));
  });

  it.each([
    [[3, 3]],
    [[3, { exclusive: 3 }]],
    [['2020-01-05', '2020-01-05T00:00:00Z']],
    [['2020-01-05T00:30:00+01:00', '2020-01-05']],
    [[null, 3]],
    [[{ exclusive: new Date(0) }, null]],
  ])('%j is a range every door takes (equal ends keep their meaning)', (range) => {
    expect(judgeNewRange(range)).toBeNull();
  });
});

describe('the caller\'s range is read once, as data, and copied', () => {
  it('each slot is asked for once; the copy holds nothing of the caller\'s', () => {
    const asked: PropertyKey[] = [];
    const marker = { exclusive: new Date(0) };
    const range = new Proxy([1, marker] as unknown[], {
      getOwnPropertyDescriptor: (target, key) => (asked.push(key), Reflect.getOwnPropertyDescriptor(target, key)),
    });
    const copy = copyRange(range);
    expect(asked.filter((k) => k === '0' || k === '1')).toEqual(['0', '1']);
    expect(copy).toEqual({ ok: true, range: [1, { exclusive: new Date(0) }] });
    if (!copy.ok) return;
    expect(copy.range[1]).not.toBe(marker);
    expect((copy.range[1] as { exclusive: Date }).exclusive).not.toBe(marker.exclusive);
    expect(copyRange(['2020-01-05', null])).toEqual({ ok: true, range: ['2020-01-05', null] });
  });

  it.each([
    ['a getter', Object.defineProperty([1, 2], 1, { get: () => 2 }), 'range[1] is a getter, not a value — it is read as data'],
    ['a key that is not an end', Object.assign([1, 2], { extra: 3 }), 'the range holds "extra", which is not an end — it holds ends only'],
    ['a trap that throws', new Proxy([1, 2], { getOwnPropertyDescriptor: () => { throw new Error('no'); } }), 'the range could not be read: reading it threw'],
    ['a length that moves', new Proxy([1, 2], { ownKeys: () => ['length'], getOwnPropertyDescriptor: (t, k) => (k === 'length' ? { value: 0, writable: true, enumerable: false, configurable: false } : Reflect.getOwnPropertyDescriptor(t, k)) }), 'it is not a pair of two ends'],
    ['a length that grows', new Proxy([1, 2], { getOwnPropertyDescriptor: (t, k) => (k === 'length' ? { value: 3, writable: true, enumerable: false, configurable: false } : Reflect.getOwnPropertyDescriptor(t, k)) }), 'it is not a pair of two ends'],
    ['a marker that is not one', [{ exclusive: 1, x: 1 }, 2], 'the low end: an end that leaves its value out is { exclusive: value } with no other key'],
    ['a value that is no end at all', [Symbol('x'), 2], 'the low end: each bound of a range is one plain value'],
    ['a length that shrinks between reads', (() => {
      let reads = 0;
      return new Proxy([1, 2], {
        getOwnPropertyDescriptor: (t, k) => (k === 'length' ? { value: reads++ === 0 ? 2 : 1, writable: true, enumerable: false, configurable: false } : Reflect.getOwnPropertyDescriptor(t, k)),
        ownKeys: () => ['0', 'length'],
      });
    })(), 'it is not a pair of two ends'],
    ['a revoked Proxy', (() => { const r = Proxy.revocable([1, 2], {}); r.revoke(); return r.proxy; })(), 'the range could not be read: reading it threw'],
  ])('%s is a refusal, never a throw', (_, range, says) => {
    const copy = copyRange(range);
    expect(copy.ok).toBe(false);
    if (!copy.ok) expect(copy.issue).toContain(says);
    expect(judgeNewRange(range)).toContain(says);
  });
});

describe('the engines read moments as moments', () => {
  it('a range of moments keeps the rows whose moment lies inside it, whatever their spelling, and a real date too', () => {
    const rows = ['2020-01-05', '2020-01-05 06:00', '2020-01-05T20:00:00-05:00', '2020-01-06T00:30:00+01:00', new Date(at('2020-01-05T12:00:00Z')), 'Jan 5 2020', 7];
    expect(kept(['2020-01-05T06:00:00Z', '2020-01-05T23:30:00Z'], rows)).toEqual(['2020-01-05 06:00', '2020-01-06T00:30:00+01:00', rows[4]]);
    expect(kept([{ exclusive: '2020-01-05' }, null], rows)).toEqual(['2020-01-05 06:00', '2020-01-05T20:00:00-05:00', '2020-01-06T00:30:00+01:00', rows[4]]);
    expect(kept([null, { exclusive: '2020-01-05 06:00' }], rows)).toEqual(['2020-01-05']);
  });

  it('a stored range is read as it was written: text as text, [null, null] as every row, anything else no row', () => {
    const rows = [1, 2, 3, 'apple', 'banana', 'cherry', '2020-01-05', true, new Date(0)];
    expect(kept(['apple', 'banana'], rows)).toEqual(['apple', 'banana']);
    expect(kept([{ exclusive: 'apple' }, 'cherry'], rows)).toEqual(['banana', 'cherry']);
    expect(kept(['Jan 5 2020', null], rows)).toEqual(['apple', 'banana', 'cherry']);
    expect(kept([null, { exclusive: 'apricot' }], rows)).toEqual(['apple', '2020-01-05']);
    expect(kept([null, null], rows)).toEqual(rows);
    expect(resolvePredicateSQL(interval([null, null]))).toBe('(TRUE)');
    for (const value of [[Number.NaN, 3], [1, '2020-01-05'], [true, false], [false, true], [1, new Date(0)], [new Date(0), 'apple'], [{ exclusive: 1, x: 1 }, 2], [[1], 2], 'x']) {
      expect(kept(value, rows)).toEqual([]);
      expect(resolvePredicateSQL(interval(value))).toBe('(FALSE)');
    }
    expect(kept([3, 1], rows)).toEqual([]);
    expect(resolvePredicateSQL(interval(['apple', 'banana']))).toBe(`((CASE WHEN typeof("v") = 'VARCHAR' THEN CAST("v" AS VARCHAR) END) BETWEEN 'apple' AND 'banana')`);
    expect(resolvePredicateSQL(interval([{ exclusive: 'apple' }, null]))).toBe(`((CASE WHEN typeof("v") = 'VARCHAR' THEN CAST("v" AS VARCHAR) END) > 'apple')`);
  });

  it('what a stored range reads as, each end as read', () => {
    expect(readStoredRange([1, { exclusive: 3 }])).toEqual({ reads: 'number', lo: { value: 1, exclusive: false, at: 1 }, hi: { value: 3, exclusive: true, at: 3 } });
    expect(readStoredRange([null, '2020-01-05'])).toEqual({ reads: 'instant', lo: null, hi: { value: '2020-01-05', exclusive: false, at: { ms: at('2020-01-05'), us: 0 } } });
    expect(readStoredRange(['Jan 5 2020', '2020-12-31'])).toEqual({ reads: 'text', lo: { value: 'Jan 5 2020', exclusive: false, at: 'Jan 5 2020' }, hi: { value: '2020-12-31', exclusive: false, at: '2020-12-31' } });
    expect(readStoredRange([null, null])).toEqual({ reads: 'every' });
    expect(readStoredRange([3, Number.POSITIVE_INFINITY])).toEqual({ reads: 'nothing' });
    expect(readStoredRange('1..3')).toEqual({ reads: 'malformed', issue: 'it is not a pair of two ends' });
    expect(readStoredRange([1, 2, 3])).toEqual({ reads: 'malformed', issue: 'it is not a pair of two ends' });
    expect(storedRangeIssue([1, { exclusive: 3, extra: true }])).toMatch(/^the high end: .*no other key — got a record$/);
    expect(storedRangeIssue([1, { exclusive: { exclusive: 3 } }])).toMatch(/^the high end: an end that leaves its value out holds one plain value .* — got a record$/);
    for (const stored of [[3, 1], [null, null], ['apple', 'banana'], [true, false], [Number.NaN, 3]]) expect(storedRangeIssue(stored)).toBeNull();
  });

  it('the SQL of a range of moments: one comparison per end, BETWEEN for two kept ends, in whole microseconds', () => {
    const lo = microsecondsOf(isoInstantOf('2020-01-05')!);
    const hi = microsecondsOf(isoInstantOf('2020-01-06T00:00:00.000001Z')!);
    expect(lo).toBe('1578182400000000');
    expect(hi).toBe('1578268800000001');
    // every column but a TIMESTAMP_NS one, in whole microseconds
    expect(resolvePredicateSQL(interval(['2020-01-05', '2020-01-06T00:00:00.000001Z']))).toMatch(new RegExp(` END\\) BETWEEN ${lo} AND ${hi}\\) END\\)$`));
    expect(resolvePredicateSQL(interval([{ exclusive: '2020-01-05' }, '2020-01-06T00:00:00.000001Z']))).toMatch(new RegExp(` END\\) > ${lo}\\) AND \\(.* END\\) <= ${hi}\\)\\) END\\)$`));
    expect(resolvePredicateSQL(interval([null, { exclusive: '2020-01-05' }]))).toMatch(new RegExp(` ELSE \\(\\(CASE typeof\\("v"\\) WHEN 'VARCHAR' .* END\\) < ${lo}\\) END\\)$`));
    // a TIMESTAMP_NS column, the same ends in nanoseconds: the same digits and three zeros; an infinite cell reads NULL first
    const NS_CELL = '\\(CASE WHEN isfinite\\(TRY_CAST\\("v" AS TIMESTAMP_NS\\)\\) THEN epoch_ns\\(TRY_CAST\\("v" AS TIMESTAMP_NS\\)\\) END\\)';
    expect(nanosecondsOf(isoInstantOf('2020-01-05')!)).toBe(`${lo}000`);
    expect(nanosecondsOf(isoInstantOf('1969-12-31T23:59:59.999999Z')!)).toBe('-1000');
    expect(nanosecondsOf(isoInstantOf('1970-01-01')!)).toBe('0');
    expect(nanosecondsOf(isoInstantOf('9999-12-31T23:59:59.999999Z')!)).toBe('253402300799999999000');
    expect(resolvePredicateSQL(interval(['2020-01-05', '2020-01-06T00:00:00.000001Z']))).toMatch(new RegExp(`^\\(CASE typeof\\("v"\\) WHEN 'TIMESTAMP_NS' THEN \\(${NS_CELL} BETWEEN ${lo}000 AND ${hi}000\\) ELSE `));
    expect(resolvePredicateSQL(interval([null, { exclusive: '2020-01-05' }]))).toMatch(new RegExp(`^\\(CASE typeof\\("v"\\) WHEN 'TIMESTAMP_NS' THEN \\(${NS_CELL} < ${lo}000\\) ELSE `));
  });
});

describe('a selection port lands every range a door could have written, and refuses only a malformed one, in words', () => {
  const reg = new SourceRegistry();
  const source = reg.register('A', { actor: 'user' });
  const cause = { requestedBy: 'user', computedBy: 'user' } as const;
  it.each([
    [{ kind: 'interval', source, field: 'amount', value: [20, 10], cause }],
    [{ kind: 'interval', source, field: 'amount', value: [null, null], cause }],
    [{ kind: 'interval', source, field: 'amount', value: ['apple', 'banana'], cause }],
    [{ kind: 'cell', source, fields: ['amount', 'kind'], value: [['Jan 5 2020', null], 'A'], cause }],
  ] as const)('%j lands, as a record holds it', (spec) => {
    expect(isRejection(builtinSelection().clause(spec as never))).toBe(false);
  });

  it.each([
    [{ kind: 'interval', source, field: 'amount', value: [1, { exclusive: 3, extra: true }], cause }, 'an interval on "amount": the high end: an end that leaves its value out is { exclusive: value } with no other key — got a record'],
    [{ kind: 'cell', source, fields: ['amount', 'kind'], value: ['A', [1, { exclusive: { exclusive: 3 } }]], cause }, 'the y side of a cell on "kind": the high end: an end that leaves its value out holds one plain value'],
  ] as const)('%j is refused in words', (spec, says) => {
    const minted = builtinSelection().clause(spec as never);
    expect(isRejection(minted)).toBe(true);
    if (isRejection(minted)) expect(minted).toMatchObject({ reason: 'unsupported-shape' });
    if (isRejection(minted)) expect(minted.detail).toContain(says);
  });

  it('a cleared range and a cleared cell have no ends to judge', () => {
    expect(isRejection(builtinSelection().clause({ kind: 'interval', source, field: 'amount', value: null, cause }))).toBe(false);
    expect(isRejection(builtinSelection().clause({ kind: 'cell', source, fields: ['amount', 'kind'], value: null, cause }))).toBe(false);
  });
});

describe('the words for a date-only end', () => {
  it('the moment is spelled one way', () => {
    expect(DAY_START).toBe('00:00 UTC');
  });

  // DOES THIS END SAY ITS MOMENT? Asked of the range and the position; the end's value is printed by the caller
  it.each([
    { name: 'a kept high day', range: [null, '2026-05-31'], at: 1, says: true },
    { name: 'a kept high day beside a kept low day', range: ['2026-05-01', '2026-05-31'], at: 1, says: true },
    { name: 'a low day left out', range: [{ exclusive: '2026-01-01' }, null], at: 0, says: true },
    { name: 'a low day left out, beside a day', range: [{ exclusive: '2026-01-01' }, { exclusive: '2026-02-01' }], at: 0, says: true },
    { name: 'a kept low day', range: ['2026-01-01', null], at: 0, says: false },
    { name: 'a kept low day beside a later day', range: ['2026-05-01', '2026-05-31'], at: 0, says: false },
    { name: 'a kept low day beside a day left out', range: ['2026-01-01', { exclusive: '2026-02-01' }], at: 0, says: false },
    { name: 'a high day left out', range: [null, { exclusive: '2026-05-31' }], at: 1, says: false },
    { name: 'a high day left out, beside a kept day', range: ['2026-01-01', { exclusive: '2026-02-01' }], at: 1, says: false },
    // beside an end that names a time of day, every date-only end says its moment
    { name: 'a kept low day beside a time of day', range: ['2026-01-01', '2026-01-02T10:00:00Z'], at: 0, says: true },
    { name: 'a kept low day beside a time of day left out', range: ['2026-01-01', { exclusive: '2026-01-02 10:00' }], at: 0, says: true },
    { name: 'a high day left out beside a time of day', range: ['2026-01-01T18:00:00Z', { exclusive: '2026-01-03' }], at: 1, says: true },
    // one day, both ends kept, is one moment: both ends say it
    { name: 'the low end of one day kept twice', range: ['2026-05-31', '2026-05-31'], at: 0, says: true },
    { name: 'the high end of one day kept twice', range: ['2026-05-31', '2026-05-31'], at: 1, says: true },
    { name: 'the low end of one day, its high end left out', range: ['2026-05-31', { exclusive: '2026-05-31' }], at: 0, says: false },
    { name: 'the high end of one day, left out', range: ['2026-05-31', { exclusive: '2026-05-31' }], at: 1, says: false },
    // an end that names its own time adds nothing
    { name: 'a kept high end that names its time', range: [null, '2026-05-31T10:00:00Z'], at: 1, says: false },
    { name: 'a low end left out that names its time', range: [{ exclusive: '2026-05-31 10:00' }, null], at: 0, says: false },
    { name: 'the time of day beside a day', range: ['2026-01-01', '2026-01-02T10:00:00Z'], at: 1, says: false },
    // no moment is compared in these, so none is said
    { name: 'a kept high number', range: [null, 30], at: 1, says: false },
    { name: 'a low number left out', range: [{ exclusive: 20 }, null], at: 0, says: false },
    { name: 'an absent end', range: [null, '2026-05-31'], at: 0, says: false },
    { name: 'a day in a range compared as text', range: ['2026-13-45', '2026-05-31'], at: 1, says: false },
    { name: 'a day that does not exist', range: [null, '2026-02-30'], at: 1, says: false },
    { name: 'a day beside a number', range: [{ exclusive: '2026-05-31' }, 7], at: 0, says: false },
    { name: 'no bound', range: [null, null], at: 1, says: false },
    { name: 'a pair the engines read as malformed', range: [undefined, '2026-05-31'], at: 1, says: false },
  ] as const)('$name $range, end $at: $says', ({ range, at, says }) => {
    expect(saysItsMoment(range, at)).toBe(says);
  });

  it('a day in a range compared as text, or beside a number, is said as written: no moment is compared there', () => {
    expect(rangeWords(['2026-13-45', '2026-05-31'], String)).toBe('2026-13-45 – 2026-05-31 (compared as text; keeps no row: the low end is above the high end)');
    expect(rangeWords(['2026-05-31', 'x'], String)).toBe('2026-05-31 – x (compared as text)');
    expect(rangeWords([{ exclusive: '2026-05-31' }, 7], String)).toBe('after 2026-05-31, up to 7 (keeps no row: the ends are of two kinds)');
  });

  // CHANGED ON PURPOSE (a date-only end says its moment, in one spelling): the kept high end said "2020-01-05 00:00"
  // beside a time of day and "2020-01-05" beside a day; a date-only end beside a time of day said "00:00" with no
  // "UTC". Every date-only end that gains its moment says "00:00 UTC".
  it('a range\'s words say it, so "up to the 5th" cannot be read as the whole of the 5th', () => {
    expect(rangeWords(['2020-01-04T18:00:00Z', '2020-01-05'], String)).toBe('2020-01-04T18:00:00Z – 2020-01-05 00:00 UTC');
    expect(rangeWords(['2020-01-04 18:00', { exclusive: '2020-01-06' }], String)).toBe('from 2020-01-04 18:00, before 2020-01-06 00:00 UTC');
    expect(rangeWords(['2020-01-05', '2020-01-06T18:00:00Z'], String)).toBe('2020-01-05 00:00 UTC – 2020-01-06T18:00:00Z');
    expect(rangeWords(['2020-01-01', '2020-01-05'], String)).toBe('2020-01-01 – 2020-01-05 00:00 UTC');
  });

  // one day, both ends kept: the range is that one moment, and is said as one
  it('two kept ends that are one day are one moment, said once', () => {
    expect(rangeWords(['2026-05-31', '2026-05-31'], String)).toBe('2026-05-31 00:00 UTC');
    const test = clauseMatcher({ kind: 'interval', field: 'v', value: ['2026-05-31', '2026-05-31'] });
    expect(['2026-05-30T23:59:59.999999Z', '2026-05-31', '2026-05-31T00:00:00Z', '2026-05-31T00:00:00.000001Z', '2026-05-31T10:00:00Z'].map((v) => test({ v } as Row))).toEqual([false, true, true, false, false]);
    // every other pair of equal ends keeps its words
    expect(rangeWords([5, 5], String)).toBe('5 – 5');
    expect(rangeWords(['2026-05-31T10:00:00Z', '2026-05-31T10:00:00Z'], String)).toBe('2026-05-31T10:00:00Z – 2026-05-31T10:00:00Z');
    expect(rangeWords(['2026-05-31', '2026-05-31T00:00:00Z'], String)).toBe('2026-05-31 00:00 UTC – 2026-05-31T00:00:00Z');
    expect(rangeWords(['2026-05-31', { exclusive: '2026-05-31' }], String)).toBe('from 2026-05-31, before 2026-05-31');
  });

  // THE FORMATTER IS HANDED THE END'S VALUE, AS WRITTEN: whatever the words add stands outside it
  it('say receives each end as recorded, never the words added to it', () => {
    const RANGES: readonly (readonly [unknown, unknown])[] = [
      [null, '2027-02-01'],
      ['2027-01-01', '2027-02-01'],
      [{ exclusive: '2027-01-01' }, null],
      [{ exclusive: '2027-01-01' }, { exclusive: '2027-02-01' }],
      ['2027-01-01', '2027-01-02T10:00:00Z'],
      ['2027-01-01T10:00:00Z', { exclusive: '2027-02-01' }],
      ['2027-02-01', '2027-02-01'],
      ['banana', 'apple'],
      [3, 1],
      [1, '2027-01-01'],
    ];
    for (const range of RANGES) {
      const handed: unknown[] = [];
      const words = rangeWords(range, (value) => { handed.push(value); return `D(${value})`; })!;
      const values = range.filter((end) => end !== null).map((end) => (typeof end === 'object' ? (end as { exclusive: unknown }).exclusive : end));
      // every value handed is an end's own value; one moment said once hands its value once
      for (const value of handed) expect(values, JSON.stringify(range)).toContain(value);
      expect(new Set(handed), JSON.stringify(range)).toEqual(new Set(values));
      // and the added words stand outside the formatter's
      expect(words, JSON.stringify(range)).not.toMatch(/D\([^)]*(UTC|compared|keeps)/);
    }
    expect(rangeWords([null, '2027-02-01'], (v) => `D(${v})`)).toBe('up to D(2027-02-01) 00:00 UTC');
    expect(rangeWords(['2027-01-01', '2027-02-01'], (v) => `D(${v})`)).toBe('D(2027-01-01) – D(2027-02-01) 00:00 UTC');
    expect(rangeWords([{ exclusive: '2027-01-01' }, null], (v) => `D(${v})`)).toBe('after D(2027-01-01) 00:00 UTC');
    expect(rangeWords(['2027-02-01', '2027-02-01'], (v) => `D(${v})`)).toBe('D(2027-02-01) 00:00 UTC');
  });
});

describe('the cell door reads its two sides once, as data', () => {
  const names: EndNames = (k) => `${k === 0 ? 'the low end' : 'the high end'} of the range`;
  it('each side is asked for once and copied; a range side is a range copy', () => {
    const asked: PropertyKey[] = [];
    const side = new Proxy([2, 4] as unknown[], { getOwnPropertyDescriptor: (t, k) => (asked.push(`side:${String(k)}`), Reflect.getOwnPropertyDescriptor(t, k)) });
    const values = new Proxy([side, new Date(0)] as unknown[], { getOwnPropertyDescriptor: (t, k) => (asked.push(`values:${String(k)}`), Reflect.getOwnPropertyDescriptor(t, k)) });
    const copy = copyCellValues(values, names);
    expect(copy).toEqual({ ok: true, values: [[2, 4], new Date(0)] });
    expect(asked.filter((k) => /:[01]$/.test(String(k)))).toEqual(['values:0', 'values:1', 'side:0', 'side:1']);
    if (copy.ok) expect(copy.values[0]).not.toBe(side);
  });

  it('no trap but the ones that read data is ever asked: a throwing get or has changes nothing', () => {
    const quiet = (trap: 'get' | 'has') => new Proxy([2, 3], { [trap]: () => { throw new Error('no'); } });
    expect(copyCellValues([quiet('get'), quiet('has')], names)).toEqual({ ok: true, values: [[2, 3], [2, 3]] });
    expect(copyRange(quiet('get'))).toEqual({ ok: true, range: [2, 3] });
  });

  const revoked = Proxy.revocable([1, 2], {});
  revoked.revoke();
  const throwing = (trap: keyof ProxyHandler<object>) => new Proxy([1, 2], { [trap]: () => { throw new Error('no'); } });
  it.each([
    ['a side that is a record', [{}, 1], 'each side of a cell is one plain value or a [low, high] pair of range ends — got a record'],
    ['a side holding a bad end', [[1, {}], 1], 'each side of a cell is one plain value or a [low, high] pair of range ends — got an array'],
    ['a side that is nothing', [1, undefined], 'each side of a cell is one plain value or a [low, high] pair of range ends — got nothing'],
    ['a getter side', Object.defineProperty([1, 2], 1, { get: () => 2 }), 'values[1] is a getter, not a value — it is read as data'],
    ['a getter end', [Object.defineProperty([2, 3], 1, { get: () => 4 }), 1], 'the x side: range[1] is a getter, not a value — it is read as data'],
    ['a getter end on the y side', [1, Object.defineProperty([2, 3], 0, { get: () => 4 })], 'the y side: range[0] is a getter, not a value — it is read as data'],
    ['one side', [1], "a cell's value is a pair, [x side, y side]"],
    ['not a list', 'x', "the cell's value is not a list"],
    ['a revoked values', revoked.proxy, "the cell's value could not be read: reading it threw"],
    ['a revoked side', [revoked.proxy, 1], "the cell's value could not be read: reading it threw"],
    ['a values trap: getOwnPropertyDescriptor', throwing('getOwnPropertyDescriptor'), "the cell's value could not be read: reading it threw"],
    ['a values trap: ownKeys', throwing('ownKeys'), "the cell's value could not be read: reading it threw"],
    ['a values trap: getPrototypeOf', throwing('getPrototypeOf'), "the cell's value could not be read: reading it threw"],
    ['a side trap: getOwnPropertyDescriptor', [throwing('getOwnPropertyDescriptor'), 1], 'the x side: the range could not be read: reading it threw'],
  ])('%s is a refusal, never a throw', (_, values, says) => {
    const copy = copyCellValues(values, names);
    expect(copy.ok).toBe(false);
    if (!copy.ok) expect(copy.issue).toContain(says);
  });
});

describe('is the low end above the high end, by the comparison the range reads as', () => {
  it.each([
    { name: 'numbers', range: [3, 1], reads: 'number', above: true },
    { name: 'numbers in order', range: [1, 3], reads: 'number', above: false },
    { name: 'equal numbers, one left out (a door admits it; it keeps nothing and is not out of order)', range: [5, { exclusive: 5 }], reads: 'number', above: false },
    { name: 'a number with no high end', range: [3, null], reads: 'number', above: false },
    { name: 'a number with no low end', range: [null, 3], reads: 'number', above: false },
    { name: 'moments', range: ['2020-12-31', '2020-01-05'], reads: 'instant', above: true },
    { name: 'moments a microsecond apart', range: ['2020-01-05T00:00:00.000001Z', '2020-01-05'], reads: 'instant', above: true },
    { name: 'one moment spelled two ways', range: ['2020-01-05T01:00:00+01:00', '2020-01-05'], reads: 'instant', above: false },
    { name: 'moments in order', range: ['2020-01-05', '2020-12-31'], reads: 'instant', above: false },
    { name: 'a moment with no high end', range: ['2020-01-05', null], reads: 'instant', above: false },
    { name: 'a moment with no low end', range: [null, { exclusive: '2020-01-05' }], reads: 'instant', above: false },
    { name: 'text', range: ['banana', 'apple'], reads: 'text', above: true },
    { name: 'text in order', range: ['apple', 'banana'], reads: 'text', above: false },
    { name: 'text with no high end', range: ['Jan 5 2020', null], reads: 'text', above: false },
    { name: 'text with no low end', range: [null, 'Jan 5 2020'], reads: 'text', above: false },
    { name: 'a number beside text', range: [9, 'a'], reads: 'nothing', above: false },
    { name: 'no bound', range: [null, null], reads: 'every', above: false },
    { name: 'boolean ends', range: [true, false], reads: 'nothing', above: false },
    { name: 'a marker that holds nothing', range: [{ exclusive: null }, 3], reads: 'malformed', above: false },
  ] as const)('$name $range: reads as $reads, above = $above', ({ range, reads, above }) => {
    const read = readStoredRange(range);
    expect(read.reads).toBe(reads);
    expect(lowAboveHigh(read)).toBe(above);
    // the row test agrees: a range with its low end above its high end keeps no cell, its own ends included
    if (above) {
      const test = clauseMatcher({ kind: 'interval', field: 'v', value: range as unknown as IntervalClause['value'] });
      expect(range.map((end) => test({ v: end } as Row))).toEqual([false, false]);
    }
  });
});
