/**
 * THE HATCH, the sign of "not known" (`hatch.ts`). ONE LATTICE for the whole
 * chart: every line lies on `x + y = 6k` in the chart's coordinates, and a box
 * shows the part of it inside itself. One row per box:
 *
 * | box (x, y, width, height)                 | lines                                                                    |
 * |-------------------------------------------|--------------------------------------------------------------------------|
 * | 12 by 12 at the origin                    | three, on x + y = 6, 12, 18, kept 1 inside the box                       |
 * | the same box moved by (100, 50)           | the lattice does not move with it: x + y = 156, 162, 168                 |
 * | 30 by 100 at (10, 20) and at (3, 4)       | twenty-one each, every one on a multiple of 6, none outside the box      |
 * | two boxes side by side, any sizes         | the same lattice: a line leaving one would enter the other               |
 * | a corner exactly on the lattice           | no line of no length there                                               |
 * | SMALL (width + height under 12)           | ONE line of its own through the middle, on a whole number                |
 * | under a pixel each way                    | one line through its middle                                              |
 * | 1 wide, 40 tall (a thin bin)              | six short ones up its height, on the lattice                             |
 * | 30 wide, 0.4 tall (under a pixel)         | five, each as tall as the box, on the lattice                            |
 * | no area, or a size not a number           | none                                                                     |
 */
import { describe, expect, it } from 'vitest';
import { hatchPath } from './hatch.js';

type Line = [x1: number, y1: number, x2: number, y2: number];
const lines = (d: string): Line[] => [...d.matchAll(/M(-?[\d.]+),(-?[\d.]+)L(-?[\d.]+),(-?[\d.]+)/g)].map((m) => m.slice(1, 5).map(Number) as Line);
/** The sum x + y of a line, the same at both of its ends (to the two decimals the path is written in). */
const sumOf = ([x1, y1, x2, y2]: Line): number => {
  expect(x2 + y2).toBeCloseTo(x1 + y1, 9);
  return Math.round((x1 + y1) * 100) / 100;
};

