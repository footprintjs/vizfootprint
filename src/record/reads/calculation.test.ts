import { describe, expect, it } from 'vitest';
import type { BuiltinAnalysisDecl } from '../../def/index.js';
import type { DashboardDef } from '../../def/types.js';
import { correlation, CUT, DOUBLE, formula, lastOf, LATER_KIND, picked, ran, SHOPS, uses } from '../logs.coverage.helpers.js';

const MONDAY = picked('bars', 'day', 'Mon');
const HOT = picked('dots', 'heat', [10, 20]);
const code = (table: string, made = '') => `This step ran the page's own code over table "${table}". Its commit does not say which columns the code read, or whether it read another table.${made}`;

describe('the rows of a calculation', () => {
  it('are all rows of its table where it makes columns, whatever is picked', () => {
    expect(lastOf(SHOPS, MONDAY, HOT, DOUBLE)).toEqual(uses());
    expect(lastOf(SHOPS, MONDAY, DOUBLE, ran('more', { def: formula('more', 'twice + heat') }))).toEqual(uses('column:sales:twice'));
  });

  it('are those that every pick in force leaves, where it makes something else', () => {
    expect(lastOf(SHOPS, MONDAY, HOT, ran('link', { def: correlation('heat', 'cups') }))).toEqual(uses('selection:bars', 'selection:dots'));
    expect(lastOf(SHOPS, MONDAY, HOT, picked('bars', 'day', null), ran('link', { def: correlation('heat', 'cups') }))).toEqual(uses('selection:dots'));
    expect(lastOf(SHOPS, MONDAY, CUT)).toEqual(uses('selection:bars'));
  });

  it('are picked by a column that a step made: the calculation stands on that step too', () => {
    expect(lastOf(SHOPS, DOUBLE, picked('dots', 'twice', [1, 5]), ran('link', { def: correlation('heat', 'cups') }))).toEqual(uses('selection:dots', 'column:sales:twice'));
  });

  it('are those of a table that a step cut or filled', () => {
    expect(lastOf(SHOPS, CUT, ran('half', { table: 'by_day', def: formula('half', 'total / 2', 'by_day') }))).toEqual(uses('table:by_day'));
    expect(lastOf(SHOPS, ran('busiest', { lands: [] }), ran('link', { table: 'busy', def: correlation('cups', 'cups') }))).toEqual(uses('table:busy'));
  });

  it('are given a column on another table: that one counts too', () => {
    expect(lastOf(SHOPS, CUT, ran('own', { table: 'shops', landsOn: 'by_day', lands: ['rank'] }))).toEqual({ keys: ['table:by_day'], says: [code('shops')], marks: ['silent'] });
  });
});

describe('the rows of a table beside its own', () => {
  const tied: DashboardDef = { ...SHOPS, data: { ...SHOPS.data, shops: { rows: [{ id: 'n', city: 'Rome', size: 3 }], key: 'id' } } };
  const bringOver = ran('bring', { def: { builtin: 'bringOver', table: 'sales', from: 'shops', columns: ['size'] } });
  const perShop = ran('sums', { table: 'shops', def: { builtin: 'rollup', table: 'shops', from: 'sales', by: 'shop', where: { op: 'gt', args: [{ col: 'twice' }, { lit: 1 }] }, measures: [{ as: 'all', expr: { op: 'sum', args: [{ col: 'cups' }] } }] } });

  const ROME = picked('map~shops', 'city', 'Rome');

  it('are always those that the picks on that table leave', () => {
    expect(lastOf(tied, MONDAY, bringOver)).toEqual(uses());
    expect(lastOf(tied, MONDAY, ROME, bringOver)).toEqual(uses('selection:map~shops'));
    expect(lastOf(tied, ROME, DOUBLE, MONDAY, perShop)).toEqual(uses('selection:bars', 'column:sales:twice'));
  });

  it('are those that a step filled, where one did', () => {
    const near: DashboardDef = { ...tied, relations: [{ from: { table: 'sales', column: 'shop' }, to: { table: 'busy', column: 'id' } }] };
    const bringCups = ran('bring', { def: { builtin: 'bringOver', table: 'sales', from: 'busy', columns: ['cups'] } });
    expect(lastOf(near, ran('busiest', { lands: [] }), bringCups)).toEqual(uses('table:busy'));
  });

  it('have the columns that steps made there', () => {
    const size = ran('size', { table: 'shops', def: formula('big', 'size * 10', 'shops') });
    expect(lastOf(tied, size, ran('bring', { def: { builtin: 'bringOver', table: 'sales', from: 'shops', columns: ['big'] } }))).toEqual(uses('column:shops:big'));
  });

  it('are nowhere where the definition has no such table any more', () => {
    const places = ran('places', { def: { builtin: 'layout', table: 'sales', edges: 'ties', algo: 'layered' } });
    expect(lastOf(tied, places)).toEqual({ keys: [], says: ['The definition has no table "ties", and no step of this path made one.'], marks: ['silent'] });
  });

  it('have the cells that a column of that table vouches for', () => {
    const vouched: DashboardDef = { ...tied, data: { ...tied.data, sales: { ...tied.data['sales']!, absence: { field: 'known', states: ['yes', 'no'], governs: ['cups'] } } } };
    const known = ran('known', { def: { builtin: 'keyedColumn', table: 'sales', name: 'known', values: [['a', 'yes']] } });
    expect(lastOf(vouched, DOUBLE, known, perShop)).toEqual(uses('column:sales:twice', 'column:sales:known'));
  });
});

