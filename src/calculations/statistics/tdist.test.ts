/**
 * The exact p of a correlation, checked against values worked out ANOTHER way:
 * closed forms of the t tail at one and two degrees of freedom, a printed t
 * table, the t density integrated by Simpson's rule (with a Stirling-series
 * ln Γ, not the Lanczos one under test), and the standard normal tail
 * integrated the same way for large n. Then generated properties over a
 * seeded stream, and the faults of the large-sample approximation it replaced.
 */
import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../fdr/rng.js';
import { normalApproxPValue } from '../../analysis/stats.js';
import { betaFraction, correlationPValue, incompleteBeta, logGamma } from './tdist.js';

/** The two-sided tail of t on `df` degrees of freedom, reached through the correlation door (n = df + 2). */
const studentTTwoSidedP = (t: number, df: number): number => correlationPValue(rOf(t, df + 2), df + 2)!;

function stirling(x: number): number {
  let shift = 0;
  while (x < 15) {
    shift -= Math.log(x);
    x += 1;
  }
  return shift + (x - 0.5) * Math.log(x) - x + 0.5 * Math.log(2 * Math.PI) + 1 / (12 * x) - 1 / (360 * x ** 3) + 1 / (1260 * x ** 5);
}
const tDensity = (x: number, df: number): number =>
  (Math.exp(stirling((df + 1) / 2) - stirling(df / 2)) / Math.sqrt(df * Math.PI)) * (1 + (x * x) / df) ** (-(df + 1) / 2);
function simpson(f: (x: number) => number, from: number, to: number, steps = 20000): number {
  const h = (to - from) / steps;
  let sum = f(from) + f(to);
  for (let i = 1; i < steps; i++) sum += f(from + i * h) * (i % 2 === 1 ? 4 : 2);
  return (sum * h) / 3;
}
/** 1 − the area of the t density between −t and t. */
const tIntegrated = (t: number, df: number): number => 1 - simpson((x) => tDensity(x, df), -t, t);
/** The two-sided standard normal tail, integrated: 2 ∫_z^{z+40} φ. */
const normalTail = (z: number): number => 2 * simpson((x) => Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI), z, z + 40, 200000);
const tOf = (r: number, n: number): number => r * Math.sqrt((n - 2) / (1 - r * r));
/** The r that gives the statistic t over n pairs: the inverse of `tOf`. */
const rOf = (t: number, n: number): number => t / Math.sqrt(n - 2 + t * t);

describe('ln Γ', () => {
  it.each([
    ['Γ(1) = 1', 1, 0],
    ['Γ(5) = 24', 5, Math.log(24)],
    ['Γ(1/2) = √π', 0.5, Math.log(Math.sqrt(Math.PI))],
    ['Γ(3/2) = √π / 2', 1.5, Math.log(Math.sqrt(Math.PI) / 2)],
    ['Γ(11) = 10!', 11, Math.log(3628800)],
    ['Γ(1/4), through the reflection formula, against Stirling', 0.25, stirling(0.25)],
    ['a large argument, against Stirling', 189, stirling(189)],
  ])('%s', (_name, x, expected) => expect(logGamma(x)).toBeCloseTo(expected, 10));
});

