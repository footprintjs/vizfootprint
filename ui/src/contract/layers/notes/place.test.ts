/**
 * WHERE A NOTE CAN STAND: the axis a note is placed on, read from a draw, and
 * each reason a value cannot be placed — the cases a frame of the library's own
 * marks seldom reaches (`notes.test.tsx` draws the rest through the frame).
 *
 * | case                                             | after                                               |
 * |--------------------------------------------------|-----------------------------------------------------|
 * | no shared resolution for the axis                | none: the frame has no shared axis                  |
 * | a shared axis with no span (declared, unfolded)  | none: no span folded from the data                  |
 * | a folded axis the draw hands no span for         | none: no span folded from the data                  |
 * | a band on y                                      | none: a band only along x in this version           |
 * | a date outside the span the axis is drawn on     | refused, the span said as dates                     |
 * | a number on a band of numbers written as text    | placed in its slot                                  |
 */
import { describe, expect, it, vi } from 'vitest';
import type { MarkDraw } from '../../markDraw.js';
import type { ResolvedChannel } from '../../types.js';
import { emptySelection } from '../../selection.js';
import { layerAxis, placeOn } from '../axisPlacement.js';
import { describeNotes } from './words.js';

const draw = (frame: Readonly<Record<string, ResolvedChannel>>, domain: MarkDraw['domain']): MarkDraw => ({
  viewId: 'v', rows: [], encodings: {}, selection: emptySelection('v'), width: 200, height: 100, hover: null,
  callbacks: { emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() }, domain, axes: false, frame,
});
const shared = (rest: object): ResolvedChannel => ({ mode: 'shared', basis: 'table', guide: 'merged', ...rest }) as ResolvedChannel;

describe('the axis a note is placed on', () => {
  it.each([
    ['no shared resolution', {}, {}, 'the frame has no shared x axis to place it on'],
    ['an independent axis', { x: { mode: 'independent', guide: 'per-layer' } as ResolvedChannel }, {}, 'the frame has no shared x axis to place it on'],
    ['a declared axis with no span', { x: shared({ unfolded: true, scaleKind: 'quantitative', bounds: undefined }) }, {}, 'the x axis has no span folded from the data to place it on'],
    ['a band with no categories', { x: shared({ unfolded: true, scaleKind: 'categorical' }) }, {}, 'the x axis has no span folded from the data to place it on'],
    ['a folded axis the draw hands no span for', { x: shared({ scale: 'quantitative', domain: [0, 10] }) }, {}, 'the x axis has no span folded from the data to place it on'],
    ['a date axis whose own ends cannot be read', { x: shared({ scale: 'temporal', domain: ['soon', '2026-03-01'] }) }, { x: [0, 1] }, 'the x axis has no span folded from the data to place it on'],
  ] as const)('%s: none, and the reason', (_case, frame, domain, why) => {
    expect(placeOn(layerAxis(draw(frame, domain), 'x'), 1)).toEqual({ refused: why });
  });

  it('a band on y is not placed in this version, and says so', () => {
    const axis = layerAxis(draw({ y: shared({ scale: 'categorical', domain: ['a', 'b'] }) }, {}), 'y');
    expect(placeOn(axis, 'a')).toEqual({ refused: 'the y axis is a band of categories, and a value is placed on a band only along x in this version' });
  });

  it('a date outside the span the axis is drawn on is refused, the span said as dates', () => {
    const axis = layerAxis(draw({ x: shared({ scale: 'temporal', domain: ['2026-01-01', '2026-12-01'] }) }, { x: [Date.parse('2026-01-01'), Date.parse('2026-12-01')] }), 'x');
    expect(placeOn(axis, '2027-03-01')).toEqual({ refused: 'x "2027-03-01" is outside the span the x axis is drawn on [2026-01-01, 2026-12-01]' });
    expect(placeOn(axis, '2026-01-01')).toEqual({ start: 0, centre: 0, end: 0 });
  });

  it('a number on a band of numbers written as text stands in its slot', () => {
    const axis = layerAxis(draw({ x: shared({ scale: 'categorical', domain: ['1', '2'] }) }, { categories: ['1', '2'] }), 'x');
    expect(placeOn(axis, 2)).toEqual({ start: 100, centre: 150, end: 200 });
  });
});

describe('the notes in words', () => {
  it('a list of none says so', () => {
    expect(describeNotes([])).toBe('no notes');
    expect(describeNotes([{ kind: 'text', at: { x: 1 }, text: 'One' }])).toBe('one note: text "One" at x 1');
  });
});
