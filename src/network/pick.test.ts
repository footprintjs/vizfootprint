import { describe, expect, it } from 'vitest';
import type { PredicateClause } from '../data/types.js';
import { mapOfPick } from './pick.js';
import { THINGS, treeOfShop, WITH_BOXES } from './shop.fixture.js';

const tree = treeOfShop(WITH_BOXES, [], { boxRows: true });
const at = (field: string, ...values: unknown[]) => mapOfPick(tree, values.length === 1 ? { kind: 'point', field, value: values[0] } : { kind: 'match', field, values });

describe('mapOfPick', () => {
  it('opens the box of one value of a level column', () => {
    expect(at('area', 'back')).toEqual({ path: ['back'] });
    expect(at('dept', 'bakery')).toEqual({ path: ['back', 'bakery'] });
    expect(at('dept', 'office')).toEqual({ path: ['back', 'office'] }); // nothing is in it, and it is there
    expect(mapOfPick(tree, { kind: 'match', field: 'dept', values: ['bakery'] })).toEqual({ path: ['back', 'bakery'] });
    expect(at('dept', 'bakery', 'bakery')).toEqual({ path: ['back', 'bakery'] });
  });

  it('shows several values of a level column on the deepest map they stand on', () => {
    expect(at('dept', 'bakery', 'store')).toEqual({ path: ['back'] });
    expect(at('dept', 'bakery', 'sales')).toEqual({ path: [] });
    expect(at('dept', 'bakery', 'garden')).toEqual({ path: ['back'] }); // two were named, and the one that is there is lit
  });

  it('shows anything else on the deepest map on which all it keeps can be seen', () => {
    expect(at('id', 'oven')).toEqual({ path: ['back', 'bakery'] });
    expect(at('id', 'bakery')).toEqual({ path: ['back'] });
    expect(at('id', 'oven', 'shelf')).toEqual({ path: ['back'] });
    expect(at('id', 'oven', 'door')).toEqual({ path: [] });
    expect(mapOfPick(tree, { kind: 'match', field: 'area', values: ['front'], exclude: true })).toEqual({ path: [] }); // it keeps the box Back of house itself
    expect(mapOfPick(treeOfShop(THINGS), { kind: 'match', field: 'area', values: ['front'], exclude: true })).toEqual({ path: ['back'] });
    expect(at('dept', null)).toEqual({ path: [] });
  });

  it('shows the first map and gives no reason when nothing is picked', () => {
    const cleared: (PredicateClause | null)[] = [null, { kind: 'point', field: 'area', value: undefined }, { kind: 'interval', field: 'id', value: null }, { kind: 'interval', field: 'id', value: [null, null] } as unknown as PredicateClause, { kind: 'cell', fields: ['area', 'dept'], value: null }, { kind: 'match', field: 'area', values: [], exclude: true }];
    for (const clause of cleared) expect(mapOfPick(tree, clause)).toEqual({ path: [] });
  });

  it('says that what was picked is gone, or that it has no place', () => {
    expect(at('dept', 'garden')).toEqual({ path: [], reason: 'gone' });
    expect(at('dept', 'garden', 'attic')).toEqual({ path: [], reason: 'gone' });
    expect(at('colour', 'red')).toEqual({ path: [], reason: 'no-place' });
    expect(mapOfPick(tree, { kind: 'cell', fields: ['area', 'colour'], value: ['back', 'red'] })).toEqual({ path: [], reason: 'no-place' });
    const holed = treeOfShop([{ id: 'a', dept: 'bakery', area: null }, { id: 'b', area: 'front' }]);
    expect(mapOfPick(holed, { kind: 'point', field: 'dept', value: 'bakery' })).toEqual({ path: [], reason: 'no-place' });
    expect(mapOfPick(treeOfShop([]), { kind: 'point', field: 'area', value: 'front' })).toEqual({ path: [], reason: 'gone' });
  });

  it('never says that a row without a key is gone: it is a row, and the pick keeps it', () => {
    const garden = { id: null, area: 'back', dept: 'garden' };
    const pick: PredicateClause = { kind: 'point', field: 'dept', value: 'garden' };
    expect(mapOfPick(treeOfShop([...WITH_BOXES, garden], [], { boxRows: true }), pick)).toEqual({ path: [], reason: 'no-place' });
    // one row of the garden has a key, so the garden is a box, and the other row does not close it
    expect(mapOfPick(treeOfShop([...WITH_BOXES, garden, { ...garden, id: 'hose' }], [], { boxRows: true }), pick)).toEqual({ path: ['back', 'garden'] });
  });

  it('opens neither of two boxes with one name', () => {
    const twins = treeOfShop([{ id: 'a', area: 'back', dept: 'support' }, { id: 'b', area: 'front', dept: 'support' }]);
    expect(mapOfPick(twins, { kind: 'point', field: 'dept', value: 'support' })).toEqual({ path: [] });
  });
});
