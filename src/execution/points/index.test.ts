import { expect, it } from 'vitest';
import { createPointIndex } from '../../interaction/index.js';
import { createExecution, type Executor } from '../index.js';
import { preparePointIndex } from './index.js';
import { buildPoints } from './build.js';
import { packTree } from '../../interaction/search/pack.js';

it('builds a snapshot without detaching caller data, matching a scan for all queries and ties', async () => {
  let seed = 943;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % 101;
  const executor = createExecution();
  for (const n of [0, 1, 16, 17, 32, 33, 65, 511, 512, 1001, 4096]) {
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
    expect(tree.lastStrategy).toBe(n < 512 ? 'scan' : 'kd-tree');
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
  for (const ids of [[], new Uint32Array(32), new Uint32Array(32).fill(32), new Uint32Array(31)]) {
    const fake = { run: async () => ({ boxes: new Float64Array(0), ids }) } as unknown as Executor;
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

it.each(['branch', 'leaf', 'duplicate', 'outside', 'shape'])('discards a damaged worker result (%s)', async issue => {
  const points = Array.from({ length: 512 }, (_, i) => ({ x: i + 1, y: 5 }));
  const packed = packTree(points);
  if (issue === 'branch') packed.boxes[4] = -1;
  if (issue === 'leaf') packed.boxes[31 * 4] = 2;
  if (issue === 'duplicate') packed.ids[1] = packed.ids[0]!;
  if (issue === 'outside') packed.ids[4] = points.length;
  const fake = { run: async () => issue === 'shape' ? { ...packed, boxes: [] } : packed } as unknown as Executor;
  const expected = issue === 'duplicate' || issue === 'outside' ? 'position' : issue;
  await expect(preparePointIndex(points, { executor: fake })).rejects.toThrow(expected);
});

it('returns the same scan or tree from the worker operation and direct entry', async () => {
  for (const n of [1, 511, 512, 4097]) {
    const points = Array.from({ length: n }, (_, i) => ({ x: i % 4, y: i % 31 }));
    const work = new Float64Array(points.flatMap(({ x, y }) => [x, y]));
    expect(buildPoints(work)).toEqual(packTree(points, n < 512 ? 'scan' : 'kd-tree'));
    const worker = { run: async ({ input }: { input: Float64Array }) => buildPoints(input) } as unknown as Executor;
    const prepared = await preparePointIndex(points, { executor: worker });
    const direct = createPointIndex(points);
    expect(prepared.lastStrategy).toBe(direct.lastStrategy);
    expect(prepared.nearest(points[0]!, { k: 20 })).toEqual(direct.nearest(points[0]!, { k: 20 }));
    expect(prepared.box({ left: 0, top: 1, right: 2, bottom: 4 })).toEqual(direct.box({ left: 0, top: 1, right: 2, bottom: 4 }));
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
