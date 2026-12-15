import { expect, it } from 'vitest';
import type { GeoFeatureCollection, GeoRing } from '../../charts/VizMap.js';
import { clipPolygon } from './clip.js';
import { prepareGeoFrame } from './fit.js';
import { fitCamera, moveCamera, boundedCamera } from './camera.js';
import { projectionFor, checkPath, type GeoProjection } from './projection.js';

const square = (x: number, side: number): GeoRing => [
  [x, 0],
  [x + side, 0],
  [x + side, side],
  [x, side],
  [x, 0],
];
function shape(...names: string[]): GeoFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: names.map((name, i) => ({
      type: 'Feature',
      properties: name ? { name } : undefined,
      geometry: { type: 'Polygon', coordinates: [square(3 * i, 1)] },
    })),
  };
}
const geo = shape('A', 'B', 'C');

it.each(['regional', 'mercator', 'equal-area'] as const)(
  'roundtrips %s over resize and anchored zoom',
  (projection) => {
    const { frame } = prepareGeoFrame({ geo, projection });
    const large = frame(400, 320);
    const camera = moveCamera(fitCamera, 0, 0, 3, [0.3, 0.7]);
    const resized = frame(200, 290, camera);
    for (const stage of [large, resized]) {
      const p = stage.invert!(stage.project([2, 0.1]));
      expect(p[0]).toBeCloseTo(2, 8);
      expect(p[1]).toBeCloseTo(0.1, 8);
    }
    expect(resized.stamp).not.toBe(large.stamp);
    expect(frame(400, 320, camera).project(large.invert!([124.8, 199.6]))[0]).toBeCloseTo(124.8);
  },
);
it('fits only known and unique names, retaining the fallback name', () => {
  const stage = prepareGeoFrame({ geo: shape('', 'A', 'A'), coordinates: 'planar' }).frame(724, 752);
  expect(stage.fit(['region 1'])!.zoom).toBeCloseTo(6.3);
  expect(stage.fit(['A'])).toBeUndefined();
  expect(stage.fit(['X'])).toBeUndefined();
  expect(stage.fit([])).toBeUndefined();
  expect(prepareGeoFrame({ geo }).frame(300, 200).fit(['A', 'C'])).toEqual(fitCamera);
  const flat = shape('A', 'B');
  const collapsed = { ...flat.features[0]!, geometry: { type: 'Polygon' as const, coordinates: [square(0, 0)] } };
  expect(
    prepareGeoFrame({ geo: { ...flat, features: [collapsed, flat.features[1]!] } })
      .frame(300, 200)
      .fit(['A']),
  ).toBeUndefined();
  const narrow = {
    ...collapsed,
    geometry: {
      type: 'Polygon' as const,
      coordinates: [
        [
          [0, 0],
          [2, 0],
          [1, 0],
        ] as GeoRing,
      ],
    },
  };
  expect(
    prepareGeoFrame({ geo: { ...flat, features: [narrow, flat.features[1]!] } })
      .frame(300, 200)
      .fit(['A']),
  ).toBeUndefined();
});
it('clips through four borders and removes empty, touching and completely hollow windows', () => {
  const box = { x: 1, y: 1, w: 3, h: 3 };
  const outer = square(0, 6);
  const inner: GeoRing = [
    [2, 2],
    [3, 2],
    [2, 3],
    [2, 2],
  ];
  expect(clipPolygon([outer, inner], box)).toHaveLength(2);
  expect(clipPolygon([outer, square(0, 5)], box)).toEqual([]);
  expect(clipPolygon([square(0, 1)], box)).toEqual([]);
  expect(clipPolygon([square(10, 1)], box)).toEqual([]);
  expect(
    prepareGeoFrame({ geo })
      .frame(200, 150)
      .clip([square(0, 200)]),
  ).toHaveLength(1);
});
it('rejects unsupported source coordinates, projections, seams, empty planes and non-finite cameras', () => {
  expect(() => prepareGeoFrame({ geo: shape() })).toThrow(/bounds/);
  expect(() =>
    prepareGeoFrame({
      geo: {
        ...geo,
        features: [
          {
            ...geo.features[0]!,
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [1, 0],
                  [2, 0],
                ],
              ],
            },
          },
        ],
      },
    }),
  ).toThrow(/bounds/);
  expect(() => prepareGeoFrame({ geo }).frame(24, 100)).toThrow(/room/);
  expect(() => prepareGeoFrame({ geo }).frame(80, 30)).toThrow(/room/);
  expect(() => prepareGeoFrame({ geo }).frame(80, Infinity)).toThrow(/room/);
  expect(() => boundedCamera(NaN, 1, 1)).toThrow();
  expect(boundedCamera(-1, 1, 50)).toEqual({ x: 1 / 64, y: 63 / 64, zoom: 32 });
  expect(() =>
    checkPath(
      [
        [179, 1],
        [-170, 1],
      ],
      'lonlat',
    ),
  ).toThrow(/antimeridian/);
  expect(() => checkPath([[0, 91]], 'lonlat')).toThrow(/position/);
  expect(() => projectionFor('planar', 'regional', 0)).toThrow(/Planar/);
  expect(() => projectionFor('lonlat', 'mercator', 0).project([0, 90])).toThrow(/poles/);
  for (const bad of [
    {},
    { id: ' ' },
    { id: 'z'.repeat(129) },
    { id: 'z' },
    { id: 'z', project: () => [0, 1], invert: true },
  ]) {
    expect(() => projectionFor('lonlat', bad as unknown as GeoProjection, 0)).toThrow(/adapter/);
  }
});
it('keeps a custom receiver and its optional inverse, with a distinct revision', () => {
  class Local {
    id = 'custom-local';
    scale = 3;
    project([x, y]: readonly number[]) {
      return [x! * this.scale, y!] as const;
    }
    invert([x, y]: readonly number[]) {
      return [x! / this.scale, y!] as const;
    }
  }
  const model = prepareGeoFrame({ geo, projection: new Local() });
  const frame = model.frame(800, 300);
  expect(frame.invert!(frame.project([2, 0]))[0]).toBeCloseTo(2);
  expect(model.revision).not.toBe(prepareGeoFrame({ geo }).revision);
  expect(
    prepareGeoFrame({ geo, projection: { id: 'one-way', project: (p) => p } }).frame(200, 200).invert,
  ).toBeUndefined();
});
