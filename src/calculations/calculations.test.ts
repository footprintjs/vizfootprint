/** WHAT `vizfootprint/calculations` HANDS OUT: the twelve, and the names that leave `vizfootprint/analysis` and `vizfootprint/def` in version 12. */
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as analysis from '../analysis/index.js';
import * as def from '../def/index.js';
import * as calculations from './index.js';
import * as twelve from './twelve/index.js';

describe('the calculations of the library, by name', () => {
  it('are in `allCalculations` too, for a page that wants every one', () => {
    expect(calculations.allCalculations).toEqual(Object.values(twelve));
    expect(Object.isFrozen(calculations.allCalculations)).toBe(true);
  });

  it('are all twelve, each under the name that its records carry', () => {
    expect(Object.keys(twelve).sort()).toEqual([...def.BUILTIN_ANALYSES].sort());
    for (const [name, { builtin }] of Object.entries(twelve)) expect(builtin).toBe(name);
  });

  it('are taken by a dashboard, all at once', () => {
    expect(() => def.buildDashboard({ data: { sales: { rows: [] } }, actors: {} }, { analyses: Object.values(twelve) })).not.toThrow();
  });
});

it('the program that ships with the guide runs, with its calculations and without one of them', async () => {
  await import(/* @vite-ignore */ fileURLToPath(new URL('../../examples/bring-calculations.mjs', import.meta.url))); // it checks its own answers
});

describe('the other names there', () => {
  const others = Object.entries(calculations).filter(([name]) => !Object.hasOwn(twelve, name) && name !== 'allCalculations' && name !== 'buildBuiltinAnalysis');

  it('are the very same as at the doors that have them until version 12', () => {
    const today: Record<string, unknown> = { ...analysis, ...def };
    for (const [name, value] of others) expect(value, name).toBe(today[name]);
  });

  it('are this list: a page that moves its import finds each one', () => {
    expect(others.map(([name]) => name).sort()).toEqual([
      'AnalysisDefError', 'BUILTIN_ANALYSES', 'BringOverError', 'COUNTS_SUFFIX', 'FORMULA_FUNCTIONS', 'FormulaError', 'REGRESSION_MIN_POINTS', 'UNMATCHED_NAMED',
      'bringOverAnalysis', 'bringOverColumns', 'bringOverProblems', 'broughtColumnName', 'broughtColumnNames', 'clusteringAnalysis',
      'correlationAnalysis', 'correlationPValue', 'defineAnalysis', 'evaluateFormula', 'formulaAnalysis', 'formulaColumnProblems', 'groupByAnalysis',
      'layoutAnalysis', 'normalApproxPValue', 'ols', 'parseFormula', 'quantileBins', 'rankAnalysis', 'readRecordedScalar', 'regressionAnalysis', 'validateAnalysisDef',
    ]);
  });
});
