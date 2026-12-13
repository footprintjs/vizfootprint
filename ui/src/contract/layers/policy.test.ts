import { expect, it } from 'vitest';
import type { ResolvedChannel } from 'vizfootprint/def';
import { twoScalesSentence as publicSentence } from '../renderers.js';
import { fullBandOrder } from './axes.js';
import { boundFold } from './channels.js';
import { defaultLayerAdapters } from './defaults.js';
import { frameChartDomain, layerDomain } from './domains.js';
import { frameLayers } from './framed.js';
import { layerNamer } from './named.js';
import { stackRefusal } from './stackRefusal.js';
import { twoScalesSentence } from './twoScales.js';

function mixedLayers() {
  const result = frameLayers([
    { layerId: 'bars', table: 'sales', rows: [{ month: 'Feb', total: 4 }], encodings: { category: 'month', y: 'total' } },
    { layerId: 'trend', table: 'sales', rows: [{ month: 'Mar', total: 5 }], encodings: { x: 'month', y: 'total' } },
  ], { bars: { kind: 'bar' }, trend: { kind: 'line' } }, layerNamer(defaultLayerAdapters));
  if (typeof result === 'string') throw Error(result);
  expect(result.framed).toHaveLength(2);
  return result.framed;
}

const category: ResolvedChannel = { mode: 'shared', basis: 'table', guide: 'merged', scale: 'categorical', domain: ['Jan'] };
const y: ResolvedChannel = { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [4, 5], bounds: [0, 10] };

it('joins both band names and preserves the fixed y span across the guide and each layer', () => {
  const layers = mixedLayers();
  const frame = { category, x: category, y };
  expect(stackRefusal(layers, frame)).toBeNull();
  const categories = fullBandOrder(layers, frame);
  expect(categories).toEqual(['Jan', 'Feb', 'Mar']);
  const domain = { categories, y: [0, 10] };
  expect(frameChartDomain(layers, frame, categories)).toMatchObject(domain);
  for (const layer of layers) {
    expect(layerDomain(layer, layers, frame, categories, { x: true, y: true })).toMatchObject(domain);
    expect(Object.keys(boundFold(layer, frame).frame!)).toEqual(Object.keys(layer.layer.encodings));
  }
});

it('refuses a numeric run over band slots before either chart is drawn', () => {
  expect(stackRefusal(mixedLayers(), { category, x: y, y })).toContain('a line over bands must bind a category to x');
  expect(publicSentence).toBe(twoScalesSentence);
});
