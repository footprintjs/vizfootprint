/**
 * ARE THESE THE TABLE'S OWN ROWS? What an app hands in, held against the rows of its table (`./handedRows.ts`).
 */
import { describe, expect, it } from 'vitest';
import type { Row } from '../../../data/index.js';
import { ownRowsHanded, plainCopies, withColumns } from './handedRows.js';

const TABLE: readonly Row[] = [{ id: 'a', n: 1, zone: 'x' }, { id: 'b', n: 2, zone: 'y' }];
const without = (...names: readonly string[]): Row[] => TABLE.map((row) => Object.fromEntries(Object.entries(row).filter(([name]) => !names.includes(name))));

describe('plainCopies', () => {
  it('are copies, so what is written on the rows later is not in them', () => {
    const rows: Record<string, unknown>[] = [{ id: 'a', n: 1 }, Object.assign(Object.create(null) as object, { id: 'b' })];
    const copies = plainCopies(rows);
    rows[0]!['n'] = 9;
    rows.pop();
    expect(copies).toEqual([{ id: 'a', n: 1 }, { id: 'b' }]);
  });

  class Reading {
    id = 'a';
    get n(): number { return 1; }
  }
  const more = (row: object, name: string | symbol, cell: PropertyDescriptor): Row => Object.defineProperty(row, name, cell) as Row;
  const never = (): never => { throw new Error('a cell was read'); };
  const revoked = (): Row => {
    const { proxy, revoke } = Proxy.revocable<Row>({ id: 'a' }, {});
    revoke();
    return proxy;
  };
  it.each<[string, readonly Row[]]>([
    ['a row of a class, which has cells of its own', [new Reading() as unknown as Row]],
    ['a computed cell, which is not read to find out', [more({ id: 'a' }, 'n', { get: never, enumerable: true })]],
    ['a hidden cell', [more({ id: 'a' }, 'n', { value: 1, enumerable: false })]],
    ['a symbol', [more({ id: 'a' }, Symbol('mark'), { value: 1, enumerable: true })]],
    ['a list with a field of its own', Object.assign([{ id: 'a' }], { picked: 1 })],
    ['a list with a hidden field', Object.defineProperty([{ id: 'a' }], 'picked', { value: 1, enumerable: false })],
    ['a list with a gap', Object.assign(new Array<Row>(2), { 1: { id: 'a' } })],
    ['a list of a class', (class Rows extends Array<Row> {}).from([{ id: 'a' }])],
    ['what is no list', { length: 1, 0: { id: 'a' } } as unknown as readonly Row[]],
    ['a list in place of a row', [['a'] as unknown as Row]],
    ['nothing in place of a row', [null as unknown as Row]],
    ['a row that cannot be looked at', [revoked()]],
  ])('are none where there is more to the rows than plain cells: %s', (_, rows) => {
    expect(plainCopies(rows)).toBeUndefined();
  });
});

