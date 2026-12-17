import { expect, expectTypeOf, it, vi } from 'vitest';
import { createPointIndex } from 'vizfootprint/interaction';
import type { NearbyInput, NearbyOptions, ViewInteractionOptions } from '../../index.js';
import type * as Line from '../../entries/line.js';
import type * as Scatter from '../../entries/scatter.js';

it('preserves direct observer and full point-index access for existing NearbyOptions callers', () => {
  expectTypeOf<Line.NearbyOptions>().toEqualTypeOf<NearbyOptions>();
  expectTypeOf<Scatter.NearbyOptions>().toEqualTypeOf<NearbyOptions>();
  const onPick = vi.fn();
  const options: NearbyOptions = { createIndex: createPointIndex, onPick };
  const index = options.createIndex([{ x: 0, y: 0 }]);
  expect(index.size).toBe(1);
  expect(index.lastStrategy).toBe('scan');
  const hit = { markIds: ['a'], rowIds: ['row-a'] };
  options.onPick(hit);
  expect(onPick).toHaveBeenCalledWith(hit);
});

it('accepts a four-query index and row key without an observer on both charts and the session binding', () => {
  expectTypeOf<Line.NearbyInput>().toEqualTypeOf<NearbyInput>();
  expectTypeOf<Scatter.NearbyInput>().toEqualTypeOf<NearbyInput>();
  const input = {
    field: 'id',
    createIndex(points, options) {
      const { nearest, radius, box, lasso } = createPointIndex(points, options);
      return { nearest, radius, box, lasso };
    },
  } satisfies NearbyInput;
  expectTypeOf(input).toMatchTypeOf<NonNullable<Line.VizLineProps['nearby']>>();
  expectTypeOf(input).toMatchTypeOf<NonNullable<Scatter.VizScatterProps['nearby']>>();
  expectTypeOf(input).toMatchTypeOf<NonNullable<ViewInteractionOptions['nearby']>>();
});
