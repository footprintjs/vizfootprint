// @vitest-environment node
import { expect, it } from 'vitest';
import { nodesOf } from './networkData.js';

it('binds network coordinates and colour to the requested fields while retaining row identity', () => {
  const row = Object.freeze({ key: 4, x: 99, y: 99, lat: 2, lon: 1, group: 'north' });
  const [node] = nodesOf([row], { x: 'lon', y: 'lat', color: 'group' }, 'key');
  expect(node).toMatchObject({ id: '4', x: 1, y: 2, category: 'north' });
  expect(node?.row).toBe(row);
});
