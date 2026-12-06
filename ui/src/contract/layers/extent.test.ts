/**
 * LAW 4 — WHAT A LAYER ADDS TO A SHARED SCALE (`LayerFacts.extent`), folded into the frame it draws on.
 *
 * | case                                                   | after                                              |
 * |--------------------------------------------------------|----------------------------------------------------|
 * | no frame, no extents, or values inside the span        | the same object back                               |
 * | a number past a folded number span                     | the span widens to hold it                         |
 * | zero or a negative number on a logarithmic span        | not added: a logarithm cannot place it             |
 * | declared bounds                                        | nothing widens: the bounds are what the quantity can be |
 * | a date past a folded date span; an unreadable date     | widens with the date; the unreadable one is not added |
 * | a date span whose own end cannot be read               | left as it is                                      |
 * | a category; an independent or unfolded channel         | nothing widens                                     |
 * | an axis bound on a channel the frame has no entry for  | nothing is added                                   |
 */
import { describe, expect, it } from 'vitest';
import type { ResolvedChannel } from '../types.js';
import { widenedFrame } from './extent.js';

const shared = (rest: object): ResolvedChannel => ({ mode: 'shared', basis: 'table', guide: 'merged', ...rest }) as ResolvedChannel;
const NUMBER = shared({ scale: 'quantitative', domain: [0, 10] });
const ON_X = { x: ['x'], y: ['y'] };

describe('widenedFrame', () => {
  it.each([
    ['no frame', undefined, [{ x: [20] }]],
    ['no extents', { x: NUMBER }, []],
    ['values inside the span', { x: NUMBER }, [{ x: [3, 7] }, undefined]],
    ['values on an axis bound on a channel the frame has no entry for', { y: NUMBER }, [{ x: [20] }]],
  ] as const)('%s: the same object back', (_case, frame, extents) => {
    expect(widenedFrame(frame, ON_X, extents)).toBe(frame);
  });

  it.each([
    ['a number past the span', NUMBER, [-5, 20], [-5, 20]],
    ['zero and a negative number on a logarithm', shared({ scale: 'quantitative', domain: [1, 10], transform: 'log' }), [0, -1, 100], [1, 100]],
    ['a date past the span, and one it cannot read', shared({ scale: 'temporal', domain: ['2026-02-01', '2026-03-01'] }), ['2026-01-15', 'soon', 3, '2026-06-01'], ['2026-01-15', '2026-06-01']],
  ] as const)('%s: the span reaches what can be placed', (_case, entry, values, domain) => {
    const frame = { x: entry, y: NUMBER };
    const wide = widenedFrame(frame, ON_X, [{ x: values }])!;
    expect(wide.x).toEqual({ ...entry, domain });
    expect(wide.y).toBe(NUMBER);
  });

  it.each([
    ['declared bounds', shared({ scale: 'quantitative', domain: [0, 10], bounds: [0, 10] }), [20]],
    ['a category', shared({ scale: 'categorical', domain: ['a'] }), ['b']],
    ['an independent channel', { mode: 'independent', guide: 'per-layer' } as ResolvedChannel, [20]],
    ['an unfolded channel', shared({ unfolded: true, scaleKind: 'quantitative' }), [20]],
    ['a date span whose end cannot be read', shared({ scale: 'temporal', domain: ['soon', '2026-03-01'] }), ['2026-06-01']],
  ] as const)('%s: nothing widens', (_case, entry, values) => {
    const frame = { x: entry };
    expect(widenedFrame(frame, ON_X, [{ x: values }])).toBe(frame);
  });

  it('every channel an axis is bound on widens, and y on its own', () => {
    const frame = { x: NUMBER, category: NUMBER, y: NUMBER };
    const wide = widenedFrame(frame, { x: ['x', 'category'], y: ['y'] }, [{ x: [12], y: [-1] }])!;
    expect([wide.x, wide.category, wide.y].map((e) => (e as { domain: unknown }).domain)).toEqual([[0, 12], [0, 12], [-1, 10]]);
  });
});
