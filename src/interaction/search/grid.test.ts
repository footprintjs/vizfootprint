import { expect, it } from 'vitest';
import { createBoundsCandidates, createPointIndex } from '../index.js';
import { grid } from './grid.js';
import { extent, type Point } from './bounds.js';
import { nearestQuery } from './nearest.js';

it('stops a pinned grid once the nearest ties fit inside the visited cells', () => {
  const points = Array.from({ length: 65536 }, (_, i) => ({ x: i % 256, y: i >>> 8 }));
  const { query, result } = nearestQuery(points, 127.5, 127.5, 1, Infinity, -1);
  let visits = 0;
  grid(points, extent(points))({
    ...query,
    get limit() { return query.limit; },
    visit(i) { visits++; query.visit(i); },
  });
  expect(result()).toEqual([32639, 32640, 32895, 32896]);
  expect(visits).toBeLessThan(512);
});

it('agrees with a scan across empty rings, clipped edges and heavily repeated coordinates', () => {
  const points = Array.from({length: 4096}, (_, i) => ({x: i < 4000 ? 6 : -7, y: i % 32}));
  const indexed = createPointIndex(points, {strategy: 'grid'});
  const scan = createPointIndex(points, {strategy: 'scan'});
  for (const at of [{x: 0, y: 3}, {x: 60, y: 60}, {x: -10, y: -10}, {x: -7, y: 0}]) {
    for (const maxDistance of [0, 1, 8, 128]) {
      expect(indexed.nearest(at, {k: 7, maxDistance})).toEqual(scan.nearest(at, {k: 7, maxDistance}));
    }
  }
});

it('uses the same cells for a plain JS host with inclusive hit boxes', () => {
  const marks = Array.from({length: 64}, (_, i) => {
    const x = i % 8, y = i >>> 3;
    return { i, bounds: { left: x, top: y, right: x + 1, bottom: y + 1 } };
  });
  const lookup = createBoundsCandidates(marks)!;
  const hit = (at: Point) => lookup(at).map(item => item.i);
  expect(hit({x: 1, y: 1})).toEqual([0, 1, 8, 9]);
  expect(hit({x: 9, y: 0})).toEqual([]);
  expect(createBoundsCandidates([])).toBeUndefined();
});
