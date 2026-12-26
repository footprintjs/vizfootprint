import { describe, expect, it } from 'vitest';
import { DOUBLE, formula, lastOf, ran, SHOPS, uses, type HandStep } from '../logs.coverage.helpers.js';

const noChart = (viewId: string) => `The definition has no chart "${viewId}", and this step is about it.`;
const noColumn = (name: string) => ({ keys: [], says: [`As far as this definition and the steps before it say, table "sales" has no column "${name}" at this step.`], marks: ['silent'] });

describe('a change of an axis', () => {
  const axis = (viewId: string, field: string, value: unknown): HandStep => ({ viewId: `encoding:${viewId}`, field, value });

  it('stands on the step that made the column it shows', () => {
    expect(lastOf(SHOPS, DOUBLE, axis('bars', 'y', 'twice'))).toEqual(uses('column:sales:twice'));
    expect(lastOf(SHOPS, DOUBLE, axis('bars', 'y', 'heat'))).toEqual(uses());
    expect(lastOf(SHOPS, DOUBLE, axis('bars', '*', { x: 'heat', y: 'twice' }))).toEqual(uses('column:sales:twice'));
  });

  it('is about the table of its layer', () => {
    const half = ran('half', { table: 'shops', def: formula('half', 'id', 'shops') });
    expect(lastOf(SHOPS, half, axis('map~shops', 'x', 'half'))).toEqual(uses('column:shops:half'));
    expect(lastOf(SHOPS, half, axis('map~sales', 'x', 'half'))).toEqual(noColumn('half'));
  });

  it('is to a column that nobody has here: the record says so', () => {
    expect(lastOf(SHOPS, axis('bars', '*', { x: 'heat', y: 'rain' }))).toEqual(noColumn('rain'));
    // …and says nothing where the definition does not name every column of the table
    expect(lastOf(SHOPS, axis('map~shops', 'x', 'size'))).toEqual(uses());
  });

  it('is of a chart that this definition lacks: nobody can say here which table its column is on', () => {
    expect(lastOf(SHOPS, DOUBLE, axis('pie', 'x', 'twice'))).toEqual({ keys: [], says: [noChart('pie')], marks: ['silent'] });
  });
});

describe('a change of a link', () => {
  const link = (value: object | null, id = 'bars:interval→dots'): HandStep => ({ viewId: `link:${id}`, field: 'response', value });

  it('stands on the columns that it carries a pick between, where steps made them', () => {
    const carrying = (...mapping: readonly { readonly from: string; readonly to: string }[]) => link({ source: 'bars', kind: 'interval', target: 'dots', response: 'filter', mapping });
    expect(lastOf(SHOPS, DOUBLE, carrying({ from: 'heat', to: 'twice' }))).toEqual(uses('column:sales:twice'));
    expect(lastOf(SHOPS, DOUBLE, carrying({ from: 'twice', to: 'cups' }, { from: 'nowhere', to: 'heat' }))).toEqual(uses('column:sales:twice'));
    expect(lastOf(SHOPS, DOUBLE, link({ source: 'map~shops', kind: 'interval', target: 'dots', response: 'filter', mapping: [{ from: 'twice', to: 'heat' }] }))).toEqual(uses());
  });

  it('names a column that older code may have made, or made again: the record says so', () => {
    const [older, to] = [ran('older'), (name: string) => link({ source: 'bars', kind: 'interval', target: 'dots', response: 'filter', mapping: [{ from: 'heat', to: name }] })];
    expect(lastOf(SHOPS, older, to('risk'))).toEqual({ keys: [], says: ['The definition does not name column "risk" of table "sales". A step before this one may have made it: one of them does not say which columns it made.'], marks: ['silent'] });
    expect(lastOf(SHOPS, DOUBLE, older, to('twice'))).toEqual({ keys: ['column:sales:twice'], says: ['After the step that made column "twice" of table "sales", another one may have made it again: that one does not say which columns it made.'], marks: ['silent'] });
  });

  it('stands on nothing where it names no column, and where it is taken back', () => {
    expect(lastOf(SHOPS, DOUBLE, link({ source: 'bars', kind: 'interval', target: 'dots', response: 'filter' }))).toEqual(uses());
    expect(lastOf(SHOPS, DOUBLE, link(null))).toEqual(uses());
  });

  it('is between charts of which this definition lacks one', () => {
    expect(lastOf(SHOPS, link({ source: 'pie', kind: 'interval', target: 'cake', response: 'filter' }, 'pie:interval→cake'))).toEqual({ keys: [], says: [noChart('pie'), noChart('cake')], marks: [] });
    // nobody can say which table that one is about, so only the columns of the other one count
    const both = (source: string, target: string) => lastOf(SHOPS, DOUBLE, link({ source, kind: 'interval', target, response: 'filter', mapping: [{ from: 'twice', to: 'heat' }] }, `${source}:interval→${target}`));
    expect(both('pie', 'bars')).toEqual({ keys: [], says: [noChart('pie')], marks: ['silent'] });
    expect(both('bars', 'pie')).toEqual({ keys: ['column:sales:twice'], says: [noChart('pie')], marks: ['silent'] });
  });
});

describe('a chart that an assistant proposed', () => {
  const chart = (value: unknown): HandStep => ({ viewId: 'chart:one', field: '__chart__', value });

  it('stands on the columns that its picture shows, where steps made them', () => {
    const spec = { mark: 'point', encoding: { x: { field: 'heat', type: 'quantitative' }, y: { field: 'twice', type: 'quantitative' } } };
    expect(lastOf(SHOPS, DOUBLE, chart(JSON.stringify({ spec, claim: 'they go together', authoredBy: 'agent' })))).toEqual(uses('column:sales:twice'));
  });

  it('shows a column that nobody has here: the record says so', () => {
    const spec = { mark: 'point', encoding: { x: { field: 'heat', type: 'quantitative' }, y: { field: 'rain', type: 'quantitative' } } };
    expect(lastOf(SHOPS, chart(JSON.stringify({ spec })))).toEqual(noColumn('rain'));
  });

  it('stands on nothing where its commit carries no picture', () => {
    for (const value of [{ id: 'one', table: 'sales', pValue: 1 }, 'no picture', 'null', '{}']) expect(lastOf(SHOPS, DOUBLE, chart(value))).toEqual(uses());
  });
});
