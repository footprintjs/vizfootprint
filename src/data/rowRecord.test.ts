/**
 * The reading and writing laws of a row, one name at a time, against a `Map` that holds the same cells.
 *
 * THE READING LAW: a cell is a property of the row; a name `Object.prototype` also carries is a cell
 * only when the row owns it.
 */
import { describe, expect, it } from 'vitest';
import { cellOf, cellReader, cellWriter, copyRow, hasCell, isInheritedName, nameRecord, rowFromEntries, setCell, withColumns } from './rowRecord.js';

const INHERITED = Object.getOwnPropertyNames(Object.prototype);
const NAMES = ['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', '__defineGetter__', 'plain', 'x'];
const VALUES: readonly unknown[] = [0, 'text', null, { nested: true }, [1, 2], false, () => 'a function cell'];

/** A host's class row: `x` is a getter on its prototype, and it also defines a `toString` there. */
class ClassRow {
  constructor(readonly id: string) {}
  get x(): number {
    return 1;
  }
  toString(): string {
    return 'a class method, not a cell';
  }
}

describe('the names that take the careful path are read from Object.prototype itself', () => {
  it('every own name of Object.prototype, and no other', () => {
    for (const name of INHERITED) expect(isInheritedName(name), name).toBe(true);
    for (const name of ['plain', 'x', 'id', 'prototype', 'Constructor', '__proto', '']) expect(isInheritedName(name), name).toBe(false);
  });
});

describe.each(NAMES)('a column named "%s"', (name) => {
  it.each(VALUES)('holds the cell %j as an own key, written by every door, and reads it back by every reader', (value) => {
    const oracle = new Map<string, unknown>([['id', 'a'], [name, value]]);
    const built = rowFromEntries(oracle);
    expect(Object.getPrototypeOf(built), 'a row stays a plain object').toBe(Object.prototype);
    expect(Object.keys(built)).toEqual([...oracle.keys()]);
    for (const [key, cell] of oracle) {
      expect(cellOf(built, key)).toBe(cell);
      expect(cellReader(key)(built)).toBe(cell);
      expect(hasCell(built, key)).toBe(true);
    }

    const copied = copyRow(built);
    expect(copied).not.toBe(built);
    expect(Object.getPrototypeOf(copied)).toBe(Object.prototype);
    for (const [key, cell] of oracle) expect(cellOf(copied, key)).toBe(cell);

    const crossed = structuredClone({ ...built, [name]: typeof value === 'function' ? 'cloned' : value }) as Record<string, unknown>;
    expect(cellOf(crossed, name), 'a row that crossed a worker or a store').toEqual(typeof value === 'function' ? 'cloned' : value);

    const written: Record<string, unknown> = {};
    setCell(written, name, value);
    expect(Object.hasOwn(written, name)).toBe(true);
    expect(cellOf(written, name)).toBe(value);
    expect(Object.getPrototypeOf(written)).toBe(Object.prototype);

    const record = nameRecord<unknown>();
    record[name] = value;
    expect(Object.hasOwn(record, name)).toBe(true);
    expect(cellOf(record, name)).toBe(value);
  });

  it('is missing from a row that does not carry it, whatever the row inherits', () => {
    for (const row of [{ id: 'a' }, nameRecord<unknown>(), Object.create(null) as Record<string, unknown>]) {
      expect(cellOf(row, name)).toBeUndefined();
      expect(cellReader(name)(row)).toBeUndefined();
      expect(hasCell(row, name)).toBe(false);
    }
  });
});

describe('a record made by nameRecord has no prototype', () => {
  it('no member of Object.prototype reaches it, and it is a plain record to JSON and to structuredClone', () => {
    const record = nameRecord<number>();
    expect(Object.getPrototypeOf(record)).toBeNull();
    for (const name of INHERITED) expect(name in record, name).toBe(false);
    record['__proto__'] = 1;
    expect(JSON.stringify(record)).toBe('{"__proto__":1}');
    expect(Object.hasOwn(structuredClone(record), '__proto__')).toBe(true);
  });
});

describe('cellWriter writes the cell setCell writes, decided once per column', () => {
  it.each(NAMES)('"%s"', (name) => {
    const row: Record<string, unknown> = {};
    cellWriter(name)(row, 7);
    expect(Object.hasOwn(row, name)).toBe(true);
    expect(cellOf(row, name)).toBe(7);
    expect(Object.getPrototypeOf(row)).toBe(Object.prototype);
  });
});

describe('a class row: an ordinary column on its prototype is a cell, an inherited name is not', () => {
  const row = new ClassRow('a') as unknown as Record<string, unknown>;
  it('`x`, a getter on the prototype, is read and is present', () => {
    expect(cellOf(row, 'x')).toBe(1);
    expect(cellReader('x')(row)).toBe(1);
    expect(hasCell(row, 'x')).toBe(true);
  });
  it('`toString` and `constructor` are on its chain but the row does not own them: no such cells', () => {
    for (const name of ['toString', 'constructor', '__proto__']) {
      expect(cellOf(row, name), name).toBeUndefined();
      expect(cellReader(name)(row), name).toBeUndefined();
      expect(hasCell(row, name), name).toBe(false);
    }
  });
});

describe('copyRow takes the own cells, as a spread does', () => {
  it('a cell the row inherits is not copied, and a JSON row keeps its own `__proto__`', () => {
    const inherited = Object.create({ region: 'north' }) as Record<string, unknown>;
    inherited['id'] = 'a';
    expect(Object.keys(copyRow(inherited))).toEqual(['id']);
    const parsed = JSON.parse('{"__proto__": 5, "id": "b"}') as Record<string, unknown>;
    expect(cellOf(copyRow(parsed), '__proto__')).toBe(5);
  });
});

describe('setCell on a row with an existing own cell replaces it', () => {
  it('both arms', () => {
    const row: Record<string, unknown> = {};
    setCell(row, '__proto__', 1);
    setCell(row, '__proto__', 2);
    setCell(row, 'plain', 1);
    setCell(row, 'plain', 2);
    expect(cellOf(row, '__proto__')).toBe(2);
    expect(cellOf(row, 'plain')).toBe(2);
    expect(Object.keys(row)).toEqual(['__proto__', 'plain']);
  });
});

describe('withColumns takes these columns only', () => {
  it('in this order, without a cell that a row has not', () => {
    const rows = withColumns([{ id: 'a', n: 1, zone: 'x' }, { id: 'b', zone: 'y' }], ['zone', 'n', 'gone', 'toString']);
    expect(rows.map((row) => Object.entries(row))).toEqual([[['zone', 'x'], ['n', 1]], [['zone', 'y']]]);
  });
  it('and a cell of any name, one of a class row too, as a plain cell of the copy', () => {
    const [parsed, made] = withColumns([JSON.parse('{"__proto__": 5, "id": "b"}') as Record<string, unknown>, new ClassRow('a') as unknown as Record<string, unknown>], ['__proto__', 'x']);
    expect([Object.entries(parsed!), Object.entries(made!)]).toEqual([[['__proto__', 5]], [['x', 1]]]);
  });
});
