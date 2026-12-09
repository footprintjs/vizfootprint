/**
 * The closeness rule a refusal uses to name view ids near an unknown one.
 */
import { describe, expect, it } from 'vitest';
import { editsBetween, LONGEST, MOST_EDITS, MOST_NAMED, nearestIds } from './nearest.js';

const chars = (text: string): string[] => [...text];

describe('editsBetween', () => {
  it.each<[string, string, number]>([
    ['genres', 'genres', 0],
    ['genre', 'genres', 1],
    ['genres', 'genre', 1],
    ['genres', 'gernes', 2],
    ['years', 'yaers', 2],
    ['', 'ab', 2],
    ['', '', 0],
    ['abc', 'xyz', Infinity],
    ['a', 'xyz', Infinity],
    ['years', 'yearsabc', Infinity],
    ['ratings', 'studios', Infinity],
    ['𝄞a', '𝄞b', 1],
  ])('%s → %s is %s', (a, b, expected) => {
    expect(editsBetween(chars(a), chars(b))).toBe(expected);
  });

  it(`stops as soon as every path is past ${String(MOST_EDITS)} edits`, () => {
    expect(editsBetween(chars('aaaaaaaaaa'), chars('bbbbbbbbbb'))).toBe(Infinity);
  });
});

describe('nearestIds', () => {
  it('names the closest first, ties in the order given, case folded', () => {
    expect(nearestIds('Genre', ['years', 'genres', 'genre', 'genera'])).toEqual(['genre', 'genres', 'genera']);
  });

  it(`names at most ${String(MOST_NAMED)}`, () => {
    expect(nearestIds('ab', ['a', 'b', 'ac', 'bb', 'abc', 'abd', 'ab'])).toEqual(['ab', 'a', 'b', 'ac', 'bb']);
  });

  it('names none when none is close', () => {
    expect(nearestIds('directors', ['genres', 'years'])).toEqual([]);
    expect(nearestIds('genres', [])).toEqual([]);
  });

  it(`compares no id longer than ${String(LONGEST)} characters`, () => {
    const long = 'g'.repeat(LONGEST + 1);
    expect(nearestIds(long, [long])).toEqual([]);
    expect(nearestIds('genres', ['genres', long])).toEqual(['genres']);
    expect(nearestIds('g'.repeat(LONGEST), ['g'.repeat(LONGEST)])).toEqual(['g'.repeat(LONGEST)]);
  });
});
