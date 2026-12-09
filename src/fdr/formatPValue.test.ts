import { describe, expect, it } from 'vitest';
import { formatPValue } from './formatPValue.js';
import { mulberry32 } from './rng.js';

describe('formatPValue — the one way a p is put into words', () => {
  it.each([
    [0.0312, 'p = 0.0312'],
    [0.05, 'p = 0.0500'],
    [1, 'p = 1.0000'],
    [0.0001, 'p = 0.0001'],
    [0.00009999, 'p < 0.0001'],
    [1e-300, 'p < 0.0001'],
    [0, 'p < 0.0001'],
  ])('%s → %s', (p, words) => expect(formatPValue(p)).toBe(words));

  it.each([Number.NaN, -0.01, 1.01, Number.POSITIVE_INFINITY, undefined, null, '0.05'])('%s is not a p: said to be missing, never printed as a number', (p) => {
    expect(formatPValue(p)).toBe('no p');
  });

  it('generated: never "p = 0", a bound only below 0.0001, and a printed number within half a step of the p', () => {
    const next = mulberry32(7);
    for (let i = 0; i < 2000; i++) {
      // half the draws spread over [0, 1], half crowded near zero where rounding would print 0.0000
      const p = i % 2 === 0 ? next() : next() * 0.0003;
      const words = formatPValue(p);
      expect(words).not.toMatch(/^p = 0(\.0+)?$/);
      if (p < 0.0001) {
        expect(words).toBe('p < 0.0001');
      } else {
        const shown = Number(words.slice('p = '.length));
        expect(Math.abs(shown - p)).toBeLessThanOrEqual(0.00005 + 1e-12);
      }
    }
  });
});
