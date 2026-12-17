// @example Find the closest other locations, keep tied marks and select an area.
import assert from 'node:assert/strict';
import { createPointIndex } from 'vizfootprint/interaction';

const locations = [
  { id: 'Center', x: 80, y: 40 },
  { id: 'West', x: 75, y: 40 },
  { id: 'East', x: 85, y: 40 },
  { id: 'North', x: 80, y: 20 },
];
const index = createPointIndex(locations);
const names = positions => positions.map(i => locations[i].id);
const closest = names(index.nearest(locations[0], { k: 1, exclude: 0 }));
assert.deepEqual(closest, ['West', 'East']);
const box = { left: 75, right: 80, top: 20, bottom: 40 };
assert.deepEqual(names(index.box(box)), ['Center', 'West', 'North']);
assert.deepEqual(names(index.radius(locations[0], 5)), ['Center', 'West', 'East']);
const triangle = [locations[1], locations[2], locations[3]];
assert.deepEqual(index.lasso(triangle), [0, 1, 2, 3]);
console.log('Nearest other locations:', closest.join(' and '));
