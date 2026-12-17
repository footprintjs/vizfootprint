import { expect, it } from 'vitest';
import { pointSearch } from './index.js';

it('builds once, reads no coordinates on a complete miss and never partitions during a query', () => {
  let reads = 0;
  const points = Array.from({ length: 8192 }, (_, i) => ({
    get x() { reads++; return i; },
    get y() { reads++; return 0; },
  }));
  const search = pointSearch(points, 'kd-tree');
  expect(reads).toBeGreaterThan(0);
  reads = 0;
  expect(search.box(-5, -1, -1, 1)).toEqual([]);
  expect(reads).toBe(0);
  reads = 0;
  expect(search.nearest(1, 0, 1, Infinity, -1)).toEqual([1]);
  const cold = reads;
  reads = 0;
  expect(search.nearest(1, 0, 1, Infinity, -1)).toEqual([1]);
  expect(reads).toBe(cold);
  expect(reads).toBeLessThanOrEqual(32);
  reads = 0;
  expect(search.nearest(8191, 0, 1, Infinity, -1)).toEqual([8191]);
  expect(reads).toBeLessThanOrEqual(32);
});

it('prunes both halves when the query falls in the gap between them', () => {
  const points = Array.from({ length: 32 }, (_, i) => ({ x: i * 10, y: 0 }));
  const tree = pointSearch(points, 'kd-tree');
  expect(tree.box(151, 0, 159, 0)).toEqual([]);
  expect(tree.nearest(155, 0, 1, 4, -1)).toEqual([]);
  expect(tree.nearest(155, 0, 1, 5, -1)).toEqual([15, 16]);
});

it('preserves both sides, ties and exclusions after uneven pivots or repeated splits', () => {
  for (const points of [
    Array.from({ length: 4097 }, (_, i) => ({ x: Math.abs(2048 - i), y: 0 })),
    Array.from({ length: 1025 }, (_, i) => ({ x: 7, y: i % 2 ? 6 : 17 })),
    Array.from({ length: 1025 }, (_, i) => ({ x: i % 41, y: 1024 - i })),
  ]) {
    const tree = pointSearch(points, 'kd-tree');
    const scan = pointSearch(points, 'scan');
    for (let i = 0; i < points.length; i += 121) {
      const point = points[i]!;
      const query = [point.x, point.y, 3, Infinity, i] as const;
      expect(tree.nearest(...query)).toEqual(scan.nearest(...query));
    }
    expect(tree.box(-1, -1, 4096, 4096)).toEqual(points.map((_, i) => i));
  }
});
