// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { brushRelease, withinTap } from './index.js';

describe('plot gestures in Node', () => {
  it('uses the same strict boundary for picking and brushing, in either direction', () => {
    expect(typeof window).toBe('undefined');
    for (const direction of [-1, 1]) {
      const near = direction * 3.999;
      const edge = direction * 4;
      expect(withinTap(0, near)).toBe(true);
      expect(brushRelease([0], [near])).toEqual({ kind: 'tap', at: [near] });
      expect(withinTap(0, edge)).toBe(false);
      expect(brushRelease([0], [edge])).toEqual({ kind: 'range', spans: [[Math.min(0, edge), Math.max(0, edge)]] });
    }
  });

  it('keeps axis order while sorting each span independently', () => {
    expect(brushRelease([7, -4], [3, 9])).toEqual({ kind: 'range', spans: [[3, 7], [-4, 9]] });
  });

  it('runs the ordinary tap for a collapsed brush, without qualifying a nearby mark', () => {
    for (const end of [[0, 40], [40, 0], [40, 3], [3, 40]]) {
      expect(end.every(value => withinTap(0, value))).toBe(false);
      expect(brushRelease([0, 0], end)).toEqual({ kind: 'tap', at: end });
    }
    // A vertical flick on an x-only brush measures just x.
    expect(brushRelease([6], [6])).toEqual({ kind: 'tap', at: [6] });
  });

  it('a press with drawing disabled must stay still on every measured axis', () => {
    const press = { draws: false };
    expect(brushRelease([0, 0], [3, -3], press)).toEqual({ kind: 'tap', at: [3, -3] });
    expect(brushRelease([0, 0], [0, 4], press)).toEqual({ kind: 'drop' });
    expect(brushRelease([0], [4], press)).toEqual({ kind: 'drop' });
  });

  it('drops cancellations, lost axes and non-finite coordinates without clearing', () => {
    expect(brushRelease([4], null)).toEqual({ kind: 'drop' });
    expect(brushRelease([4], [4, 3])).toEqual({ kind: 'drop' });
    expect(brushRelease([], [])).toEqual({ kind: 'drop' });
    expect(brushRelease([1, 2, 3], [4, 5, 6])).toEqual({ kind: 'drop' });
    expect(brushRelease([Infinity], [4])).toEqual({ kind: 'drop' });
    expect(brushRelease([4, 0], [4, NaN])).toEqual({ kind: 'drop' });
  });
});
