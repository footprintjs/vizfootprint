import { expect, it } from 'vitest';
import { compileSpatialFilter, type SpatialGeometry, type SpatialPoint as Point, type SpatialRequest, type SpatialShape } from './index.js';

const box = { kind: 'box', bounds: [0, 0, 10, 10] } as const;
const radius = { kind: 'radius', center: [2, 3], radius: 6, unit: 'km' } as const;
const base: SpatialRequest = { coordinates: 'lonlat', predicate: 'intersects', layers: ['sites'], shape: box };
const triangle: Point[] = [[1, 1], [6, 1], [1, 6]];
function compile(shape: SpatialShape) {
  const filter = compileSpatialFilter({ ...base, shape });
  if (!filter.ok) throw Error(filter.reason);
  return filter;
}
const bad = (input: unknown) => expect(compileSpatialFilter(input as SpatialRequest)).toMatchObject({ ok: false });
const invalidShape = (shape: unknown) => bad({ ...base, shape });

it('requires explicit unique layers, predicate, shape, coordinates and units', () => {
  bad(null);
  for (const layers of [null, [], Array(33).fill('a'), [0], [' a'], [''], ['a', 'a'], ['z'.repeat(129)]]) bad({ ...base, layers });
  bad({ ...base, predicate: undefined });
  bad({ ...base, coordinates: 'svg' });
  for (const shape of [null, {}, { ...radius, unit: undefined }, { ...radius, center: [2, -91] },
    { ...radius, radius: NaN }, { ...radius, radius: -1 }, { ...radius, radius: 21000 }]) invalidShape(shape);
  bad({ ...base, coordinates: 'planar', shape: radius });
  bad({ ...base, coordinates: 'planar', shape: { ...radius, unit: 'planar', radius: 1e12 } });
});

it('rejects inverted, zero-width, out-of-domain and unsplit geographic bounds and invalid lassos', () => {
  for (const bounds of [null, [], [-181, 0, 1, 1], [0, 1, 3, 91], [4, 0, 4, 2], [0, 2, 1, 1],
    [-179, 0, 179, 1], [179, 0, -179, 1]]) invalidShape({ kind: 'viewport', bounds });
  for (const points of [null, [], Array(129).fill([0, 0]), [[0, 0], [1, 1]], [[0, 0], [1, 1], [2, 2]],
    [[0, 0], [2, 2], [0, 2], [2, 0]], [[0, 0], [3, 0], [1, 0], [1, 2]], [[179, 0], [179, 1], [-179, 0]],
    [[0, 0], [1, 2], [1, 2]], [[0, 1], [1, 2], [1, Infinity]]]) invalidShape({ kind: 'lasso', points });
  expect(compile({ kind: 'lasso', points: [...triangle, triangle[0]!] }).request.layers).toEqual(['sites']);
});

it('keeps a deep immutable snapshot and drops unrelated host fields', () => {
  for (const shape of [box, radius, { kind: 'lasso', points: triangle }] as const) {
    const input = structuredClone({ ...base, shape, privateState: 1 });
    const filter = compileSpatialFilter(input);
    if (!filter.ok) throw Error(filter.reason);
    const { request } = filter;
    expect(request).toEqual({ ...base, shape });
    function detached(saved: unknown, supplied: unknown) {
      if (!saved || typeof saved !== 'object') return;
      expect(Object.isFrozen(saved)).toBe(true);
      expect(saved).not.toBe(supplied);
      for (const [name, value] of Object.entries(saved)) detached(value, (supplied as Record<string, unknown>)[name]);
    }
    detached(request, input);
  }
});

it('never treats malformed or missing evidence as a non-match, even in the last island', () => {
  const filter = compile(box);
  const invalid = (geometry: unknown) => expect(filter.test(geometry as SpatialGeometry)).toMatchObject({ ok: false });
  invalid(null);
  invalid({ type: 'Feature' });
  for (const coordinates of [null, [], [NaN, 0], [0, Infinity], [181, 0], [0, 91]]) invalid({ type: 'Point', coordinates });
  for (const coordinates of [[], [[0, 0], [0, 0]], [[1, 1], [2, 2], [1, 90, 2]], [[179, 2], [-179, 1]]]) {
    invalid({ type: 'LineString', coordinates });
  }
  for (const coordinates of [null, [], Array(513), [triangle, null], [triangle, [[1, 1], [2, 1]]],
    [triangle, [[0, 0], [1, 1], [0, 1]]], [triangle, [[0, 0], [-1, 0], [-1, -1]]]]) {
    invalid({ type: 'Polygon', coordinates });
  }
  const outer = [[0, 0], [10, 0], [10, 10], [0, 10]];
  const small = [[2, 2], [3, 2], [2, 3]];
  for (const holes of [[triangle, small], [small, triangle]]) invalid({ type: 'Polygon', coordinates: [outer, ...holes] });
  for (const coordinates of [null, [], Array(513), [[triangle], []], Array(171).fill([triangle])]) {
    invalid({ type: 'MultiPolygon', coordinates });
  }
});

it('allows separately split islands and bounds each feature by total input positions', () => {
  const filter = compile({ kind: 'box', bounds: [170, 0, 180, 10] });
  expect(filter.test({ type: 'MultiPolygon', coordinates: [
    [[[179, 0], [180, 1], [179, 2]]], [[[-179, 0], [-180, 1], [-179, 2]]],
  ] })).toEqual({ ok: true, matches: true });
  const points = Array.from({ length: 512 }, (_, i): Point => [i / 10, 0]);
  expect(filter.test({ type: 'LineString', coordinates: points })).toEqual({ ok: true, matches: false });
  expect(filter.test({ type: 'LineString', coordinates: [...points, [60, 4]] })).toMatchObject({ ok: false });
  const planar = compileSpatialFilter({ ...base, coordinates: 'planar' });
  if (!planar.ok) throw Error(planar.reason);
  expect(planar.test({ type: 'Point', coordinates: [1e10, 0] })).toMatchObject({ ok: false });
});
