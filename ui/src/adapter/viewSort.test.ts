/** Reading `views[].sort` off the wire: kept only whole, as the session serves it. */
import { describe, expect, it } from 'vitest';
import { sortIntentOf, sortOf } from './viewSort.js';

const key = { field: 'price', dir: 'desc', absent: 'last' } as const;

describe('sortOf', () => {
  it('keeps a whole sort and its note, as copies', () => {
    const raw = [key, { field: 'name', dir: 'asc', absent: 'first' }];
    const read = sortOf({ sort: raw, sortNote: 'a note' });
    expect(read).toEqual({ sort: raw, sortNote: 'a note' });
    expect(read.sort![0]).not.toBe(raw[0]);
  });

  it.each([
    ['no sort', {}],
    ['an empty list', { sort: [] }],
    ['not a list', { sort: key }],
    ['a key with no absent', { sort: [{ field: 'price', dir: 'desc' }] }],
    ['an empty field', { sort: [{ ...key, field: '' }] }],
    ['a wrong direction', { sort: [{ ...key, dir: 'up' }] }],
    ['one bad key among good ones', { sort: [key, { field: 'name', dir: 'asc', absent: 'middle' }] }],
    ['a note that is not text', { sortNote: 7 }],
    ['a row that is not an object', null],
  ])('drops %s', (_name, row) => {
    expect(sortOf(row)).toEqual({});
  });
});

describe('sortIntentOf', () => {
  it('says the order in the session’s sentence, missing last when not said, the view by its label when it has one', () => {
    expect(sortIntentOf({ viewId: 'table' }, [{ field: 'price', dir: 'desc' }])).toBe('sorted table by price, highest first, missing last');
    expect(sortIntentOf({ viewId: 'table', label: 'Items' }, [{ field: 'price', dir: 'desc' }])).toBe('sorted "Items" by price, highest first, missing last');
    expect(sortIntentOf({ viewId: 'table', label: 'Items' }, [])).toBe('cleared the sort on "Items": its rows in the table\'s own order');
  });

  it('isolates a right-to-left label and column name in their own direction, each once', () => {
    const words = sortIntentOf({ viewId: 'table', label: 'מחירים' }, [{ field: 'מחיר', dir: 'asc' }]);
    expect(words).toBe('sorted "\u2068מחירים\u2069" by \u2068מחיר\u2069, lowest first, missing last');
  });
});
