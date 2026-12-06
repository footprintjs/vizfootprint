/**
 * The one owner of "is this mark hovered", table by table. The renderers'
 * own cases (both directions, every chart, the frame, the session) are in
 * `../../contract/hover.test.tsx` and `../../contract/hover.session.test.tsx`.
 *
 * | question                         | answer                                                                 |
 * |----------------------------------|------------------------------------------------------------------------|
 * | which cell is a row id           | a string as it is, a finite number in its digits; nothing else          |
 * | which ids an aggregate lists     | a list's ids, each once, in the order sent; not a list → none           |
 * | the host sent `null` or `[]`     | nothing is hovered, and no mark is asked                                |
 * | a mark's hovered count           | distinct ids of the mark that the host hovers                           |
 * | look                             | none / `all` (every row) / `some` (fewer) — class and attribute together |
 * | words                            | none / `hovered` (one row) / `all N rows hovered` / `K of N rows hovered` |
 * | a mark with no voice or no ids   | no handlers at all                                                      |
 * | a touch pointer                  | says nothing; mouse and pen say the ids, then null                      |
 * | focus, blur                      | the ids, then null                                                      |
 */
import { describe, expect, it, vi } from 'vitest';
import { distinctIds, focusHover, hoverAttrs, hoverClass, hoverHandlers, hoverPort, hoverWords, markHover, pointerHover, rowIdOf, rowIdsOf } from './index.js';

describe('row ids', () => {
  it.each([
    ['r1', 'r1'],
    ['', ''],
    [7, '7'],
    [-0.5, '-0.5'],
    [Number.NaN, undefined],
    [Number.POSITIVE_INFINITY, undefined],
    [true, undefined],
    [null, undefined],
    [undefined, undefined],
    [{ id: 'r1' }, undefined],
  ])('rowIdOf(%j) is %j', (cell, id) => {
    expect(rowIdOf(cell)).toBe(id);
  });

  it.each([
    [['r1', 'r2', 'r1', 3, null, Number.NaN], ['r1', 'r2', '3']],
    [[], []],
    ['r1', []],
    [undefined, []],
    [{ 0: 'r1', length: 1 }, []],
  ])('rowIdsOf(%j) is %j', (cell, ids) => {
    expect(rowIdsOf(cell)).toEqual(ids);
  });

  it('distinctIds keeps the first of each and skips a missing one', () => {
    expect(distinctIds(['b', undefined, 'a', 'b'])).toEqual(['b', 'a']);
  });
});

describe('is this mark hovered', () => {
  it.each([[null], [[]]] as const)('the host sent %j: nothing is hovered', (keys) => {
    expect(hoverPort(keys).hovered).toBeNull();
    expect(markHover(hoverPort(keys), ['r1'])).toEqual({ ids: ['r1'], hovered: 0 });
  });

  it('a port carries its voice only when it was given one', () => {
    const say = vi.fn();
    expect(hoverPort(['r1'], say)).toEqual({ hovered: new Set(['r1']), say });
    expect(hoverPort(['r1'])).toEqual({ hovered: new Set(['r1']) });
  });

  it.each([
    // [hovered keys, the mark's ids, count, class, attribute, words]
    [['r9'], ['r1'], 0, '', {}, undefined],
    [['r1'], ['r1'], 1, ' vzf-hovered', { 'data-hovered': 'all' }, 'hovered'],
    [['r1', 'r2', 'r3'], ['r1', 'r2', 'r3'], 3, ' vzf-hovered', { 'data-hovered': 'all' }, 'all 3 rows hovered'],
    [['r2'], ['r1', 'r2', 'r3'], 1, ' vzf-hovered', { 'data-hovered': 'some' }, '1 of 3 rows hovered'],
    // an id listed twice is one row, never two
    [['r1'], ['r1', 'r1', 'r2'], 1, ' vzf-hovered', { 'data-hovered': 'some' }, '1 of 2 rows hovered'],
    [['r1', 'r2'], ['r1', 'r1', 'r2'], 2, ' vzf-hovered', { 'data-hovered': 'all' }, 'all 2 rows hovered'],
  ] as const)('hover %j over a mark of %j', (keys, ids, count, cls, attrs, words) => {
    const h = markHover(hoverPort(keys), ids);
    expect(h.hovered).toBe(count);
    expect(hoverClass(h)).toBe(cls);
    expect(hoverAttrs(h)).toEqual(attrs);
    expect(hoverWords(h)).toBe(words);
  });

  it('no port and no ids are no hover', () => {
    expect(markHover(undefined, ['r1'])).toEqual({ ids: ['r1'], hovered: 0 });
    expect(markHover(hoverPort(['r1']), undefined)).toEqual({ ids: [], hovered: 0 });
  });
});

describe('what a mark says', () => {
  it('nothing, with no voice or with no rows', () => {
    const say = vi.fn();
    expect(hoverHandlers(hoverPort(null), markHover(undefined, ['r1']))).toEqual({});
    expect(hoverHandlers(hoverPort(null, say), markHover(undefined, []))).toEqual({});
  });

  it.each(['mouse', 'pen', ''])('a %j pointer says the ids on enter and null on leave', (pointerType) => {
    const say = vi.fn();
    const on = pointerHover(hoverPort(null, say), markHover(undefined, ['r1', 'r2']));
    on.onPointerEnter!({ pointerType });
    on.onPointerLeave!({ pointerType });
    expect(say.mock.calls).toEqual([[['r1', 'r2']], [null]]);
  });

  it('a touch pointer says nothing', () => {
    const say = vi.fn();
    const on = pointerHover(hoverPort(null, say), markHover(undefined, ['r1']));
    on.onPointerEnter!({ pointerType: 'touch' });
    on.onPointerLeave!({ pointerType: 'touch' });
    expect(say).not.toHaveBeenCalled();
  });

  it('focus says the ids and blur says null', () => {
    const say = vi.fn();
    const on = focusHover(hoverPort(null, say), markHover(undefined, ['r1']));
    on.onFocus!();
    on.onBlur!();
    expect(say.mock.calls).toEqual([[['r1']], [null]]);
    expect(Object.keys(hoverHandlers(hoverPort(null, say), markHover(undefined, ['r1'])))).toEqual(['onPointerEnter', 'onPointerLeave', 'onFocus', 'onBlur']);
  });
});
