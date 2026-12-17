import { expect, it } from 'vitest';
import { pointSearch } from './index.js';
import { createPointIndex } from '../pointIndex.js';

const lattice = (n: number) => Array.from({ length: n * n }, (_, i) => ({ x: i % n, y: Math.floor(i / n) }));

it.each([[1, 'grid'], [Infinity, 'grid']] as const)(
  'scans the first nearest query with distance %s and indexes the next on the same snapshot',
  (maxDistance, next) => {
    const points = lattice(32).slice(0, 512);
    const at = { x: 0, y: 0 };
    const options = { exclude: 0, maxDistance };
    const index = createPointIndex(points);
    for (const expected of ['scan', next, next]) {
      expect(index.nearest(at, options)).toEqual([1, 32]);
      expect(index.lastStrategy).toBe(expected);
    }
    const redraw = createPointIndex(points);
    expect(redraw.nearest(at, options)).toEqual([1, 32]);
    expect(redraw.lastStrategy).toBe('scan');
  },
);

it.each(['scan', 'grid', 'kd-tree'] as const)('honors a pinned %s on the first nearest query', strategy => {
  const index = createPointIndex(lattice(32), { strategy });
  expect(index.nearest({ x: 0, y: 0 })).toEqual([0]);
  expect(index.lastStrategy).toBe(strategy);
});

it('routes the same snapshot by the requested work and records the last query', () => {
  const points = lattice(32);
  const search = pointSearch(points);
  expect(search.lastStrategy).toBe('scan');
  expect(search.box(0, 0, 1, 1)).toEqual([0, 1, 32, 33]);
  expect(search.lastStrategy).toBe('grid');
  expect(search.nearest(0, 0, 1, 1, 0)).toEqual([1, 32]);
  expect(search.lastStrategy).toBe('grid');
  expect(search.nearest(15.5, 15.5, 1, Infinity, -1)).toEqual([495, 496, 527, 528]);
  expect(search.lastStrategy).toBe('grid');
  expect(search.box(0, 0, 15, 15)).toHaveLength(256);
  expect(search.lastStrategy).toBe('scan');
  expect(search.nearest(2, 3, 256, Infinity, 98).length).toBeGreaterThanOrEqual(256);
  expect(search.lastStrategy).toBe('scan');
  expect(search.box(0, 0, 0, 0)).toEqual([0]);
  expect(search.lastStrategy).toBe('grid');
});

it('detects a dense cluster even when outliers fill the other cells', () => {
  const points = [...lattice(32), ...Array.from({ length: 500 }, () => ({ x: 1, y: 1 }))];
  const search = pointSearch(points);
  expect(search.box(0, 0, 1, 1)).toHaveLength(504);
  expect(search.lastStrategy).toBe('scan');
  expect(search.box(2, 2, 3, 3)).toEqual([66, 67, 98, 99]);
  expect(search.lastStrategy).toBe('kd-tree');
  expect(search.nearest(1, 1, 1, Infinity, 33)).toHaveLength(500);
  expect(search.lastStrategy).toBe('kd-tree');
  expect(search.nearest(1, 1, 1, 0, 33)).toHaveLength(500);
  expect(search.lastStrategy).toBe('kd-tree');
});

it('handles a long sorted vertical line without deep recursion', () => {
  const points = Array.from({ length: 65_536 }, (_, i) => ({ x: 7, y: i }));
  const search = pointSearch(points);
  expect(search.box(7, 65_534, 7, 65_535)).toEqual([65_534, 65_535]);
  expect(search.lastStrategy).toBe('kd-tree');
  expect(search.nearest(7, 0, 2, Infinity, 0)).toEqual([1, 2]);
  expect(search.box(-100, -100, 6, 100)).toEqual([]);
  expect(search.box(7, -1, 7, 65_536)).toHaveLength(points.length);
  expect(search.lastStrategy).toBe('scan');
});

it('keeps all equal-distance positions even when every point coincides', () => {
  const points = Array.from({ length: 32_768 }, () => ({ x: 0, y: 0 }));
  const search = pointSearch(points);
  const tied = search.nearest(0, 0, 1, 0, 0);
  expect(tied).toHaveLength(points.length - 1);
  expect(tied.every((id, i) => id === i + 1)).toBe(true);
  expect(search.lastStrategy).toBe('scan');
  expect(search.nearest(0, 0, 1, 0, 0)).toEqual(tied);
  expect(search.lastStrategy).toBe('kd-tree');
  expect(search.box(1, 1, 2, 2)).toEqual([]);
  expect(search.box(0, 0, 0, 0)).toHaveLength(points.length);
});

it('keeps every match when the sample misses a regularly spaced set', () => {
  const points = Array.from({ length: 2048 }, (_, i) => i % 16 === 8 ? { x: 10, y: 10 } : { x: 0, y: 0 });
  const search = pointSearch(points);
  expect(search.box(0, 0, 1, 1)).toEqual(points.flatMap((p, i) => p.x === 0 ? [i] : []));
  expect(search.lastStrategy).toBe('kd-tree');
});

it('indexes only once even when the focus crosses a cluster and a large result briefly needs a scan', () => {
  const points = [...lattice(32), ...Array.from({ length: 1024 }, () => ({ x: 1, y: 1 }))];
  const index = createPointIndex(points);
  const sparse = { x: 30, y: 30 };
  const dense = { x: 1, y: 1 };
  expect(index.nearest(sparse)).toEqual([990]);
  expect(index.lastStrategy).toBe('scan');
  expect(index.nearest(sparse)).toEqual([990]);
  expect(index.lastStrategy).toBe('grid');
  expect(index.box({ left: 0, top: 0, right: 31, bottom: 31 })).toHaveLength(2048);
  expect(index.lastStrategy).toBe('scan');
  expect(index.nearest(dense, { maxDistance: 0 })).toHaveLength(1025);
  expect(index.lastStrategy).toBe('grid');
  const redraw = createPointIndex(points);
  redraw.nearest(dense);
  expect(redraw.nearest(dense)).toHaveLength(1025);
  expect(redraw.lastStrategy).toBe('kd-tree');
  expect(redraw.nearest(sparse)).toEqual([990]);
  expect(redraw.lastStrategy).toBe('kd-tree');
});