describe('ownRowsHanded', () => {
  const day = (at: number): Row[] => [{ id: 'a', on: new Date(at) }];
  it.each<[string, readonly Row[], readonly Row[], ReturnType<typeof ownRowsHanded>]>([
    ['the rows as they are', without(), TABLE, { columns: ['id', 'n', 'zone'], leftOut: [], whole: true }],
    ['without a column', without('n'), TABLE, { columns: ['id', 'zone'], leftOut: ['n'], whole: false }],
    ['without any column', without('id', 'n', 'zone'), TABLE, { columns: [], leftOut: ['id', 'n', 'zone'], whole: false }],
    ['with the cells in another order', TABLE.map(({ id, ...rest }) => ({ ...rest, id })), TABLE, { columns: ['n', 'zone', 'id'], leftOut: [], whole: false }],
    ['no rows, of an empty table', [], [], { columns: [], leftOut: [], whole: true }],
    ['a date that names the same moment', day(5), day(5), { columns: ['id', 'on'], leftOut: [], whole: true }],
    ['a number that is none', [{ id: 'a', n: Number.NaN }], [{ id: 'a', n: Number.NaN }], { columns: ['id', 'n'], leftOut: [], whole: true }],
    ['rows that do not all have the same cells', [{ id: 'a' }, { id: 'b', n: 2 }], [{ id: 'a' }, { id: 'b', n: 2 }], { columns: ['id', 'n'], leftOut: [], whole: true }],
    ['a cell that only a later row has: it stands where that row has it', [{ id: 'a', n: 1 }, { id: 'b', zone: 'y', n: 2 }], [{ id: 'a', n: 1, risk: 5 }, { id: 'b', zone: 'y', n: 2, risk: 6 }], { columns: ['id', 'zone', 'n'], leftOut: ['risk'], whole: false }],
    ['a cell that only the first row has', [{ id: 'a', zone: 'x', n: 1 }, { id: 'b', n: 2 }], [{ id: 'a', zone: 'x', n: 1 }, { id: 'b', n: 2 }], { columns: ['id', 'zone', 'n'], leftOut: [], whole: true }],
    ['a column that not every row of the table has, left out', [{ id: 'a' }, { id: 'b' }], [{ id: 'a' }, { id: 'b', n: 2 }], { columns: ['id'], leftOut: ['n'], whole: false }],
    ['a column with a name that every object has', [{ id: 'a', constructor: 1 }], [{ id: 'a', constructor: 1 }], { columns: ['id', 'constructor'], leftOut: [], whole: true }],

    ['one row less', TABLE.slice(1), TABLE, undefined],
    ['the cells of one row in another order than the others: no one list of columns gives them back', [TABLE[0]!, { zone: 'y', n: 2, id: 'b' }], TABLE, undefined],
    ['the rows turned round', [...TABLE].reverse(), TABLE, undefined],
    ['another number', [TABLE[0]!, { ...TABLE[1]!, n: 3 }], TABLE, undefined],
    ['the text of a number', [TABLE[0]!, { ...TABLE[1]!, n: '2' }], TABLE, undefined],
    ['a zero with the other sign', [{ id: 'a', n: -0 }], [{ id: 'a', n: 0 }], undefined],
    ['a date of another moment', day(5), day(6), undefined],
    ['a column that the table has not', TABLE.map((row) => ({ ...row, picked: true })), TABLE, undefined],
    ['…on one row only', [TABLE[0]!, { ...TABLE[1]!, picked: true }], TABLE, undefined],
    ['a cell taken from one row only: no column is left out then, a row is another', [TABLE[0]!, { id: 'b', zone: 'y' }], TABLE, undefined],
    ['no value where the table has no cell', [{ id: 'a', n: undefined }], [{ id: 'a' }], undefined],
    ['no cell where the table has one without a value', [{ id: 'a' }, { id: 'b', n: 1 }], [{ id: 'a', n: undefined }, { id: 'b', n: 1 }], undefined],
    ['null where the table has no cell', [{ id: 'a', n: null }], [{ id: 'a' }], undefined],
    ['another cell in place of one without a value', [{ id: 'a', picked: 1 }, { id: 'b', n: 1 }], [{ id: 'a', n: undefined }, { id: 'b', n: 1 }], undefined],
    ['a date that does not say its moment: nobody can compare it', [{ id: 'a', on: new Proxy(new Date(5), {}) }], day(5), undefined],
  ])('%s', (_, handed, table, says) => {
    expect(ownRowsHanded(handed, table)).toEqual(says);
  });
});

describe('withColumns', () => {
  it('has these columns only, in this order, and no cell that the row has not', () => {
    const rows = withColumns([{ id: 'a', n: 1, zone: 'x' }, { id: 'b', zone: 'y' }], ['zone', 'n', 'gone']);
    expect(rows.map((row) => Object.entries(row))).toEqual([[['zone', 'x'], ['n', 1]], [['zone', 'y']]]);
  });

  it('gives back what was handed in, for whatever is the table\'s own', () => {
    const uneven: readonly Row[] = [{ id: 'a', n: 1, risk: 5 }, { id: 'b', zone: 'y', n: 2, risk: 6 }, { id: 'c', zone: 'z', risk: 7 }];
    const handedIn: readonly (readonly [readonly Row[], readonly Row[]])[] = [
      [without(), TABLE],
      [without('n'), TABLE],
      [TABLE.map(({ id, ...rest }) => ({ ...rest, id })), TABLE],
      [[{ id: 'a' }, { id: 'b' }], TABLE],
      [uneven.map(({ risk: _, ...row }) => row), uneven],
      [uneven.map(({ id, ...row }) => ({ ...row, id })), uneven],
    ];
    for (const [handed, table] of handedIn) {
      const { columns } = ownRowsHanded(handed, table)!;
      expect(withColumns(table, columns).map((row) => Object.entries(row))).toEqual(handed.map((row) => Object.entries(row)));
    }
  });
});
