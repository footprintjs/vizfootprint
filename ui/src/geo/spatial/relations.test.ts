import { describe, expect, it } from 'vitest';
import { compileSpatialFilter, type SpatialGeometry, type SpatialPoint as Point, type SpatialShape } from './index.js';

const point = (x: number, y: number): SpatialGeometry => ({ type: 'Point', coordinates: [x, y] });
const route = (...coordinates: Point[]): SpatialGeometry => ({ type: 'LineString', coordinates });
const polygon = (...coordinates: Point[][]): SpatialGeometry => ({ type: 'Polygon', coordinates });
const square = (a: number, b: number): Point[] => [[a, a], [b, a], [b, b], [a, b], [a, a]];
const box = { kind: 'box', bounds: [0, 0, 10, 10] } as const;
const circle = { kind: 'radius', center: [0, 0], radius: 5, unit: 'planar' } as const;
const lasso: SpatialShape = {
  kind: 'lasso', points: [[0, 0], [6, 0], [6, 6], [4, 6], [4, 2], [2, 2], [2, 6], [0, 6]],
};

function check(shape: SpatialShape, geometry: SpatialGeometry, intersects: boolean, contained: boolean) {
  for (const predicate of ['intersects', 'contained'] as const) {
    const filter = compileSpatialFilter({ shape, predicate, coordinates: 'planar', layers: ['regions', 'routes'] });
    if (!filter.ok) throw Error(filter.reason);
    expect(filter.test(geometry)).toEqual({ ok: true, matches: predicate === 'intersects' ? intersects : contained });
  }
}

describe('closed spatial filters', () => {
  it('includes each side and corner of a box or a saved viewport, without a screen-pixel halo', () => {
    for (const kind of ['box', 'viewport'] as const) {
      for (const p of [point(0, 0), point(5, 0), point(5, 10), point(0, 5), point(10, 10), point(5, 5)]) {
        check({ ...box, kind }, p, true, true);
      }
      check({ ...box, kind }, point(10.00001, 6), false, false);
    }
  });

  it('detects a crossing or corner touch between endpoints and rejects a false bounding-box hit', () => {
    check(box, route([-2, 5], [11, 5]), true, false);
    check(box, route([-2, 2], [2, -2]), true, false);
    check(box, route([-2, 1], [1, -2]), false, false);
    check(box, route([1, 1], [11, 11], [2, 4]), true, false);
    check(box, route([0, 0], [0, 10], [10, 10]), true, true);
  });

  it('checks every lasso interval including exits through exact vertices and travel along the rim', () => {
    check(lasso, point(3, 4), false, false);
    check(lasso, route([1, 4], [5, 4]), true, false);
    check(lasso, route([6, 6], [0, 6]), true, false);
    check(lasso, route([0, 2], [6, 2]), true, true);
    check(lasso, route([6, 2], [4, 2], [4, 6]), true, true);
    check(lasso, polygon([[0, 0], [6, 0], [6, 6], [0, 6]]), true, false);
    check(lasso, polygon([[1, 1], [2, 4], [2, 5]]), true, true);
  });

  it('handles partial overlap, containment in either direction, holes and their boundary in either winding', () => {
    check(box, polygon(square(9, 12)), true, false);
    check(box, polygon(square(-10, 20)), true, false);
    check(box, polygon(square(0, 10)), true, true);
    check(box, polygon(square(11, 14)), false, false);
    check(box, polygon(square(0, 10), square(1, 3), square(5, 7)), true, true);
    check(box, polygon(square(-10, 20), square(-1, 11)), false, false);
    check(box, polygon(square(-10, 20).reverse(), square(-1, 11)), false, false);
    check(box, polygon(square(-10, 20), square(0, 11).reverse()), true, false);
    check(box, polygon(square(-10, 20), square(-1, 7)), true, false);
  });

  it('matches the whole multi-island feature once and requires every island for containment', () => {
    const islands = (far: Point[]): SpatialGeometry => ({ type: 'MultiPolygon', coordinates: [[square(1, 3)], [far]] });
    check(box, islands(square(11, 12)), true, false);
    check(box, islands(square(5, 9)), true, true);
  });

  it('tests planar radius against points, segment interiors, finite endpoints and hole interiors', () => {
    check(circle, point(3, 4), true, true);
    check(circle, point(4, 4), false, false);
    check(circle, route([-8, 5], [8, 5]), true, false);
    check(circle, route([6, 0], [8, 0]), false, false);
    check(circle, route([-8, 0], [-6, 0]), false, false);
    check(circle, route([-5, 0], [3, -4]), true, true);
    check(circle, polygon(square(-10, 10)), true, false);
    check(circle, polygon(square(-10, 10), square(-6, 6)), false, false);
    check(circle, polygon(square(-10, 10), square(-5, 5)), true, false);
  });
});

it('measures geographic point radii in kilometres along the short arc and refuses geographic segments', () => {
  const filter = compileSpatialFilter({
    layers: ['sites'], coordinates: 'lonlat', predicate: 'intersects',
    shape: { kind: 'radius', center: [179.9, 0], radius: 23, unit: 'km' },
  });
  if (!filter.ok) throw Error(filter.reason);
  expect(filter.test(point(-179.9, 0))).toEqual({ ok: true, matches: true });
  expect(filter.test(point(-179.8, 0))).toEqual({ ok: true, matches: false });
  expect(filter.test(point(179.9, 1))).toEqual({ ok: true, matches: false });
  expect(filter.test(route([0, 0], [1, 0]))).toEqual({ ok: false, reason: 'Geographic radius requires point coordinates' });
});

it('treats any longitude at the same geographic pole as coincident', () => {
  for (const [from, to] of [[90, 90], [89, 90]] as const) {
    const filter = compileSpatialFilter({
      layers: ['stations'], coordinates: 'lonlat', predicate: 'contained',
      shape: { kind: 'radius', center: [-90, from], radius: 1e-14, unit: 'km' },
    });
    if (!filter.ok) throw Error(filter.reason);
    expect(filter.test(point(90, to))).toEqual({ ok: true, matches: from === to });
  }
});
