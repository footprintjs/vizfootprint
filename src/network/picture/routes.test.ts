import { describe, expect, it } from 'vitest';
import { networkOfPairs } from './network.fixture.js';
import { routesOf } from './routes.js';
import { placedNode } from './shape.js';

describe('routesOf', () => {
  it('looks at few ways for a bundle that has to stand very close', () => {
    // Two very wide boxes, one above the other with a hundredth of a px between them, and a node on the line that joins them.
    const wide = 1e6;
    const placed = [{ x: 0, y: 0, width: wide, height: 40 }, { x: wide / 2, y: -40.01, width: wide, height: 40 }, { x: wide / 4, y: -20.005, r: 1 }].map((place, i) => placedNode(place, i)!);
    let looks = 0;
    const { halfWidth } = placed[0]!; // read for every way that is tried
    placed[0] = Object.defineProperty({ ...placed[0]! }, 'halfWidth', { get: () => { looks++; return halfWidth; } });
    const routes = routesOf(networkOfPairs(3, [[0, 1], [1, 0], [1, 0], [1, 0]]), placed, true);
    expect(routes.map((route) => route?.behind)).toEqual([1, 1, 1, 1]); // all are drawn, and there is no way around in 220 px
    expect(looks).toBeGreaterThan(0);
    expect(looks).toBeLessThan(5000);
  });

  it('brings a bundle no closer than it has to stand', () => {
    // 20 px between two boxes: bows 22 px apart would run into them, and half of that fits.
    const placed = [{ x: 0, y: 0, width: 120, height: 40 }, { x: 40, y: 60, width: 120, height: 40 }].map((place, i) => placedNode(place, i)!);
    const [one, other] = routesOf(networkOfPairs(2, [[0, 1], [1, 0]]), placed, false).map((route) => route!.points[6]!);
    expect(Math.hypot(one!.x - other!.x, one!.y - other!.y)).toBeGreaterThan(15);
  });
});
