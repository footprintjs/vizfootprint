// @vitest-environment node
import { expect, it } from 'vitest';
import { endpointKeyOf, nodesOf } from './networkData.js';

it('binds network coordinates and colour to the requested fields while retaining row identity', () => {
  const row = Object.freeze({ key: 4, x: 99, y: 99, lat: 2, lon: 1, group: 'north' });
  const [node] = nodesOf([row], { x: 'lon', y: 'lat', color: 'group' }, 'key');
  expect(node).toMatchObject({ id: '4', x: 1, y: 2, category: 'north' });
  expect(node?.row).toBe(row);
});

it.each([[0, 0], [-2.5, -2.5], [false, false], ['7', undefined], [NaN, undefined], [null, undefined], [new Date(0), undefined]])(
  'keeps a number or true and false beside the id, and no other key: %s', (key, cell) => {
    const [node] = nodesOf([{ key }], {}, 'key');
    expect(node!.id).toBe(String(key));
    expect(node!.cell).toBe(cell);
    expect('cell' in node!).toBe(cell !== undefined);
  });

it('reads a node key as the edges hold it, and the node’s own key where they hold none', () => {
  const layer = (...ends: readonly unknown[]) => ({ layerId: 'edges', table: 'edges', encodings: {}, rows: ends.map(source => ({ source, target: 'other' })) });
  const seven = { id: '7', cell: 7, x: 0, y: 0 };
  expect(endpointKeyOf(layer(7), seven)).toBe(7);
  expect(endpointKeyOf(layer('7'), seven)).toBe('7');
  expect(endpointKeyOf(layer('7', 7), seven)).toBe(7);
  expect(endpointKeyOf(layer(8), seven)).toBe(7);
  expect(endpointKeyOf(layer(7), { id: '7', x: 0, y: 0 })).toBe(7);
  const day = new Date(0);
  expect(endpointKeyOf(layer(day), { id: String(day), x: 0, y: 0 })).toBe(String(day));
  expect(endpointKeyOf(layer(null), { id: 'null', x: 0, y: 0 })).toBe('null');
});
