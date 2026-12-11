// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { mapRenderer, type GeoFeature } from '../../index.js';
import { mount } from './fixtures.coverage.helpers.js';

function region(x: number): GeoFeature {
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[x, 0], [1, 0], [1, 1], [0, 1], [x, 0]]] } };
}

function labels(first: GeoFeature) {
  const view = mount(mapRenderer({ geo: { type: 'FeatureCollection', features: [first, region(0)] } }));
  try {
    view.draw([{ region: 'region 1', value: 9 }, { region: 'region 2', value: 4 }]);
    return [...view.el.querySelectorAll('[data-region]')].map(p => ({
      id: p.getAttribute('data-region'),
      label: p.getAttribute('aria-label'),
    }));
  } finally {
    view.close();
  }
}

it('keeps the surviving unnamed region’s original identity and measure when an earlier outline is incomplete', () => {
  const intact = labels(region(0));
  expect(intact.map(row => row.id)).toEqual(['region 1', 'region 2']);
  expect(intact[1]?.label).toMatch(/region 2 · 4/);
  expect(labels(region(NaN))).toEqual([intact[1]]);
});
