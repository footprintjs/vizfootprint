import { expect, it } from 'vitest';
import { BUILT_IN_KINDS } from '../builtinAnalyses.js';
import { validateDashboardDef, validateForBuild, parseDashboardDef } from '../validate.js';

it('parse and build return the same ordered problems across validation phases', () => {
  const bad = { unknown: true, data: {}, actors: false, fdr: 0, defaultTable: 'sales' };
  const problems = [
    'unknown key "unknown"',
    'data must declare at least one table',
    'actors must be an object mapping viewId -> { actor, label? }',
    'fdr, if present, must be an object',
    'defaultTable "sales" is not a declared data table',
  ];
  expect(validateDashboardDef(bad)).toEqual(problems);
  expect(validateForBuild(bad, BUILT_IN_KINDS)).toEqual(problems);
  expect(parseDashboardDef(bad)).toEqual({ ok: false, problems });
});
