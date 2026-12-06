/**
 * LAW 4 — WHAT A LAYER ADDS TO A SHARED SCALE (`LayerFacts.extent`), folded into the frame it draws on.
 *
 * | case                                                          | after                                                    |
 * |---------------------------------------------------------------|----------------------------------------------------------|
 * | no frame, no extents, or values inside the span               | the same object back                                     |
 * | a number past a folded number span                            | the span widens to hold it                               |
 * | a date past a folded date span                                | the span widens to hold it                               |
 * | a value on a logarithmic span                                 | the span widens to hold it                               |
 * | declared bounds                                               | nothing widens: the bounds are what the quantity can be  |
 * | a band; an independent, unfolded or unreadable-date channel   | nothing widens                                           |
 * | a mark with a value its axis cannot place (any reason)        | the mark moves NO axis — not the other one either        |
 * | a mark that names only one axis                               | it widens that axis alone                                |
 * | a count's y (drawn from zero)                                 | a value below zero moves nothing; one above the top does |
 */
import { describe, expect, it } from 'vitest';
import type { ResolvedChannel } from '../types.js';
import { widenedFrame, type ExtentAxis } from './extent.js';
import { valueAxis } from './placeable.js';
import type { ExtentMark } from './types.js';

type Frame = Readonly<Record<string, ResolvedChannel>>;
const shared = (rest: object): ResolvedChannel => ({ mode: 'shared', basis: 'table', guide: 'merged', ...rest }) as ResolvedChannel;
const NUMBER = shared({ scale: 'quantitative', domain: [0, 10] });
const BAND = shared({ scale: 'categorical', domain: ['N', 'S'] });

/** The axes as the frame hands them: each bound on its own channel, judged off the frame itself. */
function axesOf(frame: Frame, options: { readonly categories?: readonly string[]; readonly count?: boolean } = {}): Readonly<Record<'x' | 'y', ExtentAxis>> {
  return {
    x: { channels: ['x'], on: valueAxis(frame.x, 'x', options.categories) },
    y: { channels: ['y'], on: valueAxis(frame.y, 'y', options.categories, options.count ?? false) },
  };
}
const widen = (frame: Frame | undefined, marks: readonly (readonly ExtentMark[] | undefined)[], options?: Parameters<typeof axesOf>[1]): Frame | undefined =>
  widenedFrame(frame, axesOf(frame ?? {}, options), marks);

describe('widenedFrame', () => {
  it.each([
    ['no frame', undefined, [[{ x: [20] }]]],
    ['no extents', { x: NUMBER }, []],
    ['values inside the span', { x: NUMBER, y: NUMBER }, [[{ x: [3, 7], y: [4] }], undefined]],
  ] as const)('%s: the same object back', (_case, frame, marks) => {
    expect(widen(frame, marks)).toBe(frame);
  });

  it.each([
    ['a number past the span', NUMBER, [-5, 20], [-5, 20]],
    ['a value on a logarithmic span', shared({ scale: 'quantitative', domain: [1, 10], transform: 'log' }), [100], [1, 100]],
    ['a date past the span', shared({ scale: 'temporal', domain: ['2026-02-01', '2026-03-01'] }), ['2026-01-15', '2026-06-01'], ['2026-01-15', '2026-06-01']],
  ] as const)('%s: the span reaches it', (_case, entry, values, domain) => {
    const frame = { x: entry, y: NUMBER };
    const wide = widen(frame, [[{ x: values }]])!;
    expect(wide.x).toEqual({ ...entry, domain });
    expect(wide.y).toBe(NUMBER);
  });

  it.each([
    ['declared bounds', shared({ scale: 'quantitative', domain: [0, 10], bounds: [0, 100] }), [20]],
    ['a band', BAND, ['N']],
    ['an independent channel', { mode: 'independent', guide: 'per-layer' } as ResolvedChannel, [20]],
    ['an unfolded channel', shared({ unfolded: true, scaleKind: 'quantitative' }), [20]],
    ['a date span whose end cannot be read', shared({ scale: 'temporal', domain: ['soon', '2026-03-01'] }), ['2026-06-01']],
  ] as const)('%s: nothing widens', (_case, entry, values) => {
    const frame = { x: entry, y: NUMBER };
    expect(widen(frame, [[{ x: values }]], { categories: ['N', 'S'] })).toBe(frame);
  });

  it.each([
    ['a category the band does not hold', { x: BAND, y: NUMBER }, { x: ['Zed'], y: [1000] }],
    ['a value outside the declared bounds', { x: shared({ scale: 'quantitative', domain: [0, 10], bounds: [0, 100] }), y: NUMBER }, { x: [120], y: [1000] }],
    ['zero on a logarithm', { x: shared({ scale: 'quantitative', domain: [1, 10], transform: 'log' }), y: NUMBER }, { x: [0], y: [1000] }],
    ['a date the axis cannot read', { x: shared({ scale: 'temporal', domain: ['2026-02-01', '2026-03-01'] }), y: NUMBER }, { x: ['soon'], y: [1000] }],
    ['a string on a number axis', { x: NUMBER, y: NUMBER }, { x: ['high'], y: [1000] }],
    ['an axis the layers do not share', { y: NUMBER }, { x: [5], y: [1000] }],
    ['one end of an arrow it cannot place', { x: BAND, y: NUMBER }, { x: ['N', 'Zed'], y: [5, 1000] }],
  ] as const)('a mark with %s moves no axis, not the other one either', (_case, frame, mark) => {
    expect(widen(frame, [[mark, { y: [6] }]], { categories: ['N', 'S'] })).toBe(frame);
  });

  it('a mark it can place widens, beside one it cannot: each mark is judged whole', () => {
    const frame = { x: BAND, y: NUMBER };
    const wide = widen(frame, [[{ x: ['Zed'], y: [1000] }, { x: ['S'], y: [40] }]], { categories: ['N', 'S'] })!;
    expect(wide.x).toBe(BAND);
    expect(wide.y).toEqual({ ...NUMBER, domain: [0, 40] });
  });

  it('a mark that names only one axis widens that axis alone', () => {
    const frame = { x: NUMBER, y: NUMBER };
    const wide = widen(frame, [[{ y: [-4] }]])!;
    expect([wide.x, (wide.y as { domain: unknown }).domain]).toEqual([NUMBER, [-4, 10]]);
  });

  it("a count's y is drawn from zero: a value below zero moves nothing, one above the top widens", () => {
    const frame = { x: BAND, y: NUMBER };
    expect(widen(frame, [[{ x: ['N'], y: [-3] }]], { categories: ['N', 'S'], count: true })).toBe(frame);
    expect((widen(frame, [[{ x: ['N'], y: [30] }]], { categories: ['N', 'S'], count: true })!.y as { domain: unknown }).domain).toEqual([0, 30]);
  });
});
