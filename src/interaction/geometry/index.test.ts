import { describe, expect, it } from 'vitest';
import { createGeometryIndex, type MarkGeometry, type Point } from 'vizfootprint/interaction';

const p = (x: number, y: number) => ({ x, y });
const box = (left: number, top: number, right: number, bottom: number): MarkGeometry =>
  ({ kind: 'box', left, top, right, bottom });
const segment = (from: Point, to: Point, radius?: number): MarkGeometry => ({ kind: 'segment', from, to, radius });
const area = (...rings: Point[][]): MarkGeometry => ({ kind: 'area', rings });
const square = (min: number, max: number) => [p(min, min), p(min, max), p(max, max), p(max, min)];

describe.each(['tree', 'scan'] as const)('geometry %s', strategy => {
  it('finds a long bar by its interior, preserves overlapping candle bodies and wicks, and clips hits', () => {
    const clip = { left: 0, top: 0, right: 100, bottom: 100 };
    const input = [
      box(1, -50, 5, 90), box(30, 40, 20, 20), segment(p(25, 10), p(25, 60), 1),
      box(25, 35, 35, 45), segment(p(30, 15), p(30, 55), 1),
    ];
    const index = createGeometryIndex(input, { strategy, clip });
    input.pop();
    clip.top = -5;
    expect(index.size).toBe(5);
    expect(index.hit(p(3, -1))).toEqual([]);
    expect(index.hit(p(3, 0))).toEqual([0]);
    expect(index.hit(p(4, 5))).toEqual([0]);
    expect(index.hit(p(25, 35))).toEqual([1, 2, 3]);
    expect(index.hit(p(30, 40))).toEqual([1, 3, 4]);
    expect(index.hit(p(27, 37))).toEqual([1, 3]);
    expect(index.hit(p(30, 55))).toEqual([4]);
    expect(index.hit(p(90, 90))).toEqual([]);
    expect(createGeometryIndex([], { strategy }).hit(p(0, 0))).toEqual([]);
  });

  it('respects gaps, rounded end caps, hairline boundaries, repeated and near-collinear vertices', () => {
    const start = p(0, 0);
    const index = createGeometryIndex([
      segment(start, p(4, 4)), segment(p(6, 6), p(10, 10)), segment(p(0, 20), p(10, 20), 5),
      segment(p(20, 20), p(20, 20), 1), segment(start, p(1e-200, 1e-200)),
    ], { strategy });
    start.x = 44;
    expect(index.hit(p(2, 2))).toEqual([0]);
    expect(index.hit(p(2, 2.0000000000000004))).toEqual([]);
    expect(index.hit(p(5, 5))).toEqual([]);
    expect(index.hit(p(6, 6))).toEqual([1]);
    expect(index.hit(p(6, 6.25))).toEqual([]);
    expect(index.hit(p(-3, 24))).toEqual([2]);
    expect(index.hit(p(13, 24))).toEqual([2]);
    expect(index.hit(p(4, 25))).toEqual([2]);
    expect(index.hit(p(4, 25.000000000000004))).toEqual([]);
    expect(index.hit(p(21, 20))).toEqual([3]);
    expect(index.hit(p(20.9, 20.9))).toEqual([]);
    expect(index.hit(p(5e-201, 5e-201))).toEqual([0, 4]);
    expect(index.hit(p(5e-201, 6e-201))).toEqual([]);
  });

  it('keeps hole outlines, skips hole interiors, and supports islands and separate polygons', () => {
    const hole = square(2, 8);
    const index = createGeometryIndex([
      area(square(0, 10), hole, square(4, 6).reverse(), square(50, 52)),
      area([p(1, 1), p(10, 1), p(1, 10)]),
    ], { strategy });
    hole[0]!.x = 80;
    expect(index.hit(p(0, 1))).toEqual([0]);
    expect(index.hit(p(2, 3))).toEqual([0, 1]);
    expect(index.hit(p(3, 3))).toEqual([1]);
    expect(index.hit(p(5, 5))).toEqual([0, 1]);
    expect(index.hit(p(9, 9))).toEqual([0]);
    expect(index.hit(p(20, 20))).toEqual([]);
    expect(index.hit(p(51, 51))).toEqual([0]);
  });
});

it('matches a full geometric scan in a nested tree over clustered, overlapping and long shapes', () => {
  let state = 87354;
  const next = () => (state = state * 16807 % 2147483647) % 256;
  const shapes = Array.from({ length: 1600 }, (_, i) => {
    const x = next(), y = next();
    if (i % 3 === 0) return box(x, y, x + 3, 256);
    if (i % 3 === 1) return segment(p(x, y), p(x + next() / 4, y - 10), 2);
    return area([p(x, y), p(x + 10, y), p(x, y + 15)]);
  });
  const scan = createGeometryIndex(shapes, { strategy: 'scan' });
  const tree = createGeometryIndex(shapes);
  for (let i = 0; i < 500; i++) {
    const point = p(next(), next());
    expect(tree.hit(point), JSON.stringify(point)).toEqual(scan.hit(point));
  }
  expect(tree.hit(p(-1, -1))).toEqual([]);
});

it('rejects invalid queries, shapes, strategies and clipping bounds', () => {
  expect(() => createGeometryIndex([], { strategy: 'bad' as never })).toThrow(RangeError);
  expect(() => createGeometryIndex([], { clip: { left: 0, top: NaN, right: 1, bottom: 1 } })).toThrow(RangeError);
  for (const bad of [
    box(0, 0, 2e9, 1), segment(p(0, 0), p(1, 1), -1), segment(p(0, 0), p(Infinity, 1)),
    area(), area([p(0, 0), p(1, 1)]), { kind: 'unknown' } as never,
  ]) expect(() => createGeometryIndex([bad])).toThrow(RangeError);
  expect(() => createGeometryIndex([]).hit(p(NaN, 0))).toThrow(RangeError);
});