describe('the regularised incomplete beta', () => {
  it.each([
    ['I_x(1, 1) = x', 0.25, 1, 1, 0.25],
    ['I_x(2, 3) at one half = 11/16', 0.5, 2, 3, 11 / 16],
    ['I_x(1/2, 1/2) = (2/π) asin √x', 0.3, 0.5, 0.5, (2 / Math.PI) * Math.asin(Math.sqrt(0.3))],
    ['I_x(a, 1) = x^a', 0.7, 3.5, 1, 0.7 ** 3.5],
    ['I_x(1, b) = 1 − (1 − x)^b', 0.2, 1, 4.5, 1 - 0.8 ** 4.5],
    ['the far side, by symmetry: 6x² − 8x³ + 3x⁴', 0.95, 2, 3, 6 * 0.95 ** 2 - 8 * 0.95 ** 3 + 3 * 0.95 ** 4],
  ])('%s', (_name, x, a, b, expected) => expect(incompleteBeta(x, a, b)).toBeCloseTo(expected, 12));

  it('Lentz\'s guard: a first denominator of exactly 0 (x = (a + 1) / (a + b)) never divides by zero', () => {
    expect(Number.isFinite(betaFraction(1, 1, 1))).toBe(true);
    expect(Number.isFinite(betaFraction(0.75, 2, 2))).toBe(true);
  });

  it('is 0 at (and below) 0, 1 at (and above) 1, and rises between', () => {
    expect([incompleteBeta(0, 4, 0.5), incompleteBeta(-0.1, 4, 0.5), incompleteBeta(1, 4, 0.5), incompleteBeta(1.1, 4, 0.5)]).toEqual([0, 0, 1, 1]);
    const steps = [0.1, 0.3, 0.5, 0.7, 0.9].map((x) => incompleteBeta(x, 4, 0.5));
    expect([...steps].sort((p, q) => p - q)).toEqual(steps);
  });
});

describe("the two-sided tail of Student's t", () => {
  it('one degree of freedom (Cauchy): p = 1 − (2/π) atan |t|', () => {
    for (const t of [0.5, 1, 4.875, 12.706, 63.657]) expect(studentTTwoSidedP(t, 1)).toBeCloseTo(1 - (2 / Math.PI) * Math.atan(t), 12);
  });
  it('two degrees of freedom: p = 1 − |t| / √(2 + t²)', () => {
    for (const t of [0.3, 1, 4.303, 9.925]) expect(studentTTwoSidedP(t, 2)).toBeCloseTo(1 - t / Math.sqrt(2 + t * t), 12);
  });
  // a printed t table: the t that leaves 0.05, 0.01 and 0.001 in the two tails together
  it.each([
    [8, 2.306, 0.05], [8, 3.3554, 0.01], [8, 5.0413, 0.001],
    [10, 2.2281, 0.05], [10, 3.1693, 0.01], [10, 4.5869, 0.001],
    [30, 2.0423, 0.05], [30, 2.75, 0.01], [30, 3.646, 0.001],
  ])('%i degrees of freedom, t = %f: p = %f (a printed table)', (df, t, p) => expect(Math.abs(studentTTwoSidedP(t, df) / p - 1)).toBeLessThan(0.001));
  it.each([[3, 0.7], [8, 2.5], [28, 4.2], [378, 1.9663]])('%i degrees of freedom, t = %f: the density integrated', (df, t) => {
    expect(Math.abs(studentTTwoSidedP(t, df) / tIntegrated(t, df) - 1)).toBeLessThan(1e-6);
  });
  it('is symmetric, and 1 at t = 0', () => {
    expect(studentTTwoSidedP(-2.5, 12)).toBe(studentTTwoSidedP(2.5, 12));
    expect(studentTTwoSidedP(0, 12)).toBe(1);
  });
});

describe('correlationPValue — a table of (r, n) → p against independent closed forms', () => {
  // n = 3: one degree of freedom, p = 1 − (2/π)·atan|t|
  it.each([0.1, 0.5, 0.9, 0.9796, -0.99])('n = 3, r = %f: the Cauchy closed form', (r) => {
    expect(correlationPValue(r, 3)!).toBeCloseTo(1 - (2 / Math.PI) * Math.atan(Math.abs(tOf(r, 3))), 12);
  });
  // n = 4: two degrees of freedom, p = 1 − |t| / √(2 + t²)
  it.each([0.1, 0.5, 0.9, 0.998, -0.7])('n = 4, r = %f: the two-degree closed form', (r) => {
    const t = Math.abs(tOf(r, 4));
    expect(correlationPValue(r, 4)!).toBeCloseTo(1 - t / Math.sqrt(2 + t * t), 12);
  });
  // a printed table of critical r: the r significant at 0.05 and 0.01 on n − 2 degrees of freedom
  it.each([
    [10, 0.6319, 0.05], [10, 0.7646, 0.01],
    [30, 0.361, 0.05], [30, 0.4629, 0.01],
    [380, 0.1006, 0.05], [380, 0.132, 0.01],
  ])('n = %i, r = %f: p = %f (a printed table of critical r)', (n, r, p) => {
    expect(Math.abs(correlationPValue(r, n)! / p - 1)).toBeLessThan(0.002);
  });
  // large n: the t tail meets the normal tail; the gap is O(1/df), so the tolerance is stated per n
  it.each([
    [100_002, 1e-3],
    [10_000_002, 1e-5],
  ])('n = %i: within a relative %f of the normal tail, for t from 0.5 to 4', (n, tolerance) => {
    for (const z of [0.5, 1, 1.96, 3, 4]) {
      expect(Math.abs(correlationPValue(rOf(z, n), n)! / normalTail(z) - 1)).toBeLessThan(tolerance);
    }
  });
});

