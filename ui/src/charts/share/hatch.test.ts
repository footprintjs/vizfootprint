/**
 * THE HATCH, the sign of "not known" (`hatch.ts`), one row per box:
 *
 * | box (x, y, width, height)        | lines                                                              |
 * |----------------------------------|--------------------------------------------------------------------|
 * | 12 by 12 at the origin           | three, 6 apart, 1 inside the box: the middle one corner to corner  |
 * | 30 by 100 (a bar)                | twenty-one, left edge or bottom to top edge or right, none outside |
 * | 3 by 3 (no room for an inset)    | one, through the middle, edge to edge                              |
 * | 1 wide, 40 tall (a thin bin)     | seven short ones up its height                                     |
 * | 30 wide, 0.4 tall (under a pixel) | five, each as tall as the box                                     |
 * | no area, or a size not a number  | none                                                               |
 */
import { describe, expect, it } from 'vitest';
import { hatchPath } from './hatch.js';

const lines = (d: string): number[][] => [...d.matchAll(/M(-?[\d.]+),(-?[\d.]+)L(-?[\d.]+),(-?[\d.]+)/g)].map((m) => m.slice(1, 5).map(Number));

describe('hatchPath — diagonal lines over the whole of a box, cut to it by arithmetic', () => {
  it('a 12 by 12 box: three lines, six apart, one unit inside the box, written to the letter', () => {
    expect(hatchPath(0, 0, 12, 12)).toBe('M1,5L5,1M1,11L11,1M7,11L11,7');
    // the same lines wherever the box stands
    expect(hatchPath(100, 50, 12, 12)).toBe('M101,55L105,51M101,61L111,51M107,61L111,57');
  });

  it('a bar 30 wide and 100 tall: twenty-one lines, each rising to the right at 45°, none outside the box, six apart', () => {
    const read = lines(hatchPath(10, 20, 30, 100));
    expect(read).toHaveLength(21);
    expect(read[0]).toEqual([11, 24, 14, 21]);
    expect(read[10]).toEqual([11, 84, 39, 56]); // the middle line: through the middle of the box, (25, 70)
    expect(read[20]).toEqual([36, 119, 39, 116]);
    for (const [x1, y1, x2, y2] of read as [number, number, number, number][]) {
      expect(x2 - x1).toBeCloseTo(y1 - y2, 9);
      expect(x2).toBeGreaterThan(x1);
      expect(Math.min(x1, x2)).toBeGreaterThanOrEqual(11);
      expect(Math.max(x1, x2)).toBeLessThanOrEqual(39);
      expect(Math.min(y1, y2)).toBeGreaterThanOrEqual(21);
      expect(Math.max(y1, y2)).toBeLessThanOrEqual(119);
    }
    const offsets = (read as [number, number, number, number][]).map(([x1, y1]) => x1 + y1);
    expect(offsets.slice(1).map((o, i) => o - offsets[i]!)).toEqual(Array.from({ length: 20 }, () => 6));
  });

  it('a box with no room for the inset keeps its whole area: one line through the middle of a 3 by 3 box', () => {
    expect(hatchPath(0, 0, 3, 3)).toBe('M0,3L3,0');
  });

  it('a mark of any size carries at least one line: a thin bin, a total under a pixel tall, and a box under a pixel each way', () => {
    expect(hatchPath(5, 0, 1, 40)).toBe('M5,2.5L6,1.5M5,8.5L6,7.5M5,14.5L6,13.5M5,20.5L6,19.5M5,26.5L6,25.5M5,32.5L6,31.5M5,38.5L6,37.5');
    expect(hatchPath(0, 99.6, 30, 0.4)).toBe('M2.8,100L3.2,99.6M8.8,100L9.2,99.6M14.8,100L15.2,99.6M20.8,100L21.2,99.6M26.8,100L27.2,99.6');
    expect(hatchPath(0, 0, 0.5, 0.5)).toBe('M0,0.5L0.5,0');
  });

  it('nothing for a box with no area, or with a size that is not a number', () => {
    for (const [width, height] of [[0, 10], [10, 0], [-3, 10], [10, -3], [Number.NaN, 10], [10, Number.NaN], [Number.POSITIVE_INFINITY, 10]] as const) expect(hatchPath(0, 0, width, height)).toBe('');
    expect(hatchPath(Number.NaN, 0, 10, 10)).toBe('');
    expect(hatchPath(0, Number.NEGATIVE_INFINITY, 10, 10)).toBe('');
  });
});
