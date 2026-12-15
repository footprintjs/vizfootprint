import { expect, it } from 'vitest';
import type { GeoFeature, GeoFeatureCollection, GeoRing } from '../../charts/VizMap.js';
import { boundaryRoute, DEFAULT_BOUNDARY_BUDGET } from './index.js';

const ring: GeoRing = [[0, 0], [2, 0], [2, 2], [0, 0]];
const one: GeoFeature = { type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] } };
const collection = (features: readonly GeoFeature[]): GeoFeatureCollection => ({ type: 'FeatureCollection', features });

it('stays in SVG up to the feature limit and refuses before reading any oversized feature', () => {
  const features = Array<GeoFeature>(4096).fill(one);
  expect(boundaryRoute(collection(features), {}, true)).toEqual({ kind: 'svg' });
  features.push(one);
  Object.defineProperty(features, 0, { get() { throw Error('unexpected feature read'); } });
  expect(boundaryRoute(collection(features))).toEqual({
    kind: 'refuse', overflow: { limit: 'features', max: 4096, atLeast: 4097 },
  });
});

it('counts input positions including closing vertices, holes and all islands without visiting coordinates', () => {
  const hole: GeoRing = [[0.5, 0.1], [0.6, 0.1], [0.6, 0.2], [0.5, 0.1]];
  const islands: GeoFeature = {
    type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: [[ring, hole], [ring]] },
  };
  const geo = collection([one, islands]);
  expect(boundaryRoute(geo, { maxFeatures: 2, maxVertices: 16 })).toEqual({ kind: 'svg' });
  const budget = { maxVertices: 15 };
  const overflow = { limit: 'vertices', max: 15, atLeast: 16 };
  expect(boundaryRoute(geo, budget)).toEqual({ kind: 'refuse', overflow });
  expect(boundaryRoute(geo, budget, true)).toEqual({ kind: 'host', overflow });
});

it('checks lengths only and stops at the first excess ring with an honest lower bound', () => {
  const positions = Array(DEFAULT_BOUNDARY_BUDGET.maxVertices).fill([0, 0]);
  Object.defineProperty(positions, 0, { get() { throw Error('unexpected projection'); } });
  const rings = [positions];
  const many: GeoFeature = { type: 'Feature', geometry: { type: 'Polygon', coordinates: rings } };
  expect(boundaryRoute(collection([many]))).toEqual({ kind: 'svg' });
  rings.push([[1, 2]]);
  Object.defineProperty(rings, 2, { get() { throw Error('visited a later ring'); } });
  expect(boundaryRoute(collection([many, one]), undefined, true)).toEqual({
    kind: 'host', overflow: { limit: 'vertices', max: 65_000, atLeast: 65_001 },
  });
});

it('allows a zero budget and never changes geometry or a caller’s budget', () => {
  const geo = Object.freeze(collection(Object.freeze([one])));
  const budget = Object.freeze({ maxFeatures: 0, maxVertices: 0 });
  expect(boundaryRoute(collection([]), budget)).toEqual({ kind: 'svg' });
  expect(boundaryRoute(geo, budget, true).kind).toBe('host');
  expect(boundaryRoute(geo, { maxVertices: 0 }).kind).toBe('refuse');
});

it('rejects invalid limits even when a host is available and skips no empty parts', () => {
  for (const max of [-1, 1.5, Infinity, NaN, 2 ** 53]) {
    expect(() => boundaryRoute(collection([]), { maxFeatures: max }, true)).toThrow(/limits/);
    expect(() => boundaryRoute(collection([one]), { maxFeatures: 0, maxVertices: max })).toThrow(/limits/);
  }
  for (const coordinates of [[], [[]]] as const) {
    expect(() => boundaryRoute(collection([{ type: 'Feature', geometry: { type: 'Polygon', coordinates } }])))
      .toThrow(/boundary/);
  }
});
