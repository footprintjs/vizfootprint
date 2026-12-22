import { expect, it, vi } from 'vitest';
import { describe as project, projectDescription } from './describe.js';
import type { ChartDescriptionInput } from './types.js';

const base: ChartDescriptionInput = { viewId: 'sample', kind: 'bar', channels: {}, marks: 2 };
function read(details: unknown, includeValues = true) {
  return project({ ...base, details: details as ChartDescriptionInput['details'] }, { includeValues });
}

it('keeps own printable facts, omits optional fields and withholds a sort notice in metadata-only mode', () => {
  const details = Object.assign(Object.create({ inherited: 'private' }), {
    sortNotice: 'by price', folded: false, count: 0, omitted: undefined,
  });
  Object.defineProperty(details, 'secret', { value: 'private' });
  expect(read(undefined).partial).toBeUndefined();
  const result = read(details);
  expect(result.details).toStrictEqual({ sortNotice: 'by price', folded: false, count: 0 });
  expect(result.partial).toBeUndefined();
  expect(read(details, false).details?.sortNotice).toBe('unavailable');
  expect(read({ openMap: 'back / bakery', boxes: 2 }, false).details).toStrictEqual({ openMap: 'unavailable', boxes: 2 });
  details.count++;
  expect(result.details?.count).toBe(0);
});

it('keeps the first 16 detail slots and marks the chart partial only when the limit is exceeded', () => {
  const full = Object.fromEntries(Array.from({ length: 16 }, (_, index) => ['field' + index, index]));
  expect(read(full).partial).toBeUndefined();
  expect(read({ ...full, extra: 'surplus' })).toMatchObject({ details: full, partial: true });
  expect(Object.keys(read({ ...full, extra: 'surplus' }).details!)).toEqual(Object.keys(full));
});

it('shortens a long value but omits a long key to avoid merging different facts', () => {
  const key = 'a'.repeat(159) + '…';
  expect(read({ [key]: key }).partial).toBeUndefined();
  const chart = read({ [key]: 'present', [key + 'A']: 'private', label: 'a'.repeat(161) });
  expect(chart.partial).toBe(true);
  expect(chart.details).toStrictEqual({ [key]: 'present', label: key });
});

it('neither calls accessors nor retains objects, toJSON methods or non-finite numbers', () => {
  const touch = vi.fn(() => 'secret');
  const details = Object.defineProperty({
    kept: 2, nested: { toJSON: touch }, toJSON: touch, null: null, list: [3], invalid: NaN, inf: Infinity, huge: 5n,
  }, 'private', { get: touch, enumerable: true });
  const chart = read(details);
  expect(chart.details).toStrictEqual({ kept: 2 });
  expect(chart.partial).toBe(true);
  expect(JSON.stringify(chart)).not.toContain('secret');
  const input = Object.defineProperty({ ...base }, 'details', { get: touch, enumerable: true });
  expect(project(input, {})).toMatchObject({ partial: true, details: undefined, marks: 2 });
  expect(touch).not.toHaveBeenCalled();
});

it('preserves valid chart facts when the entire details record is malformed or revoked', () => {
  const { proxy, revoke } = Proxy.revocable({ count: 2 }, {});
  revoke();
  for (const value of [null, 'secret', ['secret'], proxy]) {
    expect(read(value)).toMatchObject({ partial: true, details: undefined, marks: 2 });
  }
});

it.each([true, false])('keeps count units supplied by a renderer when includeValues is %s', includeValues => {
  const input = { ...base, channels: { y: { field: 'n', unit: 'orders' } }, details: { aggregate: 'count' } };
  expect(project(input, { includeValues }).channels.y?.unit).toBe('orders');
  const custom = { ...input, kind: 'custom' as const };
  const external = projectDescription(custom, { includeValues }, base.viewId, 'external');
  expect(external.channels.y?.unit).toBe('orders');
  expect(external.details).toEqual(includeValues ? input.details : undefined);
});
