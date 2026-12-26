import { describe, expect, it } from 'vitest';
import type { DashboardDef } from '../../def/types.js';
import { correlation, CUT, DOUBLE, formula, lastOf, LATER_KIND, picked, ran, said, SHOPS, uses } from '../logs.coverage.helpers.js';

const overBusy = ran('link', { table: 'busy', def: correlation('cups', 'cups') });
const BUSIEST = ran('busiest', { lands: [] });
const mayReach = (viewId: string, table: string, column: string) => `The pick on "${viewId}" is on column "${column}". Neither the definition nor the steps say whether table "${table}" has a column of that name, so nobody can say here whether the pick narrowed its rows.`;

describe('which picks reach a table', () => {
  it('is every pick on a plain chart, wherever the table has its column', () => {
    expect(lastOf(SHOPS, BUSIEST, picked('bars', 'cups', [1, 5]), overBusy)).toEqual(uses('table:busy', 'selection:bars'));
    expect(lastOf(SHOPS, CUT, picked('bars', 'heat', [10, 20]), ran('link', { table: 'by_day', def: correlation('total', 'total') }))).toEqual(uses('table:by_day'));
  });

  it('is a pick on a layer only for the table of that layer', () => {
    expect(lastOf(SHOPS, picked('map~sales', 'cups', [1, 5]), ran('link', { def: correlation('cups', 'heat') }))).toEqual(uses('selection:map~sales'));
    expect(lastOf(SHOPS, BUSIEST, picked('map~sales', 'cups', [1, 5]), overBusy)).toEqual(uses('table:busy'));
  });

  it('is a pick on two columns only where the table has both', () => {
    const both = picked('bars', 'heat × cups', [[10, 20], [1, 5]], { kind: 'cell', fields: ['heat', 'cups'] });
    const definitionWith = (columns: object): DashboardDef => ({ ...SHOPS, data: { ...SHOPS.data, shops: { rows: [columns] as never } } });
    const overShops = ran('link', { table: 'shops', def: correlation('cups', 'cups') });
    expect(lastOf(definitionWith({ heat: 1, cups: 1 }), both, overShops)).toEqual(uses('selection:bars'));
    expect(lastOf(definitionWith({ cups: 1 }), both, overShops)).toEqual(uses());
  });

  it('is not known where nobody says whether the table has the column: the pick is named, and a sentence says so', () => {
    expect(lastOf(SHOPS, picked('bars', 'cups', [1, 5]), ran('link', { table: 'shops', def: correlation('id', 'id') }))).toEqual({ keys: ['selection:bars'], says: [mayReach('bars', 'shops', 'cups')], marks: ['silent'] });
    // on the table it was made on the column was there, or the pick would not have landed
    expect(lastOf(SHOPS, picked('map~shops', 'size', [1, 5]), ran('link', { table: 'shops', def: correlation('id', 'id') }))).toEqual(uses('selection:map~shops'));
    expect(lastOf(SHOPS, BUSIEST, picked('map~busy', 'size', [1, 5]), overBusy)).toEqual(uses('table:busy', 'selection:map~busy'));
  });

  it('is not known either where the pick is on a column that is not there any more, on the rows it was made on', () => {
    const gone = 'The pick on "bars" is on column "size". As far as this definition and the steps before it say, table "sales" has no such column at this step, so nobody can say here whether the pick narrowed its rows.';
    const onSize = picked('bars', 'size', [1, 5]);
    expect(lastOf(SHOPS, onSize, ran('link', { def: correlation('heat', 'cups') }))).toEqual({ keys: ['selection:bars'], says: [gone], marks: ['silent'] });
    // a table that never had it was never narrowed by it
    const shops = { rows: [{ id: 'n' }] };
    expect(lastOf({ ...SHOPS, data: { ...SHOPS.data, shops } }, onSize, ran('link', { table: 'shops', def: correlation('id', 'id') }))).toEqual(uses());
  });

  it('is asked again where a step made that table anew after the pick', () => {
    const half = ran('half', { table: 'busy', def: formula('half', 'cups / 2', 'busy') });
    const onHalf = picked('map~busy', 'half', [1, 5]);
    expect(lastOf(SHOPS, BUSIEST, half, onHalf, overBusy)).toEqual(uses('table:busy', 'selection:map~busy', 'column:busy:half'));
    expect(lastOf(SHOPS, BUSIEST, half, onHalf, BUSIEST, overBusy)).toEqual({ keys: ['table:busy', 'selection:map~busy'], says: [mayReach('map~busy', 'busy', 'half')], marks: ['silent'] });
  });
});

