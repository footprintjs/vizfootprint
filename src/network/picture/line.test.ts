import { describe, expect, it } from 'vitest';
import { drawnLine, lineBetween, loopAt } from './line.js';
import { placedNode } from './shape.js';
import type { PlacedShape } from './types.js';

const node = (place: PlacedShape) => placedNode(place, 0)!;
const [left, right] = [node({ x: 0, y: 0, r: 10 }), node({ x: 100, y: 0, width: 20, height: 30 })];
const draw = (bow: number, directed = true) => drawnLine(lineBetween(left, right, bow)!, directed);

describe('a line between two nodes', () => {
  it('runs straight from border to border, with an arrowhead whose tip is its end', () => {
    expect(draw(0)).toEqual({
      points: [{ x: 10, y: 0 }, { x: 90, y: 0 }],
      path: 'M10,0L90,0',
      middle: { x: 50, y: 0 },
      arrow: [{ x: 90, y: 0 }, { x: 82, y: 3.6 }, { x: 82, y: -3.6 }],
    });
    expect('arrow' in draw(0, false)).toBe(false);
  });

  it('bows to its right-hand side, which is down for a line that runs to the right, by at least as much as asked', () => {
    for (const bow of [20, -20]) {
      const { y } = draw(bow).middle;
      expect(Math.sign(y)).toBe(Math.sign(bow));
      expect(Math.abs(y)).toBeGreaterThan(20); // at least the bow
      expect(Math.abs(y)).toBeLessThan(40); // and less than twice as much
    }
    expect(draw(20).path).toMatch(/^M[-\d.]+,[-\d.]+Q[-\d.]+,[-\d.]+ [-\d.]+,[-\d.]+$/);
    expect(draw(20).points).toHaveLength(13);
    expect(draw(20).points[6]).toEqual(draw(20).middle);
  });

  it('points the arrowhead the way the curve arrives', () => {
    const [tip, one, other] = draw(30).arrow!;
    expect(tip).toEqual(draw(30).points.at(-1));
    expect((one!.y + other!.y) / 2).toBeGreaterThan(tip!.y); // it comes from below
    expect((one!.x + other!.x) / 2).toBeLessThan(tip!.x);
  });

  it('gives a short line a small arrowhead, never longer than half the line', () => {
    expect(drawnLine(lineBetween(left, node({ x: 26, y: 0, r: 10 }), 0)!, true).arrow).toEqual([{ x: 16, y: 0 }, { x: 13, y: 1.35 }, { x: 13, y: -1.35 }]);
  });

  it.each([
    ['share one place', { x: 0, y: 0, r: 4 }],
    ['lie over each other', { x: 11, y: 0, r: 30 }],
    ['hold one another', { x: 2, y: 0, r: 50 }],
  ])('has no room when the two nodes %s', (_, place) => {
    for (const bow of [0, 8]) {
      expect(lineBetween(left, node(place), bow)).toBeUndefined();
      expect(lineBetween(node(place), left, bow)).toBeUndefined();
    }
  });

  it('has no room at 1.95 px and room from 2 px on, for a straight line and for a bow', () => {
    for (const bow of [0, 8]) for (const x of [20, 21.95]) expect(lineBetween(left, node({ x, y: 0, r: 10 }), bow)).toBeUndefined();
    expect(lineBetween(left, node({ x: 22, y: 0, r: 10 }), 0)!.route).toEqual([{ x: 10, y: 0 }, { x: 12, y: 0 }]);
    expect(lineBetween(left, node({ x: 22, y: 0, r: 10 }), 8)!.route).toHaveLength(3);
  });

  it('measures a bow from the middle of the gap, not from the middle between two unequal nodes', () => {
    const large = node({ x: 250, y: 0, width: 300, height: 200 }); // its border is at 100, its middle at 250
    expect(lineBetween(left, large, 11)!.route[1]).toEqual({ x: 55, y: 22 });
    expect(lineBetween(large, left, 11)!.route[1]).toEqual({ x: 55, y: -22 });
  });

  it('refuses a bow that would end in a node or dip into one, and draws a smaller one', () => {
    const [above, below] = [node({ x: 0, y: 0, width: 120, height: 40 }), node({ x: 40, y: 60, width: 120, height: 40 })]; // 20 px apart
    expect(lineBetween(above, below, 11)).toBeUndefined();
    expect(lineBetween(above, below, 5.5)!.route).toHaveLength(3);
    // The stop lies outside both, past a corner of the box, and the curve would cut that corner.
    const [small, wide] = [node({ x: 0, y: 0, r: 8 }), node({ x: 95, y: 168, width: 300, height: 200 })];
    expect(lineBetween(small, wide, 58)).toBeUndefined();
    expect(lineBetween(small, wide, 22)!.route).toHaveLength(3);
  });
});

describe('a loop', () => {
  it('stands at the top right corner and ends on the border', () => {
    const drawn = drawnLine(loopAt(right, 34), true);
    expect(drawn.path).toBe('M105,-15C105,-49 144,-7.5 110,-7.5');
    expect(drawn.arrow).toEqual([{ x: 110, y: -7.5 }, { x: 118, y: -11.1 }, { x: 118, y: -3.9 }]);
    expect(drawn.middle.x).toBeGreaterThan(110);
    expect(drawn.middle.y).toBeLessThan(-15);
    const round = loopAt(left, 34).route;
    for (const end of [round[0]!, round.at(-1)!]) expect(Math.hypot(end.x, end.y)).toBeCloseTo(10, 12);
  });
});
