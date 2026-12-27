/** WHAT BECOMES OF THE ROWS A CALL BRINGS while its act waits for its calculation to load (`heldRows.ts`). */
import { describe, expect, it } from 'vitest';
import type { Row } from '../../../data/index.js';
import { heldRows } from './heldRows.js';

const OF_THE_LIBRARY = { record: { builtin: 'groupBy', by: 'id', measure: 'n' } } as const;
const legs = (): Row[] => [{ id: 'a', n: 1 }, { id: 'b', n: 2 }];

describe('rows of an act that waits', () => {
  it('are copied for a calculation of the library: what the app changes meanwhile does not count', () => {
    const rows = legs();
    const held = heldRows(rows, OF_THE_LIBRARY, true);
    rows[0]!['n'] = 50;
    rows.pop();
    expect(held).toEqual(legs());
  });

  it('stay the app\'s own list and rows for an analysis written in code', () => {
    const rows = legs();
    expect(heldRows(rows, {}, true)).toBe(rows);
  });

  it('are not touched by an act that waits for nothing', () => {
    const rows = legs();
    expect(heldRows(rows, OF_THE_LIBRARY, false)).toBe(rows);
  });
});

/** Over a copy of one of these, a calculation would find another cell, no cell, or an error that it does not find in the row itself. */
describe('no copy is made of', () => {
  class Leg { constructor(readonly id: string, private readonly own: number) {} get n() { return this.own; } }

  it.each<readonly [string, unknown]>([
    ['a row of a class', new Leg('a', 1)],
    ['a row that inherits a cell', Object.assign(Object.create({ n: 1 }) as Row, { id: 'a' })],
    ['a row with a computed cell', Object.defineProperty({ id: 'a' }, 'n', { enumerable: true, get: () => { throw new Error('not loaded'); } })],
    ['a row with a hidden cell', Object.defineProperty({ id: 'a' }, 'n', { value: 1 })],
    ['a row whose keys name a cell it does not have', new Proxy({ id: 'a' }, { ownKeys: () => ['id', 'n'] })],
    ['a row that is a list', ['a', 1]],
    ['a row that is null', null],
  ])('%s', (_what, row) => {
    const plain = legs()[0]!;
    const held = heldRows([plain, row as Row], OF_THE_LIBRARY, true)!;
    expect(held[0]).not.toBe(plain);
    expect(Object.is(held[1], row)).toBe(true);
  });

  it.each<readonly [string, unknown]>([
    ['a list of a class', Object.setPrototypeOf(legs(), class Legs extends Array {}.prototype)],
    ['what is no list', { rows: legs() }],
    ['nothing', undefined],
  ])('%s', (_what, rows) => {
    expect(heldRows(rows as Row[], OF_THE_LIBRARY, true)).toBe(rows);
  });
});
