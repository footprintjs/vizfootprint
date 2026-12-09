/**
 * The four row functions, one hostile name at a time, against a `Map` that holds the same cells.
 */
import { describe, expect, it } from 'vitest';
import { cellOf, copyRow, nameRecord, rowFromEntries } from './rowRecord.js';

const NAMES = ['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', '__defineGetter__', 'plain'];
const VALUES: readonly unknown[] = [0, 'text', null, { nested: true }, [1, 2], false];

describe.each(NAMES)('a column named "%s"', (name) => {
  it.each(VALUES)('holds the cell %j as an own key, in every function, and reads it back', (value) => {
    const oracle = new Map<string, unknown>([['id', 'a'], [name, value]]);
    const built = rowFromEntries(oracle);
    expect(Object.getPrototypeOf(built)).toBeNull();
    expect(Object.keys(built)).toEqual([...oracle.keys()]);
    for (const [key, cell] of oracle) expect(cellOf(built, key)).toBe(cell);

    const copied = copyRow(built);
    expect(copied).not.toBe(built);
    expect(Object.getPrototypeOf(copied)).toBeNull();
    for (const [key, cell] of oracle) expect(cellOf(copied, key)).toBe(cell);

    const record = nameRecord<unknown>();
    record[name] = value;
    expect(Object.getPrototypeOf(record)).toBeNull();
    expect(cellOf(record, name)).toBe(value);
  });

  it('is missing from a row that does not carry it, even a plain object that inherits a member of that name', () => {
    expect(cellOf({ id: 'a' }, name)).toBeUndefined();
    expect(cellOf(nameRecord(), name)).toBeUndefined();
  });
});

describe('copyRow takes only own cells', () => {
  it('a cell the row inherits is not copied, and a JSON row keeps its own `__proto__`', () => {
    const inherited = Object.create({ region: 'north' }) as Record<string, unknown>;
    inherited['id'] = 'a';
    expect(Object.keys(copyRow(inherited))).toEqual(['id']);
    const parsed = JSON.parse('{"__proto__": 5, "id": "b"}') as Record<string, unknown>;
    expect(cellOf(copyRow(parsed), '__proto__')).toBe(5);
  });
});
