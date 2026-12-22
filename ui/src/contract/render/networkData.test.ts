// @vitest-environment node
import { expect, it } from 'vitest';
import { edgeLayerOf, edgesOf, endpointKeyOf, endsOf, nodesOf } from './networkData.js';

it('binds network coordinates and colour to the requested fields while retaining row identity', () => {
  const row = Object.freeze({ key: 4, x: 99, y: 99, lat: 2, lon: 1, group: 'north' });
  const [node] = nodesOf([row], { x: 'lon', y: 'lat', color: 'group' }, 'key');
  expect(node).toMatchObject({ id: '4', x: 1, y: 2, category: 'north' });
  expect(node?.row).toBe(row);
});

it.each([[0, 0], [-2.5, -2.5], [false, false], [new Date(0), new Date(0)], ['7', undefined], [NaN, undefined], [null, undefined], [new Date(NaN), undefined]])(
  'keeps a number, true and false or a date beside the id, and no other key: %s', (key, cell) => {
    const [node] = nodesOf([{ key }], {}, 'key');
    expect(node!.id).toBe(String(key));
    expect(node!.cell).toEqual(cell);
    expect('cell' in node!).toBe(cell !== undefined);
  });

const layer = (...ends: readonly unknown[]) => ({ layerId: 'edges', table: 'edges', encodings: {}, rows: ends.map(source => ({ source, target: 'other' })) });

it('reads a node key as the edges hold it, and the node’s own key where they hold none', () => {
  const seven = { id: '7', cell: 7, x: 0, y: 0 };
  expect(endpointKeyOf(layer(7), seven)).toBe(7);
  expect(endpointKeyOf(layer('7'), seven)).toBe('7');
  expect(endpointKeyOf(layer('7', 7), seven)).toBe(7);
  expect(endpointKeyOf(layer(8), seven)).toBe(7);
  expect(endpointKeyOf(layer(7), { id: '7', x: 0, y: 0 })).toBe(7);
  const day = new Date(0);
  expect(endpointKeyOf(layer(new Date(0), String(day)), { id: String(day), cell: day, x: 0, y: 0 })).toBe(day);
  expect(endpointKeyOf(layer(null), { id: 'null', x: 0, y: 0 })).toBe('null');
});

it.each<[string, readonly unknown[], string, unknown, unknown]>([
  ['text edges', ['8', '9'], '7', 7, '7'],
  ['number edges', [8, 9], '7', undefined, 7],
  ['true and false edges', [false], 'true', undefined, true],
  ['number edges, an id that is no number', [8], 'oak', undefined, 'oak'],
  ['edges of both kinds', [8, '9'], '7', 7, 7],
  ['edges with no key', [null], '7', 7, 7],
])('spells a node no shown edge names as the shown edges spell theirs: %s', (_name, ends, id, cell, key) => {
  const ties = { ...layer(), rows: ends.map(end => ({ source: end, target: end })) };
  expect(endpointKeyOf(ties, { id, ...(cell === undefined ? {} : { cell }), x: 0, y: 0 })).toBe(key);
});

// the declared columns are `uses` and `makes`; the row also has two others a layer may draw by
it.each<[string, Readonly<Record<string, string>>, boolean, readonly [string, string], readonly number[]]>([
  ['bound as declared', { source: 'uses', target: 'makes' }, true, ['flour', 'dough'], [1, 2, 3, 4]],
  ['bound the other way round', { source: 'makes', target: 'uses' }, true, ['flour', 'dough'], [3, 4, 1, 2]],
  ['neither bound', {}, true, ['flour', 'dough'], [1, 2, 3, 4]],
  ['only the source bound, to the declared one', { source: 'uses' }, true, ['flour', 'dough'], [1, 2, 3, 4]],
  ['only the source bound, to the declared target', { source: 'makes' }, false, ['dough', 'undefined'], [1, 2, 3, 4]],
  ['only the target bound, to the declared source', { target: 'uses' }, false, ['undefined', 'flour'], [1, 2, 3, 4]],
  ['both bound to one column', { source: 'uses', target: 'uses' }, false, ['flour', 'flour'], [1, 2, 3, 4]],
  ['one bound to another column', { source: 'uses', target: 'shelf' }, false, ['flour', 'north'], [1, 2, 3, 4]],
  ['both bound to others', { source: 'baker', target: 'shelf' }, false, ['ada', 'north'], [1, 2, 3, 4]],
])('gives an edge the declared direction only where the layer draws the declared columns: %s', (_name, bound, directed, [source, target], [sx, sy, tx, ty]) => {
  const steps = { layerId: 'steps', table: 'steps', rows: [{ uses: 'flour', makes: 'dough', baker: 'ada', shelf: 'north', ax: 1, ay: 2, bx: 3, by: 4 }], ends: { source: 'uses', target: 'makes' },
    encodings: { sourceX: 'ax', sourceY: 'ay', targetX: 'bx', targetY: 'by', ...bound } };
  expect(endsOf(steps).directed).toBe(directed);
  expect(edgesOf(steps, edgeLayerOf([steps])!.endpoints)[0]).toMatchObject({ source, target, sx, sy, tx, ty });
  expect(endsOf({ ...steps, ends: undefined }).directed).toBe(false);
});
