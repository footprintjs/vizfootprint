/**
 * A view's window off the wire and back (`./viewWindow.ts`).
 *
 * | door          | case                                                        | answer                                    |
 * |---------------|-------------------------------------------------------------|-------------------------------------------|
 * | `windowOf`    | numbers on x, dates on y, a note                            | kept as served                            |
 * | `windowOf`    | no row, no window, a malformed channel, mixed kinds, a non-text note | dropped, never repaired          |
 * | `windowAskOf` | a whole view state                                          | `null` on each position channel it leaves out |
 */
import { describe, expect, it } from 'vitest';
import { windowAskOf, windowOf } from './viewWindow.js';

describe('windowOf', () => {
  it('keeps a window and a note as the session serves them', () => {
    expect(windowOf({ window: { x: [60, 80], y: ['2026-05-01', '2026-06-01'] }, windowNote: 'not applied' })).toEqual({
      window: { x: [60, 80], y: ['2026-05-01', '2026-06-01'] },
      windowNote: 'not applied',
    });
    expect(windowOf({ window: { y: [1, 2] } })).toEqual({ window: { y: [1, 2] } });
  });

  it.each([
    ['no row', undefined],
    ['a row with no window', { viewId: 'v' }],
    ['a window that is a list', { window: [1, 2] }],
    ['a window that is text', { window: '60..80' }],
    ['one bound', { window: { x: [1] } }],
    ['a number beside a date', { window: { x: [1, '2026-01-01'] } }],
    ['a channel that is not an array', { window: { x: { lo: 1, hi: 2 } } }],
    ['a note that is not text', { windowNote: 7 }],
  ])('drops %s', (_name, row) => {
    expect(windowOf(row)).toEqual({});
  });

  it('keeps the readable channel of a window whose other channel is malformed', () => {
    expect(windowOf({ window: { x: [1, 2], y: [true, false] } })).toEqual({ window: { x: [1, 2] } });
  });
});

describe('windowAskOf', () => {
  it('sends the whole window: a position channel the state leaves out shows its whole range', () => {
    expect(windowAskOf({})).toEqual({ x: null, y: null });
    expect(windowAskOf({ x: [1, 2] })).toEqual({ x: [1, 2], y: null });
    expect(windowAskOf({ x: [1, 2], y: ['2026-01-01', '2026-02-01'] })).toEqual({ x: [1, 2], y: ['2026-01-01', '2026-02-01'] });
  });
});
