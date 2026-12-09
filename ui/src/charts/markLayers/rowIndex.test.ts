/**
 * The index a hover is drawn from (`rowIndex.ts`).
 *
 * | case                                             | answer                                                   |
 * |--------------------------------------------------|----------------------------------------------------------|
 * | one row a mark                                   | each id → its mark                                       |
 * | an id two marks list                             | → both, in mark order                                    |
 * | an id one mark lists twice                       | → that mark, once                                        |
 * | a row with no id, a mark with no rows            | not in the index                                         |
 * | nothing hovered, or no port                      | no mark, and the index is never built                    |
 * | hovered ids, wholly and in part                  | the marks they name, each once, in mark order            |
 * | a hovered id no mark lists                       | names nothing                                            |
 * | the hover by slice                               | each hovered mark's own answer (`markHover`), by slice   |
 * | a mark's row count                               | asked of `rowsOf`; 0 (the list alone) without one        |
 */
import { describe, expect, it, vi } from 'vitest';
import { hoverPort } from '../hover/index.js';
import { hoveredMarks, rowIndex, sliceHovers } from './rowIndex.js';
import { evenSlices } from './slices.js';

const rows: readonly (readonly (string | undefined)[] | undefined)[] = [['a'], ['b', 'c'], undefined, ['c', 'c', undefined], [], ['a', 'c']];
const rowIdsOf = (mark: number) => rows[mark];

describe('rowIndex', () => {
  it('points each id at every mark that lists it, once a mark', () => {
    expect([...rowIndex(rows.length, rowIdsOf)]).toEqual([['a', [0, 5]], ['b', 1], ['c', [1, 3, 5]]]);
  });

  it('points an id one mark lists twice at that mark, once', () => {
    expect([...rowIndex(2, (mark) => (mark === 0 ? ['x', 'x'] : ['y']))]).toEqual([['x', 0], ['y', 1]]);
  });

  it('is empty for no marks', () => {
    expect(rowIndex(0, rowIdsOf).size).toBe(0);
  });
});

describe('hoveredMarks', () => {
  const index = vi.fn(() => rowIndex(rows.length, rowIdsOf));

  it('names no mark and builds no index when nothing is hovered', () => {
    expect(hoveredMarks(undefined, index)).toEqual([]);
    expect(hoveredMarks(hoverPort(null), index)).toEqual([]);
    expect(hoveredMarks(hoverPort([]), index)).toEqual([]);
    expect(index).not.toHaveBeenCalled();
  });

  it('names the marks of the hovered ids, wholly and in part, each once and in mark order', () => {
    expect(hoveredMarks(hoverPort(['c', 'a']), index)).toEqual([0, 1, 3, 5]);
    expect(hoveredMarks(hoverPort(['b']), index)).toEqual([1]);
    expect(hoveredMarks(hoverPort(null, undefined, ['a']), index)).toEqual([0, 5]);
    expect(hoveredMarks(hoverPort(['b'], undefined, ['a']), index)).toEqual([0, 1, 5]);
  });

  it('names nothing for an id no mark lists', () => {
    expect(hoveredMarks(hoverPort(['z']), index)).toEqual([]);
  });
});

describe('sliceHovers', () => {
  const plan = evenSlices({ whole: 0, size: 2 }).plan([rows.length]);
  const index = () => rowIndex(rows.length, rowIdsOf);

  it('files each hovered mark with the one rule\'s answer under its slice', () => {
    const hovers = sliceHovers(hoverPort(['c']), index, plan, rowIdsOf, (mark) => (mark === 3 ? 5 : 0));
    expect([...hovers.keys()]).toEqual([0, 1, 2]);
    expect([...hovers.get(0)!]).toEqual([[1, { ids: ['b', 'c'], hovered: 1, rows: 2, listed: true }]]);
    // three rows listed of the five it counts, two of them hovered
    expect([...hovers.get(1)!]).toEqual([[3, { ids: ['c'], hovered: 2, rows: 5, listed: false }]]);
    expect([...hovers.get(2)!]).toEqual([[5, { ids: ['a', 'c'], hovered: 1, rows: 2, listed: true }]]);
  });

  it('reads a mark by its list alone when it is given no row count', () => {
    expect(sliceHovers(hoverPort(['b']), index, plan, rowIdsOf).get(0)!.get(1)).toEqual({ ids: ['b', 'c'], hovered: 1, rows: 2, listed: true });
  });

  it('carries a row hovered in part', () => {
    expect(sliceHovers(hoverPort(null, undefined, ['b']), index, plan, rowIdsOf).get(0)!.get(1)).toEqual({ ids: ['b', 'c'], hovered: 1, rows: 2, listed: true, partly: 1 });
  });

  it('has no entry when nothing is hovered', () => {
    expect(sliceHovers(undefined, index, plan, rowIdsOf).size).toBe(0);
  });
});
