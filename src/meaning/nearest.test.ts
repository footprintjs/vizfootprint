/**
 * The closeness rule a refusal uses to name view ids near an unknown one, and
 * its cost, counted in steps (never timed). The banded walk is checked against
 * a plain full-table edit distance written here.
 */
import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../fdr/rng.js';
import {
  candidatesOf,
  editsBetween,
  foldedOf,
  LONGEST,
  MOST_EDITS,
  MOST_NAMED,
  nearestIds,
  type Steps,
} from './nearest.js';

/** The most steps one comparison takes, as `nearest.ts` states it. */
const MOST_STEPS_PER_COMPARISON = 1 + LONGEST * (2 * MOST_EDITS + 1);

const chars = (text: string): string[] => [...text];

/** The textbook edit distance over the whole table: the oracle. */
function fullDistance(a: readonly string[], b: readonly string[]): number {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) current[j] = Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    previous = current;
  }
  return previous[b.length]!;
}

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
    expect(editsBetween(chars(a), chars(b), MOST_EDITS)).toBe(expected);
  });

  it('agrees with the full table on 3,000 generated pairs, for every bound 0 to 2', () => {
    const random = mulberry32(7);
    const word = (): string[] => Array.from({ length: Math.floor(random() * 9) }, () => 'abc'[Math.floor(random() * 3)]!);
    for (let n = 0; n < 3000; n++) {
      const a = word();
      const b = random() < 0.5 ? word() : [...a].map((c) => (random() < 0.15 ? 'd' : c));
      const most = n % 3;
      const full = fullDistance(a, b);
      expect(editsBetween(a, b, most), `${a.join('')} → ${b.join('')} within ${String(most)}`).toBe(full <= most ? full : Infinity);
    }
  });

  it(`takes at most ${String(MOST_STEPS_PER_COMPARISON)} steps, and stops at the first row past the bound`, () => {
    const long = (c: string): string[] => Array.from({ length: LONGEST }, () => c);
    const steps: Steps = { count: 0 };
    editsBetween(long('a'), long('a'), MOST_EDITS, steps);
    expect(steps.count).toBeLessThanOrEqual(MOST_STEPS_PER_COMPARISON);
    expect(steps.count).toBeGreaterThan(LONGEST);
    const stopped: Steps = { count: 0 };
    expect(editsBetween(long('a'), long('b'), MOST_EDITS, stopped)).toBe(Infinity);
    expect(stopped.count).toBeLessThan(20);
    const skipped: Steps = { count: 0 };
    expect(editsBetween(chars('a'), long('a'), MOST_EDITS, skipped)).toBe(Infinity);
    expect(skipped.count).toBe(1);
  });
});

describe('foldedOf and candidatesOf', () => {
  it('folds case, and leaves out an id longer than the bound, however it is written', () => {
    expect(foldedOf('GenRes')).toEqual(chars('genres'));
    expect(foldedOf('g'.repeat(LONGEST))).toHaveLength(LONGEST);
    expect(foldedOf('g'.repeat(LONGEST + 1))).toBeUndefined();
    expect(foldedOf('𝄞'.repeat(LONGEST))).toHaveLength(LONGEST);
    expect(foldedOf('x'.repeat(10 * LONGEST))).toBeUndefined();
    expect(candidatesOf(['genres', 'g'.repeat(LONGEST + 1), 'years'])).toEqual([
      { id: 'genres', folded: chars('genres'), at: 0 },
      { id: 'years', folded: chars('years'), at: 2 },
    ]);
  });
});

describe('nearestIds', () => {
  const near = (id: string, ids: readonly string[]): string[] => nearestIds(id, candidatesOf(ids));

  it('names the closest first, ties in view order, case folded', () => {
    expect(near('Genre', ['years', 'genres', 'genre', 'genera'])).toEqual(['genre', 'genres', 'genera']);
  });

  it(`names at most ${String(MOST_NAMED)}`, () => {
    expect(near('abc', ['ab', 'b', 'abd', 'bbc', 'abcd', 'xbc', 'abc'])).toEqual(['abc', 'ab', 'abd', 'bbc', 'abcd']);
  });

  it('names none when none is close', () => {
    expect(near('directors', ['genres', 'years'])).toEqual([]);
    expect(near('genres', [])).toEqual([]);
  });

  it('asks for fewer edits than the id has characters: none for an empty id, only a case change for one character', () => {
    expect(near('', ['a', 'b', 'cd'])).toEqual([]);
    expect(near('q', ['a', 'b', 'cd'])).toEqual([]);
    expect(near('Q', ['a', 'q'])).toEqual(['q']);
    expect(near('ab', ['a', 'xy', 'abc', 'abcd'])).toEqual(['a', 'abc']);
  });

  it(`compares no id longer than ${String(LONGEST)} characters`, () => {
    const long = 'g'.repeat(LONGEST + 1);
    expect(near(long, [long])).toEqual([]);
    expect(near('genres', ['genres', long])).toEqual(['genres']);
    expect(near('g'.repeat(LONGEST), ['g'.repeat(LONGEST)])).toEqual(['g'.repeat(LONGEST)]);
  });
});
