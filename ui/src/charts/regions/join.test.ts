import { expect, it } from 'vitest';
import type { GeoFeature } from '../VizMap.js';
import { joinRegions } from './join.js';

const polygon = (name: string, x = 0): GeoFeature => ({
  type: 'Feature', properties: { name },
  geometry: { type: 'Polygon', coordinates: [[[x, 0], [x + 1, 0], [x, 1], [x, 0]]] },
});

it('omits invalid keys, empty boundaries and rows outside the collection from the scale', () => {
  const features: GeoFeature[] = [polygon('A'), polygon('B', NaN), polygon(' '),
    { ...polygon('C'), geometry: { type: 'Polygon', coordinates: [[]] } }];
  const result = joinRegions(features, 'name', [
    { region: 'A', value: 4 }, { region: 'B', value: 900 }, { region: ' ', value: 99 },
    { region: 'C', value: 45 }, { region: 'D', value: 88 },
  ]);
  expect(result).toMatchObject({ max: 4, measured: 1, missingGeometry: 2, unmatched: 3, omitted: 6, ambiguous: false });
  expect(result.regions.map(r => [r.name, r.value])).toEqual([['A', 4], ['C', undefined]]);
});

it('refuses duplicate geometry keys while preserving independent regions in order', () => {
  const result = joinRegions([polygon('A'), polygon('B'), polygon('A', 1)], 'name',
    [{ region: 'A', value: 16 }, { region: 'B', value: 1 }]);
  expect(result).toMatchObject({ ambiguous: true, max: 1, missingGeometry: 2, omitted: 3, unmatched: 1 });
  expect(result.regions.map(r => r.name)).toEqual(['B']);
});

it.each([[1, 2, 3], [1, NaN, 2], [NaN, 1, 1]])('refuses every competing observation including %s, %s, %s', (...values) => {
  const result = joinRegions([polygon('A')], 'name', values.map(value => ({ region: 'A', value })));
  expect(result).toMatchObject({ measured: 0, max: 0, duplicates: 3, ambiguous: true, omitted: 3 });
  expect(result.regions[0]?.value).toBeUndefined();
});

it('does not recast negative or nonfinite measurements as zero', () => {
  const result = joinRegions([polygon('A'), polygon('B')], 'name',
    [{ region: 'A', value: -1 }, { region: 'B', value: Infinity }]);
  expect(result).toMatchObject({ measured: 0, max: 0, ambiguous: false, omitted: 2 });
});

it('computes the scale without spreading data into function arguments', () => {
  const data = Array(200_000).fill({ region: 'unknown', value: 5 });
  data.push({ region: 'A', value: 4 });
  expect(joinRegions([polygon('A')], 'name', data)).toMatchObject({ max: 4, measured: 1, omitted: 200_000 });
});
