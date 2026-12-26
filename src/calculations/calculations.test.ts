/**
 * WHAT `vizfootprint/calculations` HANDS OUT: the twelve kinds, and the names that leave `vizfootprint/analysis` and `vizfootprint/def` in
 * version 12. That the twelve do the same as those of the library is held in `../session/broughtKinds.twins.test.ts`.
 */
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as analysis from '../analysis/index.js';
import * as def from '../def/index.js';
import { BUILT_IN } from '../def/builtin/kinds/builtIn.js';
import * as calculations from './index.js';
import * as kinds from './kinds.js';

describe('the calculations of the library, by name', () => {
  it('are all twelve, each under the name that its records carry', () => {
    expect(Object.keys(kinds).sort()).toEqual([...def.BUILTIN_ANALYSES].sort());
    for (const [name, kind] of Object.entries(kinds)) expect({ ...kind, make: undefined }).toEqual({ ...BUILT_IN[name as def.BuiltinAnalysisName], make: undefined });
  });

  it('are taken by a door, by themselves and all at once', () => {
    const none = { data: {}, actors: {} };
    for (const analyses of [[kinds.formula], Object.values(kinds) as unknown as readonly def.CalculationKind[]]) expect(def.validateDashboardDef(none, { analyses })).toEqual(def.validateDashboardDef(none));
  });
});

it('the program that ships with the guide does it both ways, and opens the older session', async () => {
  await import(/* @vite-ignore */ fileURLToPath(new URL('../../examples/bring-calculations.mjs', import.meta.url))); // it checks its own answers
});

describe('the other names there', () => {
  const others = Object.entries(calculations).filter(([name]) => !Object.hasOwn(kinds, name));

  it('are the very same as at the doors that have them until version 12', () => {
    const today: Record<string, unknown> = { ...analysis, ...def };
    for (const [name, value] of others) expect(value, name).toBe(today[name]);
  });

  it('are this list: a page that moves its import finds each one', () => {
    expect(others.map(([name]) => name).sort()).toEqual([
      'AnalysisDefError', 'BUILTIN_ANALYSES', 'BringOverError', 'COUNTS_SUFFIX', 'FORMULA_FUNCTIONS', 'FormulaError', 'REGRESSION_MIN_POINTS', 'UNMATCHED_NAMED',
      'bringOverAnalysis', 'bringOverColumns', 'bringOverProblems', 'broughtColumnName', 'broughtColumnNames', 'buildBuiltinAnalysis', 'clusteringAnalysis',
      'correlationAnalysis', 'correlationPValue', 'defineAnalysis', 'evaluateFormula', 'formulaAnalysis', 'formulaColumnProblems', 'groupByAnalysis',
      'layoutAnalysis', 'normalApproxPValue', 'ols', 'parseFormula', 'quantileBins', 'rankAnalysis', 'readRecordedScalar', 'regressionAnalysis', 'validateAnalysisDef',
    ]);
  });
});
