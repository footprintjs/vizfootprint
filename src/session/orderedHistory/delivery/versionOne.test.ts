/**
 * WHICH STORED PAGES HOLD ONLY WHAT VERSION 1 COULD GIVE — the rule an upgraded
 * receiver asks before it serves a page that waited from before its cutover.
 *
 * | stored body                                            | match receiver | other receiver |
 * |--------------------------------------------------------|----------------|----------------|
 * | scalars, scalar lists, side acts                       | yes            | yes            |
 * | a match body on a select                               | yes            | no             |
 * | a match body on another kind, or with another key      | no             | no             |
 * | `omitted`, `fields` or `correlationId` on an act       | no             | no             |
 * | who approved an act, who declined one, or why          | no             | no             |
 * | a cell (a list holding a list) or a walk (an object)   | no             | no             |
 * | a range with an end that leaves its value out          | no             | no             |
 * | not JSON, no act list, an act that is not an object    | no             | no             |
 */
import { describe, expect, it } from 'vitest';
import { projectVersionOne, versionOneHolds } from './versionOne.js';
import { unsupported } from './bodies.js';

const page = (...acts: unknown[]) => JSON.stringify({ status: 'ready', delivery: 'd', boundary: 'done', acts });
const select = (value: unknown, extra: object = {}) => ({ id: 's1', at: 's1', kind: 'select', viewId: 'bar', field: 'category', value, by: 'user', computedBy: 'user', ...extra });

describe('versionOneHolds', () => {
  it.each([
    ['scalars, a list and a side act', page(select('A'), select(['A', 1, null, true]), { kind: 'seek', to: 's1', id: 'r', at: 's1', by: 'user' }), true, true],
    ['a match body on a select', page(select({ values: ['A'], exclude: true }), select({ values: [] })), true, false],
    ['a match body on a filter', page({ ...select({ values: ['A'] }), kind: 'filter' }), false, false],
    ['a match body with another key', page(select({ values: ['A'], note: 1 })), false, false],
    ['a match body whose values are not flat', page(select({ values: [[1]] })), false, false],
    ['a match body whose polarity is not a boolean', page(select({ values: ['A'], exclude: 'yes' })), false, false],
    ['an act with omitted', page({ ...select('A'), omitted: { value: 'too-large' } }), false, false],
    ['an act with fields', page(select('A', { fields: ['a', 'b'] })), false, false],
    ['an act with a correlationId', page(select('A', { correlationId: 'turn-1' })), false, false],
    ['an act that says who approved it', page(select('A', { approvedBy: 'user' })), false, false],
    ['a refused act that says who declined it', page({ kind: 'refused', op: 'select', code: 'declined', target: 'bar', id: 'r', at: 's1', by: 'agent', declinedBy: 'user' }), false, false],
    ['a refused act that says why it was declined', page({ kind: 'refused', op: 'select', code: 'declined', id: 'r', at: 's1', by: 'agent', reason: 'no' }), false, false],
    ['a refused act as version 1 gave it', page({ kind: 'refused', op: 'select', code: 'declined', target: 'bar', id: 'r', at: 's1', by: 'agent' }), true, true],
    ['a cell', page(select([[1, 2], 'A'], {})), false, false],
    ['a walk', page(select({ seed: 'a', derivation: 'ego', hops: 1, ids: ['a'] })), false, false],
    ['a range with an end that leaves its value out', page({ ...select([20, { exclusive: 30 }]), kind: 'filter' }), false, false],
    ['a body that is not JSON', '{', false, false],
    ['a body with no act list', JSON.stringify({ status: 'ready' }), false, false],
    ['a body that is not an object', '[]', false, false],
    ['an act that is not an object', page('act'), false, false],
  ])('%s', (_name, body, forMatch, forOther) => {
    expect(versionOneHolds(body, true)).toBe(forMatch);
    expect(versionOneHolds(body, false)).toBe(forOther);
  });
});

describe('projectVersionOne — a clear of several selections', () => {
  it('has no version-1 shape, so it is refused as any act version 1 cannot carry', () => {
    const act = { id: 's3', at: 's3', kind: 'clear', viewId: 'selections:clear', field: '*', value: null, by: 'user', computedBy: 'user', clears: [{ viewId: 'bar', kind: 'point', field: 'category' }] };
    expect(projectVersionOne(undefined as never, 0, act as never, true, true)).toBe(unsupported);
  });
});
