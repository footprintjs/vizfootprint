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

  it('an end within the tolerance of the whole range\'s end is that end, and both ends whole is the whole range itself', () => {
    const full: Span = [0, 100];
    // a zoom in by less than the tolerance is no zoom
    expect(gestureSpan(full, full, undefined, { from: 0.5, to: 0.5, k: 1 + 1.5e-9 })).toBe(full);
    // one end within it: that end exactly, the other as the move left it
    expect(gestureSpan([20, 40], full, undefined, { from: 0, to: 1 - 1e-10, k: 1 })).toEqual([0, 20]);
    const [lo, hi] = gestureSpan([20, 40], full, undefined, { from: 0, to: -3 + 1e-11, k: 1 });
    expect(hi).toBe(100);
    expect(lo).toBeCloseTo(80, 8);
    expect(lo).toBeLessThan(80);
    // and an end further away than it stays where the move left it
    expect(gestureSpan([20, 40], full, undefined, { from: 0, to: 1 - 1e-6, k: 1 })[0]).toBeGreaterThan(0);
    // a range so far from zero that its numbers are coarser than a billionth of its length: the float grain of its ends is the tolerance
    const far: Span = [1e9, 1e9 + 1];
    let span = far;
    for (let i = 0; i < 8; i++) span = gestureSpan(span, far, undefined, { from: 0.3, to: 0.3, k: Math.SQRT2 });
    for (let i = 0; i < 8; i++) span = gestureSpan(span, far, undefined, { from: 0.3, to: 0.3, k: Math.SQRT1_2 });
    expect(span).toBe(far);
  });

  it('sameSpan: the same two ends within the tolerance, along the axis as it is drawn', () => {
    expect(sameSpan([1, 2], [1, 2], [0, 100], undefined)).toBe(true);
    expect(sameSpan([1, 2], [1, 3], [0, 100], undefined)).toBe(false);
    expect(sameSpan([0, 2], [1, 2], [0, 100], undefined)).toBe(false);
    expect(sameSpan([1, 2], [1 + 5e-8, 2 - 5e-8], [0, 100], undefined)).toBe(true);
    expect(sameSpan([1, 2], [1 + 2e-7, 2], [0, 100], undefined)).toBe(false);
    expect(sameSpan([1, 2], [1, 2 + 2e-7], [0, 100], undefined)).toBe(false);
    // the tolerance is a share of the WHOLE range: the same difference on a small range is a difference
    expect(sameSpan([1, 2], [1 + 5e-8, 2], [0, 10], undefined)).toBe(false);
    // on a logarithmic axis it is a share of the decades
    expect(sameSpan([10, 100], [10 * (1 + 1e-9), 100], [1, 1000], 'log')).toBe(true);
    expect(sameSpan([10, 100], [10 * (1 + 1e-7), 100], [1, 1000], 'log')).toBe(false);
  });
});

/**
 * A ROUND TRIP ENDS WHERE IT BEGAN. In exact arithmetic a zoom in N times and out N times about one place, and a
 * pan there and back, are no move at all; in floats every step can differ in its last bits. The oracle is that
 * exact answer, and the test keeps the trip clear of every bound that would really change it (the narrowest
 * window, an end of the whole range), by its own arithmetic.
 */
