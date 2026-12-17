import { describe, expect, it } from 'vitest';
import { createPointIndex } from 'vizfootprint/interaction';

const p = (x: number, y: number) => ({ x, y });
const zero = p(0, 0);
const sample = [zero, p(1, 0), p(0, -1), p(0, 1), p(1, 1), p(2, 2), p(0, 0), p(0.2, 0.3)];

describe.each(['auto','scan','grid','kd-tree'] as const)('%s point index', strategy => {
  const index = createPointIndex(sample, { strategy });

  it('retains coincident and equidistant marks even at the kth boundary', () => {
    expect(index.nearest(zero)).toEqual([0, 6]);
    expect(index.nearest(zero, { k: 4 })).toEqual([0, 6, 7, 1, 2, 3]);
    expect(index.nearest(zero, { exclude: 0, maxDistance: 0 })).toEqual([6]);
    expect(index.nearest(p(50, 50), { maxDistance: 2 })).toEqual([]);
    expect(index.nearest(zero, { k: 256, maxDistance: 1 })).toEqual([0, 6, 7, 1, 2, 3]);
    expect(index.lastStrategy).toBe(strategy === 'auto' ? 'scan' : strategy);
  });

  it('keeps the complete inclusive region in source order for reversed and zero-width boxes', () => {
    expect(index.box({ left: 1, top: 1, right: 0, bottom: 0 })).toEqual([0, 1, 3, 4, 6, 7]);
    expect(index.box({ left: 0, top: 1, right: 0, bottom: -1 })).toEqual([0, 2, 3, 6]);
    expect(index.radius(zero, 1)).toEqual([0, 1, 2, 3, 6, 7]);
    expect(index.radius(zero, Infinity)).toEqual(sample.map((_, i) => i));
  });

  it('refines a lasso by the edges, with either winding and optional closing vertex', () => {
    const path = [p(0, 0), p(2, 0), p(0, 2)];
    expect(index.lasso(path)).toEqual([0, 1, 3, 4, 6, 7]);
    expect(index.lasso([...path, zero].reverse())).toEqual([0, 1, 3, 4, 6, 7]);
    expect(index.lasso([p(0, 0), p(2, 0), p(2, 0.5), p(0.5, 0.5), p(0.5, 2), p(0, 2)])).toEqual([0, 1, 3, 6, 7]);
  });

  it('uses a snapshot and never carries a previous result into the next read', () => {
    const a = [p(1,1)];
    const snapshot = createPointIndex(a, { strategy });
    a[0]!.x = 30;
    a.push(p(0,0));
    expect(snapshot.size).toBe(1);
    expect(snapshot.nearest(p(1, 1), { maxDistance: 0 })).toEqual([0]);
    expect(snapshot.nearest(zero, { exclude: 0 })).toEqual([]);
    expect(createPointIndex([], { strategy }).nearest(zero)).toEqual([]);
  });
});

it('refuses invalid coordinates, strategies, counts, distances, shapes and row references', () => {
  const index = createPointIndex([zero]);
  expect(() => createPointIndex([p(Infinity, 0)])).toThrow(RangeError);
  expect(() => createPointIndex([p(1e9+1, 0)])).toThrow(RangeError);
  expect(() => createPointIndex([], { strategy: 'bad' as never })).toThrow(RangeError);
  expect(() => index.nearest(p(NaN, 0))).toThrow(RangeError);
  for (const k of [0, 257, 1.2]) expect(() => index.nearest(zero, { k })).toThrow(RangeError);
  for (const exclude of [-1, 1, 0.5]) expect(() => index.nearest(zero, { exclude })).toThrow(RangeError);
  for (const d of [-1, NaN, '1' as never]) expect(() => index.radius(zero, d)).toThrow(RangeError);
  expect(() => index.lasso([zero])).toThrow(RangeError);
  expect(() => index.lasso(Array(513).fill(zero))).toThrow(RangeError);
});

it.each([1e-200, -1e-200, 1, -1])('separates the edge and both sides of a triangle at scale %s', scale => {
  const ring = [zero, p(scale, 0), p(0, scale)];
  const points = [0.75, 0.25, 0.5].map(v => p(v * scale, v * scale));
  expect(createPointIndex(points).lasso(ring)).toEqual([1, 2]);
});
