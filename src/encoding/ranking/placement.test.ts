import { it, expect } from 'vitest';
import { placeIn } from './placement.js';

it('a host that disables preferences does not change the next caller’s default policy', () => {
  const column = { field: 'count', type: 'number', cardinality: 1, nonMissing: 12 } as const;
  expect(placeIn(column, 'y', []).rule).toBeNull();
  expect(placeIn(column, 'y').rule).toBe('one-value-last');
});