describe('hatchPath — the part of ONE lattice, x + y = 6k, that lies inside a box', () => {
  it('a 12 by 12 box: three lines, written to the letter; moved, it shows another part of the same lattice', () => {
    expect(hatchPath(0, 0, 12, 12)).toBe('M1,5L5,1M1,11L11,1M7,11L11,7');
    expect(lines(hatchPath(0, 0, 12, 12)).map(sumOf)).toEqual([6, 12, 18]);
    // (100, 50) is a whole number of gaps along x + y (150), so the picture is the same there
    expect(hatchPath(100, 50, 12, 12)).toBe('M101,55L105,51M101,61L111,51M107,61L111,57');
    // …and one unit further it is NOT: the lines stay where the lattice is, the box moves under them
    expect(hatchPath(1, 0, 12, 12)).toBe('M2,4L5,1M2,10L11,1M7,11L12,6');
    expect(lines(hatchPath(1, 0, 12, 12)).map(sumOf)).toEqual([6, 12, 18]);
  });

  it('a bar 30 wide and 100 tall: twenty-one lines, each rising to the right at 45°, none outside the box, every one on a multiple of six', () => {
    for (const [x, y] of [[10, 20], [3, 4], [55.12, 20.4]] as const) {
      const read = lines(hatchPath(x, y, 30, 100));
      expect(read.length).toBeGreaterThanOrEqual(20);
      expect(read.length).toBeLessThanOrEqual(21);
      for (const [x1, y1, x2, y2] of read) {
        expect(x2 - x1).toBeCloseTo(y1 - y2, 9);
        expect(x2).toBeGreaterThan(x1);
        expect(Math.min(x1, x2)).toBeGreaterThanOrEqual(x + 1 - 0.006);
        expect(Math.max(x1, x2)).toBeLessThanOrEqual(x + 29 + 0.006);
        expect(Math.min(y1, y2)).toBeGreaterThanOrEqual(y + 1 - 0.006);
        expect(Math.max(y1, y2)).toBeLessThanOrEqual(y + 99 + 0.006);
      }
      const sums = read.map(sumOf);
      for (const s of sums) expect(s % 6).toBe(0);
      expect(sums.slice(1).map((s, i) => s - sums[i]!)).toEqual(Array.from({ length: sums.length - 1 }, () => 6));
      // from one corner to the other: no stretch of the box wider than a gap is left bare
      expect(sums[0]! - (x + y + 2)).toBeLessThanOrEqual(6);
      expect(x + y + 128 - sums[sums.length - 1]!).toBeLessThanOrEqual(6);
    }
    const read = lines(hatchPath(10, 20, 30, 100));
    expect(read).toHaveLength(21);
    expect(read[0]).toEqual([11, 25, 15, 21]);
    expect(read[20]).toEqual([37, 119, 39, 117]);
  });

  it('ONE lattice, not one per box: over 400 generated boxes with room, every line is on a multiple of six whatever the box', () => {
    let seed = 7;
    const next = (): number => ((seed = (seed * 16807) % 2147483647) % 100000) / 100000;
    let drawn = 0;
    for (let i = 0; i < 400; i++) {
      const [x, y, width, height] = [next() * 700, next() * 300, 8 + next() * 120, 8 + next() * 280];
      for (const line of lines(hatchPath(x, y, width, height))) {
        expect(sumOf(line) % 6).toBe(0);
        drawn++;
      }
    }
    expect(drawn).toBeGreaterThan(8000);
  });

  it('a corner that lies exactly on the lattice gets no line of no length', () => {
    // inside its inset the box runs from (6, 6) to (18, 18): x + y = 12 and 36 touch only its corners
    expect(hatchPath(5, 5, 14, 14)).toBe('M6,12L12,6M6,18L18,6M12,18L18,12');
    // …nor does a corner a rounding error away from it (0.1 + 0.2 is not 0.3): a line under 0.02 long is a point in the path
    const bar = hatchPath(65.6, 142.39999999999998, 174.8, 149.60000000000002); // a real bar: its inset corner is at x + y = 210, less one rounding error
    expect(bar.startsWith('M66.6,149.4L72.6,143.4M66.6,155.4L78.6,143.4')).toBe(true);
    expect(lines(bar).every(([x1, , x2]) => x2 > x1)).toBe(true);
    expect(hatchPath(5, 5, 14.015, 14)).toBe('M6,12L12,6M6,18L18,6M12,18L18.02,11.98');
    expect(hatchPath(5, 5, 14.03, 14)).toBe('M6,12L12,6M6,18L18,6M12,18L18.03,11.97M18,18L18.03,17.97');
  });

  it('a SMALL box (width plus height under 12) carries ONE line of its own through its middle, on a whole number where it holds one', () => {
    expect(hatchPath(0, 0, 3, 3)).toBe('M0,3L3,0');
    expect(hatchPath(5, 5, 6, 6)).toBe('M6,10L10,6'); // the lattice’s own line here, x + y = 18, would only clip its corner
    expect(hatchPath(10, 20, 7, 7)).toBe('M11,26L16,21');
    expect(hatchPath(7.3, 3.1, 1, 1)).toBe('M7.3,3.7L7.9,3.1'); // x + y = 11, the whole number nearest its middle
    // the first box that is not small: 5 by 7 inside its inset, and the lattice again
    expect(hatchPath(10, 20, 7, 9)).toBe('M11,25L15,21M14,28L16,26');
    // under a pixel each way and holding no whole number: through the middle itself
    expect(hatchPath(0, 0, 0.5, 0.5)).toBe('M0,0.5L0.5,0');
    expect(hatchPath(0.2, 0.2, 0.5, 0.5)).toBe('M0.3,0.7L0.7,0.3'); // …or on the whole number it does hold, x + y = 1
  });

  it('a mark of any size carries at least one line: a thin bin and a total under a pixel tall, both on the lattice', () => {
    expect(hatchPath(5, 0, 1, 40)).toBe('M5,7L6,6M5,13L6,12M5,19L6,18M5,25L6,24M5,31L6,30M5,37L6,36');
    expect(hatchPath(0, 99.6, 30, 0.4)).toBe('M2,100L2.4,99.6M8,100L8.4,99.6M14,100L14.4,99.6M20,100L20.4,99.6M26,100L26.4,99.6');
  });

  it('nothing for a box with no area, or with a size that is not a number', () => {
    for (const [width, height] of [[0, 10], [10, 0], [-3, 10], [10, -3], [Number.NaN, 10], [10, Number.NaN], [Number.POSITIVE_INFINITY, 10]] as const) expect(hatchPath(0, 0, width, height)).toBe('');
    expect(hatchPath(Number.NaN, 0, 10, 10)).toBe('');
    expect(hatchPath(0, Number.NEGATIVE_INFINITY, 10, 10)).toBe('');
  });
});
