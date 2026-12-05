/**
 * The one reader of refs off the wire: the check the session serves at the
 * cursor is carried as served; a stored record never brings one.
 */
import { describe, it, expect } from 'vitest';
import { mapClaimCheck, mapProseRefs, mapServedRefs } from './proseRefs.js';

const REF = { span: [0, 5], commit: 's2', label: 'eight' };

describe('mapServedRefs', () => {
  it('carries each check as served, and leaves a ref with none as it was', () => {
    expect(mapServedRefs([{ ...REF, check: { status: 'holds', recorded: 8, at: 's2' } }, { span: [6, 9], saved: 'p1' }])).toEqual([
      { ...REF, check: { status: 'holds', recorded: 8, at: 's2' } },
      { span: [6, 9], saved: 'p1' },
    ]);
  });
  it('carries a stored claim of a claim\'s shape, its own fields only, so an edit can keep it; anything else is left behind', () => {
    const served = mapServedRefs([
      { ...REF, claim: { measure: 'rows', value: 8, extra: 'x' }, check: { status: 'holds', recorded: 8, at: 's2' } },
      { ...REF, claim: { measure: 'rows', value: 8, table: 'orders' } },
      { ...REF, claim: { measure: 'sum', value: 8 } },
      { ...REF, claim: { measure: 'rows', value: -1 } },
    ]);
    expect(served).toEqual([
      { ...REF, claim: { measure: 'rows', value: 8 }, check: { status: 'holds', recorded: 8, at: 's2' } },
      { ...REF, claim: { measure: 'rows', value: 8, table: 'orders' } },
      REF,
      REF,
    ]);
  });
  it('keeps the ref rule: a row without a span and exactly one target is dropped', () => {
    expect(mapServedRefs('no')).toEqual([]);
    expect(mapServedRefs([{ span: [0, 1], commit: 'a', bookmark: 'b', check: { status: 'cites' } }, null])).toEqual([]);
  });
});

describe('mapClaimCheck', () => {
  it('drops a check whose status this build does not know, whole: nothing is said rather than a guess', () => {
    expect(mapClaimCheck({ status: 'holds-roughly', recorded: 8, at: 's2' })).toBeUndefined();
    expect(mapClaimCheck(null)).toBeUndefined();
    expect(mapClaimCheck(['holds'])).toBeUndefined();
    expect(mapClaimCheck('holds')).toBeUndefined();
  });
  it('retains an unstated reason without its raw value', () => {
    expect(mapClaimCheck({ status: 'not-checked', at: 's2', reason: 'a-future-reason' })).toEqual({ status: 'not-checked', at: 's2', reasonUnstated: true });
    expect(mapClaimCheck({ status: 'not-checked', reason: 'limit' })).toEqual({ status: 'not-checked', reason: 'limit' });
  });
  it('keeps a recorded count only when it is a whole number from 0, and a position only when it is an id', () => {
    for (const recorded of [-1, 2.5, Number.NaN, '8', 2 ** 53]) expect(mapClaimCheck({ status: 'differs', recorded, at: 's2' })).toEqual({ status: 'differs', at: 's2' });
    expect(mapClaimCheck({ status: 'differs', recorded: 0, at: 7 })).toEqual({ status: 'differs', recorded: 0 });
  });
});

describe('mapProseRefs (a stored record)', () => {
  it('never carries a check: a check is derived at a read and never stored, so one in a hand-written log is not the session’s', () => {
    expect(mapProseRefs([{ ...REF, check: { status: 'holds', recorded: 8, at: 's2' } }])).toEqual([REF]);
    expect(mapProseRefs([{ ...REF, claim: { measure: 'rows', value: 8 } }]), 'nor the claim: the story bridge reads none yet').toEqual([REF]);
  });
});
