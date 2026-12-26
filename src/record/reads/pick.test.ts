import { describe, expect, it } from 'vitest';
import { CUT, DOUBLE, formula, lastOf, picked, ran, SHOPS, uses } from '../logs.coverage.helpers.js';

describe('a pick', () => {
  it('stands on nothing where its column is the table’s own, whatever else is picked', () => {
    expect(lastOf(SHOPS, DOUBLE, picked('bars', 'day', 'Mon'))).toEqual(uses());
    expect(lastOf(SHOPS, picked('bars', 'day', 'Mon'), picked('dots', 'heat', [10, 20]))).toEqual(uses());
  });

  it('stands on the step that made its column, and on the one that made its table', () => {
    const half = ran('half', { table: 'busy', def: formula('half', 'cups / 2', 'busy') });
    expect(lastOf(SHOPS, DOUBLE, picked('bars', 'twice', [1, 5]))).toEqual(uses('column:sales:twice'));
    expect(lastOf(SHOPS, ran('busiest', { lands: [] }), half, picked('map~busy', 'half', [1, 5]))).toEqual(uses('table:busy', 'column:busy:half'));
  });

  it('on two columns stands on both', () => {
    const pair = picked('dots', 'day × twice', ['Mon', [1, 5]], { kind: 'cell', fields: ['day', 'twice'] });
    expect(lastOf(SHOPS, DOUBLE, pair)).toEqual(uses('column:sales:twice'));
  });

  it('is on a column that nobody has here: the record says so', () => {
    expect(lastOf(SHOPS, picked('bars', 'rain', 'yes'))).toEqual({ keys: [], says: ['As far as this definition and the steps before it say, table "sales" has no column "rain" at this step.'], marks: ['silent'] });
    // …and says nothing where the definition does not name every column of the table
    expect(lastOf(SHOPS, picked('map~shops', 'size', [1, 5]))).toEqual(uses());
  });

});

describe('a pick or a clear that no session counts', () => {
  it('stands on nothing, and a sentence says why it does not count', () => {
    for (const value of ['Mon', null]) {
      expect(lastOf(SHOPS, DOUBLE, picked('pie', 'twice', value))).toEqual({ keys: [], says: ['The definition has no chart "pie", so a session shows nothing of this step.'], marks: [] });
      expect(lastOf(SHOPS, DOUBLE, picked('bars', 'pValue', value))).toEqual({ keys: [], says: ['A session keeps the name "pValue" for itself, so it does not count this step.'], marks: [] });
    }
  });
});

describe('a clear', () => {
  it('stands on nothing, whatever it takes away', () => {
    expect(lastOf(SHOPS, DOUBLE, picked('bars', 'twice', [1, 5]), picked('bars', 'twice', null))).toEqual(uses());
    const clears = (['bars', 'dots'] as const).map((viewId) => ({ viewId, kind: 'point' as const, field: 'day' }));
    expect(lastOf(SHOPS, CUT, picked('bars', 'day', 'Mon'), picked('dots', 'day', 'Mon'), picked('selections:clear', '*', null, { clears }))).toEqual(uses());
  });
});

describe('a walk', () => {
  const walk = picked('map~sales', 'id → shop', { ids: ['a'] }, { kind: 'neighbourhood', fields: ['id', 'shop'] });

  it('stands on the picks of the other charts on its table, which it followed the ties under, and not on its own chart’s', () => {
    expect(lastOf(SHOPS, picked('bars', 'day', 'Mon'), picked('map~sales', 'cups', [1, 5]), picked('map~shops', 'city', 'Rome'), walk)).toEqual(uses('selection:bars'));
  });

  it('stands on the column that such a pick is on', () => {
    expect(lastOf(SHOPS, DOUBLE, picked('bars', 'twice', [1, 5]), walk)).toEqual(uses('selection:bars', 'column:sales:twice'));
  });
});
