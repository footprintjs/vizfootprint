/**
 * stats.coverage.test.ts — direct unit tests of the pure numeric kernels,
 * closing the edge-case gaps the integration tests (builtins.test.ts,
 * defineAnalysis.test.ts) never exercise: the `quantileBins` guard, `pearson`
 * with too few points, a tie-broken quantile sort, a zero-variance `ols` fit
 * and `pearson`'s bound at ±1.
 */

import { describe, it, expect } from 'vitest';
import { mean, ols, pearson, quantileBins } from './stats.js';

describe('mean', () => {
  it('is the arithmetic mean of a non-empty array', () => {
    expect(mean([1, 2, 3, 4])).toBe(2.5);
  });
});

describe('quantileBins', () => {
  it('throws for k < 1', () => {
    expect(() => quantileBins([1, 2, 3], 0)).toThrow(
      new Error('quantileBins: k must be >= 1'),
    );
  });

  it('throws for a negative k', () => {
    expect(() => quantileBins([1, 2, 3], -2)).toThrow(Error);
  });

  it('ties are broken by original index (stable), not left to sort() order', () => {
    // Four EQUAL values: the sort comparator's `a.v - b.v` is 0 for every
    // pair, forcing the `|| a.i - b.i` tie-break to decide the order — which
    // must reproduce original index order (bin ids increase with index).
    const bins = quantileBins([5, 5, 5, 5], 4);
    expect(bins).toEqual([0, 1, 2, 3]);
  });

  it('a mix of tied and distinct values still bins deterministically by (value, then index)', () => {
    const bins = quantileBins([10, 5, 5, 20], 2);
    // sorted by (value, index): 5(i=1), 5(i=2), 10(i=0), 20(i=3)
    // ranks:                     0        1       2        3
    // k=2 -> bin = floor(rank*2/4): 0,0,1,1
    expect(bins[1]).toBe(0); // value 5 at i=1 -> rank 0
    expect(bins[2]).toBe(0); // value 5 at i=2 -> rank 1
    expect(bins[0]).toBe(1); // value 10 -> rank 2
    expect(bins[3]).toBe(1); // value 20 -> rank 3
  });

  it('k = 1 puts everything in bin 0', () => {
    expect(quantileBins([3, 1, 2], 1)).toEqual([0, 0, 0]);
  });
});

describe('pearson', () => {
  it('n < 2 (too few paired points) returns {r: NaN, n} without dividing by zero', () => {
    expect(pearson([], [])).toEqual({ r: Number.NaN, n: 0 });
    expect(pearson([1], [2])).toEqual({ r: Number.NaN, n: 1 });
  });

  it('a perfect line never comes back outside [−1, 1]: rounding that would give 1.0000000000000002 is not information', () => {
    const xs = [1, 2, 3, 4, 5].map((x) => x * 0.1);
    // unbounded, these two lines give +1.0000000000000002 and −1.0000000000000002
    expect(pearson(xs, xs.map((x) => x * 5.1 + 1)).r).toBe(1);
    expect(pearson(xs, xs.map((x) => -x * 1.5 + 1)).r).toBe(-1);
  });

  it('n uses the SHORTER of the two arrays', () => {
    expect(pearson([1], [2, 3]).n).toBe(1);
  });

  it('a column that never varies has no correlation, also where rounding leaves a hair of variance', () => {
    const steps = Array.from({ length: 12 }, (_, at) => at);
    for (const value of [5, 0.1, 19.99]) {
      const same = steps.map(() => value);
      expect(pearson(same, steps)).toEqual({ r: Number.NaN, n: 12 });
      expect(pearson(steps, same)).toEqual({ r: Number.NaN, n: 12 });
    }
  });

  it('numbers so near to 0 that their squares are 0 have none either', () => {
    expect(pearson([1e-200, 2e-200, 3e-200], [1, 2, 3])).toEqual({ r: Number.NaN, n: 3 });
  });

  it('perfectly correlated data gives r = 1', () => {
    const { r } = pearson([1, 2, 3, 4], [2, 4, 6, 8]);
    expect(r).toBeCloseTo(1, 10);
  });

  it('perfectly anti-correlated data gives r = -1', () => {
    const { r } = pearson([1, 2, 3, 4], [8, 6, 4, 2]);
    expect(r).toBeCloseTo(-1, 10);
  });
});

describe('ols', () => {
  it('points at one x yield slope NaN, not a divide-by-zero Infinity and not a slope of rounding', () => {
    const steps = Array.from({ length: 12 }, (_, at) => at);
    for (const x of [5, 0.1, 19.99]) {
      expect(ols(steps.map(() => x), steps)).toEqual({ slope: Number.NaN, intercept: Number.NaN, domain: [x, x] }); // my - NaN*mx propagates NaN, honestly
    }
  });

  it('x so near to each other that their squares are 0 yield slope NaN too', () => {
    expect(ols([1e-200, 2e-200, 3e-200], [1, 2, 3]).slope).toBeNaN();
  });

  it('the domain is that of the points, where one array is longer', () => {
    expect(ols([0, 1, 50], [1, 3]).domain).toEqual([0, 1]);
  });

  it('fits an exact line for noiseless linear data', () => {
    const { slope, intercept, domain } = ols([0, 1, 2, 3], [1, 3, 5, 7]);
    expect(slope).toBeCloseTo(2, 10);
    expect(intercept).toBeCloseTo(1, 10);
    expect(domain).toEqual([0, 3]);
  });
});
