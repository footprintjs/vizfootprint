import { describe, expect, it } from 'vitest';
import type { MeasureQuery, MeasureResult } from './types.js';
import { compareMeasures } from './compare.js';

const earlier = { startMs: 0, endMs: 1000 };
const later = { startMs: 1000, endMs: 2000 };
function read(value: number | null, query: Partial<MeasureQuery> = {}): MeasureResult {
  return {
    engine: 'memory', rows: 3, known: value === null ? 0 : 2, value,
    query: {
      source: { id: 'weather', version: 'v1' }, selectionRef: 'north',
      field: 'rain', grain: 'station', unit: 'mm', statistic: 'mean', ...query,
    },
  };
}
const peer = (value: number | null) => read(value, { selectionRef: 'south' });

describe('compareMeasures', () => {
  it('retains the two readings and reports a signed change from the baseline', () => {
    const current = read(0.3);
    const baseline = { ...peer(0.1), engine: 'server' as const };
    const result = compareMeasures(current, baseline);
    expect(result).toEqual({ current, baseline, kind: 'peer', difference: 0.2, ratio: 3, percentChange: 200, reason: null });
    expect(Object.isFrozen(result)).toBe(true);
    expect(Object.isFrozen(result.current.query.source)).toBe(true);
    expect(result.baseline).not.toBe(baseline);
    expect(compareMeasures(baseline, current)).toMatchObject({
      difference: -0.2, ratio: 1 / 3, percentChange: -66.66666666666667,
    });
  });

  it('supports ties, tiny differences and large finite results without intermediate overflow', () => {
    expect(compareMeasures(read(7), peer(7))).toMatchObject({ difference: 0, ratio: 1, percentChange: 0 });
    expect(compareMeasures(read(0), peer(1))).toMatchObject({ difference: -1, ratio: 0, percentChange: -100 });
    expect(compareMeasures(read(1e-323), peer(5e-324))).toMatchObject({ difference: 5e-324, ratio: 2, percentChange: 100 });
    expect(compareMeasures(read(1e308), peer(5e307))).toMatchObject({ difference: 5e307, ratio: 2, percentChange: 100 });
    expect(compareMeasures(read(1.0000000000000002), peer(1))).toMatchObject({ difference: 2e-16, percentChange: 2e-14 });
    expect(compareMeasures(read(-2), peer(3))).toMatchObject({ ratio: -2 / 3, percentChange: -166.66666666666666 });
  });

  it('distinguishes absent values, a zero divisor and a negative baseline', () => {
    for (const [now, then] of [[null, 1], [0, null], [null, null]] as const) {
      expect(compareMeasures(read(now), peer(then))).toMatchObject({
        difference: null, ratio: null, percentChange: null, reason: 'missing-value',
      });
    }
    expect(compareMeasures(read(1), peer(-0))).toMatchObject({
      difference: 1, ratio: null, percentChange: null, reason: 'zero-baseline',
    });
    expect(compareMeasures(read(-3), peer(-6))).toMatchObject({
      difference: 3, ratio: 0.5, percentChange: null, reason: 'negative-baseline',
    });
  });

  it('rejects overflow and nonzero ratios too small to represent', () => {
    for (const [current, baseline] of [[1e308, -1e308], [1e308, 0.1], [1e308, 1], [5e-324, 1e308]] as const) {
      expect(() => compareMeasures(read(current), peer(baseline))).toThrow(/range/);
    }
  });

  it('rejects invalid receipts or incompatible dimensions before reporting any values', () => {
    expect(() => compareMeasures({ ...read(1), known: 5 }, peer(2))).toThrow();
    expect(() => compareMeasures(read(1), { ...peer(2), value: Infinity })).toThrow();
    for (const change of [{ source: { id: 'other', version: 'v1' } }, { field: 'snow' }, { grain: 'state' },
      { unit: 'inch' }, { statistic: 'min' }] as const) {
      expect(() => compareMeasures(read(null, change), peer(null))).toThrow(/metric/);
    }
  });

  it('compares peers only within identical versions and time scopes', () => {
    const north = read(8, { window: later });
    const south = read(6, { selectionRef: 'south', window: later });
    expect(compareMeasures(north, south).kind).toBe('peer');
    for (const other of [peer(6), read(6, { selectionRef: 'south', window: earlier }),
      read(6, { selectionRef: 'south', window: { ...later, endMs: 2001 } }),
      read(6, { selectionRef: 'south', window: later, source: { id: 'weather', version: 'v2' } })]) {
      expect(() => compareMeasures(north, other)).toThrow(/peer/i);
    }
  });

  it('compares one selection across ordered, non-overlapping windows of equal duration', () => {
    const past = read(3, { window: earlier });
    const current = read(9, { window: later, source: { id: 'weather', version: 'v2' } });
    expect(compareMeasures(current, past)).toMatchObject({ kind: 'history', difference: 6, percentChange: 200 });
    expect(compareMeasures(read(2, { window: { startMs: 2000, endMs: 3000 } }), past).kind).toBe('history');
    for (const other of [read(2), past, read(2, { window: { startMs: 500, endMs: 1500 } }),
      read(2, { window: { startMs: 1000, endMs: 2001 } })]) {
      expect(() => compareMeasures(other, past)).toThrow(/window/i);
    }
    expect(() => compareMeasures(current, read(2))).toThrow(/window/i);
    expect(() => compareMeasures(past, current)).toThrow(/window/i);
  });
});
