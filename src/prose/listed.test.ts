import { describe, expect, it } from 'vitest';
import { LISTED_ITEMS, listed } from './listed.js';

describe('listed — the one rule for a list in a sentence', () => {
  it('names the first five by default, then the exact count of the rest', () => {
    expect(LISTED_ITEMS).toBe(5);
    expect(listed(['a', 'b', 'c', 'd', 'e'])).toBe('a, b, c, d, e');
    expect(listed(['a', 'b', 'c', 'd', 'e', 'f', 'g'])).toBe('a, b, c, d, e, and 2 more');
    expect(listed([])).toBe('');
  });

  it('takes a separator and how many to name, Infinity for all', () => {
    expect(listed(['a', 'b', 'c'], '; ', 1)).toBe('a; and 2 more');
    expect(listed(['a', 'b', 'c'], ', ', Infinity)).toBe('a, b, c');
  });
  it('is total on its own: a count that is not a whole number of at least 1 names the default five', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    for (const shown of [0, -1, -3, 2.5, Number.NaN, -Infinity, '3', null, undefined]) expect(listed(items, ', ', shown)).toBe('a, b, c, d, e, and 2 more');
  });
});
