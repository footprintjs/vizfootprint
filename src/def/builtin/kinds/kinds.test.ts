/** Every kind of calculation under its name, and what is said of one that nobody here knows (`./index.ts`). */
import { describe, expect, it } from 'vitest';
import { columnsCutBy, columnsLandedBy } from '../columns.js';
import { BUILTIN_ANALYSES, type BuiltinAnalysisDecl } from '../names.js';
import { kindNamed, kindOf } from './index.js';

describe('the kinds of the library', () => {
  it('has one for every public name, and it says that name itself', () => {
    expect(BUILTIN_ANALYSES.map((name) => kindNamed(name)?.builtin)).toEqual([...BUILTIN_ANALYSES]);
  });

  it('has none for a name that every object has', () => {
    for (const name of ['constructor', 'toString', '__proto__']) expect(kindNamed(name)).toBeUndefined();
  });

  it('says nothing about a kind of a later version, and does not fail on it', () => {
    const later = { builtin: 'forecast', table: 'sales', name: 'next' } as unknown as BuiltinAnalysisDecl;
    expect(kindNamed('forecast')).toBeUndefined();
    expect(kindOf(later).reads(later, {})).toEqual({ own: [] });
    expect(columnsLandedBy(later, [])).toEqual([]);
    expect(columnsCutBy(later)).toEqual([]);
  });

  it('cuts no table for code, which has no record', () => {
    expect(columnsCutBy(undefined)).toEqual([]);
  });
});
