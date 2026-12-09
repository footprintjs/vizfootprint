/**
 * A column's title: the declared label and unit, or the field's own name.
 *
 * | declared | title |
 * |---|---|
 * | nothing | the field |
 * | a label | the label |
 * | a unit | the field (unit) |
 * | both | label (unit) |
 * | a label or unit of only invisible characters | as if not declared |
 */
import { describe, expect, it } from 'vitest';
import { columnTitle, titleIsDeclared } from './index.js';

describe('columnTitle', () => {
  it.each([
    [{ field: 'mass_kg' }, 'mass_kg', false],
    [{ field: 'mass_kg', label: 'Mass' }, 'Mass', true],
    [{ field: 'mass_kg', unit: 'kg' }, 'mass_kg (kg)', true],
    [{ field: 'mass_kg', label: 'Mass', unit: 'kg' }, 'Mass (kg)', true],
    [{ field: 'mass_kg', label: '   ', unit: '​' }, 'mass_kg', false],
    [{ field: 'mass_kg', label: '‮', unit: 'kg' }, 'mass_kg (kg)', true],
    [{ field: 'rate', label: 'Rate <b>', unit: 'per 100,000' }, 'Rate <b> (per 100,000)', true],
  ])('%o → %s', (column, title, declared) => {
    expect(columnTitle(column)).toBe(title);
    expect(titleIsDeclared(column)).toBe(declared);
  });
});
