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
 * | a part with a right-to-left letter or a direction control | that part isolated (U+2068 … U+2069) |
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

/**
 * A hidden direction mark or a right-to-left word in a label cannot turn its unit round: the label and
 * the unit are each isolated where they are joined (`../name/isolate.ts`, UAX #9's isolates, U+2068 …
 * U+2069). A plain title is the same bytes as before; what is added is only those two invisible characters.
 */
describe('columnTitle — the label and the unit keep their own direction', () => {
  const FSI = '⁨';
  const PDI = '⁩';
  it.each([
    ['a plain label and unit: byte-identical', { field: 'mass_kg', label: 'Mass', unit: 'kg' }, 'Mass (kg)'],
    ['a plain label: byte-identical', { field: 'mass_kg', label: 'Mass' }, 'Mass'],
    ['a right-to-left label and a unit', { field: 'mass_kg', label: 'الوزن', unit: 'kg' }, `${FSI}الوزن${PDI} (kg)`],
    ['a Hebrew label and a Hebrew unit', { field: 'mass_kg', label: 'משקל', unit: 'ק״ג' }, `${FSI}משקל${PDI} (${FSI}ק״ג${PDI})`],
    ['an unpaired U+202E in a label', { field: 'mass_kg', label: 'Mass‮', unit: 'kg' }, `${FSI}Mass‮${PDI} (kg)`],
    ['an open U+2067 in a label', { field: 'mass_kg', label: 'Mass⁧', unit: 'kg' }, `${FSI}Mass⁧${PDI}${PDI} (kg)`],
    ['a stray U+2069 then U+202E in a label', { field: 'mass_kg', label: 'Mass⁩‮', unit: 'kg' }, `${FSI}Mass‮${PDI} (kg)`],
    ['a right-to-left field name standing in', { field: 'الوزن', unit: 'kg' }, `${FSI}الوزن${PDI} (kg)`],
  ])('%s', (_name, column, title) => {
    expect(columnTitle(column)).toBe(title);
    // the brackets and the unit are outside the label's isolate, and nothing a reader sees changed
    expect(columnTitle(column).replace(/[⁦-⁩]/gu, '')).toBe(
      `${(column as { label?: string }).label ?? column.field}${'unit' in column ? ` (${column.unit})` : ''}`.replace(/[⁦-⁩]/gu, ''),
    );
  });
});
