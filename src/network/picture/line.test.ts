import { describe, expect, it } from 'vitest';
import { drawnLine, lineBetween, loopAt, pointsOf } from './line.js';
import { placedNode } from './shape.js';
import type { PlacedShape } from './types.js';

const node = (place: PlacedShape) => placedNode(place, 0)!;
const [left, right] = [node({ x: 0, y: 0, r: 10 }), node({ x: 100, y: 0, width: 20, height: 30 })];
const draw = (bow: number, directed = true) => {
  const route = lineBetween(left, right, bow)!;
  return drawnLine(route, pointsOf(route), directed);
};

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
    const near = node({ x: 26, y: 0, r: 10 }), route = lineBetween(left, near, 0)!;
    expect(drawnLine(route, pointsOf(route), true).arrow).toEqual([{ x: 16, y: 0 }, { x: 13, y: 1.35 }, { x: 13, y: -1.35 }]);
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

  it('has no room at 1.95 px, room from 2 px on, and a bow finds room beside two nodes that touch', () => {
    for (const x of [20, 21.95]) {
      expect(lineBetween(left, node({ x, y: 0, r: 10 }), 0)).toBeUndefined();
      expect(lineBetween(left, node({ x, y: 0, r: 10 }), 8)).toHaveLength(3);
    }
    expect(lineBetween(left, node({ x: 22, y: 0, r: 10 }), 0)).toEqual([{ x: 10, y: 0 }, { x: 12, y: 0 }]);
  });
});

describe('a loop', () => {
  it('stands at the top right corner and ends on the border', () => {
    const route = loopAt(right, 34), drawn = drawnLine(route, pointsOf(route), true);
    expect(drawn.path).toBe('M105,-15C105,-49 144,-7.5 110,-7.5');
    expect(drawn.arrow).toEqual([{ x: 110, y: -7.5 }, { x: 118, y: -11.1 }, { x: 118, y: -3.9 }]);
    expect(drawn.middle.x).toBeGreaterThan(110);
    expect(drawn.middle.y).toBeLessThan(-15);
    const round = loopAt(left, 34);
    for (const end of [round[0]!, round.at(-1)!]) expect(Math.hypot(end.x, end.y)).toBeCloseTo(10, 12);
  });
});
