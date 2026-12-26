/** Every kind of calculation under its name, and what is said of one that nobody here knows (`./index.ts`). */
import { describe, expect, it } from 'vitest';
import { columnsCutBy, columnsLandedBy } from '../columns.js';
import type { KindFacts } from '../kind.js';
import { BUILTIN_ANALYSES, type BuiltinAnalysisDecl } from '../names.js';
import { BUILT_IN_KINDS } from './index.js';

describe('the kinds of the library', () => {
  it('has one for every public name, and it says that name itself', () => {
    expect(BUILTIN_ANALYSES.map((name) => BUILT_IN_KINDS.named(name)?.builtin)).toEqual([...BUILTIN_ANALYSES]);
  });

  it('has none for a name that every object has', () => {
    for (const name of ['constructor', 'toString', '__proto__']) expect(BUILT_IN_KINDS.named(name)).toBeUndefined();
  });

  it('does not compile where one lands columns and does not say which its record names', () => {
    const silent = { builtin: 'formula', lands: 'columns', takes: { required: {}, optional: {} }, reads: () => ({ own: [] }) } as const;
    // @ts-expect-error -- no `names`: nobody would hold its column for it
    const kind: KindFacts = silent;
    expect(kind.names).toBeUndefined();
  });

  it('does not compile where one lands columns and says that it cuts a table', () => {
    const both = { builtin: 'formula', lands: 'columns', takes: { required: {}, optional: {} }, reads: () => ({ own: [] }), names: () => ({ columns: [], all: false }) } as const;
    const kind: KindFacts = both;
    // @ts-expect-error -- `cuts`: its column would be taken for that table
    const cutting: KindFacts = { ...both, cuts: () => ({ name: 'by_stop', groupBy: [], measures: [] }) };
    expect([kind.cuts, typeof cutting.cuts]).toEqual([undefined, 'function']);
  });

  it('says nothing about a kind of a later version, and does not fail on it', () => {
    const later = { builtin: 'forecast', table: 'sales', name: 'next' } as unknown as BuiltinAnalysisDecl;
    expect(BUILT_IN_KINDS.named('forecast')).toBeUndefined();
    expect(BUILT_IN_KINDS.of(later).reads(later, {})).toEqual({ own: [] });
    expect(columnsLandedBy(later, [], BUILT_IN_KINDS)).toEqual([]);
    expect(columnsCutBy(later, BUILT_IN_KINDS)).toEqual([]);
  });

  it('cuts no table for code, which has no record', () => {
    expect(columnsCutBy(undefined, BUILT_IN_KINDS)).toEqual([]);
  });
});
