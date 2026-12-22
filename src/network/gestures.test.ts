import { describe, expect, it } from 'vitest';
import { pickOfMap, pickOfMark, pickToGoUp } from './gestures.js';
import { mapOf, treeOfShop, WITH_BOXES } from './shop.fixture.js';

const tree = treeOfShop(WITH_BOXES, [['till', 'oven']], { boxRows: true });
const mark = (of: typeof tree, key: unknown, ...path: unknown[]) => mapOf(of, ...path).nodes.find((node) => node.key === key)!;

describe('the pick of a gesture', () => {
  it('opens a box by its level column, here and beside, and chooses a thing or an empty box by its key', () => {
    expect(pickOfMark(tree, mark(tree, 'back'))).toEqual({ field: 'area', value: 'back' });
    expect(pickOfMark(tree, mark(tree, 'front', 'back', 'bakery'))).toEqual({ field: 'area', value: 'front' });
    expect(pickOfMark(tree, mark(tree, 'oven', 'back', 'bakery'))).toEqual({ field: 'id', value: 'oven' });
    expect(pickOfMark(tree, mark(tree, 'office', 'back'))).toEqual({ field: 'id', value: 'office' });
  });

  it('lets a thing go on its map, and goes up one map at a time until there is none', () => {
    expect(pickOfMap(tree, ['back', 'bakery'])).toEqual({ field: 'dept', value: 'bakery' });
    expect(pickOfMap(tree, [])).toEqual({ field: 'id', value: null });
    expect(pickToGoUp(tree, ['back', 'bakery'])).toEqual({ field: 'area', value: 'back' });
    expect(pickToGoUp(tree, ['back'])).toEqual({ field: 'id', value: null });
    expect(pickToGoUp(tree, [])).toBeUndefined();
  });

  it('refuses a box that shares its name, says where the other one is, and the way out it names works', () => {
    const rows = (dept: string) => [{ id: 'c', area: 'support', dept: null }, { id: 'a', area: 'back', dept: 'support' }, { id: 'b', area: 'front', dept }];
    const twins = treeOfShop(rows('support'));
    expect(pickOfMark(twins, mark(twins, 'support', 'back'))).toEqual({ refused: 'a pick of the text "support" in column "dept" names another box too (the text "front", the text "support"), so it cannot open this one; give each of these boxes its own value in "dept"' });
    expect(pickOfMark(twins, mark(twins, 'support', 'front'))).toMatchObject({ refused: expect.stringContaining('(the text "back", the text "support")') });
    // a map no pick can open gives way to the one around it
    expect(pickOfMap(twins, ['back', 'support'])).toEqual({ field: 'area', value: 'back' });
    const apart = treeOfShop(rows('front support'));
    expect(pickOfMark(apart, mark(apart, 'support', 'back'))).toEqual({ field: 'dept', value: 'support' });
  });

  it('refuses a key that every pick reads as an empty cell', () => {
    const odd = treeOfShop([{ id: NaN, area: null, dept: null }, { id: 1 }]);
    expect(pickOfMark(odd, mapOf(odd).nodes[0]!)).toEqual({ refused: 'the number NaN in column "id" is read as an empty cell, so no pick can choose it; give this row another key' });
    expect(pickOfMark(odd, mapOf(odd).nodes[1]!)).toEqual({ field: 'id', value: 1 });
  });

  it('refuses a date and the very text of it, which a saved pick cannot tell apart', () => {
    const day = new Date('2026-05-01');
    const mixed = treeOfShop([{ id: 'a', area: day, dept: null }, { id: 'b', area: day.toISOString() }]);
    expect(pickOfMark(mixed, mapOf(mixed).nodes[0]!)).toMatchObject({ refused: expect.stringContaining('(the text "2026-05-01T00:00:00.000Z")') });
    expect(pickOfMark(mixed, mapOf(mixed).nodes[1]!)).toMatchObject({ refused: expect.stringContaining('(the date 2026-05-01T00:00:00.000Z)') });
  });

  it('refuses a short text that names a date too, and goes around its box, while the box of the date opens', () => {
    const mixed = treeOfShop([{ id: 'a', area: 'back', dept: new Date('2026-05-01') }, { id: 'b', area: 'front', dept: '2026-05-01' }]);
    expect(pickOfMark(mixed, mark(mixed, '2026-05-01', 'front'))).toEqual({ refused: 'a pick of the text "2026-05-01" in column "dept" names another box too (the text "back", the date 2026-05-01T00:00:00.000Z), so it cannot open this one; give each of these boxes its own value in "dept"' });
    expect(pickOfMap(mixed, ['front', '2026-05-01'])).toEqual({ field: 'area', value: 'front' });
    expect(pickOfMark(mixed, mapOf(mixed, 'back').nodes[0]!)).toEqual({ field: 'dept', value: new Date('2026-05-01') });
  });

  it('refuses a date whose saved text names no date, and says so', () => {
    const zero = treeOfShop([{ id: 'a', area: new Date('0000-01-01T00:00:00.000Z'), dept: null }]);
    expect(pickOfMark(zero, mapOf(zero).nodes[0]!)).toEqual({ refused: 'a saved pick of the date 0000-01-01T00:00:00.000Z in column "area" finds no row, so it cannot open this box; give the box another value in "area"' });
    expect(pickOfMap(zero, [new Date('0000-01-01T00:00:00.000Z')])).toEqual({ field: 'id', value: null });
  });

  it('goes up from a box that is not there any more', () => {
    expect(pickOfMap(tree, ['back', 'garden'])).toEqual({ field: 'area', value: 'back' });
  });
});
