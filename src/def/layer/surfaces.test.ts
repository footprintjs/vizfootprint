import { expect, it } from 'vitest';
import { edgesLayer, nodesLayer } from '../network.fixture.js';
import { declaredLayerAddresses } from '../layers.js';
import { declaredLayers } from './surfaces.js';

it('a malformed middle layer cannot shift either valid layer onto another table', () => {
  const encodings = [{ viewId: 'net', layers: [nodesLayer, null, edgesLayer] }];
  expect(declaredLayerAddresses(encodings, id => id === 'net')).toEqual(['net~nodes', 'net~edges']);
  expect(declaredLayers(encodings).map(([, layer]) => layer.table)).toEqual(['nodes', 'edges']);
});