describe('rows that the page handed in', () => {
  const handedIn = 'The page handed in the rows of this calculation. No log carries rows, so nobody can say here where they came from.';

  it('come from nowhere that a log knows', () => {
    const link = ran('link', { def: correlation('heat', 'twice'), rows: 'given' });
    expect(lastOf(SHOPS, DOUBLE, MONDAY, link)).toEqual({ keys: [], says: [handedIn], marks: ['args'] });
  });

  it('are those of a table that a step made, where they are for one', () => {
    expect(lastOf(SHOPS, CUT, ran('half', { table: 'by_day', def: formula('half', 'total / 2', 'by_day'), rows: 'given' }))).toEqual({ keys: ['table:by_day'], says: [handedIn], marks: ['args'] });
  });

  it('are read like the table’s own where they are its rows with some columns, and only those columns count', () => {
    const rows = { columns: ['heat', 'twice'] };
    expect(lastOf(SHOPS, DOUBLE, MONDAY, ran('link', { def: correlation('heat', 'twice'), rows }))).toEqual(uses('selection:bars', 'column:sales:twice'));
    expect(lastOf(SHOPS, DOUBLE, ran('link', { def: correlation('heat', 'twice'), rows: { columns: ['heat'] } }))).toEqual(uses());
  });
});

describe('the page’s own code', () => {
  it('does not say which columns it read: the record names those that steps had made on its table', () => {
    expect(lastOf(SHOPS, MONDAY, ran('own', { lands: [] }))).toEqual({ keys: ['selection:bars'], says: [code('sales')], marks: ['silent'] });
    expect(lastOf(SHOPS, DOUBLE, MONDAY, ran('own', { lands: ['rank'] }))).toEqual({ keys: [], says: [code('sales', ' Steps before it made these columns there: "twice".')], marks: ['silent'] });
  });

  it('cannot have read a column that its rows did not have', () => {
    const { says } = lastOf(SHOPS, DOUBLE, ran('more', { def: formula('more', 'cups + 1') }), ran('own', { lands: [], rows: { columns: ['id', 'more'] } }));
    expect(says).toEqual([code('sales', ' Steps before it made these columns there: "more".')]);
  });

  it('is a step also where it is a test of which no column could land. It read every row then, and else those that the picks left: nobody can tell which', () => {
    const test = (act: object = {}) => ran('own', { lands: [], ...act }, { field: 'pValue' });
    const orPicked = `This step ran the page's own code over table "sales". Its commit does not say which columns the code read, whether it read another table, or whether a pick narrowed its rows.`;
    expect(lastOf(SHOPS, MONDAY, test())).toEqual({ keys: ['selection:bars'], says: [orPicked], marks: ['silent'] });
    expect(lastOf(SHOPS, DOUBLE, MONDAY, test()).says).toEqual([`${orPicked} Steps before it made these columns there: "twice".`]);
    // where no pick reaches its table there is nothing to ask
    for (const before of [[], [picked('map~shops', 'city', 'Rome')], [MONDAY, picked('bars', 'day', null)]]) expect(lastOf(SHOPS, ...before, test())).toEqual({ keys: [], says: [code('sales')], marks: ['silent'] });
    // …and what it made, or the table that it went to, says that it read every row
    for (const made of [{ lands: ['rank'] }, { landsOn: 'shops' }]) expect(lastOf(SHOPS, MONDAY, test(made))).toEqual({ keys: [], says: [code('sales')], marks: ['silent'] });
  });

  it('says less in a commit of an older version: also a pick may have narrowed its rows', () => {
    expect(lastOf(SHOPS, MONDAY, ran('own'))).toEqual({
      keys: ['selection:bars'],
      says: ["This step ran the page's own code, and a version before 11.8.0 recorded it. Its commit does not say what the code read, which columns it made, or whether a pick narrowed its rows."],
      marks: ['silent'],
    });
  });
});

