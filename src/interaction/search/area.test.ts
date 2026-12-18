import { afterEach, expect, it, vi } from 'vitest';
import { createPointIndex } from '../pointIndex.js';
import { prepareDensePlot, prepareDensePlotAsync } from '../../dense/index.js';
import { createExecution } from '../../execution/index.js';
import { broad, sourceOrder } from './area.js';
import * as splits from './partition.js';

afterEach(() => vi.restoreAllMocks());

it('skips comparator sorting of large selections and handles one-dimensional extents', () => {
  const ids = Array.from({ length: 1_024 }, (_, i) => 2_046 - 2 * i);
  const sort = vi.spyOn(ids, 'sort');
  const ordered = sourceOrder(ids, 2048);
  expect(sort).not.toHaveBeenCalled();
  expect(ordered).toEqual(Array.from({ length: 1024 }, (_, i) => 2 * i));
  const line = { x0: 2, x1: 2, y0: 0, y1: 100 };
  expect(broad({ ...line, y1: 20 }, line)).toBe(true);
  expect(broad({ ...line, y1: 1 }, line)).toBe(false);
  expect(broad({ ...line, x0: 3, x1: 5 }, line)).toBe(false);
});

const points = Array.from({ length: 4096 }, (_, i) => ({ x: (i * 7) % 64, y: (i * 31) % 65 }));

it('prepares a dense image without an eager tree and reuses already visited branches', async () => {
  const partition = vi.spyOn(splits, 'partition');
  const data = { version: 1, rows: points.map((p, i) => ({ ...p, id: String(i) })) };
  const options = { kind: 'scatter', width: 960, height: 540 } as const;
  const executor = createExecution();
  try {
    const direct = prepareDensePlot(data, options);
    const asyncPlot = await prepareDensePlotAsync(data, options, { executor });
    expect(partition.mock.calls.length).toBe(0);
    for (const plot of [direct, asyncPlot]) {
      partition.mockClear();
      const at = plot.points[0]!;
      expect(plot.nearest(at, 0)).toEqual(['0']);
      const first = partition.mock.calls.length;
      expect(first).toBeGreaterThan(0);
      expect(first).toBeLessThan(32);
      expect(plot.nearest(at, 0)).toEqual(['0']);
      expect(partition).toHaveBeenCalledTimes(first);
    }
  } finally { executor.close(); }
});

it('scans a crowded pocket without changing later sparse lookups', () => {
  const cloud = points.map((p, i) => i % 5 ? { x: 30, y: 30 } : p);
  const partition = vi.spyOn(splits, 'partition');
  const auto = createPointIndex(cloud);
  const scan = createPointIndex(cloud, { strategy: 'scan' });
  const pocket = { left: 29, top: 29, right: 31, bottom: 31 };
  expect(auto.box(pocket)).toEqual(scan.box(pocket));
  expect(partition.mock.calls.length).toBe(0);
  expect(auto.nearest(points[0]!)).toEqual(scan.nearest(points[0]!));
  expect(partition.mock.calls.length).toBeGreaterThan(0);
  expect(auto.lastStrategy).toBe('kd-tree');
});

it.each([511, 512, 4096])('matches source order on scattered and clustered snapshots of %i positions', n => {
  for (const cloud of [points.slice(0, n), points.slice(0, n).map((p, i) => i % 5 ? { x: 30, y: 30 } : p)]) {
    const scan = createPointIndex(cloud, { strategy: 'scan' });
    const auto = createPointIndex(cloud);
    const partition = vi.spyOn(splits, 'partition');
    const broad = { left: 15, right: 49, top: 16, bottom: 48 };
    expect(auto.box(broad)).toEqual(scan.box(broad));
    expect(partition.mock.calls.length).toBe(0);
    partition.mockRestore();
    for (const at of [{ x: 30, y: 30 }, { x: 5, y: 0 }]) {
      for (const strategy of ['auto', 'grid', 'kd-tree'] as const) {
        const index = strategy === 'auto' ? auto : createPointIndex(cloud, { strategy });
        expect(index.nearest(at, { k: 5 })).toEqual(scan.nearest(at, { k: 5 }));
        for (const r of [0, 1, 24, 100]) {
          const { x, y } = at;
          const ring = [{ x: x-r, y: y-r }, { x: x+r, y: y-r }, { x: x+r, y: y+r }, { x: x-r, y: y+r }];
          const box = { left: x-r, right: x+r, top: y-r, bottom: y+r };
          expect(index.box(box)).toEqual(scan.box(box));
          expect(index.radius(at, r)).toEqual(scan.radius(at, r));
          expect(index.lasso(ring)).toEqual(scan.lasso(ring));
        }
      }
    }
  }
});
