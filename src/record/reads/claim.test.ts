import { describe, expect, it } from 'vitest';
import type { DashboardDef } from '../../def/index.js';
import { CUT, SHOPS, lastOf, picked, ran, said, uses, correlation, type HandStep } from '../logs.coverage.helpers.js';

/** Words that say how many rows there were at a step. */
const ROWS = { measure: 'rows', value: 3, table: 'sales' };
const count = (commit: string, claim: unknown = ROWS, text = 'Three days were warm'): HandStep =>
  said('dots', { text, author: { kind: 'human', by: 'Kim' }, refs: [{ span: [0, 5], commit, claim }] });
const [MONDAY, WARM] = [picked('bars', 'day', 'Mon'), picked('dots', 'heat', [10, 20])];
const LINK = ran('link', { def: correlation('heat', 'cups') });
const gone = (viewId: string, commit: string) => `It states a number of rows at commit "${commit}". Later steps have set or cleared the pick on "${viewId}" that was in force there, so the way back does not lead to it.`;

describe('a number of rows that words state of a step', () => {
  it('stands on every pick that was in force there', () => {
    expect(lastOf(SHOPS, MONDAY, WARM, count('s2'))).toEqual(uses('selection:dots', 'selection:bars'));
    expect(lastOf(SHOPS, MONDAY, WARM, LINK, count('s3'))).toEqual(uses('analysis:link', 'selection:bars', 'selection:dots'));
  });

  it('does not stand on a pick that came later, or was gone by then', () => {
    expect(lastOf(SHOPS, MONDAY, WARM, count('s1'))).toEqual(uses('selection:bars'));
    expect(lastOf(SHOPS, MONDAY, picked('bars', 'day', null), LINK, count('s3'))).toEqual(uses('analysis:link'));
  });

  it('says which of them the way back does not lead to, because the pick there is another one now', () => {
    for (const later of [picked('bars', 'day', 'Tue'), picked('bars', 'day', null)]) {
      expect(lastOf(SHOPS, MONDAY, WARM, later, count('s2'))).toEqual({ keys: ['selection:dots'], says: [gone('bars', 's2')], marks: ['silent'] });
    }
    // the pick of the step itself is said once
    expect(lastOf(SHOPS, MONDAY, picked('bars', 'day', 'Tue'), count('s1')).says).toEqual(['It names commit "s1". Later steps have set or cleared all that this record holds of it, so the way back does not lead to it.']);
  });

  it('stands on the step that made the table, where one had', () => {
    const cups = { measure: 'rows', value: 3, table: 'by_day' };
    expect(lastOf(SHOPS, CUT, MONDAY, count('s2', cups))).toEqual(uses('selection:bars', 'table:by_day'));
    const says = ['It states a number of rows of table "by_day" at commit "s2". A later step made the rows of that table, so the way back does not lead to what was there.'];
    expect(lastOf(SHOPS, CUT, MONDAY, CUT, count('s2', cups))).toEqual({ keys: ['selection:bars'], says, marks: ['silent'] });
    expect(lastOf(SHOPS, MONDAY, count('s1', cups))).toEqual({ keys: ['selection:bars'], says: ['The definition has no table "by_day", and no step of this path made one.'], marks: ['silent'] });
  });

  it('may leave out the table where there is only one', () => {
    const one = { data: { sales: SHOPS.data['sales']! }, actors: SHOPS.actors } as DashboardDef;
    const bare = { measure: 'rows', value: 3 };
    expect(lastOf(one, MONDAY, WARM, count('s2', bare))).toEqual(uses('selection:dots', 'selection:bars'));
    const filled = { ...one, data: { sales: { columns: { day: {} }, filledBy: 'fill' } } };
    expect(lastOf(filled, ran('fill', { lands: [] }), MONDAY, count('s2', bare))).toEqual(uses('selection:bars', 'table:sales'));
  });

  it('is not read where no session reads one: then the words stand on that step alone', () => {
    const ofNoTable = { measure: 'rows', value: 3 }; // and there are several
    for (const claim of [ofNoTable, 'three', { ...ROWS, measure: 'sum' }, { ...ROWS, value: -1 }]) {
      expect(lastOf(SHOPS, MONDAY, WARM, count('s2', claim))).toEqual(uses('selection:dots'));
    }
    expect(lastOf(SHOPS, MONDAY, WARM, count('s2', ROWS, '14 days were warm'))).toEqual(uses('selection:dots')); // the words say 14
  });

  it('is about no step of this path where the words name none', () => {
    expect(lastOf(SHOPS, MONDAY, count('s9'))).toEqual({ keys: [], says: ['It names commit "s9", which is no earlier step of this path.'], marks: ['silent'] });
  });
});
