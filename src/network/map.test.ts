import { describe, expect, it } from 'vitest';
import { mapAt, type NetworkMap } from './map.js';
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
    const { path, fates, omitted, whole, pickOf, pickOfMap, chosen, within, boxRow, ...map } = mapOf(tree);
    expect(whole).toBe(tree.network);
    expect([pickOf, pickOfMap, chosen, within, boxRow].every((ask) => typeof ask === 'function')).toBe(true);
    const { omitted: left, ...network } = tree.network;
    expect(map).toEqual(network);
    expect(map.typesDiffer).toContain('1 edge names a node by a key of another type');
    expect({ path, fates, omitted }).toEqual({ path: [], fates: { ...none, line: 1, unknown: 1 }, omitted: { ...left, nodesWithHole: 0 } });
  });
});

describe('what a map answers about picks', () => {
  const tree = treeOfShop(WITH_BOXES, [['oven', 'door'], ['oven', 'shelf']], { boxRows: true });
  const key = (...values: string[]) => ({ kind: 'match' as const, field: 'id', values });
  const chosenOn = (clause: Parameters<NetworkMap['chosen']>[0], ...path: string[]) => {
    const map = mapOf(tree, ...path);
    const { nodes, reason } = map.chosen(clause);
    return { ...Object.fromEntries(nodes.flatMap(({ itself, inside }, at) => (itself || inside > 0 ? [[String(map.nodes[at]!.key), itself ? 'itself' : inside]] : []))), ...(reason && { reason }) };
  };

  it('names the marks a pick names, and counts what it names inside a closed box, here and beside', () => {
    expect(chosenOn(key('oven', 'mixer', 'van'))).toEqual({ back: 2, van: 'itself' });
    expect(chosenOn(key('oven', 'mixer', 'door', 'shelf'), 'back')).toEqual({ bakery: 2, store: 1, front: 1 });
    expect(chosenOn(key('oven', 'shelf', 'door', 'van'), 'back', 'bakery')).toEqual({ oven: 'itself', store: 1, front: 1 });
    expect(chosenOn(key('bakery', 'oven'), 'back')).toEqual({ bakery: 'itself' }); // it is named itself and holds one more, so both are said
    expect(mapOf(tree, 'back').chosen(key('bakery', 'oven')).nodes[0]).toEqual({ itself: true, inside: 1 });
  });

  it('names a box by its level value, and never the box that is open', () => {
    const dept = (...values: string[]) => ({ kind: 'match' as const, field: 'dept', values });
    expect(chosenOn(dept('bakery', 'store'), 'back')).toEqual({ bakery: 'itself', store: 'itself' });
    expect(chosenOn(dept('bakery'), 'back', 'bakery')).toEqual({});
    expect(chosenOn(dept('bakery'))).toEqual({ back: 1 });
  });

  it('says which nodes a mark stands for, a box with the row that describes it, and none for a mark of another map', () => {
    const map = mapOf(tree, 'back');
    const names = (node: NetworkMap['nodes'][number]) => map.within(node).map((at) => map.whole.nodes[at]!.key);
    expect(Object.fromEntries(map.nodes.map((node) => [String(node.key), names(node)]))).toEqual({ bakery: ['oven', 'mixer', 'bakery'], store: ['shelf'], office: ['office'], front: ['door', 'till', 'front'] });
    expect(map.within(mapOf(tree, 'back', 'bakery').nodes[0]!)).toEqual([]);
  });

  it('says which row describes any box, and that none does', () => {
    const map = mapOf(tree, 'back', 'bakery');
    const rowOf = (...path: string[]) => WITH_BOXES[map.boxRow(path)]?.['id'];
    expect([rowOf('back'), rowOf('back', 'bakery'), rowOf('back', 'office'), rowOf('front')]).toEqual(['back', 'bakery', 'office', 'front']);
    // by its place in the table, where a row without a key comes first
    const more = [{ area: 'front' }, ...WITH_BOXES];
    expect(more[mapOf(treeOfShop(more, [], { boxRows: true })).boxRow(['back'])]).toMatchObject({ id: 'back' });
    // a box from values, a box that is not there, and the first map, which is none
    expect([map.boxRow(['back', 'store']), map.boxRow(['garden']), map.boxRow([])]).toEqual([-1, -1, -1]);
  });

  it('counts the picked boxes that are not in the table now, each once', () => {
    const gone = (clause: Parameters<NetworkMap['chosen']>[0]) => mapOf(tree, 'back').chosen(clause).boxesGone;
    const dept = (...values: unknown[]) => ({ kind: 'match' as const, field: 'dept', values });
    expect(gone(dept('bakery', 'garden', 'attic', 'garden', null, Number.NaN))).toBe(2);
    expect(gone(dept('bakery', 'office'))).toBeUndefined(); // nothing is in the office, and it is there
    // when none is there the reason says it, a node is counted by its own words, and all but some names no box
    for (const clause of [dept('garden', 'attic'), key('oven', 'cellar'), { ...dept('garden', 'bakery'), exclude: true }, { kind: 'point' as const, field: 'dept', value: 'bakery' }, null]) expect(gone(clause)).toBeUndefined();
  });

  it('finds the box of a day by any text of its moment, as a saved pick holds it', () => {
    const days = ['2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z'].map((day, at) => ({ id: `n${at}`, day: new Date(day) }));
    const rows = [...days, { id: 'n2', day: new Date(Number.NaN) }, { id: 'n3', day: '2026-01-04' }];
    const network = answered(networkOf(rows, [], { key: 'id', source: 'from', target: 'to' }));
    const { chosen } = answered(mapAt(answered(treeOf(network, rows, { key: 'id', levels: ['day'] })), []));
    const gone = (...values: unknown[]) => chosen({ kind: 'match', field: 'day', values }).boxesGone;
    expect(gone('2026-01-01T00:00:00.000Z', '2026-01-02T01:00:00.000+01:00')).toBeUndefined();
    expect(gone(new Date('2026-01-01T00:00:00.000Z'), '2026-01-04')).toBeUndefined();
    expect(gone('2026-01-04', new Date('2027-01-01T00:00:00.000Z'), new Date('2027-01-01T00:00:00.000Z'))).toBe(1); // one day, named twice
    // a text finds that text and no other one, and a word is not the day that is no day
    expect(gone('2026-01-01T00:00:00.000Z', '2026-01-04T00:00:00.000Z', 'someday')).toBe(2);
  });

  it('says why it names nothing, and says nothing of no pick', () => {
    expect(chosenOn(key('cellar'))).toEqual({ reason: 'gone' });
    expect(chosenOn({ kind: 'point', field: 'colour', value: 'red' })).toEqual({ reason: 'no-place' });
    expect(chosenOn(null)).toEqual({});
  });

  it('gives the picks of its marks and of the way out', () => {
    const map = mapOf(tree, 'back');
    expect(map.nodes.map(map.pickOf)).toContainEqual({ field: 'dept', value: 'bakery' });
    expect(map.pickOfMap(['back'])).toEqual({ field: 'area', value: 'back' });
    expect(map.pickOfMap([])).toEqual({ field: 'id', value: null });
  });
});
