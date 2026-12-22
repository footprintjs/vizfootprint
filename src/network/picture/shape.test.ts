import { describe, expect, it } from 'vitest';
import { borderToward, countOverlapping, distanceToSegment, enters, holds, overlap, placedNode } from './shape.js';
import type { PlacedShape, Point } from './types.js';

const at = (x: number, y: number): Point => ({ x, y });
const circle = (x: number, y: number, r: number) => placedNode({ x, y, r }, 0)!;
const box = (x: number, y: number, width: number, height: number) => placedNode({ x, y, width, height }, 0)!;

describe('placedNode', () => {
  it('has no place without two real coordinates', () => {
    expect(placedNode(undefined, 0)).toBeUndefined();
    for (const bad of [NaN, Infinity, undefined as never]) {
      expect(placedNode({ x: bad, y: 0, r: 5 }, 0)).toBeUndefined();
      expect(placedNode({ x: 0, y: bad, r: 5 }, 0)).toBeUndefined();
    }
    expect(placedNode({ x: 0, y: 0, r: 0 }, 3)).toMatchObject({ node: 3, halfWidth: 0 });
  });

  it('refuses a node that reaches past the limit of a plot, with room for a line around it, and names it', () => {
    const far = 1e9 - 500;
    for (const place of [{ x: far, y: 0, r: 0 }, { x: 0, y: -far, width: 9, height: 0 }, { x: 0, y: 0, r: far }, { x: far / 2, y: 0, width: far, height: 1 }]) {
      expect(placedNode(place, 7)).toBeDefined();
    }
    for (const place of [{ x: far + 1, y: 0, r: 0 }, { x: 0, y: -far, width: 0, height: 2 }, { x: 0, y: 0, r: 1e300 }, { x: far / 2, y: 0, width: far + 2, height: 1 }, { x: 1e300, y: 0, r: 1 }]) {
      expect(() => placedNode(place, 7)).toThrow('Node 7 reaches too far out');
    }
  });

  it('refuses a size that is no size, and names the node', () => {
    const sizes = [{ r: -1 }, { r: NaN }, { r: Infinity }, { r: undefined }, { width: 10 }, { width: 10, height: -2 }, {}] as unknown as PlacedShape[];
    for (const size of sizes) expect(() => placedNode({ ...size, x: 0, y: 0 }, 7)).toThrow('Node 7 needs a radius, or a width and a height, of 0 or more');
  });
});

describe('a circle and a box', () => {
  it('hold what is inside them, their border included', () => {
    expect(holds(circle(0, 0, 10), at(6, 8))).toBe(true);
    expect(holds(circle(0, 0, 10), at(9, 9))).toBe(false); // in its box, not in the circle
    expect(holds(box(0, 0, 20, 10), at(10, 5))).toBe(true);
    expect(holds(box(0, 0, 20, 10), at(9, 6))).toBe(false);
  });

  it('are left where a line from their middle crosses the border', () => {
    expect(borderToward(circle(0, 0, 10), at(30, 40))).toEqual(at(6, 8));
    expect(borderToward(box(0, 0, 20, 10), at(40, 0))).toEqual(at(10, 0));
    expect(borderToward(box(0, 0, 20, 10), at(0, -40))).toEqual(at(0, -5));
    expect(borderToward(box(0, 0, 20, 10), at(-40, 40))).toEqual(at(-5, 5));
    for (const shape of [circle(0, 0, 10), box(0, 0, 20, 20)]) for (const p of [at(0, 0), at(3, 2), at(10, 0)]) expect(borderToward(shape, p)).toBeUndefined();
  });
});

describe('overlap', () => {
  it('is lying over each other, not touching, and does not take a circle for its box', () => {
    expect(overlap(circle(0, 0, 10), circle(19, 0, 10))).toBe(true);
    expect(overlap(circle(0, 0, 10), circle(20, 0, 10))).toBe(false);
    expect(overlap(circle(0, 0, 10), circle(15, 15, 10))).toBe(false); // their boxes overlap
    expect(overlap(box(0, 0, 20, 10), box(19, 9, 20, 10))).toBe(true);
    expect(overlap(box(0, 0, 20, 10), box(20, 0, 20, 10))).toBe(false);
    expect(overlap(box(0, 0, 20, 10), box(0, 10, 20, 10))).toBe(false);
    for (const [r, over] of [[5, false], [8, true]] as const) { // off the corner by (4, 5)
      expect(overlap(box(0, 0, 20, 10), circle(14, 10, r))).toBe(over);
      expect(overlap(circle(14, 10, r), box(0, 0, 20, 10))).toBe(over);
    }
    expect(overlap(box(0, 0, 20, 10), circle(1, 1, 1))).toBe(true); // inside it
  });

  it('counts each node once, however many it lies over', () => {
    expect(countOverlapping([])).toBe(0);
    expect(countOverlapping([circle(50, 0, 10), circle(0, 0, 10), circle(5, 0, 10), circle(9, 0, 10), circle(5, 50, 10), circle(70, 0, 10)])).toBe(3);
  });
});

describe('a straight piece', () => {
  it('is as far from a point as its nearest point', () => {
    expect(distanceToSegment(at(5, 3), at(0, 0), at(10, 0))).toBe(3);
    expect(distanceToSegment(at(-3, 4), at(0, 0), at(10, 0))).toBe(5);
    expect(distanceToSegment(at(13, 4), at(0, 0), at(10, 0))).toBe(5);
    expect(distanceToSegment(at(3, 4), at(0, 0), at(0, 0))).toBe(5);
  });

  it('enters a shape when it runs through it, not when it runs beside it', () => {
    const wide = box(0, 0, 40, 20), round = circle(0, 0, 10);
    for (const shape of [wide, round]) {
      expect(enters(at(-50, 0), at(50, 1), shape, 0)).toBe(true);
      expect(enters(at(-50, 10), at(50, 10), shape, 0)).toBe(false); // along the border
      expect(enters(at(-50, 10), at(50, 10), shape, 1)).toBe(true);
      expect(enters(at(-50, 0), at(-21, 0), shape, 0)).toBe(false);
      expect(enters(at(21, 0), at(50, 0), shape, 0)).toBe(false);
      expect(enters(at(0, -50), at(0, -11), shape, 0)).toBe(false);
      expect(enters(at(0, 11), at(0, 50), shape, 0)).toBe(false);
    }
    expect(enters(at(10, 25), at(35, 0), wide, 0)).toBe(false); // past the corner, on a slant
    expect(enters(at(5, 20), at(30, -5), wide, 0)).toBe(true);
    expect(enters(at(9, 9), at(20, 9), round, 0)).toBe(false); // in the corner of the circle's box
  });
});
