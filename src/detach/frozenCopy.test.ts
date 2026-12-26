import { describe, expect, it } from 'vitest';
import { deepFreeze, frozenCopy, isFrozenToTheBottom } from './index.js';

describe('a frozen copy', () => {
  it('is frozen to the bottom, and leaves the original free', () => {
    const own = { list: [3, { at: 1 }] };
    const copy = frozenCopy(own);
    expect([copy, isFrozenToTheBottom(copy)]).toEqual([own, true]);
    expect([own, own.list, own.list[1]].some(Object.isFrozen)).toBe(false);
  });

  it('is the value itself where nobody can change that one any more', () => {
    const done = deepFreeze({ list: [3, { at: 1 }], none: undefined, empty: null });
    expect([frozenCopy(done), frozenCopy(done), frozenCopy(done.list)].every((one, at) => one === [done, done, done.list][at])).toBe(true);
    for (const plain of [undefined, null, 1, 'text']) expect(frozenCopy(plain)).toBe(plain);
  });

  it('is made of what cannot be copied: not at all', () => {
    expect(() => frozenCopy({ act: () => 1 })).toThrow('could not be cloned');
  });
});

describe('a value is frozen to the bottom', () => {
  it.each([
    ['is free', { at: 1 }],
    ['is frozen on the outside only', Object.freeze({ list: [1] })],
    ['has a getter, which may answer otherwise', Object.freeze({ get at() { return 1; } })],
    ['holds a function, which may do anything', Object.freeze({ act: () => 1 })],
    ['holds a map, which freezing does not close', Object.freeze({ of: Object.freeze(new Map()) })],
    ['has a free object under a symbol', Object.freeze({ [Symbol('at')]: {} })],
  ])('not where it %s', (_, value) => {
    expect(isFrozenToTheBottom(value)).toBe(false);
  });

  it('also where it holds itself, or goes very deep', () => {
    const round: Record<string, unknown> = {};
    round['self'] = round;
    let deep: unknown[] = [];
    for (let at = 0; at < 20_000; at++) deep = [deep];
    expect([isFrozenToTheBottom(deepFreeze(round)), isFrozenToTheBottom(deepFreeze(deep))]).toEqual([true, true]);
  });
});
