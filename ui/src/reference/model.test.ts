import { expect, it } from 'vitest';
import { reference, type ReferenceLineProps } from './model.js';

const plot = { axis: 'y', width: 320, height: 180, domain: [-10, 20], label: 'Daily change', viewId: 'guide', unit: '°C' } as const;
const check = (props: unknown) => reference(props as ReferenceLineProps);

it('keeps zero, drops only nulls and never sorts the caller’s sample in place', () => {
  const values = Object.freeze([null, 6, -2, 12, 0, null]);
  expect(reference({ ...plot, statistic: 'mean', values }).data).toEqual({ guide: 'mean', value: 4, count: 4, missing: 2 });
  expect(reference({ ...plot, statistic: 'median', values }).data).toEqual({ guide: 'median', value: 3, count: 4, missing: 2 });
  expect(reference({ ...plot, statistic: 'median', values: [10, 0, -5] }).data?.value).toBe(0);
  expect(reference({ ...plot, statistic: 'mean', values: [0, null] }).data?.value).toBe(0);
});

it('preserves small terms across cancellation and avoids overflow for finite means and medians', () => {
  const top = Number.MAX_VALUE;
  for (const statistic of ['mean', 'median'] as const) {
    const guide = reference({ ...plot, statistic, domain: [0, top], values: [top, top] });
    expect(guide.data?.value).toBe(top);
  }
  for (const values of [[1e16, 3, -1e16], [3, 1e16, -1e16]]) {
    expect(reference({ ...plot, statistic: 'mean', values }).data?.value).toBe(1);
  }
});

it('keeps a finite mean at the overflow boundary and preserves the residual of opposite extremes', () => {
  const top = Number.MAX_VALUE;
  const third = top / 3;
  const read = (values: number[]) => reference({ ...plot, domain: [0, top], statistic: 'mean', values });
  expect(read([third, third, third]).data?.value).toBe(third);
  expect(read([top, top, top, top, top]).data?.value).toBe(top);
  expect(read([top, 1, -top]).data?.value).toBe(1 / 3);
  expect(read([top, top, 1, -top, -top]).data?.value).toBe(1 / 5);
});

it('computes the statistic on the supplied population before placing it, including on a log axis', () => {
  const shown = reference({ ...plot, statistic: 'mean', values: [-100, 120], domain: [1, 100], scale: 'log' });
  expect(shown.at).toBeCloseTo(90);
  expect(shown.data?.value).toBe(10);
  expect(reference({ ...plot, value: -10 }).at).toBe(180);
  expect(reference({ ...plot, value: 20 }).at).toBe(0);
  expect(reference({ ...plot, value: 20, axis: 'x' }).at).toBe(320);
});

it('places both ends of a subnormal span on their actual screen edges without an overflowing slope', () => {
  const domain = [0, Number.MIN_VALUE] as const;
  for (const value of domain) {
    expect(reference({ ...plot, domain, value })).toMatchObject({ data: { value }, at: value === 0 ? 180 : 0 });
    expect(reference({ ...plot, domain, axis: 'x', value })).toMatchObject({ data: { value }, at: value === 0 ? 0 : 320 });
  }
});

it('refuses invalid sizes, ambiguous inputs, non-numeric cells and unavailable positions', () => {
  for (const input of [
    { axis: 'z' }, { width: 0 }, { height: 0 }, { height: NaN }, { viewId: ' ' }, { label: '' },
    { scale: 'sqrt' }, { value: Infinity }, { value: NaN }, { value: null }, { values: [1] }, { statistic: 'mean' },
    // A finite size and domain can still yield an unrepresentable screen coordinate.
    { axis: 'x', width: Number.MAX_VALUE, domain: [0, 1.3], value: 1.3 },
    { domain: [10, 10 + Number.EPSILON * 8], scale: 'log', value: 10 },
  ]) expect(check({ ...plot, value: 3, ...input }).unavailable, JSON.stringify(input)).toBeTruthy();
  for (const values of [null, [null], [], ['42'], [false], [0, undefined], [5, NaN], [Infinity]]) {
    expect(check({ ...plot, statistic: 'mean', values }).unavailable).toBeTruthy();
  }
  expect(check({ ...plot, statistic: 'min', values: [3] }).unavailable).toBeTruthy();
});

it('never reads sample values when the host withholds the domain or supplies invalid bounds', () => {
  for (const domain of [undefined, [], [0], [0, 1, 2], [1, 1], [2, 1], [NaN, 1], [0, Infinity], [-1e308, 1e308]]) {
    const input = { ...plot, domain, statistic: 'mean', get values() { throw Error('withheld'); } };
    expect(check(input).unavailable).toBeTruthy();
  }
  expect(reference({ ...plot, scale: 'log', value: 1 }).unavailable).toBeTruthy();
});