describe('a round trip of a gesture ends where it began', () => {
  type Trip = 'wheel' | 'keys' | 'pan';
  const TRIPS: readonly Trip[] = ['wheel', 'keys', 'pan'];
  /** The whole ranges a chart draws: plain, with fractions, with a negative end, across zero, small, large, far from zero. */
  const RANGES: readonly ((r: () => number) => Span)[] = [
    () => [0, 100],
    (r) => { const lo = Math.round(r() * 20000 - 10000) / 100; return [lo, Math.round((lo + 0.01 + r() * 500) * 100) / 100]; },
    (r) => [-(1 + r() * 300), -(r() * 0.9)],
    (r) => [-(0.5 + r() * 40), 0.25 + r() * 70],
    (r) => { const lo = r() * 1e-3; return [lo, lo + 1e-6 + r() * 1e-4]; },
    (r) => { const lo = r() * 1e9; return [lo, lo + 1e6 * (1 + r())]; },
    (r) => [1e6, 1e6 + 1 + r()],
  ];

  function trip(seed: number): { readonly start: Span; readonly end: Span; readonly full: Span; readonly kind: 'log' | undefined; readonly label: string } {
    const r = rng(seed);
    const kind = seed % 3 === 0 ? 'log' : undefined;
    const along = (v: number): number => (kind === 'log' ? Math.log10(v) : v);
    const valueAt = (t: number): number => (kind === 'log' ? 10 ** t : t);
    const lowest = 10 ** (r() * 6 - 3);
    const full: Span = kind === 'log' ? [lowest, lowest * 10 ** (0.5 + r() * 5)] : RANGES[seed % RANGES.length]!(r);
    const whole = along(full[1]) - along(full[0]);
    const kindOfTrip = TRIPS[Math.floor(seed / 3) % TRIPS.length]!;
    // a zoom begins on the whole range every other time; a pan begins on a window with room on both sides
    const windowed = kindOfTrip === 'pan' || r() < 0.5;
    const a = along(full[0]) + whole * (0.2 + r() * 0.2);
    const start: Span = windowed ? [valueAt(a), valueAt(a + whole * (0.1 + r() * 0.2))] : full;
    const length = along(start[1]) - along(start[0]);
    const share = r();
    const k = kindOfTrip === 'wheel' ? Math.SQRT2 : 2;
    // as many steps as keep the trip clear of the narrowest window (a zoom) and of an end (a pan: a tenth of the span each)
    const room = kindOfTrip === 'pan' ? 5 : Math.floor(Math.log(length / (whole * MIN_WINDOW_SHARE)) / Math.log(k)) - 1;
    const n = 1 + Math.floor(r() * room);
    const there = kindOfTrip === 'pan' ? { from: 0.5, to: 0.4, k: 1 } : kindOfTrip === 'wheel' ? { from: share, to: share, k } : { from: 0.5, to: 0.5, k };
    const back = kindOfTrip === 'pan' ? { from: 0.5, to: 0.6, k: 1 } : { ...there, k: 1 / k };
    let end = start;
    for (let i = 0; i < n; i++) end = gestureSpan(end, full, kind, there);
    for (let i = 0; i < n; i++) end = gestureSpan(end, full, kind, back);
    return { start, end, full, kind, label: `seed ${seed} ${kindOfTrip} ×${n} ${JSON.stringify({ start, end, full, kind })}` };
  }

  it('2000 generated trips (in N and out N by the wheel and by the keys, a pan there and back; linear and logarithmic; fractions, negative ends, a range far from zero): none misses', () => {
    const missed: string[] = [];
    const seen = new Set<string>();
    for (let seed = 1; seed <= 2000; seed++) {
      const { start, end, full, kind, label } = trip(seed);
      seen.add(`${label.split(' ')[2]} ${kind ?? 'linear'} ${start === full ? 'whole' : 'window'}`);
      // from the whole range: the whole range itself, the same pair; from a window: the window, as the hook judges it
      const back = start === full ? end === full : sameSpan(end, start, full, kind);
      if (!back) missed.push(label);
    }
    // every kind of trip was made, on both axes, from the whole range and from a window (a pan only from a window)
    expect([...seen].sort()).toEqual([
      'keys linear whole', 'keys linear window', 'keys log whole', 'keys log window',
      'pan linear window', 'pan log window',
      'wheel linear whole', 'wheel linear window', 'wheel log whole', 'wheel log window',
    ]);
    // pinned from the run: zero
    expect(missed).toEqual([]);
  });

  it('and a trip that a bound really changed is not judged a round trip: zoom in to the narrowest window, then out as many times', () => {
    const full: Span = [0, 100];
    let span: Span = [40, 60];
    for (let i = 0; i < 30; i++) span = gestureSpan(span, full, undefined, { from: 0.5, to: 0.5, k: 2 });
    for (let i = 0; i < 2; i++) span = gestureSpan(span, full, undefined, { from: 0.5, to: 0.5, k: 0.5 });
    expect(sameSpan(span, [40, 60], full, undefined)).toBe(false);
  });
});
