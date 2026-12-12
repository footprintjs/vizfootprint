import assert from 'node:assert/strict';
import { validateVegaLiteSpec } from 'vizfootprint-vega-lite';

const spec = {
  mark: 'circle', params: [{ name: 'brush', select: { type: 'interval', encodings: ['x'] } }],
  encoding: { x: { field: 'price', type: 'quantitative' }, y: { field: 'rating', type: 'quantitative' } },
};
assert.equal(validateVegaLiteSpec(spec).ok, true);
assert.equal(validateVegaLiteSpec({ layer: [spec] }).ok, false);
