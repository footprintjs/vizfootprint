import { describe, expect, it } from 'vitest';
import { perRows } from './rowData.js';

describe('perRows — a derivation kept while the rows are the same array', () => {
  it('derives once for the same rows and the same reading', () => {
    const rows = [{ id: 'a' }];
    let derived = 0;
    const read = (): readonly string[] => perRows(rows, 'ids', () => { derived += 1; return rows.map((r) => r.id); });
    expect(read()).toBe(read());
    expect(derived).toBe(1);
  });

  it('derives again for another rows array, however equal', () => {
    const one = perRows([{ id: 'a' }], 'ids', () => ['a']);
    const other = perRows([{ id: 'a' }], 'ids', () => ['a']);
    expect(one).not.toBe(other);
  });

  it('keeps each reading of one array by itself', () => {
    const rows = [{ id: 'a', n: 1 }];
    const ids = perRows(rows, 'ids', () => ['a']);
    const counts = perRows(rows, 'counts', () => [1]);
    expect(perRows(rows, 'ids', () => ['other'])).toBe(ids);
    expect(perRows(rows, 'counts', () => [2])).toBe(counts);
  });

  it('lets the oldest reading go past four, and derives it again when asked', () => {
    const rows = [{ id: 'a' }];
    const first = perRows(rows, 'reading 0', () => ({}));
    for (let at = 1; at <= 4; at++) perRows(rows, `reading ${String(at)}`, () => ({}));
    // the four newest are kept
    const newest = perRows(rows, 'reading 4', () => ({}));
    expect(perRows(rows, 'reading 4', () => ({}))).toBe(newest);
    // the first was let go
    expect(perRows(rows, 'reading 0', () => ({}))).not.toBe(first);
  });
});
