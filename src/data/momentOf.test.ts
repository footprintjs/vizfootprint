/**
 * ONE READER OF A DATE CELL (`./rangeEnd.ts` · `momentOf`): every place that
 * places, counts, bins, folds or windows a date asks it, and it is the rule a
 * range compares its ends by. So what a chart draws, counts and selects is one
 * reading, in every zone.
 *
 * The oracle is written out by hand and reads no zone: the moment a spelling
 * names, built from its parts with `Date.UTC`. Each zone test runs its answer
 * under three process zones and checks the zone really moved (a zone-less
 * date-time read by the machine's zone answers three different moments there).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { binLocator, binRange, equalWidthBins } from './bins.js';
import { boxSummary } from './boxSummary.js';
import { clauseMatcher } from './predicate.js';
import { instantOfValue, momentOf } from './rangeEnd.js';
import type { IntervalClause, Row } from './types.js';
import { temporal } from '../encoding/temporal.js';
import { describeTable } from './describeTable.js';

const ZONES = ['UTC', 'America/Los_Angeles', 'Asia/Kolkata'] as const;
const startZone = process.env['TZ'];
afterEach(() => {
  if (startZone === undefined) delete process.env['TZ'];
  else process.env['TZ'] = startZone;
});

/** The answer of `ask` in each of the three zones. */
function inZones<T>(ask: () => T): T[] {
  return ZONES.map((zone) => {
    process.env['TZ'] = zone;
    return ask();
  });
}

/** 1 January of the year 0, which `Date.UTC` would read as 1900. */
function yearZero(): Date {
  const at = new Date(0);
  at.setUTCFullYear(0, 0, 1);
  return at;
}

const kept = (range: unknown, values: readonly unknown[]): unknown[] =>
  values.filter((v) => clauseMatcher({ kind: 'interval', field: 'v', value: range as IntervalClause['value'] })({ v } as Row));

describe('the moment a cell names', () => {
  // [cell, the moment by hand]
  const NAMED: readonly (readonly [unknown, number])[] = [
    ['2020-01-05', Date.UTC(2020, 0, 5)],
    ['2020-01-05T10:30', Date.UTC(2020, 0, 5, 10, 30)],
    ['2020-01-05 10:30:15', Date.UTC(2020, 0, 5, 10, 30, 15)],
    ['2020-01-05T10:30:15.25Z', Date.UTC(2020, 0, 5, 10, 30, 15, 250)],
    ['2020-01-05T23:00:00-05:00', Date.UTC(2020, 0, 6, 4)],
    ['2020-01-05T10:30:15.123456+05:30', Date.UTC(2020, 0, 5, 5, 0, 15, 123)],
    ['2024-02-29', Date.UTC(2024, 1, 29)],
    [new Date(Date.UTC(2021, 6, 4, 12)), Date.UTC(2021, 6, 4, 12)],
  ];

  it.each(NAMED)('%j names the moment written out by hand, in every zone', (cell, ms) => {
    expect(inZones(() => momentOf(cell))).toEqual([ms, ms, ms]);
  });

  it.each(['Jan 5 2020', '2026/01/04', '2024-02-30', '2023-02-29', '5', '', '2020-01-05T24:00', ' 2020-01-05'])('%j names no moment', (text) => {
    expect(momentOf(text)).toBeNull();
  });

  it.each([5, null, undefined, true, {}, new Date(Number.NaN), new Date(Date.UTC(10000, 0, 1)), yearZero()])('%j names no moment: a number is never a date, and a Date only inside the years 0001 to 9999', (cell) => {
    expect(momentOf(cell)).toBeNull();
  });

  it('is the range reader, not a second rule: for 400 generated spellings it answers what `instantOfValue` answers, to the millisecond', () => {
    let seed = 7;
    const next = (n: number): number => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed % n;
    };
    const two = (n: number): string => String(n).padStart(2, '0');
    for (let i = 0; i < 400; i++) {
      // a day that may not exist (31 of every month), a time, a zone or none — some spellings no range reads
      const text = `${String(1990 + next(40))}-${two(1 + next(12))}-${two(1 + next(31))}${['', `T${two(next(24))}:${two(next(60))}`, ` ${two(next(24))}:${two(next(60))}:${two(next(60))}Z`, `T${two(next(25))}:00+0${String(next(9))}:30`][next(4)]!}`;
      const instant = instantOfValue(text);
      expect(momentOf(text)).toBe(instant === null ? null : instant.ms);
    }
  });

  it('a zone-less date-time is UTC: the process zone moves `Date.parse` (the old reading) and never this one', () => {
    const lenient = inZones(() => Date.parse('2020-01-05T10:00'));
    expect(new Set(lenient).size).toBe(3);
    expect(inZones(() => momentOf('2020-01-05T10:00'))).toEqual([Date.UTC(2020, 0, 5, 10), Date.UTC(2020, 0, 5, 10), Date.UTC(2020, 0, 5, 10)]);
  });
});

