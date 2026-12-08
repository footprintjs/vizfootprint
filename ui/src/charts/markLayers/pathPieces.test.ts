/**
 * The pieces of a connected mark one slice draws (`pathPieces.ts`).
 *
 * | case                                              | pieces                                              |
 * |---------------------------------------------------|-----------------------------------------------------|
 * | one run, one slice over all of it                 | the run                                             |
 * | a run cut by slices                               | each later piece starts one point before its slice  |
 * | a slice holding the first point of a run only     | none for that run (a point is no path)              |
 * | a slice holding one more point of a run under way | the point before it and it                          |
 * | several runs in one slice                         | one piece a run of two points or more               |
 * | a run of one point                                | none                                                |
 * | a slice that starts where a run starts            | does not reach back into the run before             |
 * | any runs and slices                               | the pieces join every pair a whole-run path joins, once |
 */
import { describe, expect, it } from 'vitest';
import { pathPieces } from './pathPieces.js';

describe('pathPieces', () => {
  it('draws a whole run as one piece', () => {
    expect(pathPieces([0], 5, 0, 5)).toEqual([{ from: 0, to: 5 }]);
  });

  it('starts a later piece one point before its slice, so the line has no gap', () => {
    expect(pathPieces([0], 7, 0, 3)).toEqual([{ from: 0, to: 3 }]);
    expect(pathPieces([0], 7, 3, 6)).toEqual([{ from: 2, to: 6 }]);
    expect(pathPieces([0], 7, 6, 7)).toEqual([{ from: 5, to: 7 }]);
  });

  it('draws no piece for a single point', () => {
    expect(pathPieces([0], 1, 0, 1)).toEqual([]);
    expect(pathPieces([0, 1, 2], 3, 0, 3)).toEqual([]);
    // the first point of a run, alone in its slice
    expect(pathPieces([0], 4, 0, 1)).toEqual([]);
  });

  it('draws one piece a run, and never reaches back into the run before', () => {
    // runs: [0,3) [3,4) [4,9)
    expect(pathPieces([0, 3, 4], 9, 0, 9)).toEqual([{ from: 0, to: 3 }, { from: 4, to: 9 }]);
    expect(pathPieces([0, 3, 4], 9, 4, 6)).toEqual([{ from: 4, to: 6 }]);
    expect(pathPieces([0, 3, 4], 9, 2, 5)).toEqual([{ from: 1, to: 3 }]);
    expect(pathPieces([0, 3, 4], 9, 5, 9)).toEqual([{ from: 4, to: 9 }]);
  });

  it('joins, over all the slices, exactly the pairs the whole runs join', () => {
    let seed = 11;
    const next = (below: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % below; };
    for (let round = 0; round < 200; round++) {
      const lengths = Array.from({ length: 1 + next(5) }, () => 1 + next(9));
      const count = lengths.reduce((sum, n) => sum + n, 0);
      const starts = lengths.map((_, run) => lengths.slice(0, run).reduce((sum, n) => sum + n, 0));
      const size = 1 + next(6);
      const joined: string[] = [];
      for (let from = 0; from < count; from += size) {
        for (const piece of pathPieces(starts, count, from, Math.min(count, from + size))) {
          for (let at = piece.from; at + 1 < piece.to; at++) joined.push(`${String(at)}-${String(at + 1)}`);
        }
      }
      const whole: string[] = [];
      for (let at = 0; at + 1 < count; at++) if (!starts.includes(at + 1)) whole.push(`${String(at)}-${String(at + 1)}`);
      expect(joined).toEqual(whole);
    }
  });
});
