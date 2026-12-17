import { expect, it } from 'vitest';
import { createPointIndex } from '../../interaction/index.js';
import { createExecution, type Executor } from '../index.js';
import { preparePointIndex } from './index.js';

it('builds a snapshot without detaching caller data, matching a scan for all queries and ties', async () => {
  let seed = 943;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % 101;
  const executor = createExecution();
  for (const n of [0, 1, 16, 17, 32, 33, 65, 512, 1001, 4096]) {
    const points = Array.from({ length: n }, () => ({ x: rand(), y: rand() }));
    const scan = createPointIndex(points, { strategy: 'scan' });
    const promise = preparePointIndex(points, { executor });
    if (points.length) points[0]!.x = 2000;
    const tree = await promise;
    expect(tree.size).toBe(n);
    for (let t = 0; t < 10; t++) {
      const p = { x: rand(), y: rand() };
      const opts = { k: 4, maxDistance: 50 };
      expect(tree.nearest(p, opts)).toEqual(scan.nearest(p, opts));
      expect(tree.radius(p, 20)).toEqual(scan.radius(p, 20));
      const box = { left: p.x, top: p.y, right: 67, bottom: 38 };
      expect(tree.box(box)).toEqual(scan.box(box));
      const ring = [p, { x: 3, y: 5 }, { x: 93, y: 7 }, { x: 3, y: 95 }];
      expect(tree.lasso(ring)).toEqual(scan.lasso(ring));
    }
    expect(tree.lastStrategy).toBe('kd-tree');
  }
});

it('honors cancellation, malformed coordinates and invalid positions', async () => {
  const pts = Array.from({ length: 32 }, () => ({ x: 1, y: 1 }));
  const executor = createExecution();
  const all = await preparePointIndex(pts, { executor });
  expect(all.nearest(pts[0]!)).toHaveLength(32);
  await expect(preparePointIndex(pts, { executor, signal: AbortSignal.abort() })).rejects.toMatchObject({
    name: 'AbortError',
  });
  await expect(preparePointIndex([{ x: Infinity, y: 0 }], { executor })).rejects.toThrow('coordinate');
  for (const ids of [[], new Uint32Array(32), new Uint32Array(32).fill(32)]) {
    const fake = { run: async () => ({ boxes: new Float64Array(12), ids }) } as unknown as Executor;
    await expect(preparePointIndex(pts, { executor: fake })).rejects.toThrow('index');
  }
});

it('rejects a stale reply even when a host adapter ignores cancellation', async () => {
  const controller = new AbortController();
  const executor = { run: async () => controller.abort() } as unknown as Executor;
  await expect(preparePointIndex([], { executor, signal: controller.signal })).rejects.toMatchObject({
    name: 'AbortError',
  });
});

it('discards adapter bounds that could silently prune a hit', async () => {
  for (const count of [1, 17]) {
    const points = Array.from({ length: count }, (_, i) => ({ x: i + 1, y: 5 }));
    const ids = Uint32Array.from(points, (_, i) => i);
    const boxes = new Float64Array(count > 1 ? 12 : 4);
    if (count > 1) boxes[1] = boxes[2] = boxes[3] = 1;
    const fake = { run: async () => ({ ids, boxes }) } as unknown as Executor;
    await expect(preparePointIndex(points, { executor: fake })).rejects.toThrow(count > 1 ? 'branch' : 'leaf');
  }
});

it('prepares repeated searches and yields through the host scheduler', async () => {
  const points = Array.from({ length: 8192 }, (_, x) => ({ x, y: x % 19 }));
  const { sliced } = await import('../index.js');
  let pauses = 0;
  const executor = createExecution({
    strategy: 'sliced',
    adapters: {
      sliced: sliced(async () => {
        pauses++;
      }),
    },
  });
  const a = await preparePointIndex(points, { executor });
  const b = await preparePointIndex(points, { executor: createExecution() });
  expect(pauses).toBeGreaterThan(0);
  expect(a.nearest({ x: 203, y: 10 })).toEqual(b.nearest({ x: 203, y: 10 }));
});
