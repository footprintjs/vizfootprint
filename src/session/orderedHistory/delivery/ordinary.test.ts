/**
 * What the ordinary reader carries for a range, measured on the carriers
 * themselves: a range with an end that leaves its value out rides as what it
 * is, built fresh; what it cannot carry is named, never dropped in silence.
 */
import { describe, expect, it } from 'vitest';
import { byteLimit } from './bodies.js';
import { cellValue, clearsValue, intervalValue } from './carry.js';
import { fitAlone } from './ordinary.js';

describe('intervalValue — a range with an end that leaves its value out', () => {
  it.each([
    { value: [20, { exclusive: 30 }], want: { value: [20, { exclusive: 30 }] } },
    { value: [{ exclusive: '2026-01-01' }, null], want: { value: [{ exclusive: '2026-01-01' }, null] } },
    { value: [null, { exclusive: 5 }], want: { value: [null, { exclusive: 5 }] } },
  ])('$value rides as recorded', ({ value, want }) => {
    const carried = intervalValue(value);
    expect(carried).toEqual(want);
    // built fresh: the reader never holds the record's own objects
    const marker = value.findIndex((end) => typeof end === 'object' && end !== null);
    expect((carried as { value: unknown[] }).value[marker]).not.toBe(value[marker]);
  });

  it.each([
    { name: 'not a pair', value: [{ exclusive: 1 }] },
    { name: 'an end of no kind a range holds', value: [{ exclusive: 1 }, [2]] },
    { name: 'a number that is not finite', value: [{ exclusive: Number.NaN }, 3] },
  ])('$name is an unsupported value', ({ value }) => {
    expect(intervalValue(value)).toEqual({ issue: 'unsupported-value' });
  });

  it('a range whose text passes the page limit is too large', () => {
    expect(intervalValue([{ exclusive: 'a'.repeat(byteLimit) }, 'b'])).toEqual({ issue: 'too-large' });
    expect(intervalValue([{ exclusive: 'a'.repeat(byteLimit - 1) }, 'b'])).toEqual({ value: [{ exclusive: 'a'.repeat(byteLimit - 1) }, 'b'] });
  });
});

describe('cellValue — a heatmap press, its binned side leaving its top edge out', () => {
  it('rides as recorded, the marker built fresh', () => {
    const value = [[100, { exclusive: 150 }], 'Formal'];
    const carried = cellValue(value);
    expect(carried).toEqual({ value: [[100, { exclusive: 150 }], 'Formal'] });
    expect((carried as { value: unknown[][] }).value[0]![1]).not.toBe(value[0]![1]);
    expect(cellValue([['2026-01-01', { exclusive: '2026-02-01' }], 3])).toEqual({ value: [['2026-01-01', { exclusive: '2026-02-01' }], 3] });
  });

  it('a side whose marker is malformed is an unsupported value, never carried without it', () => {
    expect(cellValue([[100, { exclusive: 150, x: 1 }], 'Formal'])).toEqual({ issue: 'unsupported-value' });
    expect(cellValue([[100, { exclusive: null }], 'Formal'])).toEqual({ issue: 'unsupported-value' });
  });
});

describe('fitAlone — an act too large for a page loses its largest parts first', () => {
  it('leaves out the largest part, names it, and keeps the identity', () => {
    const act = { id: 'c1', at: 3, kind: 'interval', by: 'user', value: 'x'.repeat(100), field: 'price' };
    const fitted = fitAlone(act, (next) => JSON.stringify(next).length < 120);
    expect(fitted).toEqual({ id: 'c1', at: 3, kind: 'interval', by: 'user', field: 'price', omitted: { value: 'too-large' } });
  });

  it('nothing to deliver when the identity alone does not fit', () => {
    expect(fitAlone({ id: 'c1', at: 3, value: 1, field: 'f' }, () => false)).toBeUndefined();
  });
});

describe('clearsValue — what a clear of several selections cleared', () => {
  const point = { viewId: 'bar', kind: 'point', field: 'region' };
  const cell = { viewId: 'heat', kind: 'cell', field: 'price × region', fields: ['price', 'region'] };

  it('rides as recorded, each entry built fresh from its own data', () => {
    const given = [point, cell];
    const carried = clearsValue(given) as { value: Record<string, unknown>[] };
    expect(carried).toEqual({ value: [point, cell] });
    expect(carried.value[1]).not.toBe(cell);
    expect(carried.value[1]!['fields']).not.toBe(cell.fields);
    // an inherited field is not the entry's own
    expect(clearsValue([Object.assign(Object.create({ field: 'region' }), { viewId: 'bar', kind: 'point' })])).toEqual({ issue: 'unsupported-value' });
  });

  it.each([
    { name: 'not a list', value: { 0: point } },
    { name: 'a hole', value: [point, , cell] },
    { name: 'an entry that is not an object', value: ['bar'] },
    { name: 'an entry with no field', value: [{ viewId: 'bar', kind: 'point' }] },
    { name: 'an entry whose columns are not a pair of texts', value: [{ ...cell, fields: ['price', 3] }] },
    { name: 'an entry whose columns are not a pair', value: [{ ...cell, fields: ['price'] }] },
  ])('$name is an unsupported value', ({ value }) => {
    expect(clearsValue(value)).toEqual({ issue: 'unsupported-value' });
  });

  it('a list longer than the page holds, or whose text passes the page limit, is too large', () => {
    expect(clearsValue(Array.from({ length: byteLimit + 1 }, () => point))).toEqual({ issue: 'too-large' });
    expect(clearsValue([{ ...point, field: 'a'.repeat(byteLimit) }])).toEqual({ issue: 'too-large' });
    expect(clearsValue([{ ...cell, fields: ['a'.repeat(byteLimit), 'b'] }])).toEqual({ issue: 'too-large' });
  });
});
