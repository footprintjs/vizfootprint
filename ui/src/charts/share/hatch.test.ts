/**
 * THE HATCH, the sign of "not known" (`hatch.ts`). ONE LATTICE for the whole
 * chart: every line rises to the right at 60° and lies on `x + y / √3 = 5k`
 * in the chart's coordinates, and a box shows the part of it inside itself.
 * A path is written to two decimals, so an end may be 0.008 off its line.
 * One row per box:
 *
 * | box (x, y, width, height)                              | lines                                                                         |
 * |--------------------------------------------------------|-------------------------------------------------------------------------------|
 * | 12 by 12 at the origin                                 | three, on x + y / √3 = 5, 10, 15, kept 1 inside the box                       |
 * | the same box moved by (100, 0), 20 gaps                | the same picture there                                                        |
 * | the same box moved by (1, 0)                           | the lattice does not move with it: the same three lines, cut by a new box     |
 * | 30 by 100 at (10, 20), (3, 4), (55.12, 20.4)           | sixteen or seventeen each, every one on a multiple of 5, none outside the box |
 * | 400 generated boxes with room                          | the same lattice: a line leaving one would enter its neighbour                |
 * | a corner exactly on the lattice, or 0.015 off          | no line there; 0.03 off, a line                                               |
 * | SMALL (width + height / √3 under 10, inside the inset) | ONE line of its own through the middle                                        |
 * | 1 wide, 40 tall (a thin bin)                           | four short ones up its height, on the lattice                                 |
 * | 30 wide, 0.4 tall (under a pixel)                      | six, each as tall as the box, on the lattice                                  |
 * | 0.02 or more each way                                  | at least one line, and every line has a length                                |
 * | 0.004 tall                                             | points only: nothing is drawn                                                 |
 * | no area, or a size not a number                        | none                                                                          |
 */
import { describe, expect, it } from 'vitest';
import { HATCH_GAP, HATCH_SLOPE, hatchPath } from './hatch.js';

type Line = [x1: number, y1: number, x2: number, y2: number];
const lines = (d: string): Line[] => [...d.matchAll(/M(-?[\d.]+),(-?[\d.]+)L(-?[\d.]+),(-?[\d.]+)/g)].map((m) => m.slice(1, 5).map(Number) as Line);
const STEEP = Math.sqrt(3); // tan 60°, written here and not read from the code
/** The lattice value of a line, x + y / √3: the same at both of its ends, and a multiple of five (to the two decimals the path is written in). */
const valueOf = ([x1, y1, x2, y2]: Line): number => {
  const [from, to] = [x1 + y1 / STEEP, x2 + y2 / STEEP];
  expect(Math.abs(from - to)).toBeLessThanOrEqual(0.016);
  const value = 5 * Math.round((from + to) / 10);
  expect(Math.abs(from - value)).toBeLessThanOrEqual(0.008);
  expect(Math.abs(to - value)).toBeLessThanOrEqual(0.008);
  return value;
};

