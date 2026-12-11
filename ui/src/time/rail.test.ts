/**
 * Where a step sits on the rail, and which step a point on the rail names:
 * the first step at the left end, the last at the right, the rest evenly
 * between; a point names the nearest step; a point past either end names
 * that end. Checked against an independent oracle over many counts.
 */
import { describe, expect, it } from 'vitest';
import { railIndexAt, railPlace, railScope } from './rail.js';

describe('railPlace — where a step sits', () => {
  it('the first step at the left end, the last at the right, a lone step at the right (it is now)', () => {
    expect(railPlace(0, 5)).toBe(0);
    expect(railPlace(4, 5)).toBe(1);
    expect(railPlace(2, 5)).toBe(0.5);
    expect(railPlace(0, 1)).toBe(1);
    expect(railPlace(0, 0)).toBe(1);
  });

  it('never leaves the rail', () => {
    expect(railPlace(-3, 5)).toBe(0);
    expect(railPlace(9, 5)).toBe(1);
  });
});

describe('railIndexAt — which step a point names', () => {
  it('an empty rail names nothing; a lone step is every point; a point that is not a number names nothing', () => {
    expect(railIndexAt(0.4, 0)).toBe(null);
    expect(railIndexAt(0.4, 1.5)).toBe(null);
    expect(railIndexAt(0.9, 1)).toBe(0);
    expect(railIndexAt(Number.NaN, 1)).toBe(0);
    expect(railIndexAt(Number.NaN, 4)).toBe(null);
  });

  it('past either end names that end', () => {
    expect(railIndexAt(-2, 7)).toBe(0);
    expect(railIndexAt(3, 7)).toBe(6);
  });

  it('every point names the nearest step, and every step is named by its own place (oracle: the least distance)', () => {
    for (const count of [2, 3, 7, 34, 200]) {
      for (let k = 0; k <= 400; k += 1) {
        const fraction = k / 400;
        const distances = Array.from({ length: count }, (_, i) => Math.abs(railPlace(i, count) - fraction));
        const least = Math.min(...distances);
        expect(distances[railIndexAt(fraction, count)!]).toBeCloseTo(least, 12);
      }
      for (let i = 0; i < count; i += 1) expect(railIndexAt(railPlace(i, count), count)).toBe(i);
    }
  });
});

// defect 4: a fork silently redrew the rail (53 bars → 11) with no sentence
// anywhere saying it was now showing ONE path of two.
describe('railScope — what the rail is showing, in words', () => {
  it('says how much of the story is on the rail, which path it is, and how many paths there are', () => {
    expect(railScope({ shown: 11, total: 53, pathName: 'work-2', pathCount: 2 })).toBe('11 of 53 steps · path “work-2” of 2');
  });

  it('falls back to "this path" when the story has not named one yet', () => {
    expect(railScope({ shown: 11, total: 53, pathCount: 2 })).toBe('11 of 53 steps · this path of 2');
    expect(railScope({ shown: 11, total: 53, pathName: '', pathCount: 2 })).toBe('11 of 53 steps · this path of 2');
  });

  it('one path with a step off the rail still says so; a single path drops the "of N"', () => {
    expect(railScope({ shown: 3, total: 5 })).toBe('3 of 5 steps · this path');
  });

  it('says NOTHING when the rail holds the whole story on the only path — a note always there stops being read', () => {
    expect(railScope({ shown: 53, total: 53 })).toBe(null);
    expect(railScope({ shown: 0, total: 0 })).toBe(null);
  });

  it('a second path is worth saying even when every step is on this one', () => {
    expect(railScope({ shown: 5, total: 5, pathName: 'main', pathCount: 2 })).toBe('5 of 5 steps · path “main” of 2');
  });

  // when the rail draws a lane the head is not on, NO bar can carry the head
  // mark — the sentence has to say where "now" went, or the mark a reader
  // navigates by has simply gone missing
  it('says where "now" is when the rail is drawing another lane', () => {
    expect(railScope({ shown: 3, total: 4, pathCount: 2, offLane: true })).toBe('3 of 4 steps · this path of 2 · now is on another path');
    // …even when this lane happens to hold every step of the story
    expect(railScope({ shown: 4, total: 4, offLane: true })).toBe('4 of 4 steps · this path · now is on another path');
  });
});
