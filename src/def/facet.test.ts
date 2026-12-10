import { expect, it } from 'vitest';
import { isFacetDecl, MAX_FACETS, validateFacet, withFacetBinding } from './facet.js';

it('accepts a field, either scale mode per axis and the inclusive column bounds', () => {
  for (const options of [{}, { columns: 1 }, { columns: MAX_FACETS, scales: { x: 'independent', y: 'shared' } }]) {
    expect(isFacetDecl({ field: 'group', ...options })).toBe(true);
  }
});

it('reports malformed declarations and conflicting initial bindings', () => {
  for (const facet of [
    null,
    [],
    {},
    { field: ' ' },
    ...[0, 17, 1.2, '2'].map((columns) => ({ field: 'g', columns })),
    ...[[], { z: 'shared' }, { x: 'relative' }].map((scales) => ({ field: 'g', scales })),
  ]) {
    const errors: string[] = [];
    validateFacet({ facet }, 'view', errors);
    expect(errors).toHaveLength(1);
  }
  const problems: string[] = [];
  for (const view of [
    {},
    { facet: { field: 'g' } },
    { facet: { field: 'g' }, initial: {} },
    { facet: { field: 'g' }, initial: { facet: 'g' } },
  ]) {
    validateFacet(view, 'view', problems);
  }
  expect(problems).toEqual([]);
  validateFacet({ facet: { field: 'g' }, initial: { facet: 'different' } }, 'view', problems);
  expect(problems[0]).toContain('same field');
});

it('seeds a single ordinary facet binding and leaves its source intact', () => {
  const original = { channels: ['x'], initial: { x: 'x' } };
  expect(withFacetBinding(original, undefined)).toBe(original);
  const normalized = withFacetBinding(original, { field: 'g' });
  expect(normalized).toEqual({ channels: ['x', 'facet'], initial: { x: 'x', facet: 'g' } });
  expect(withFacetBinding(normalized, { field: 'g' }).channels).toBe(normalized.channels);
  expect(original.channels).toEqual(['x']);
});
