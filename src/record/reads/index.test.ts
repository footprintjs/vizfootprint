import { describe, expect, it } from 'vitest';
import { DOUBLE, lastOf, picked, SHOPS, uses, type HandStep } from '../logs.coverage.helpers.js';

const note = (target: string): HandStep => ({ viewId: 'annotation:kim', field: target, value: 'look here' });

describe('a note', () => {
  it('stands on the step it is about', () => {
    expect(lastOf(SHOPS, DOUBLE, note('s1'))).toEqual(uses('analysis:double'));
  });

  it('stands on nothing where it is about a chart, or about nothing in particular', () => {
    expect(lastOf(SHOPS, DOUBLE, note('bars'))).toEqual(uses());
    expect(lastOf(SHOPS, DOUBLE, note('__annotation__'))).toEqual(uses());
  });

  it('says so where the step it is about is on another path', () => {
    const { keys, says } = lastOf(SHOPS, picked('bars', 'day', 'Mon'), DOUBLE, { ...note('s2'), parent: 's1' });
    expect({ keys, says }).toEqual({ keys: [], says: ['It names commit "s2", which is no earlier step of this path.'] });
  });
});

describe('a step that uses nothing', () => {
  it('is an arrangement of the screen, or a bookmark of an older log', () => {
    expect(lastOf(SHOPS, DOUBLE, { viewId: 'layout:dashboard', field: 'columns', value: '2' })).toEqual(uses());
    expect(lastOf(SHOPS, DOUBLE, { viewId: 'bookmark:1', field: '__bookmark__', value: 'the start' })).toEqual(uses());
  });
});
