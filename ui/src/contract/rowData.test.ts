/**
 * | case                                             | answer                                    |
 * |--------------------------------------------------|-------------------------------------------|
 * | the same rows again                              | the kept data, nothing derived, built     |
 * | a new array of the same rows                     | the kept data                             |
 * | a row pushed onto the array                      | derived again                             |
 * | a row taken off it                               | derived again                             |
 * | a cell edited where it stands                    | derived again                             |
 * | a cell deleted, or set to `undefined` from absent| derived again                             |
 * | the rows put in another order                    | derived again                             |
 * | a row replaced by an equal one                   | derived again (another row object)        |
 * | a cell under a field the mark does not read      | the kept data                             |
 * | a `Date` cell moved where it stands              | derived again                             |
 * | an object cell whose text changed                | derived again                             |
 * | an object cell that cannot be read               | derived again on every call               |
 * | another reading (a re-encode)                    | derived again, and the old one let go     |
 * | two marks of one owner, two owners               | each keeps its own                        |
 * | more marks than are kept                         | the oldest is let go                      |
 */
import { describe, expect, it } from 'vitest';
import { perRows, type RowReading } from './rowData.js';

/** A row the host may change where it stands. */
type Row = Record<string, unknown>;

/** A mark asking for its rows' `n` cells, and how often it derived. */
function asker(rows: Row[], fields: readonly string[] = ['id', 'n'], more: Partial<RowReading> = {}) {
  const asked = { owner: {}, mark: 'point ', reading: 'r', rows, fields, ...more };
  let derived = 0;
  const ask = (over: Partial<RowReading> = {}): readonly unknown[] => perRows({ ...asked, ...over }, () => { derived += 1; return rows.map((r) => r['n']); });
  return { ask, derived: (): number => derived, asked };
}

