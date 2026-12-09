/**
 * `isServedMeanings`: true only of a table `readMeanings` served, asked of the
 * value itself, so no method, getter or Proxy trap of the caller's runs; and
 * what it serves cannot be edited afterwards. Made-up content only.
 */
import { describe, expect, it } from 'vitest';
import { isServedMeanings, readMeanings, type Meanings } from './index.js';

const VIEWS = [{ viewId: 'genres', selectionKinds: ['point', 'match'] }];

function served(): Meanings {
  const read = readMeanings([{ viewId: 'genres', kind: 'point', means: 'Keeps only the films of that genre.', phrases: ['only dramas'] }], VIEWS);
  if (!read.ok) throw new Error(read.problems.join('\n'));
  return read.meanings;
}

describe('isServedMeanings', () => {
  it('is true of a served table, an empty one included', () => {
    expect(isServedMeanings(served())).toBe(true);
    const empty = readMeanings([], []);
    expect(empty.ok && isServedMeanings(empty.meanings)).toBe(true);
  });

  it('is false of anything else, and runs none of its code', () => {
    const table = served();
    let ran = 0;
    const trap = new Proxy(table, new Proxy({}, { get: () => () => { ran++; return undefined; } }));
    const lookalike = { of: () => { ran++; }, forView: () => { ran++; }, all: () => { ran++; }, undeclared: () => { ran++; } };
    for (const value of [trap, lookalike, Object.create(table), { ...table }, table.all(), null, undefined, 'table', 7]) {
      expect(isServedMeanings(value)).toBe(false);
    }
    expect(ran).toBe(0);
  });

  it('what it serves is frozen: rows, phrases, lists and the table itself', () => {
    const table = served();
    expect(Object.isFrozen(table)).toBe(true);
    for (const list of [table.all(), table.undeclared(), table.forView('genres')]) expect(Object.isFrozen(list)).toBe(true);
    const row = table.of('genres', 'point')!;
    expect(Object.isFrozen(row)).toBe(true);
    expect(Object.isFrozen(row.phrases)).toBe(true);
    expect(() => { (row as { means: string }).means = 'changed'; }).toThrow(TypeError);
    expect(table.of('genres', 'point')!.means).toBe('Keeps only the films of that genre.');
  });
});
