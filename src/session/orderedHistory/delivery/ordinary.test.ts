/**
 * What the ordinary reader carries for a range, measured on the carriers
 * themselves: a range with an end that leaves its value out rides as what it
 * is, built fresh; what it cannot carry is named, never dropped in silence.
 */
import { describe, expect, it } from 'vitest';
import { byteLimit } from './bodies.js';
import { intervalValue } from './carry.js';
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