describe('hatchPath — the part of ONE lattice, x + y / √3 = 5k at 60°, that lies inside a box', () => {
  it('the lattice is said by two numbers: lines 5 apart along a horizontal, rising at tan 60°', () => {
    expect([HATCH_GAP, HATCH_SLOPE]).toEqual([5, Math.sqrt(3)]);
    expect((Math.atan(HATCH_SLOPE) * 180) / Math.PI).toBeCloseTo(60, 9);
  });

  it('a 12 by 12 box: three lines, written to the letter; moved, it shows another part of the same lattice', () => {
    expect(hatchPath(0, 0, 12, 12)).toBe('M1,6.93L4.42,1M3.65,11L9.42,1M8.65,11L11,6.93');
    expect(lines(hatchPath(0, 0, 12, 12)).map(valueOf)).toEqual([5, 10, 15]);
    // 100 to the right is a whole number of gaps, so the picture is the same there
    expect(hatchPath(100, 0, 12, 12)).toBe('M101,6.93L104.42,1M103.65,11L109.42,1M108.65,11L111,6.93');
    // …and one unit to the right it is NOT: the lines stay where the lattice is ((4.42, 1), (3.65, 11) to (9.42, 1), (8.65, 11)), the box moves under them
    expect(hatchPath(1, 0, 12, 12)).toBe('M2,5.2L4.42,1M3.65,11L9.42,1M8.65,11L12,5.2');
    expect(lines(hatchPath(1, 0, 12, 12)).map(valueOf)).toEqual([5, 10, 15]);
  });

  it('a bar 30 wide and 100 tall: seventeen lines, each rising to the right at 60°, none outside the box, every one on a multiple of five', () => {
    for (const [x, y] of [[10, 20], [3, 4], [55.12, 20.4]] as const) {
      const read = lines(hatchPath(x, y, 30, 100));
      expect(read.length).toBeGreaterThanOrEqual(16);
      expect(read.length).toBeLessThanOrEqual(17);
      for (const [x1, y1, x2, y2] of read) {
        expect(x2).toBeGreaterThan(x1);
        expect(y1).toBeGreaterThan(y2);
        if (x2 - x1 > 3) expect((y1 - y2) / (x2 - x1)).toBeCloseTo(STEEP, 1); // 60°, on every line long enough for two decimals to say it
        expect(Math.min(x1, x2)).toBeGreaterThanOrEqual(x + 1 - 0.006);
        expect(Math.max(x1, x2)).toBeLessThanOrEqual(x + 29 + 0.006);
        expect(Math.min(y1, y2)).toBeGreaterThanOrEqual(y + 1 - 0.006);
        expect(Math.max(y1, y2)).toBeLessThanOrEqual(y + 99 + 0.006);
      }
      const values = read.map(valueOf);
      expect(values.slice(1).map((s, i) => s - values[i]!)).toEqual(Array.from({ length: values.length - 1 }, () => 5));
      // from one corner to the other: no stretch of the box wider than a gap is left bare
      const [low, high] = [x + 1 + (y + 1) / STEEP, x + 29 + (y + 99) / STEEP];
      expect(values[0]! - low).toBeLessThanOrEqual(5.02);
      expect(high - values[values.length - 1]!).toBeLessThanOrEqual(5.02);
    }
    const read = lines(hatchPath(10, 20, 30, 100));
    expect(read).toHaveLength(17);
    expect(read[0]).toEqual([11, 24.25, 12.88, 21]); // in through the left edge, out through the top
    expect(read[8]).toEqual([11, 93.53, 39, 45.03]); // left to right
    expect(read[16]).toEqual([36.3, 119, 39, 114.32]); // in through the bottom, out through the right
  });

  it('ONE lattice, not one per box: over 400 generated boxes with room, every line is on a multiple of five whatever the box', () => {
    let seed = 7;
    const next = (): number => ((seed = (seed * 16807) % 2147483647) % 100000) / 100000;
    let drawn = 0;
    for (let i = 0; i < 400; i++) {
      const [x, y, width, height] = [next() * 700, next() * 300, 12 + next() * 120, 12 + next() * 280];
      for (const line of lines(hatchPath(x, y, width, height))) {
        valueOf(line);
        drawn++;
      }
    }
    expect(drawn).toBeGreaterThan(8000);
  });

  it('a corner that lies exactly on the lattice, or a hair from it, gets no line there', () => {
    // 14 wide and 4 tall (too short for an inset up and down): the box the lines keep to runs from (5, 0) to (17, 4), and its top-left corner is on x + y / √3 = 5
    expect(hatchPath(4, 0, 14, 4)).toBe('M7.69,4L10,0M12.69,4L15,0');
    expect(hatchPath(3.985, 0, 14, 4)).toBe('M7.69,4L10,0M12.69,4L15,0'); // the corner 0.015 short of the line: still none
    expect(hatchPath(3.97, 0, 14, 4)).toBe('M4.97,0.05L5,0M7.69,4L10,0M12.69,4L15,0'); // 0.03 short: a line, and it has a length
    // the far corner the same: the box runs from (1, -4) to (10, 0), and its bottom-right corner is on x + y / √3 = 10
    expect(hatchPath(0, -4, 11, 4)).toBe('M1,-1.73L2.31,-4M5,0L7.31,-4');
    expect(hatchPath(0.015, -4, 11, 4)).toBe('M1.01,-1.76L2.31,-4M5,0L7.31,-4');
    expect(hatchPath(0.03, -4, 11, 4)).toBe('M1.03,-1.78L2.31,-4M5,0L7.31,-4M10,0L10.03,-0.05');
  });

  it('a SMALL box (width plus height / √3 under 10, counted inside the inset) carries ONE line of its own, through its middle', () => {
    expect(hatchPath(0, 0, 3, 3)).toBe('M0.63,3L2.37,0'); // through (1.5, 1.5), bottom edge to top edge
    expect(hatchPath(5, 5, 6, 6)).toBe('M6.85,10L9.15,6'); // through (8, 8), inside the inset
    expect(hatchPath(0, 0, 4, 10)).toBe('M0,8.46L4,1.54'); // through (2, 5), left edge to right edge: 4 wide has no inset sideways
    expect(hatchPath(10, 20, 7, 9)).toBe('M11.48,28L15.52,21'); // 5 + 7 / √3 = 9.04 inside the inset: small
    // the first box of that width that is not small: 5 + 9 / √3 = 10.2, and the lattice again
    expect(hatchPath(10, 20, 7, 11)).toBe('M11,24.25L12.88,21M12.68,30L16,24.25');
    expect(lines(hatchPath(10, 20, 7, 11)).map(valueOf)).toEqual([25, 30]);
    // under a pixel each way: through the middle too
    expect(hatchPath(0, 0, 0.5, 0.5)).toBe('M0.11,0.5L0.39,0');
    expect(hatchPath(0.2, 0.2, 0.5, 0.5)).toBe('M0.31,0.7L0.59,0.2');
  });

  it('a thin bin and a total under a pixel tall carry the lattice: short lines up the one, along the other', () => {
    expect(hatchPath(5, 0, 1, 40)).toBe('M5,8.66L6,6.93M5,17.32L6,15.59M5,25.98L6,24.25M5,34.64L6,32.91');
    expect(lines(hatchPath(5, 0, 1, 40)).map(valueOf)).toEqual([10, 15, 20, 25]);
    expect(hatchPath(0, 99.6, 30, 0.4)).toBe('M2.26,100L2.5,99.6M7.26,100L7.5,99.6M12.26,100L12.5,99.6M17.26,100L17.5,99.6M22.26,100L22.5,99.6M27.26,100L27.5,99.6');
  });

  it('a box at least 0.02 wide and tall carries at least one line, and every line has a length; under that, two decimals may leave only points', () => {
    let seed = 11;
    const next = (): number => ((seed = (seed * 16807) % 2147483647) % 100000) / 100000;
    let drawn = 0;
    for (let i = 0; i < 4000; i++) {
      // a third of the boxes at the bound itself in one direction or both
      const side = (): number => (next() < 0.33 ? 0.02 : 0.02 + next() ** 3 * 40);
      const read = lines(hatchPath(next() * 700, next() * 300, side(), side()));
      expect(read.length).toBeGreaterThanOrEqual(1);
      for (const [x1, y1, x2, y2] of read) expect(x2 > x1 || y1 > y2).toBe(true);
      drawn += read.length;
    }
    expect(drawn).toBeGreaterThan(8000);
    expect(hatchPath(10, 20, 0.02, 0.02)).toBe('M10,20.02L10.02,20');
    // 0.004 tall: every line starts and ends on the same hundredth, and a line of no length draws nothing
    const points = lines(hatchPath(10, 20, 30, 0.004));
    expect(points).toHaveLength(6);
    expect(points.every(([x1, y1, x2, y2]) => x1 === x2 && y1 === y2)).toBe(true);
  });

  it('nothing for a box with no area, or with a size that is not a number', () => {
    for (const [width, height] of [[0, 10], [10, 0], [-3, 10], [10, -3], [Number.NaN, 10], [10, Number.NaN], [Number.POSITIVE_INFINITY, 10]] as const) expect(hatchPath(0, 0, width, height)).toBe('');
    expect(hatchPath(Number.NaN, 0, 10, 10)).toBe('');
    expect(hatchPath(0, Number.NEGATIVE_INFINITY, 10, 10)).toBe('');
  });
});
