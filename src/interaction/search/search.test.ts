import { describe, expect, it } from 'vitest';
import { pointSearch, radiusBounds, type Point, type Strategy } from './index.js';

const modes: Strategy[] = ['auto', 'scan', 'grid', 'kd-tree'];

describe.each(modes)('point search (%s)', mode => {
  it('handles empty input and excludes only the requested source position', () => {
    const empty = pointSearch([], mode);
    expect(empty.box(1, 1, 3, 5)).toEqual([]);
    expect(empty.nearest(0, 0, 4, Infinity, -1)).toEqual([]);
    const search = pointSearch([{ x: 0, y: 0 }, { x: 0, y: -0 }, { x: 1, y: 1 }], mode);
    expect(search.nearest(0, 0, 1, 0, 0)).toEqual([1]);
    expect(search.nearest(2, 2, 8, 1, -1)).toEqual([]);
    expect(search.nearest(2, 2, 8, Infinity, -1)).toEqual([2, 0, 1]);
    expect(search.box(0, 0, 0, 0)).toEqual([0, 1]);
    expect(search.lastStrategy).toBe(mode === 'auto' ? 'scan' : mode);
  });

  it('keeps a complete tie on the radius and drops the whole tie when the kth distance shrinks', () => {
    const near = [{ x: 4, y: 3 }, { x: -3, y: 4 }, { x: 0, y: -5 }, { x: -4, y: -3 }];
    const far = Array.from({ length: 64 }, (_, i) => ({ x: i % 2 ? 7 : -7, y: 0 }));
    const search = pointSearch([...far, ...near, { x: 0, y: 2 }, { x: 1, y: 0 }], mode);
    expect(search.nearest(0, 0, 3, Infinity, -1)).toEqual([69, 68, 64, 65, 66, 67]);
    expect(search.nearest(0, 0, 3, 5, 65)).toEqual([69, 68, 64, 66, 67]);
    expect(search.nearest(0, 0, 8, 5 - 1e-15, -1)).toEqual([69, 68]);
    expect(search.box(-4, -5, 4, 4)).toEqual([64, 65, 66, 67, 68, 69]);
  });

  it('admits subnormal distances without admitting another step past the radius', () => {
    const points = Array.from({ length: 100 }, (_, i) => ({ x: i * Number.MIN_VALUE, y: 0 }));
    const search = pointSearch(points, mode);
    expect(search.nearest(10 * Number.MIN_VALUE, 0, 20, Number.MIN_VALUE, -1)).toEqual([10, 9, 11]);
    expect(search.box(2 * Number.MIN_VALUE, 0, 5 * Number.MIN_VALUE, 0)).toEqual([2, 3, 4, 5]);
  });

  it('uses distance itself where rounded subtraction and bucket arithmetic meet', () => {
    const points: Point[] = Array.from({ length: 255 }, () => ({ x: -1e9, y: 0 }));
    points.push({ x: -1e-8, y: 0 }, { x: 0, y: 0 });
    const search = pointSearch(points, mode);
    expect(search.nearest(1e9, 0, 1, 1e9, -1)).toEqual([255, 256]);
    expect(search.box(-1e-8, 0, 0, 0)).toEqual([255, 256]);
    expect(search.box(-4e9, -4e9, 4e9, 4e9)).toHaveLength(points.length);
  });
});

it('keeps the radius envelope conservative across a rounded zero crossing', () => {
  expect(radiusBounds(1e9, -1e9, 1e9).x0).toBeLessThanOrEqual(-1e-8);
  expect(radiusBounds(1e9, -1e9, 1e9).y1).toBeGreaterThanOrEqual(1e-8);
  expect(radiusBounds(0, 0, Infinity)).toEqual({ x0: -Infinity, x1: Infinity, y0: -Infinity, y1: Infinity });
});
