/**
 * THE ARITHMETIC OF A ZOOM GESTURE (`./gestureSpan.ts`).
 *
 * | case                                             | what is pinned                                                              |
 * |--------------------------------------------------|-----------------------------------------------------------------------------|
 * | 2000 generated moves, linear and logarithmic     | the answer lies inside the whole range, low end first, never wider than it, never narrower than the minimum; where the whole range did not hold it back, the held value stands at `to` and the span is the start's over `k` (an oracle that solves for the held value, not the code's formula) |
 * | a move that moves nothing, or numbers no span is made of | the start, as it is                                                  |
 * | a zoom out past the whole range                  | the whole range itself (the same pair)                                      |
 * | a pan past an end                                | held at that end, the span's length kept, the end exact                     |
 * | zoom in again and again                          | stops at one thousandth of the whole range; a start already narrower is never widened |
 */
import { describe, expect, it } from 'vitest';
import { gestureSpan, MIN_WINDOW_SHARE, sameSpan, type Span } from './gestureSpan.js';

/** A small seeded generator (mulberry32), so a failing case names its seed. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('gestureSpan', () => {
  it('2000 generated moves stay inside the whole range, and hold their value where nothing held them back', () => {
    for (let seed = 1; seed <= 2000; seed++) {
      const r = rng(seed);
      const kind = seed % 2 === 0 ? 'log' : undefined;
      // the axis as it is drawn: values on a linear axis, decades on a logarithmic one
      const along = (v: number): number => (kind === 'log' ? Math.log10(v) : v);
      const lowest = kind === 'log' ? 10 ** (r() * 2 - 1) : r() * 200 - 100;
      const full: Span = kind === 'log' ? [lowest, lowest * 10 ** (0.5 + r() * 4)] : [lowest, lowest + 1 + r() * 500];
      const whole = along(full[1]) - along(full[0]);
      // a start inside the whole range
      const a = along(full[0]) + r() * whole * 0.6;
      const b = a + (0.05 + r() * 0.3) * whole;
      const start: Span = kind === 'log' ? [10 ** a, 10 ** b] : [a, b];
      const move = { from: r(), to: r() * 1.4 - 0.2, k: 2 ** (r() * 4 - 2) };
      const [lo, hi] = gestureSpan(start, full, kind, move);
      const label = `seed ${seed} ${JSON.stringify({ start, full, kind, move })}`;
      expect(lo < hi, label).toBe(true);
      expect(lo >= full[0] && hi <= full[1], label).toBe(true);
      const length = along(hi) - along(lo);
      expect(length, label).toBeLessThanOrEqual(whole);
      expect(length, label).toBeGreaterThanOrEqual(Math.min(whole * MIN_WINDOW_SHARE, along(start[1]) - along(start[0])) * (1 - 1e-9));
      // the oracle: the value that stood at `from` of the start, and where it stands in the answer
      const held = along(start[0]) + move.from * (along(start[1]) - along(start[0]));
      const wanted = (along(start[1]) - along(start[0])) / move.k;
      const free = wanted < whole && held - move.to * wanted >= along(full[0]) && held + (1 - move.to) * wanted <= along(full[1]);
      if (free && wanted >= whole * MIN_WINDOW_SHARE) {
        expect(length, label).toBeCloseTo(wanted, 9);
        expect((held - along(lo)) / length, label).toBeCloseTo(move.to, 6);
      }
    }
  });

  it.each([
    ['k 1 and the same place', { from: 0.3, to: 0.3, k: 1 }],
    ['k 0', { from: 0.5, to: 0.5, k: 0 }],
    ['a negative k', { from: 0.5, to: 0.5, k: -2 }],
    ['k not a number', { from: 0.5, to: 0.5, k: Number.NaN }],
    ['k without end', { from: 0.5, to: 0.5, k: Number.POSITIVE_INFINITY }],
    ['a place that is not a number', { from: Number.NaN, to: 0.5, k: 2 }],
    ['a place without end', { from: 0.5, to: Number.NEGATIVE_INFINITY, k: 2 }],
  ])('%s answers the start as it is', (_name, move) => {
    const start: Span = [20, 40];
    expect(gestureSpan(start, [0, 100], undefined, move)).toBe(start);
  });

  it('a zoom out past the whole range is the whole range itself', () => {
    const full: Span = [0, 100];
    expect(gestureSpan([20, 40], full, undefined, { from: 0.5, to: 0.5, k: 0.1 })).toBe(full);
    expect(gestureSpan([20, 40], full, undefined, { from: 0.5, to: 0.5, k: 0.2 })).toBe(full);
    const decades: Span = [1, 1000];
    expect(gestureSpan([10, 100], decades, 'log', { from: 0.5, to: 0.5, k: 0.25 })).toBe(decades);
  });

  it('a pan past an end is held at that end, exactly, and keeps its length', () => {
    expect(gestureSpan([20, 40], [0, 100], undefined, { from: 0, to: 5, k: 1 })).toEqual([0, 20]);
    expect(gestureSpan([20, 40], [0, 100], undefined, { from: 0, to: -9, k: 1 })).toEqual([80, 100]);
    const [lo, hi] = gestureSpan([10, 100], [1, 1000], 'log', { from: 0, to: -9, k: 1 });
    expect(hi).toBe(1000);
    expect(lo).toBeCloseTo(100, 9);
    expect(gestureSpan([10, 100], [1, 1000], 'log', { from: 0, to: 9, k: 1 })[0]).toBe(1);
  });

  it('a zoom in stops at one thousandth of the whole range, and never widens a start already narrower', () => {
    let span: Span = [0, 100];
    for (let i = 0; i < 40; i++) span = gestureSpan(span, [0, 100], undefined, { from: 0.5, to: 0.5, k: 2 });
    expect(span[1] - span[0]).toBeCloseTo(0.1, 9);
    const narrow: Span = [50, 50.01];
    const zoomed = gestureSpan(narrow, [0, 100], undefined, { from: 0.5, to: 0.5, k: 2 });
    expect(zoomed[1] - zoomed[0]).toBeCloseTo(0.01, 9);
    // and it still moves
    expect(gestureSpan(narrow, [0, 100], undefined, { from: 0.5, to: 0, k: 1 })[0]).toBeCloseTo(50.005, 9);
  });

  it('sameSpan compares the two numbers', () => {
    expect(sameSpan([1, 2], [1, 2])).toBe(true);
    expect(sameSpan([1, 2], [1, 3])).toBe(false);
    expect(sameSpan([0, 2], [1, 2])).toBe(false);
  });
});
