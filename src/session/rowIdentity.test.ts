/**
 * The id a keyed row is named by: the one reading of a row id for text and a
 * finite number, and the native spelling the record always held for any other
 * key, byte for byte.
 */
import { describe, expect, it } from 'vitest';
import { rowIdText } from '../data/rowId.js';
import { keyedRowId, rowIdOf } from './rowIdentity.js';

describe('a keyed row id', () => {
  it.each([['r7'], ['01'], [1], [-0], [0.1], [10n], [9007199254740993n]] as [unknown][])('%o is named as a chart hovers it', (key) => {
    expect(keyedRowId(key)).toBe(rowIdText(key));
  });

  it.each([[true], [null], [undefined], [Number.NaN], [Infinity], [{ a: 1 }], [1e21], [Number.MAX_SAFE_INTEGER + 1]] as [unknown][])('%o keeps its native spelling', (key) => {
    expect(keyedRowId(key)).toBe(String(key));
  });

  it('every key is spelled as it was before, so no minted id moves', () => {
    for (const key of ['r7', '01', 1, -0, 0.1, 1e21, Number.MAX_SAFE_INTEGER + 1, 10n, true, null, undefined, Number.NaN, Infinity]) expect(keyedRowId(key)).toBe(String(key));
  });

  it('a keyed table names a row by its key; a table without one by version and position', () => {
    expect(rowIdOf('id', 'v1', { id: 3 }, 0)).toBe('3');
    expect(rowIdOf(undefined, 'v1', { id: 3 }, 4)).toBe('v1#4');
    expect(rowIdOf(undefined, null, { id: 3 }, 4)).toBe('inline#4');
  });
});