describe('a calculation that nobody can read here', () => {
  it('says so, and names the picks that may have narrowed its rows', () => {
    const says = ['With this definition, this version cannot read the record that this calculation ran. So nobody can say here which columns it read or made, or whether a pick narrowed its rows.'];
    expect(lastOf(SHOPS, MONDAY, LATER_KIND)).toEqual({ keys: ['selection:bars'], says, marks: ['silent'] });
  });

  it('says so where its commit does not even name the table', () => {
    const says = ['The commit of this calculation does not name the table that it read, so nobody can say here what it used or which columns it made.'];
    expect(lastOf(SHOPS, MONDAY, ran('next', {}, { value: 'next' }))).toEqual({ keys: [], says, marks: ['silent'] });
  });
});

describe('the twelve kinds', () => {
  const itself = (record: object) => ran('it', { def: record as BuiltinAnalysisDecl });
  const sales = (record: object) => itself({ table: 'sales', ...record });
  const schema = { source: { id: 'seed:sales', version: 'one' }, table: 'sales', grain: 'one row', columns: [{ name: 'id', type: 'string', role: 'identifier', meaning: 'which' }, { name: 'twice', type: 'number', role: 'measure', meaning: 'how much' }] };
  const network: DashboardDef = {
    data: { sales: { rows: [{ id: 'a', cups: 2, at: 'a', to: 'b' }], key: 'id' }, ties: { rows: [{ id: 'e', from: 'a', to: 'b' }], key: 'id' } },
    relations: (['from', 'to'] as const).map((column) => ({ from: { table: 'ties', column }, to: { table: 'sales', column: 'id' } })),
    actors: SHOPS.actors,
  };

  // the column `twice` stands on `sales`, and so does a pick: who makes a column there reads the one and not the other
  it.each([
    ['formula', SHOPS, sales({ builtin: 'formula', name: 'n', expression: 'twice + 1' }), ['column:sales:twice']],
    ['derive', SHOPS, sales({ builtin: 'derive', name: 'n', column: { ops: 1, kind: 'row', expr: { op: 'add', args: [{ col: 'twice' }, { lit: 1 }] } } }), ['column:sales:twice']],
    ['keyedColumn', SHOPS, sales({ builtin: 'keyedColumn', name: 'n', values: [['a', 1]] }), []],
    ['clustering', SHOPS, sales({ builtin: 'clustering', column: 'twice', k: 1 }), ['column:sales:twice']],
    ['layout', network, sales({ builtin: 'layout', algo: 'grid', edges: 'ties', row: 'twice', column: 'cups' }), ['column:sales:twice']],
    ['bringOver', network, ran('it', { table: 'ties', def: { builtin: 'bringOver', table: 'ties', from: 'sales', columns: ['twice'] } }), ['selection:bars', 'column:sales:twice']],
    ['rollup', network, sales({ builtin: 'rollup', from: 'ties', by: 'from', measures: [{ as: 'n', expr: { op: 'count', args: [{ col: 'id' }] } }] }), []],
    ['aggregate', SHOPS, sales({ builtin: 'aggregate', name: 'cut', ops: 1, groupBy: ['day'], measures: [{ as: 'n', expr: { op: 'sum', args: [{ col: 'twice' }] } }] }), ['selection:bars', 'column:sales:twice']],
    ['groupBy', SHOPS, itself({ builtin: 'groupBy', by: 'day', measure: 'twice' }), ['selection:bars', 'column:sales:twice']],
    ['correlation', SHOPS, itself({ builtin: 'correlation', x: 'cups', y: 'twice' }), ['selection:bars', 'column:sales:twice']],
    ['regression', SHOPS, itself({ builtin: 'regression', x: 'twice', y: 'cups' }), ['selection:bars', 'column:sales:twice']],
    ['rank', SHOPS, itself({ builtin: 'rank', schema, plan: { kind: 'rank', version: 1, ops: 1, source: schema.source, selectionRef: 'selection:current', keys: ['id'], metric: 'twice', direction: 'desc', limit: 1, missing: 'exclude', ties: 'keys-ascending' }, operationId: 'op:rank', resultRef: 'result:rank' }), ['selection:bars', 'column:sales:twice']],
  ] as const)('%s', (_, def, step, keys) => {
    expect(lastOf(def, DOUBLE, picked('bars', 'cups', [1, 5]), step)).toEqual(uses(...keys));
  });

  it('a layout that goes on from the places of an earlier one stands on that one', () => {
    const placed = (algo: string) => sales({ builtin: 'layout', algo, edges: 'ties' });
    expect(lastOf(network, placed('layered'), placed('stress'))).toEqual(uses('column:sales:x', 'column:sales:y'));
    expect(lastOf(network, placed('stress'), placed('layered'))).toEqual(uses());
  });
});
