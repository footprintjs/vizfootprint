import { expect, it } from 'vitest';
import { CompensatedSum } from 'vizfootprint/data';

function accumulate(...values: number[]) {
  const sum = new CompensatedSum();
  for (const value of values) sum.add(value);
  return sum;
}

it('keeps a small contribution across cancellation', () => {
  const sum = accumulate(1e100, 1, -1e100);
  expect(sum.total()).toBe(1);
  expect(sum.mean(3)).toBe(1 / 3);
});

it('recovers from finite overflow even when a later observation changes the scale', () => {
  const sum = accumulate(1e308, 1e308);
  expect(sum.total()).toBe(Infinity);
  expect(sum.mean(2)).toBe(1e308);
  sum.add(Number.MAX_VALUE);
  sum.add(-Number.MAX_VALUE);
  sum.add(-1e308);
  expect(sum.total() / 1e308).toBeCloseTo(1, 12);
  expect(sum.mean(5) / 1e308).toBeCloseTo(0.2, 12);
});

it('divides finite terms separately if adding the correction overflows', () => {
  const sum = accumulate(Number.MAX_VALUE, ...Array<number>(10).fill(1e291));
  expect(sum.total()).toBe(Infinity);
  expect(sum.mean(11)).toBe(Number.MAX_VALUE / 11 + 1e292 / 11);
});

for (const infinity of [Infinity, -Infinity]) {
  it('retains ' + infinity + ' alone, alongside finite inputs and on repetition', () => {
    const sum = accumulate(infinity);
    expect(sum.total()).toBe(infinity);
    expect(sum.mean(1)).toBe(infinity);
    sum.add(infinity);
    sum.add(1);
    expect(sum.total()).toBe(infinity);
    expect(sum.mean(3)).toBe(infinity);
    expect(accumulate(1, infinity).total()).toBe(infinity);
  });

  it('distinguishes explicit ' + infinity + ' from overflow of finite inputs', () => {
    const sum = accumulate(Number.MAX_VALUE, Number.MAX_VALUE);
    expect(sum.mean(2)).toBe(Number.MAX_VALUE);
    sum.add(infinity);
    expect(sum.total()).toBe(infinity);
    expect(sum.mean(3)).toBe(infinity);
    sum.add(-infinity);
    expect(sum.total()).toBeNaN();
    expect(sum.mean(4)).toBeNaN();
  });
}

it('propagates NaN through finite and infinite observations', () => {
  const sum = accumulate(2, NaN, 4);
  expect(sum.total()).toBeNaN();
  expect(sum.mean(3)).toBeNaN();
  sum.add(Infinity);
  expect(sum.total()).toBeNaN();
  expect(sum.mean(4)).toBeNaN();
});

it('rejects non-number JavaScript inputs without changing the previous sum', () => {
  const sum = accumulate(4);
  // @ts-expect-error Untyped JavaScript callers can pass a numeric string.
  expect(() => sum.add('2')).toThrow(TypeError);
  sum.add(3);
  expect(sum.total()).toBe(7);
});

it('uses the same summation for reference samples, preserving residuals through overflow', () => {
  const top = Number.MAX_VALUE;
  expect(CompensatedSum.meanOf([top, top, 1, -top, -top])).toBe(0.2);
  expect(CompensatedSum.meanOf([top, top, top])).toBe(top);
  expect(CompensatedSum.meanOf([1e16, 3, -1e16])).toBe(1);
  expect(CompensatedSum.meanOf([])).toBeNaN();
  expect(CompensatedSum.meanOf([Infinity, 1])).toBe(Infinity);
});
