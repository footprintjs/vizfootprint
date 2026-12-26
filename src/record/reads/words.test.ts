import { describe, expect, it } from 'vitest';
import { CUT, DOUBLE, lastOf, picked, ran, said, SHOPS, uses, correlation } from '../logs.coverage.helpers.js';

const KIM = { kind: 'human', by: 'Kim' };
const words = (more: object = {}) => ({ text: 'Cups by day', author: KIM, ...more });
const at = (commit: string) => ({ span: [0, 4], commit });
const open = (...says: readonly string[]) => ({ keys: [], says, marks: ['silent'] });
const MONDAY = picked('bars', 'day', 'Mon');
const OVERWRITTEN = 'It names commit "s1". Later steps have set or cleared the same things since, so the way back does not lead to it.';

describe('words that name a step', () => {
  it('stand on what that step wrote', () => {
    expect(lastOf(SHOPS, DOUBLE, MONDAY, said('dots', words({ refs: [at('s1'), at('s2')] })))).toEqual(uses('analysis:double', 'selection:bars'));
  });

  it('stand on what of it is left: a record leads back by keys, and each key to its last step', () => {
    const later = ran('double', { def: undefined, lands: [] });
    expect(lastOf(SHOPS, DOUBLE, later, said('dots', words({ refs: [at('s1')] })))).toEqual(uses('column:sales:twice'));
    expect(lastOf(SHOPS, MONDAY, picked('bars', 'day', 'Tue'), said('dots', words({ refs: [at('s1')] })))).toEqual(open(OVERWRITTEN));
    // a clear sets nothing, and somebody may have picked again since
    expect(lastOf(SHOPS, picked('dots', 'day', 'Mon'), picked('dots', 'day', null), picked('dots', 'day', 'Tue'), said('dots', words({ refs: [at('s2')] })))).toEqual(open(OVERWRITTEN.replace('s1', 's2')));
  });

  it('say so where that step changed nothing that a record holds', () => {
    const arranged = { viewId: 'layout:dashboard', field: 'columns', value: '2' };
    for (const step of [arranged, picked('pie', 'day', 'Mon'), picked('bars', 'pValue', 'x'), picked('bars', 'pValue', null)]) {
      expect(lastOf(SHOPS, step, said('dots', words({ refs: [at('s1')] })))).toEqual(open('It names commit "s1". That step changed nothing that this record holds, so the way back does not lead to it.'));
    }
  });

  it('say so where it is no earlier step of this path', () => {
    const log = [MONDAY, DOUBLE, said('dots', words({ refs: [at('s2'), at('s17')] }), { parent: 's1' })];
    expect(lastOf(SHOPS, ...log)).toEqual(open('It names commit "s2", which is no earlier step of this path.', 'It names commit "s17", which is no earlier step of this path.'));
  });

  it('follow a bookmark to the step that it stood at, where the commit says which', () => {
    const marked = words({ refs: [{ span: [0, 4], bookmark: 'b1' }] });
    expect(lastOf(SHOPS, MONDAY, said('dots', marked, { bookmarkTargets: { b1: 's1' } }))).toEqual(uses('selection:bars'));
    expect(lastOf(SHOPS, MONDAY, said('dots', marked))).toEqual(open('It names the bookmark "b1", and its commit does not say at which step the bookmark stood.'));
  });

  it('do not lead to a saved selection, which no log holds', () => {
    expect(lastOf(SHOPS, MONDAY, said('dots', words({ refs: [{ span: [0, 4], saved: 'weekend' }] })))).toEqual(open('It names the saved selection "weekend". Saved selections are kept beside the log.'));
  });
});

