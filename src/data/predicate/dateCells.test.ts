/**
 * A `Date` CELL IS A MOMENT to every clause that compares one value: a point, a list, a cell side, a walk.
 * What a real DuckDB answers for the same clauses is in `../engineInvariant.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { deserializeLog } from '../../log/index.js';
import { clauseFromWire, dateTimeOf, matchesClause, type PredicateClause, type Row } from '../index.js';

const at = (text: string) => new Date(text);
const point = (value: unknown): PredicateClause => ({ kind: 'point', field: 'day', value });
const list = (values: readonly unknown[], exclude = false): PredicateClause => ({ kind: 'match', field: 'day', values, ...(exclude ? { exclude } : {}) });
const keeps = (cell: unknown, clause: PredicateClause) => matchesClause({ day: cell }, clause);

describe('the date a value names', () => {
  const FAR = new Date(Date.UTC(12000, 0, 1));
  const BEFORE = new Date(-70_000_000_000_000);
  it.each<[string, unknown, number | null]>([
    ['a Date', at('2026-03-01T10:00:00Z'), Date.UTC(2026, 2, 1, 10)],
    ['a plain day', '2026-03-01', Date.UTC(2026, 2, 1)],
    ['a day, a space and a time', '2026-03-01 10:00', Date.UTC(2026, 2, 1, 10)],
    ['another time zone', '2026-03-01T05:30:00-04:30', Date.UTC(2026, 2, 1, 10)],
    ['microseconds that are all zero', '2026-03-01T10:00:00.250000Z', Date.UTC(2026, 2, 1, 10, 0, 0, 250)],
    ['text finer than a millisecond', '2026-03-01T10:00:00.250001Z', null],
    ['a Date after the year 9999', FAR, FAR.getTime()],
    ['the text a record holds it as', FAR.toISOString(), FAR.getTime()],
    ['a Date before the year 1', BEFORE, BEFORE.getTime()],
    ['the text a record holds that one as', BEFORE.toISOString(), BEFORE.getTime()],
    ['a far year written another way', '+012000-01-01', null],
    ['a sign and a number', '-5', null],
    ['an invalid Date', new Date(NaN), null],
    ['a day its month does not have', '2026-02-30', null],
    ['words', 'March', null],
    ['a number', Date.UTC(2026, 2, 1), null],
    ['nothing', null, null],
  ])('%s', (_name, value, time) => expect(dateTimeOf(value)).toBe(time));
});

describe('a Date cell', () => {
  const cell = at('2026-03-01T00:00:00Z');
  const NAMES = [new Date(cell), cell.toISOString(), '2026-03-01', '2026-03-01T01:00:00+01:00'];
  const OTHERS = [at('2026-03-02T00:00:00Z'), '2026-03-02', String(cell), cell.getTime(), true, new Date(NaN)];

  it('is named by the same moment, in a point, a list, a cell side and a walk', () => {
    for (const value of NAMES) {
      expect(keeps(cell, point(value))).toBe(true);
      expect(keeps(cell, list(['other', value]))).toBe(true);
      expect(keeps(cell, list(['other', value], true))).toBe(false);
      expect(matchesClause({ day: cell, n: 1 }, { kind: 'cell', fields: ['day', 'n'], value: [value as string, 1] })).toBe(true);
      expect(matchesClause({ from: cell, to: 'b' }, { kind: 'neighbourhood', fields: ['from', 'to'], ids: [value, 'b'] })).toBe(true);
    }
    for (const value of OTHERS) {
      expect(keeps(cell, point(value))).toBe(false);
      expect(keeps(cell, list([value]))).toBe(false);
      expect(matchesClause({ day: cell, n: 1 }, { kind: 'cell', fields: ['day', 'n'], value: [value as string, 1] })).toBe(false);
      expect(matchesClause({ from: cell, to: 'b' }, { kind: 'neighbourhood', fields: ['from', 'to'], ids: [value, 'b'] })).toBe(false);
    }
  });

  it('is compared by its time at any year', () => {
    for (const time of [Date.UTC(12000, 0, 1), -70_000_000_000_000]) {
      for (const value of [new Date(time), new Date(time).toISOString()]) {
        expect(keeps(new Date(time), point(value))).toBe(true);
        expect(keeps(new Date(time), list([value]))).toBe(true);
        expect(keeps(new Date(time + 1), list([value]))).toBe(false);
      }
    }
  });

  it('is no value when it is invalid: kept by IS NULL and by no list', () => {
    const invalid = new Date(NaN);
    expect(keeps(invalid, point(null))).toBe(true);
    expect(keeps(cell, point(null))).toBe(false);
    expect(keeps(invalid, point(new Date(NaN)))).toBe(false);
    expect(keeps(invalid, list([invalid]))).toBe(false);
    expect(keeps(invalid, list(['2026-03-01'], true))).toBe(false);
    expect(keeps(invalid, list(['words']))).toBe(false);
  });
});

describe('any other cell stays strict', () => {
  it('compares a text cell as text, so no Date and no other spelling names it', () => {
    const text = '2026-03-01T00:00:00.000Z';
    expect(keeps(text, point(text))).toBe(true);
    for (const value of [at(text), '2026-03-01', '2026-03-01T00:00:00Z']) {
      expect(keeps(text, point(value))).toBe(false);
      expect(keeps(text, list([value]))).toBe(false);
      expect(keeps(text, list([value], true))).toBe(true);
    }
  });

  it('keeps a number, a lookalike object and an empty cell out', () => {
    const lookalike = Object.create(Date.prototype) as Date;
    for (const cell of [Date.UTC(2026, 2, 1), 1, lookalike, {}, null, undefined, NaN]) {
      expect(keeps(cell, point('2026-03-01'))).toBe(false);
      expect(keeps(cell, list(['2026-03-01', at('2026-03-01')]))).toBe(false);
    }
    expect(keeps(1, point('1'))).toBe(false);
    expect(keeps(NaN, point(null))).toBe(false);
  });
});

it('reads the moments of a list once, and only when a Date cell asks', () => {
  let reads = 0;
  const values = new Proxy(['2026-03-01', '2026-03-02'], { get: (target, name, self) => { if (name === '0') reads++; return Reflect.get(target, name, self) as unknown; } });
  expect(['a', 'b', 3].filter(cell => keeps(cell, list(values)))).toEqual([]);
  const before = reads;
  const days = Array.from({ length: 50 }, (_, day) => new Date(Date.UTC(2026, 2, day)));
  expect(days.filter(day => keeps(day, list(values))).map(day => day.getUTCDate())).toEqual([1, 2]);
  expect(reads - before).toBe(1);
});

it('agrees with the range from a moment to itself, over generated dates and spellings', () => {
  let state = 20261221;
  const next = (n: number) => Math.floor((state = (state * 48271) % 2147483647) / 2147483647 * n);
  const MOMENTS = Array.from({ length: 12 }, () => Date.UTC(1990 + next(60), next(12), 1 + next(28), next(24), next(60), next(3), next(3)));
  const spell = (time: number): unknown => {
    const iso = new Date(time).toISOString();
    return [new Date(time), iso, iso.replace('T', ' ').slice(0, -1), iso.replace('Z', '000Z'), new Date(time + 5_400_000).toISOString().replace('Z', '+01:30'), iso.replace('Z', '001Z')][next(6)];
  };
  for (let round = 0; round < 400; round++) {
    const value = spell(MOMENTS[next(12)]!);
    const cell = new Date(MOMENTS[next(12)]!);
    const range = keeps(cell, { kind: 'interval', field: 'day', value: [value, value] as never });
    expect(keeps(cell, point(value)), `${cell.toISOString()} and ${String(value)}`).toBe(range);
    expect(keeps(cell, list([value]))).toBe(range);
    expect(keeps(cell, list([value], true))).toBe(!range);
  }
});

/** What 11.1.0 wrote for a press on a date, a press that adds a second one, and a date left out: its own bytes. */
const RECORDED = String.raw`[{"id":"s1","parent":null,"viewId":"bar","actorMeta":{"actor":"user","label":"Sales by day"},"kind":"point","field":"day","value":"2026-03-01T00:00:00.000Z","clientViewIds":["bar"],"predicateSQL":"(\"day\" IN (DATE '2026-3-1'))","cause":{"requestedBy":"user","computedBy":"user"},"ts":0},{"id":"s2","parent":"s1","viewId":"bar","actorMeta":{"actor":"user","label":"Sales by day"},"kind":"match","field":"day","value":{"values":["2026-03-01T00:00:00.000Z","2026-03-02T09:30:00.250Z"]},"clientViewIds":["bar"],"predicateSQL":"((\"day\" IN (DATE '2026-3-1')) OR (\"day\" IN (epoch_ms(1772443800250))))","cause":{"requestedBy":"user","computedBy":"user"},"ts":1},{"id":"s3","parent":"s2","viewId":"bar","actorMeta":{"actor":"user","label":"Sales by day"},"kind":"match","field":"day","value":{"values":["2026-03-01T00:00:00.000Z"],"exclude":true},"clientViewIds":["bar"],"predicateSQL":"(NOT (\"day\" IN (DATE '2026-3-1')))","cause":{"requestedBy":"user","computedBy":"user"},"ts":2}]`;

it('finds the rows the acts 11.1.0 recorded name; the first two kept no row there, and the third kept every row', () => {
  const rows: Row[] = [
    { id: 'a', day: at('2026-03-01T00:00:00Z') }, { id: 'b', day: at('2026-03-01T00:00:00Z') },
    { id: 'c', day: at('2026-03-02T09:30:00.250Z') }, { id: 'd', day: at('2026-03-03T00:00:00Z') },
  ];
  const found = deserializeLog(RECORDED).map(({ kind, field, value }) => rows.filter(row => matchesClause(row, clauseFromWire(kind, field, value))).map(row => row['id']));
  expect(found).toEqual([['a', 'b'], ['a', 'b', 'c'], ['c', 'd']]);
});
