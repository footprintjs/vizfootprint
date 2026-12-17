import { expect, it } from 'vitest';
import { boundsHold, circleHolds, rectHolds, ringsHold } from './contains.js';
import { createGeometryIndex } from './geometry/index.js';

it('applies the same inclusive edges to plot boxes and index bounds', () => {
  const plot = { left: -2, top: -1, right: 3, bottom: 4 };
  const bounds = { x0: -2, y0: -1, x1: 3, y1: 4 };
  for (const x of [-3, -2, 0, 3, 4]) {
    for (const y of [-2, -1, 0, 4, 5]) {
      const hit = Math.abs(x - 0.5) <= 2.5 && Math.abs(y - 1.5) <= 2.5;
      expect(rectHolds(plot, { x, y })).toBe(hit);
      expect(boundsHold(bounds, { x, y })).toBe(hit);
    }
  }
  expect(circleHolds(0, 0, 5, { x: -3, y: 4 })).toBe(true);
  expect(circleHolds(0, 0, 5, { x: -3, y: 5 })).toBe(false);
});

it('keeps renderer fill crossings distinct from inclusive selection on a shared border', () => {
  const left = [[0, 0], [2, 0], [2, 2], [0, 2]] as const;
  const right = [[2, 0], [4, 0], [4, 2], [2, 2]] as const;
  const border = { x: 2, y: 1 };
  expect(ringsHold([left], border)).toBe(false);
  expect(ringsHold([right], border)).toBe(true);
  expect(ringsHold([right, right], border)).toBe(false);
  const index = createGeometryIndex([left, right].map(ring => ({
    kind: 'area',
    rings: [ring.map(([x, y]) => ({ x, y }))],
  })));
  expect(index.hit(border)).toEqual([0, 1]);
});
