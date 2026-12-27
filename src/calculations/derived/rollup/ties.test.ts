/** Which row of mine a row over there is tied to, and every pair of columns that cannot be joined honestly. */
import { describe, expect, it } from 'vitest';
import { tiedRows } from './ties.js';

const NAMES = { id: 'lent', table: 'books', key: 'id', from: 'loans', column: 'book' };
const tied = (keys: readonly unknown[], ends: readonly unknown[]) => tiedRows(keys, ends, NAMES);

describe('the row an end names', () => {
  it('is its position, and null for a blank or for a key nobody holds', () => {
    expect(tied(['a', 'b'], ['b', 'a', 'b', 'x', null, undefined])).toEqual([1, 0, 1, null, null, null]);
    expect(tied([], ['a'])).toEqual([null]);
    expect(tied(['a'], [])).toEqual([]);
  });

  it('is found by numbers, by true and false, and by dates that name the same moment', () => {
    expect(tied([1, 2, 0], [2, -0, 3])).toEqual([1, 2, null]);
    expect(tied([true, false], [false, true])).toEqual([1, 0]);
    expect(tied([new Date('2024-01-01'), new Date('2024-01-02')], [new Date('2024-01-02'), new Date('2024-01-03')])).toEqual([1, null]);
  });

  it('is told apart by type where my own keys hold both spellings', () => {
    expect(tied([1, '1'], ['1', 1])).toEqual([1, 0]);
  });

  it('is none when only a second text names the same moment: two texts are two keys of one type', () => {
    expect(tied(['2024-01-01T00:00:00.000Z'], ['2024-01-01'])).toEqual([null]);
  });

  it('is never a row of mine without a key, however many there are', () => {
    expect(tied([null, 'a', undefined, null], [null, 'a'])).toEqual([null, 1]);
  });
});

describe('what cannot be joined honestly is refused', () => {
  const lead = 'analysis "lent" rolls "loans" up onto "books", but ';

  it('a key that names two rows of mine, and how many it names', () => {
    expect(() => tied(['a', 'b', 'a', 'a'], [])).toThrow(`${lead}its key "id" is not unique: the text "a" names 3 rows there; a key that names two rows names neither, so keep one row per "id"`);
    expect(() => tied([Number.NaN, Number.NaN], [])).toThrow('the number NaN names 2 rows there');
  });

  it('one key held as two types, which would leave my row at 0 beside the rows that name it', () => {
    expect(() => tied([1, 2], ['1'])).toThrow(`${lead}the two sides hold one key as two types: "loans.book" holds the text "1", and "books.id" holds the number 1; make the two columns one type`);
    expect(() => tied(['2024-01-01T00:00:00.000Z'], [new Date('2024-01-01')])).toThrow('"loans.book" holds the date 2024-01-01T00:00:00.000Z, and "books.id" holds the text "2024-01-01T00:00:00.000Z"');
    expect(() => tied(['true'], [true])).toThrow('"loans.book" holds the boolean true, and "books.id" holds the text "true"');
  });

  it('that same clash, in the same words, whatever the order of my rows', () => {
    const day = () => new Date('2024-01-01');
    const [text, longer] = ['2024-01-01', '2024-01-01T00:00:00.000Z'];
    for (const keys of [[day(), longer], [longer, day()]]) expect(() => tied(keys, [text])).toThrow('"loans.book" holds the text "2024-01-01", and "books.id" holds the date 2024-01-01T00:00:00.000Z');
    for (const keys of [[text, longer], [longer, text]]) expect(() => tied(keys, [day()])).toThrow('"loans.book" holds the date 2024-01-01T00:00:00.000Z, and "books.id" holds the text "2024-01-01"; make');
  });

  it('a cell that is no key at all, on either side', () => {
    expect(() => tied([{ a: 1 }], [])).toThrow(`${lead}column "id" holds`);
    expect(() => tied(['a'], [['a']])).toThrow(`${lead}column "book" holds`);
  });
});
