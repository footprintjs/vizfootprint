import { describe, expect, it } from 'vitest';
import { mapAt } from './map.js';
import { networkOf } from './network.js';
import { mapOfPick } from './pick.js';
import { answered, linesOf, mapOf, THINGS, treeOfShop, WITH_BOXES } from './shop.fixture.js';
import { treeOf } from './tree.js';

const none = { line: 0, beside: 0, within: 0, own: 0, around: 0, elsewhere: 0, unknown: 0 };

describe('mapAt', () => {
  it('draws the boxes and the things that stand on no box, and lifts the lines of what is deeper', () => {
    const tree = treeOfShop(THINGS, [['till', 'oven'], ['door', 'shelf'], ['oven', 'till'], ['van', 'till'], ['van', 'van'], ['oven', 'shelf'], ['oven', 'lamp'], [null, 'oven']]);
    const map = mapOf(tree);
    expect(map).toMatchObject({
      directed: true,
      path: [],
      nodes: [{ key: 'front', row: -1, box: { inside: 2 } }, { key: 'back', row: -1, box: { inside: 2 } }, { key: 'van', row: 5 }],
      omitted: { nodesWithoutKey: 0, edgesWithoutEnd: 1, edgesWithoutNode: 1, nodesWithHole: 0 },
      fates: { ...none, line: 5, within: 1, unknown: 2 },
    });
    expect(linesOf(map)).toEqual(['front > back ×2', 'back > front ×1', 'van > front ×1', 'van > van']);
    expect(map.edges[0]).toEqual({ row: 0, source: 0, target: 1, rows: [0, 1] });
    expect(map.edges[3]).toEqual({ row: 4, source: 2, target: 2 });
  });

  it('draws beside an open box the first box on the way that does not hold it', () => {
    const ties = [['till', 'oven'], ['door', 'mixer'], ['oven', 'shelf'], ['oven', 'mixer'], ['van', 'oven'], ['till', 'shelf']] as const;
    const map = mapOf(treeOfShop(THINGS, ties), 'back', 'bakery');
    expect(map.nodes.map(({ key, beside }) => [key, beside])).toEqual([['oven', undefined], ['mixer', undefined], ['front', true], ['store', true], ['van', true]]);
    expect(linesOf(map)).toEqual(['front > oven ×1', 'front > mixer ×1', 'oven > store ×1', 'oven > mixer', 'van > oven']);
    expect(map.fates).toEqual({ ...none, line: 1, beside: 4, elsewhere: 1 });
  });

  it('gives each line of a box the fate it has on this map', () => {
    const ties = [['bakery', 'store'], ['bakery', 'oven'], ['oven', 'back'], ['back', 'bakery'], ['bakery', 'bakery'], ['bakery', 'front']] as const;
    const tree = treeOfShop([...WITH_BOXES, { id: 'store', area: 'back', dept: 'store' }], ties, { boxRows: true });
    expect(mapOf(tree, 'back', 'bakery').fates).toEqual({ ...none, own: 4, around: 2 });
  });

  it('counts a line to a row with a hole as unknown, beside the rows the network left out', () => {
    const map = mapOf(treeOfShop([...THINGS, { id: 'ghost', dept: 'bakery' }], [['ghost', 'oven'], ['oven', 'ghost'], ['oven', 'mixer']]));
    expect(map.fates).toEqual({ ...none, unknown: 2, within: 1 });
    expect(map.omitted).toEqual({ nodesWithoutKey: 0, edgesWithoutEnd: 0, edgesWithoutNode: 0, nodesWithHole: 1 });
  });

  it('makes one lifted line of both ways only where the network has no direction', () => {
    const ties = [['till', 'oven'], ['shelf', 'door']] as const;
    expect(linesOf(mapOf(treeOfShop(THINGS, ties)))).toEqual(['front > back ×1', 'back > front ×1']);
    expect(linesOf(mapOf(treeOfShop(THINGS, ties, { directed: false })))).toEqual(['front > back ×2']);
  });

  it('never merges a line a row drew itself with a lifted one, nor two such rows with each other', () => {
    const tree = treeOfShop(WITH_BOXES, [['front', 'back'], ['door', 'oven'], ['front', 'back'], ['door', 'back']], { boxRows: true });
    expect(linesOf(mapOf(tree))).toEqual(['front > back', 'front > back ×2', 'front > back']);
  });

  it('keeps the key of an edge on the line that edge drew itself, and gives a lifted line none', () => {
    const network = answered(networkOf(THINGS, [{ id: 'a', from: 'oven', to: 'mixer' }, { id: 'b', from: 'oven', to: 'shelf' }], { key: 'id', source: 'from', target: 'to', edgeKey: 'id' }, { directed: true }));
    const map = mapOf(answered(treeOf(network, THINGS, { key: 'id', levels: ['area', 'dept'] })), 'back', 'bakery');
    expect(map.edges).toEqual([{ key: 'a', row: 0, source: 0, target: 1 }, { row: 1, source: 0, target: 2, rows: [1] }]);
  });

  it('opens a box with nothing inside as an empty map, and refuses a path no row is on', () => {
    const tree = treeOfShop(WITH_BOXES, [['office', 'oven']], { boxRows: true });
    expect(mapOf(tree, 'back', 'office')).toMatchObject({ path: ['back', 'office'], nodes: [], edges: [], fates: { ...none, own: 1 } });
    expect(mapAt(tree, ['back', 'garden'])).toEqual({ rejected: 'no row is inside the box the text "back", the text "garden"; open a box the rows name, or the first map' });
  });

  it('answers the path in the values of the rows, whichever way it was asked, and whatever the other columns and boxes hold', () => {
    const day = new Date('2026-05-01');
    expect(mapOf(treeOfShop([{ id: 'a', area: day, dept: null }]), '2026-05-01').path).toEqual([day]);
    expect(mapOf(treeOfShop([{ id: '2026-05-01', area: 'back' }, { id: 'a', area: day, dept: '2026-05-01' }]), '2026-05-01').path).toEqual([day]);
    const two = treeOfShop([{ id: 'a', area: 'front', dept: '2026-05-01' }, { id: 'b', area: 'back', dept: day }]);
    expect(mapOf(two, 'back', '2026-05-01').path).toEqual(['back', day]);
    expect(mapOf(two, 'front', new Date('2026-05-01')).path).toEqual(['front', '2026-05-01']);
  });

  it('names in words whatever a path asks for, also what is no value', () => {
    const tree = treeOfShop(THINGS);
    const asked = (value: unknown) => (mapAt(tree, ['back', value]) as { rejected: string }).rejected.replace('no row is inside the box the text "back", ', '').replace('; open a box the rows name, or the first map', '');
    expect([null, undefined, new Date(NaN), {}, [], NaN, new Date(0)].map(asked)).toEqual(['an empty value', 'an empty value', 'an invalid date', 'a record', 'an array', 'the number NaN', 'the date 1970-01-01T00:00:00.000Z']);
  });

  it('may hold a box and a thing with one name, each with its own lines', () => {
    const map = mapOf(treeOfShop([{ id: 'support' }, { id: 'till', area: 'support', dept: null }], [['support', 'till']]));
    expect(map.nodes.map(({ key, box }) => [key, box !== undefined])).toEqual([['support', false], ['support', true]]);
    expect(map.edges).toEqual([{ row: 0, source: 0, target: 1, rows: [0] }]);
  });

  it('answers what the example in the guide says', () => {
    const things = [{ id: 'door', area: 'front', dept: null }, { id: 'oven', area: 'back', dept: 'bakery' }, { id: 'shelf', area: 'back', dept: 'store' }];
    const tree = treeOfShop(things, [['door', 'oven'], ['door', 'shelf'], ['oven', 'shelf']]);
    const { path } = mapOfPick(tree, { kind: 'point', field: 'dept', value: 'bakery' });
    expect(path).toEqual(['back', 'bakery']);
    const map = mapOf(tree, ...path);
    expect(map.nodes.map(({ key, beside }) => [key, beside])).toEqual([['oven', undefined], ['front', true], ['store', true]]);
    expect(map.edges.map(({ rows }) => rows)).toEqual([[0], [2]]);
    expect(map.fates).toEqual({ ...none, beside: 2, elsewhere: 1 });
  });

  it('is the network itself on a table where nobody is inside anything', () => {
    const tree = treeOfShop([{ id: 1, area: null, dept: null }, { id: 2 }], [[1, 2], [2, '1']]);
    const { path, fates, omitted, ...map } = mapOf(tree);
    const { omitted: left, ...network } = tree.network;
    expect(map).toEqual(network);
    expect(map.typesDiffer).toContain('1 edge names a node by a key of another type');
    expect({ path, fates, omitted }).toEqual({ path: [], fates: { ...none, line: 1, unknown: 1 }, omitted: { ...left, nodesWithHole: 0 } });
  });
});
