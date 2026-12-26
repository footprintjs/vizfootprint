import { describe, expect, it } from 'vitest';
import { defineAnalysis } from '../analysis/index.js';
import type { DashboardDef } from '../def/types.js';
import { calculationOf } from './calculation.js';
import { Dashboard } from './dashboard.js';
import { logOf, picked, ran, type HandStep } from './logs.coverage.helpers.js';

const formula = { builtin: 'formula', table: 'sales', name: 'twice', expression: 'cups * 2' } as const;
const code = defineAnalysis({ id: 'own', kind: 'transform', produces: 'scalar', inputs: [], build: () => { throw new Error('nothing runs here'); }, toRunInput: () => ({}), readOutput: () => ({ ok: true, output: { as: 'scalar', name: 'n', value: 1 } }) });
const DEF: DashboardDef = { data: { sales: { rows: [{ cups: 2 }] } }, actors: {}, analyses: { declared: formula, own: code as never } };
const calculation = (step: HandStep) => calculationOf(logOf(step)[0]!, new Dashboard(DEF));

describe('the calculation of a commit', () => {
  it('is what the commit says that it ran, and never what is declared under its id', () => {
    const other = { ...formula, expression: 'cups * 3' };
    expect(calculation(ran('declared', { def: other }))).toEqual({ id: 'declared', act: { id: 'declared', table: 'sales', def: other }, record: other });
  });

  it('is the declared one where an older commit does not say', () => {
    expect(calculation(ran('declared'))).toEqual({ id: 'declared', act: { id: 'declared', table: 'sales' }, record: formula });
  });

  it('is code where the commit names what it made', () => {
    expect(calculation(ran('own', { lands: ['twice'] }))).toEqual({ id: 'own', act: { id: 'own', table: 'sales', lands: ['twice'] } });
    // also under an id that a record is declared under now
    expect(calculation(ran('declared', { lands: [] }))).toEqual({ id: 'declared', act: { id: 'declared', table: 'sales', lands: [] } });
  });

  it('is code of an older version where nothing says what it made', () => {
    expect(calculation(ran('own'))).toMatchObject({ id: 'own', open: 'older code' });
    expect(calculation(ran('nobody'))).toMatchObject({ id: 'nobody', open: 'older code' });
    // a name that every object has is not a declaration
    expect(calculation(ran('constructor'))).toMatchObject({ id: 'constructor', open: 'older code' });
  });

  it('cannot be read where this version does not know the kind, its options or its relation', () => {
    for (const def of [{ builtin: 'forecast', table: 'sales' }, { ...formula, expression: '((' }, { builtin: 'bringOver', table: 'sales', from: 'shops', columns: ['city'] }]) {
      const { record, open } = calculation(ran('next', { def: def as never }))!;
      expect({ record, open }).toEqual({ record: undefined, open: 'unreadable' });
    }
  });

  it('is open where the commit does not name the table', () => {
    for (const value of [null, 'next', 3, { id: 'next' }, { table: 'sales' }]) expect(calculation(ran('next', {}, { value }))).toEqual({ id: 'next', open: 'no table' });
  });

  it('is nothing for any other commit', () => {
    expect(calculation(picked('bars', 'day', 'Mon'))).toBeUndefined();
  });
});