describe('a column on a table whose rows a step made', () => {
  const about = (viewId: string, ...columns: readonly string[]) => said(viewId, { text: 'What we saw', author: { kind: 'human', by: 'Kim' }, basis: { columns } });
  const carry = (source: string, from: string) => ({ viewId: `link:${source}:point→bars`, field: 'response', value: { source, kind: 'point', target: 'bars', response: 'filter', mapping: [{ from, to: 'cups' }] } });

  it('leads to that step too: words, a link and an axis name one', () => {
    for (const names of [about, carry]) {
      expect(lastOf(SHOPS, CUT, names('map~cut', 'total'))).toEqual(uses('table:by_day'));
      expect(lastOf(SHOPS, BUSIEST, names('map~busy', 'cups'))).toEqual(uses('table:busy'));
      expect(lastOf(SHOPS, BUSIEST, ran('half', { table: 'busy', def: formula('half', 'cups / 2', 'busy') }), names('map~busy', 'half'))).toEqual(uses('table:busy', 'column:busy:half'));
    }
    expect(lastOf({ ...SHOPS, defaultTable: 'busy' }, BUSIEST, { viewId: 'encoding:bars', field: 'x', value: 'cups' })).toEqual(uses('table:busy'));
  });

  it('is nowhere where no step made the table: words say so. A link does not, because its door does not ask', () => {
    expect(lastOf(SHOPS, about('map~cut', 'total'))).toEqual({ keys: [], says: ['The definition has no table "by_day", and no step of this path made one.'], marks: ['silent'] });
    expect(lastOf(SHOPS, carry('map~cut', 'total'))).toEqual(uses());
  });
});

describe('a table that nobody knows', () => {
  const over = ran('link', { table: 'by_day', def: correlation('total', 'total') });

  it('is said to be nowhere, or to be one that a step may have made', () => {
    expect(lastOf(SHOPS, over)).toEqual({ keys: [], says: ['The definition has no table "by_day", and no step of this path made one.'], marks: ['silent'] });
    const { says } = lastOf(SHOPS, LATER_KIND, over);
    expect(says[0]).toBe('The definition has no table "by_day". A step before this one may have made it: one of them does not say what it made.');
  });
});

describe('after a step that does not say what it made', () => {
  const OLDER_CODE = ran('own');
  const link = ran('link', { def: correlation('twice', 'rank') });
  const again = 'After the step that made column "twice" of table "sales", another one may have made it again: that one does not say which columns it made.';
  const unnamed = 'The definition does not name column "rank" of table "sales". A step before this one may have made it: one of them does not say which columns it made.';

  it('a later one says of each column whether it may be from there', () => {
    expect(lastOf(SHOPS, DOUBLE, OLDER_CODE, link)).toEqual({ keys: ['column:sales:twice'], says: [again, unnamed], marks: ['silent'] });
    expect(lastOf(SHOPS, OLDER_CODE, DOUBLE, link)).toEqual({ keys: ['column:sales:twice'], says: [unnamed], marks: ['silent'] });
    expect(lastOf(SHOPS, DOUBLE, link)).toEqual(uses('column:sales:twice'));
  });

  it('a later one says of a table whether it may be from there', () => {
    const says = ['After the step that made table "by_day", another one may have made it again: that one does not say what it made.'];
    expect(lastOf(SHOPS, CUT, LATER_KIND, ran('sum', { table: 'by_day', def: correlation('total', 'total') }))).toEqual({ keys: ['table:by_day'], says, marks: ['silent'] });
  });

  it('a pick on such a column may have narrowed the rows of any table', () => {
    const { keys, says } = lastOf(SHOPS, OLDER_CODE, picked('bars', 'rank', [1, 5]), ran('link', { def: correlation('heat', 'cups') }));
    expect({ keys, says }).toEqual({ keys: ['selection:bars'], says: [unnamed] });
  });
});
