import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { VizMap } from 'vizfootprint/ui/map';

function polygon(i, columns, steps) {
  const ring = Array.from({ length: steps }, (_, k) => {
    const a = k * 2 * Math.PI / steps;
    return [i % columns + 0.45 * Math.cos(a), Math.floor(i / columns) + 0.45 * Math.sin(a)];
  });
  ring.push(ring[0]);
  return { type: 'Feature', properties: { name: String(i) }, geometry: { type: 'Polygon', coordinates: [ring] } };
}

export async function svg(regions, steps, sample) {
  const features = Array.from({ length: regions }, (_, i) => polygon(i, Math.ceil(Math.sqrt(regions)), steps));
  const data = features.map(({ properties }, i) => ({ region: properties.name, value: 1 + i % 100 }));
  const props = { data, regionField: 'area', coordinates: 'planar', width: 900, height: 600,
    geo: { type: 'FeatureCollection', features } };
  let bytes;
  const timings = await sample(() => renderToStaticMarkup(createElement(VizMap, props)), markup => {
    assert.equal(markup.match(/data-region=/g)?.length, regions);
    assert.doesNotMatch(markup, /NaN|Infinity/);
    bytes = Buffer.byteLength(markup);
  });
  return { regions, vertices: (steps + 1) * regions, bytes, timings };
}
