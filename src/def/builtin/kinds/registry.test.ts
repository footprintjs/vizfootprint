/** WHICH KINDS THERE ARE FOR ONE DASHBOARD (`./registry.ts`): the library's, and those that its page brought. */
import { describe, expect, it, vi } from 'vitest';
import { BROUGHT, movingMean, perGroup, type MovingMean } from '../brought/kinds.coverage.helpers.js';
import type { CalculationKind } from '../brought/index.js';
import { BUILTIN_ANALYSES } from '../names.js';
import { BUILT_IN_KINDS, kindsFrom, kindsIn, kindsWith } from './index.js';

const MEAN: MovingMean = { builtin: 'movingMean', column: 'minutes', name: 'calm', window: 2 };

describe('the kinds for a page', () => {
  it('are those of the library where it brings none', () => {
    const problems: string[] = [];
    expect(kindsFrom(undefined, problems)).toBe(BUILT_IN_KINDS);
    expect([problems, BUILT_IN_KINDS.names]).toEqual([[], [...BUILTIN_ANALYSES]]);
    expect(kindsIn({})).toBe(BUILT_IN_KINDS);
  });

  it('are those of the library and its own beside them', () => {
    const kinds = kindsFrom(BROUGHT, []);
    expect(kinds.names).toEqual([...BUILTIN_ANALYSES, 'movingMean', 'perGroup', 'besideSum']);
    expect([kinds.named('formula'), kinds.named('movingMean'), kinds.named('later')]).toEqual([BUILT_IN_KINDS.named('formula'), movingMean, undefined]);
    expect([kinds.brought('formula'), kinds.brought('movingMean')]).toEqual([undefined, movingMean]);
    expect(kindsIn({ kinds })).toBe(kinds);
  });

  it('have the page\'s own in place of the library\'s where both have one name', () => {
    const own = { ...perGroup, builtin: 'groupBy' } as CalculationKind;
    const kinds = kindsWith([own]);
    expect(kinds.names).toEqual([...BUILTIN_ANALYSES]);
    expect([kinds.named('groupBy'), kinds.brought('groupBy')]).toEqual([own, own]);
    expect(kinds.of({ builtin: 'groupBy', by: 'zone', name: 'zones' } as never)).toBe(own);
    // the library's own options are now of nobody: the kind in force does not take them
    expect(kinds.of({ builtin: 'groupBy', by: 'zone', measure: 'minutes' } as never).lands).toBeUndefined();
  });

  it('are those of the library where what it hands in is not to be taken, and it says why', () => {
    const problems = ['an earlier one'];
    expect(kindsFrom([movingMean, { ...perGroup, lands: undefined } as never], problems)).toBe(BUILT_IN_KINDS);
    expect(problems).toEqual(['an earlier one', 'options.analyses[1].lands must be the channel of its answer, one of columns, geometry, scalar, table']);
  });
});

describe('a kind that the page brought', () => {
  it('is asked only about records that it takes', () => {
    const { of } = kindsWith(BROUGHT);
    expect(of(MEAN)).toBe(movingMean);
    for (const no of [{ ...MEAN, window: 0 }, { ...MEAN, name: undefined }, { ...MEAN, more: 1 }]) expect(of(no as never).reads({} as never, {})).toEqual({ own: [] });
  });

  it('looks at a record in force once, and at one that somebody may still change every time', () => {
    const judge = vi.fn();
    const kinds = kindsWith([{ ...movingMean, takes: { ...movingMean.takes, judge } } as CalculationKind]);
    const [free, frozen] = [{ ...MEAN }, Object.freeze({ ...MEAN })];
    for (const record of [frozen, frozen, frozen]) kinds.of(record);
    expect(judge).toHaveBeenCalledTimes(1);
    for (const record of [free, free]) kinds.of(record);
    expect(judge).toHaveBeenCalledTimes(3);
  });
});