describe('a column that mixes ISO cells and `Jan 5 2020`: what is binned, counted and selected agree', () => {
  const COLUMN = ['2020-01-01', '2020-01-03', 'Jan 5 2020', '2020-01-07T12:00', '2020-01-09'];

  it('the bins count the four cells with a moment and none other; the full range keeps exactly those four', () => {
    const answers = inZones(() => {
      const bins = equalWidthBins(COLUMN, { buckets: 4 });
      const counted = bins.bins.reduce((n, b) => n + b.count, 0);
      const located = COLUMN.filter((v) => binLocator(bins)(v) !== null);
      const all = kept(binRange(bins.bins, 0, bins.bins.length - 1), COLUMN);
      return { edges: bins.bins.map((b) => [b.x0, b.x1]), counted, located, all };
    });
    expect(answers[1]).toEqual(answers[0]);
    expect(answers[2]).toEqual(answers[0]);
    const [{ counted, located, all, edges }] = answers as [(typeof answers)[0]];
    expect(counted).toBe(4);
    expect(located).toEqual(['2020-01-01', '2020-01-03', '2020-01-07T12:00', '2020-01-09']);
    expect(all).toEqual(located);
    expect(edges[0]).toEqual(['2020-01-01', '2020-01-03']);
  });

  it('each bar selects exactly the cells it counts, over zone-less date-times, in every zone', () => {
    const times = ['2020-01-05T22:00', '2020-01-05T23:30', '2020-01-06T00:30', '2020-01-06T05:00', '2020-01-06T09:59', '2020-01-06T10:00'];
    const answers = inZones(() => {
      const bins = equalWidthBins(times, { buckets: 3 });
      return bins.bins.map((b, i) => ({ count: b.count, selected: kept(binRange(bins.bins, i), times) }));
    });
    expect(answers[1]).toEqual(answers[0]);
    expect(answers[2]).toEqual(answers[0]);
    for (const bar of answers[0]!) expect(bar.selected.length).toBe(bar.count);
    expect(answers[0]!.map((bar) => bar.count)).toEqual([3, 1, 2]);
  });

  it('the box summary and the fold of a date domain skip the same cell', () => {
    const answers = inZones(() => [boxSummary(COLUMN)?.count, temporal(COLUMN)?.domain, temporal(['2020-01-05T23:00', '2020-01-05T22:00+00:00'])?.domain]);
    expect(answers[1]).toEqual(answers[0]);
    expect(answers[2]).toEqual(answers[0]);
    expect(answers[0]).toEqual([4, ['2020-01-01', '2020-01-09'], ['2020-01-05T22:00+00:00', '2020-01-05T23:00']]);
    expect(temporal(['Jan 5 2020', '2024-02-30'])).toBeUndefined();
  });

  it('a description reads a column of Dates by the same reader: a Date past the year 9999 is not in its extent', () => {
    const rows = [{ d: new Date(Date.UTC(2020, 0, 5)) }, { d: new Date(Date.UTC(2020, 0, 9)) }, { d: new Date(Date.UTC(10000, 0, 1)) }];
    const extent = describeTable(rows).columns.find((c) => c.name === 'd')?.extent;
    expect(extent).toEqual([new Date(Date.UTC(2020, 0, 5)), new Date(Date.UTC(2020, 0, 9))]);
  });
});