describe('perRows: a derivation kept while the rows read the same', () => {
  it('derives once for rows that read the same, and builds nothing to find that out', () => {
    let reads = 0;
    const rows: Row[] = [0, 1, 2].map((n) => Object.defineProperty({ id: `r${String(n)}` }, 'n', { get: () => { reads += 1; return n; }, enumerable: true }) as Row);
    const { ask, derived } = asker(rows);
    const first = ask();
    const after = reads;
    expect(ask()).toBe(first);
    expect(derived()).toBe(1);
    // one read a row to compare, none to derive
    expect(reads - after).toBe(3);
  });

  it('hands a new array of the same rows the data it had', () => {
    const rows: Row[] = [{ id: 'a', n: 1 }, { id: 'b', n: 2 }];
    const { ask, derived } = asker(rows);
    expect(ask({ rows: [...rows] })).toBe(ask());
    expect(derived()).toBe(1);
  });

  it.each<[string, (rows: Row[]) => void]>([
    ['a row pushed onto the array', (rows) => { rows.push({ id: 'c', n: 3 }); }],
    ['a row taken off it', (rows) => { rows.pop(); }],
    ['a cell edited where it stands', (rows) => { rows[1]!['n'] = 9; }],
    ['a cell deleted', (rows) => { delete rows[0]!['n']; }],
    ['the rows put in another order', (rows) => { rows.reverse(); }],
    ['a row replaced by an equal one', (rows) => { rows[0] = { ...rows[0] }; }],
  ])('derives again for %s, once', (_what, change) => {
    const rows: Row[] = [{ id: 'a', n: 1 }, { id: 'b', n: 2 }];
    const { ask, derived } = asker(rows);
    const first = ask();
    change(rows);
    const second = ask();
    expect(second).not.toBe(first);
    expect(second).toEqual(rows.map((r) => r['n']));
    expect(ask()).toBe(second);
    expect(derived()).toBe(2);
  });

  it('tells an absent cell from one that holds undefined', () => {
    const rows: Row[] = [{ id: 'a' }];
    const { ask, derived } = asker(rows);
    ask();
    rows[0]!['n'] = undefined;
    ask();
    expect(derived()).toBe(2);
  });

  it('does not see a cell under a field the mark does not read', () => {
    const rows: Row[] = [{ id: 'a', n: 1, other: 1 }];
    const { ask, derived } = asker(rows);
    const first = ask();
    rows[0]!['other'] = 2;
    expect(ask()).toBe(first);
    expect(derived()).toBe(1);
  });

  it('sees a Date moved where it stands, and an object whose text changed', () => {
    const when = new Date(0);
    const named = { name: 'a', toString(): string { return this.name; } };
    const rows: Row[] = [{ id: when, n: named }];
    const { ask, derived } = asker(rows);
    const first = ask();
    expect(ask()).toBe(first);
    when.setTime(5);
    const second = ask();
    expect(second).not.toBe(first);
    named.name = 'b';
    expect(ask()).not.toBe(second);
    expect(derived()).toBe(3);
    // a date that holds no time is the same date while it holds none
    when.setTime(Number.NaN);
    expect(ask()).toBe(ask());
    expect(derived()).toBe(4);
  });

  it('never keeps a cell it cannot read', () => {
    const rows: Row[] = [{ id: 'a', n: { toString(): string { throw new Error('no text'); } } }];
    const { ask, derived } = asker(rows);
    ask();
    ask();
    expect(derived()).toBe(2);
  });

  it('keeps the newest reading of a mark, and lets the one before it go', () => {
    const rows: Row[] = [{ id: 'a', n: 1 }];
    const { ask, derived } = asker(rows);
    const first = ask();
    const other = ask({ reading: 'another binding' });
    expect(other).not.toBe(first);
    expect(ask({ reading: 'another binding' })).toBe(other);
    expect(ask()).not.toBe(first);
    expect(derived()).toBe(3);
  });

  it('keeps each mark of one owner, and each owner, by itself', () => {
    const rows: Row[] = [{ id: 'a', n: 1 }];
    const { ask, derived } = asker(rows);
    const point = ask();
    const line = ask({ mark: 'line ' });
    const elsewhere = ask({ owner: {} });
    expect(new Set([point, line, elsewhere]).size).toBe(3);
    expect(ask()).toBe(point);
    expect(ask({ mark: 'line ' })).toBe(line);
    expect(derived()).toBe(3);
  });

  it('lets the oldest mark of an owner go past sixteen, and derives it again when asked', () => {
    const rows: Row[] = [{ id: 'a', n: 1 }];
    const { ask, derived } = asker(rows);
    for (let at = 0; at <= 16; at++) ask({ mark: `point ${String(at)}` });
    expect(derived()).toBe(17);
    // the sixteen newest are kept
    ask({ mark: 'point 1' });
    ask({ mark: 'point 16' });
    expect(derived()).toBe(17);
    // the first was let go
    ask({ mark: 'point 0' });
    expect(derived()).toBe(18);
  });

  it('answers what a fresh derivation would, whatever was done to the rows between two calls', () => {
    // a small generator with a seed, so a failure names the run that found it
    const random = (seed: number) => (below: number): number => {
      seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0;
      return seed % below;
    };
    const cells: readonly unknown[] = [0, 1, 2, 'a', 'b', undefined, null];
    for (let seed = 1; seed <= 300; seed++) {
      const next = random(seed);
      const row = (): Row => {
        const made: Row = {};
        if (next(4) > 0) made['id'] = cells[next(cells.length)];
        if (next(4) > 0) made['n'] = cells[next(cells.length)];
        return made;
      };
      const rows: Row[] = Array.from({ length: next(6) }, row);
      const owner = {};
      const fresh = (): string => JSON.stringify(rows.map((r) => ['id' in r, r['id'] ?? null, r['id'] === undefined, 'n' in r, r['n'] ?? null, r['n'] === undefined]));
      const ask = (): string => perRows({ owner, mark: 'point ', reading: 'r', rows, fields: ['id', 'n'] }, fresh);
      expect(ask(), `seed ${String(seed)}`).toBe(fresh());
      for (let step = 0; step < 12; step++) {
        const kind = next(6);
        const at = rows.length > 0 ? next(rows.length) : -1;
        if (kind === 0) rows.push(row());
        else if (kind === 1) rows.pop();
        else if (kind === 2) rows.reverse();
        else if (kind === 3 && at >= 0) rows[at]![['id', 'n', 'other'][next(3)]!] = cells[next(cells.length)];
        else if (kind === 4 && at >= 0) delete rows[at]![['id', 'n'][next(2)]!];
        expect(ask(), `seed ${String(seed)}, step ${String(step)}`).toBe(fresh());
      }
    }
  });
});
