/** WHAT `vizfootprint/calculations` HANDS OUT: the twelve, and what a calculation is made with. */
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
    expect(Object.keys(twelve).sort()).toEqual([...calculations.BUILTIN_ANALYSES].sort());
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

  it('are at no other door: what makes a calculation is imported from one place', () => {
    expect(others.filter(([name]) => name in analysis || name in def)).toEqual([]);
  });

  it('are this list', () => {
    expect(others.map(([name]) => name).sort()).toEqual([
      'AnalysisDefError', 'BUILTIN_ANALYSES', 'BringOverError', 'COUNTS_SUFFIX', 'FORMULA_FUNCTIONS', 'FormulaError', 'REGRESSION_MIN_POINTS', 'UNMATCHED_NAMED',
      'bringOverAnalysis', 'bringOverColumns', 'bringOverProblems', 'broughtColumnName', 'broughtColumnNames', 'clusteringAnalysis',
      'correlationAnalysis', 'correlationPValue', 'defineAnalysis', 'evaluateFormula', 'formulaAnalysis', 'formulaColumnProblems', 'groupByAnalysis',
      'layoutAnalysis', 'normalApproxPValue', 'ols', 'parseFormula', 'quantileBins', 'rankAnalysis', 'readRecordedScalar', 'regressionAnalysis', 'traceOf',
      'validateAnalysisDef',
    ]);
  });
});
