import { describe, expect, it } from 'vitest';
import type { Row } from '../data/types.js';
import { networkOf } from './network.js';
import { answered, THINGS, treeOfShop, WITH_BOXES } from './shop.fixture.js';
import { treeOf } from './tree.js';

const boxesOf = (rows: readonly Row[], boxRows = false) => treeOfShop(rows, [], { boxRows }).boxes.map(({ box }) => box!);
const refusal = (rows: readonly Row[], levels = ['area', 'dept']): string =>
  (treeOf(answered(networkOf(rows, [], { key: 'id', source: 'from', target: 'to' }, { directed: true })), rows, { key: 'id', levels }) as { rejected: string }).rejected;

describe('treeOf', () => {
  it('makes each box from the values, in the order of the rows, and counts what stands directly inside', () => {
    expect(boxesOf(THINGS)).toEqual([
      { path: ['front'], column: 'area', inside: 2, opens: true },
      { path: ['back'], column: 'area', inside: 2, opens: true },
      { path: ['back', 'bakery'], column: 'dept', inside: 2, opens: true },
      { path: ['back', 'store'], column: 'dept', inside: 1, opens: true },
      { path: ['front', 'sales'], column: 'dept', inside: 1, opens: true },
    ]);
  });

  it('takes a row whose key is its last level value as that box, only where the table says it has such rows', () => {
    const tree = treeOfShop(WITH_BOXES, [], { boxRows: true });
    const described = tree.boxes.map(({ box, node }) => [box!.path.at(-1), node === undefined ? undefined : WITH_BOXES[node]!['id'], box!.inside]);
    expect(described).toEqual([['front', 'front', 2], ['back', 'back', 3], ['bakery', 'bakery', 2], ['store', undefined, 1], ['sales', undefined, 1], ['office', 'office', 0]]);
    // without the switch the same rows are things beside the others
    expect(treeOfShop(WITH_BOXES).boxes.every(({ node }) => node === undefined)).toBe(true);
    expect(boxesOf(WITH_BOXES).map(({ inside }) => inside)).toEqual([3, 4, 3, 1, 1, 1]);
  });

  it('leaves out a row with a hole, counts it, and makes no box from it', () => {
    for (const blank of [null, undefined, '', NaN, -Infinity, new Date(NaN)]) {
      const tree = treeOfShop([{ id: 'a', area: blank, dept: 'nowhere' }, { id: 'b', area: 'front', dept: blank }, { id: 'c', area: blank, dept: blank }]);
      expect(tree.nodesWithHole).toBe(1);
      expect(tree.boxes.map(({ box }) => box!.path)).toEqual([['front']]);
      expect(tree.places.map((place) => place?.chain.length)).toEqual([undefined, 2, 1]);
    }
  });

  it('holds 0 and false for values, and tells a number from its text', () => {
    expect(boxesOf([{ id: 'a', area: 0, dept: false }, { id: 'b', area: '0', dept: 1 }, { id: 'c', area: -0, dept: '1' }]).map(({ path }) => path)).toEqual([[0], [0, false], ['0'], ['0', 1], [0, '1']]);
  });

  it('reads a date as one box by its moment, and as the box a row describes', () => {
    const day = () => new Date('2026-05-01');
    const rows = [{ id: 'a', area: day(), dept: null }, { id: 'b', area: day(), dept: 'x' }, { id: day(), area: day(), dept: null }];
    const tree = treeOfShop(rows, [], { boxRows: true });
    expect(tree.boxes.map(({ node, box }) => [box!.path, node])).toEqual([[[day()], 2], [[day(), 'x'], undefined]]);
    expect(tree.boxAt([day(), 'x'])).toBe(tree.boxes[1]);
  });

  it('says which boxes one pick cannot open: a value used twice on one level', () => {
    const rows = [{ id: 'a', area: 'front', dept: 'support' }, { id: 'b', area: 'back', dept: 'support' }, { id: 'c', area: 'yard', dept: 'support' }, { id: 'd', area: 'support', dept: 'store' }];
    expect(boxesOf(rows).map(({ path, opens }) => `${path.join('/')} ${opens}`)).toEqual(['front true', 'front/support false', 'back true', 'back/support false', 'yard true', 'yard/support false', 'support true', 'support/store true']);
  });

  it('closes every text that names the moment of a date on its level, short ones too, because a pick of the text names the box of the date as well', () => {
    const day = new Date('2026-05-01');
    const opens = (...areas: unknown[]) => boxesOf(areas.map((area, id) => ({ id, area, dept: null }))).map((box) => box.opens);
    // a saved pick holds the date as its full text, so only that text closes the date too
    expect(opens(day, '2026-05-01T00:00:00.000Z', '2026-05-01')).toEqual([false, false, false]);
    expect(opens(day, '2026-05-01')).toEqual([true, false]);
    expect(opens('2026-05-01T02:00:00+02:00', day)).toEqual([false, true]);
    // a text is compared with a text as it is written, and a text that is no date names no date
    expect(opens('2026-05-01', '2026-05-01T00:00:00.000Z')).toEqual([true, true]);
    expect(opens(day, 'May 1', '2026-05-02', day.getTime())).toEqual([true, true, true, true]);
    // the date may stand on another level
    expect(boxesOf([{ id: 'a', area: '2026-05-01', dept: day }]).map((box) => box.opens)).toEqual([true, true]);
  });

  it('refuses a level it cannot compare, and a level no row has', () => {
    const sentence = (got: string) => `column "dept" holds ${got}, and a level is a text, a number, true or false, or a date; name a column that holds one of those`;
    class Day extends Date {}
    expect(refusal([{ id: 'a', area: 'x', dept: {} }])).toBe(sentence('a record'));
    expect(refusal([{ id: 'a', area: 'x', dept: ['y'] }])).toBe(sentence('an array'));
    expect(refusal([{ id: 'a', area: 'x', dept: new Day(0) }])).toContain('column "dept" holds a date that is not a plain Date');
    expect(refusal([{ id: 'a', area: 'x' }, { id: 'b' }])).toBe('no node row has a column "dept"; the first row has id, area');
  });

  it('finds a box by its values, and nothing for the first map or a path that leads nowhere', () => {
    const tree = treeOfShop(THINGS);
    expect(tree.boxAt(['back', 'store'])?.box?.path).toEqual(['back', 'store']);
    for (const path of [[], ['store'], ['front', 'store'], ['back', 'store', 'shelf']]) expect(tree.boxAt(path)).toBeUndefined();
  });

  it('reads a table with no rows', () => {
    expect(treeOfShop([])).toMatchObject({ boxes: [], places: [], nodesWithHole: 0 });
  });
});