describe('correlationPValue — generated properties (a seeded stream, 400 cases each)', () => {
  const draws = (seed: number, count: number): Array<{ r: number; n: number }> => {
    const next = mulberry32(seed);
    return Array.from({ length: count }, () => ({ r: next() * 2 - 1, n: 3 + Math.floor(next() * 500) }));
  };

  it('p is in [0, 1]', () => {
    for (const { r, n } of draws(1, 400)) {
      const p = correlationPValue(r, n)!;
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(1);
    }
  });
  it('is symmetric in the sign of r', () => {
    for (const { r, n } of draws(2, 400)) expect(correlationPValue(-r, n)).toBe(correlationPValue(r, n));
  });
  it('falls as |r| grows at fixed n', () => {
    for (const { r, n } of draws(3, 400)) {
      const small = Math.abs(r) * 0.9;
      expect(correlationPValue(Math.abs(r), n)!).toBeLessThanOrEqual(correlationPValue(small, n)!);
    }
  });
  it('falls as n grows at fixed |r| > 0', () => {
    for (const { r, n } of draws(4, 400)) {
      if (r === 0) continue;
      expect(correlationPValue(r, n + 1 + (n % 7))!).toBeLessThanOrEqual(correlationPValue(r, n)!);
    }
  });
});

describe('correlationPValue — the edges, and the faults of the approximation it replaced', () => {
  it('r = 0.9796 over 3 rows is about 0.129, not one in a million', () => {
    expect(correlationPValue(0.9796, 3)!).toBeCloseTo(0.1288, 4);
    // the fault, pinned: the large-sample approximation said ~0.000001
    expect(normalApproxPValue(0.9796, 3)).toBeLessThan(1e-5);
  });
  it('has no p below three rows: no degree of freedom is left, and two points always lie on a line', () => {
    expect([correlationPValue(1, 2), correlationPValue(0.5, 2), correlationPValue(0.5, 1), correlationPValue(0.5, 0)]).toEqual([undefined, undefined, undefined, undefined]);
  });
  it('has no p for an r that is not a correlation, or an n that is not a count', () => {
    expect([
      correlationPValue(Number.NaN, 20),
      correlationPValue(Number.POSITIVE_INFINITY, 20),
      correlationPValue(1.0000001, 20),
      correlationPValue(-1.5, 20),
      correlationPValue(0.5, 20.5),
      correlationPValue(0.5, Number.NaN),
    ]).toEqual([undefined, undefined, undefined, undefined, undefined, undefined]);
  });
  it('is 1 at r = 0, and exactly 0 on a perfect line over three or more rows (a reader prints a bound)', () => {
    expect([correlationPValue(0, 20), correlationPValue(1, 3), correlationPValue(-1, 20)]).toEqual([1, 0, 0]);
  });
  it('a very strong correlation over many rows is tiny but never below 0', () => {
    const p = correlationPValue(0.99, 380)!;
    expect(p).toBeGreaterThanOrEqual(0);
    expect(p).toBeLessThan(1e-100);
  });
});
