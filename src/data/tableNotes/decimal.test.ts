/**
 * decimalValue — the exact value of a plain decimal literal, by string and
 * integer arithmetic only. Equal normal forms are equal values.
 */
import { describe, expect, it } from 'vitest';
import { decimalValue } from './decimal.js';

describe('decimalValue', () => {
  it.each([
    ['12', '12e0'],
    ['-123.450', '-12345e-2'],
    ['+0.5', '5e-1'],
    ['.5', '5e-1'],
    ['5.', '5e0'],
    ['1500', '15e2'],
    ['1.5E3', '15e2'],
    ['0', '0'],
    ['-0.000e7', '0'],
    ['1e400', '1e400'],
    ['1234567890123456781', '1234567890123456781e0'],
  ])('%s → %s', (text, value) => {
    expect(decimalValue(text)).toBe(value);
  });

  it.each(['', '.', 'e5', '-', '1e', '0x10', 'Infinity', 'NaN', ' 1', '1 000', '1,5', '1.2.3'])('%j is not a plain decimal literal', (text) => {
    expect(decimalValue(text)).toBeUndefined();
  });
});
