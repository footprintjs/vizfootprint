import { describe, expect, it } from 'vitest';
import { columnKey, tableKey } from './keys.js';

describe('the keys of what a calculation made', () => {
  it('name the table and the column as they are called', () => {
    expect(columnKey('by city', 'Ø price')).toBe('column:by city:Ø price');
    expect(tableKey('by city')).toBe('table:by city');
  });

  it('never give two columns one key, whatever their names hold', () => {
    const names = ['a', 'a:b', 'b', 'b:c', 'a%', 'a%3Ab', '%', '%25', ':', ''];
    const keys = names.flatMap((table) => names.map((name) => columnKey(table, name)));
    expect(new Set(keys).size).toBe(names.length ** 2);
    expect(columnKey('a:b', 'c')).toBe('column:a%3Ab:c');
    expect(columnKey('a', 'b:c')).toBe('column:a:b:c');
  });
});