describe('what words were written against', () => {
  it('counts while the same still stands there: a pick, an axis, a column, a calculation', () => {
    const basis = { filters: { bars: { value: 'Mon' }, dots: {} }, encodings: { x: 'day' }, columns: ['twice', 'cups'], analysisId: 'link' };
    const link = ran('link', { def: correlation('heat', 'cups') });
    const { keys, says } = lastOf(SHOPS, DOUBLE, MONDAY, link, said('bars', words({ basis: { ...basis, filters: { bars: { kind: 'point', field: 'day', value: 'Mon' }, dots: {} } } })));
    expect({ keys, says }).toEqual({ keys: ['selection:bars', 'encoding:bars:x', 'column:sales:twice', 'analysis:link'], says: [] });
  });

  it('is said to be another one where it is', () => {
    const basis = { filters: { bars: { kind: 'point', field: 'day', value: 'Tue' }, dots: { kind: 'point', field: 'day', value: 'Mon' } }, encodings: { x: 'heat', size: 'cups' }, analysisId: 'link' };
    expect(lastOf(SHOPS, MONDAY, said('bars', words({ basis })))).toEqual(open(
      'It was written against a pick on "bars" that is not the one in force at this step.',
      'It was written against a pick on "dots" that is not the one in force at this step.',
      'It was written against "heat" on "x", and that is not the column there at this step.',
      'It was written against "cups" on "size", and that is not the column there at this step.',
      'It was written against the calculation "link", which no step of this path had run.',
    ));
  });

  it('is said to be nowhere where it is a column that nobody has here', () => {
    const on = (subject: string) => said(subject, words({ basis: { columns: ['rain', 'cups'] } }));
    expect(lastOf(SHOPS, on('bars'))).toEqual(open('As far as this definition and the steps before it say, table "sales" has no column "rain" at this step.'));
    // …and nothing is said where the definition does not name every column of the table
    expect(lastOf(SHOPS, on('map~shops'))).toEqual(uses());
  });

  it('is the words before them, where a person edited an assistant’s', () => {
    const edited = words({ author: { kind: 'humanEdited', by: 'Kim' }, basis: { editedFrom: { columns: ['cups'] } } });
    expect(lastOf(SHOPS, said('bars', words()), said('bars', edited))).toEqual(uses('prose:bars:title'));
    expect(lastOf(SHOPS, said('bars', edited))).toEqual(uses());
  });
});

describe('a draft beside the words', () => {
  const draft = said('bars', { record: words({ refs: [at('s1')] }), status: 'open', by: 'agent' }, { field: 'title:proposal' });

  it('stands on what its words name', () => {
    expect(lastOf(SHOPS, MONDAY, draft)).toEqual(uses('selection:bars'));
  });

  it('stands on the words that it was made from, which are beside it', () => {
    const edited = words({ author: { kind: 'humanEdited', by: 'Kim' }, basis: { editedFrom: { columns: ['cups'] } } });
    expect(lastOf(SHOPS, said('bars', words()), said('bars', { record: edited, status: 'open', by: 'agent' }, { field: 'title:proposal' }))).toEqual(uses('prose:bars:title'));
  });

  it('is what a yes and a no stand on', () => {
    const declined = said('bars', { record: words(), status: 'declined', proposal: 's2', by: 'agent', reason: 'not yet' }, { field: 'title:proposal' });
    expect(lastOf(SHOPS, MONDAY, draft, declined)).toEqual(uses('prose:bars:title:proposal'));
    expect(lastOf(SHOPS, MONDAY, draft, said('bars', words({ author: { ...KIM, acceptedFrom: 's2', acceptedBy: 'Kim' } })))).toEqual(uses('prose:bars:title:proposal'));
  });
});

describe('the subject of words', () => {
  it('is a chart, the dashboard or a note', () => {
    for (const subject of ['bars', 'dashboard', 'note:n1']) expect(lastOf(SHOPS, MONDAY, said(subject, words({ refs: [at('s1')] })))).toEqual(uses('selection:bars'));
  });

  it('is a chart that this definition lacks', () => {
    expect(lastOf(SHOPS, MONDAY, said('pie', words({ refs: [at('s1')] })))).toEqual({ keys: [], says: ['The definition has no chart "pie", so a session shows nothing of this step.'], marks: [] });
  });
});

describe('words that are taken back', () => {
  it('stand on nothing', () => {
    expect(lastOf(SHOPS, CUT, said('bars', words()), said('bars', null))).toEqual(uses());
  });
});
