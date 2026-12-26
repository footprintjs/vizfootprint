import { describe, expect, it } from 'vitest';
import { CUT, DOUBLE, lastOf, picked, ran, said, SHOPS, uses, correlation } from '../logs.coverage.helpers.js';

const KIM = { kind: 'human', by: 'Kim' };
const words = (more: object = {}) => ({ text: 'Cups by day', author: KIM, ...more });
const at = (commit: string) => ({ span: [0, 4], commit });
const open = (...says: readonly string[]) => ({ keys: [], says, marks: ['silent'] });
const MONDAY = picked('bars', 'day', 'Mon');
const OVERWRITTEN = 'It names commit "s1". Later steps have set or cleared all that this record holds of it, so the way back does not lead to it.';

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

  it('say of older code only what this record holds of it: the columns that it made may still be there', () => {
    const older = ran('mine');
    expect(lastOf(SHOPS, older, said('dots', words({ refs: [at('s1')] })))).toEqual(uses('analysis:mine'));
    expect(lastOf(SHOPS, older, ran('mine', { def: correlation('heat', 'cups') }), said('dots', words({ refs: [at('s1')] })))).toEqual(open(OVERWRITTEN));
    // …and a step whose column it may have made again is still the one that the words name
    expect(lastOf(SHOPS, DOUBLE, ran('double', { def: correlation('heat', 'cups') }), older, said('dots', words({ refs: [at('s1')] })))).toEqual(uses('column:sales:twice'));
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

});

describe('a person’s edit of an assistant’s words', () => {
  const about = (column: string) => ({ columns: [column] });
  const byAssistant = (column: string) => words({ author: { kind: 'agent', model: 'm' }, basis: about(column) });
  const edit = (from?: object) => words({ author: { kind: 'humanEdited', by: 'Kim' }, ...(from === undefined ? {} : { basis: { ...about('day'), editedFrom: from } }) });
  const OTHERS = 'It is a person\'s edit of other words, and nothing shows that those stand there at this step.';

  it('stands on the words there while they have the basis that it keeps, and so does an edit of the edit', () => {
    expect(lastOf(SHOPS, said('bars', byAssistant('cups')), said('bars', edit(about('cups'))))).toEqual(uses('prose:bars:title'));
    expect(lastOf(SHOPS, said('bars', byAssistant('cups')), said('bars', edit(about('cups'))), said('bars', edit(about('cups'))))).toEqual(uses('prose:bars:title'));
    // …also where the definition declares them
    const declared = { ...SHOPS, prose: [{ viewId: 'bars', slots: { title: byAssistant('cups') } }] } as typeof SHOPS;
    expect(lastOf(declared, said('bars', edit(about('cups'))))).toEqual(uses('prose:bars:title'));
  });

  it('says so where nothing shows that those words stand there: somebody brought it to another path', () => {
    expect(lastOf(SHOPS, said('bars', edit(about('cups'))))).toEqual(open(OTHERS));
    expect(lastOf(SHOPS, said('bars', byAssistant('day')), said('bars', edit(about('cups'))))).toEqual(open(OTHERS));
    expect(lastOf(SHOPS, said('bars', words()), said('bars', edit(about('cups'))))).toEqual(open(OTHERS));
    expect(lastOf(SHOPS, said('dots', byAssistant('cups')), said('bars', edit(about('cups'))))).toEqual(open(OTHERS));
    // …and where it keeps no basis at all
    for (const before of [[], [said('bars', words())], [said('bars', byAssistant('cups'))]]) expect(lastOf(SHOPS, ...before, said('bars', edit()))).toEqual(open(OTHERS));
  });

  it('stands on the words beside it where it is a draft itself', () => {
    const draft = said('bars', { record: edit(about('cups')), status: 'open', by: 'agent' }, { field: 'title:proposal' });
    expect(lastOf(SHOPS, said('bars', byAssistant('cups')), draft)).toEqual(uses('prose:bars:title'));
    expect(lastOf(SHOPS, draft)).toEqual(open(OTHERS));
  });
});

describe('a draft beside the words', () => {
  const draft = said('bars', { record: words({ refs: [at('s1')] }), status: 'open', by: 'agent' }, { field: 'title:proposal' });

  it('stands on what its words name', () => {
    expect(lastOf(SHOPS, MONDAY, draft)).toEqual(uses('selection:bars'));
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

  it('may be a chart that this definition lacks. What else the words name is there all the same, but not the axes and columns of that chart', () => {
    const missing = 'The definition has no chart "pie", and this step is about it.';
    const basis = { filters: { bars: { kind: 'point', field: 'day', value: 'Mon' } }, encodings: { x: 'day' }, columns: ['rain'], analysisId: 'double' };
    expect(lastOf(SHOPS, MONDAY, DOUBLE, said('pie', words({ basis })))).toEqual({ keys: ['selection:bars', 'analysis:double'], says: [missing], marks: ['silent'] });
    for (const named of [{ encodings: basis.encodings }, { columns: basis.columns }]) expect(lastOf(SHOPS, said('pie', words({ basis: named })))).toEqual({ keys: [], says: [missing], marks: ['silent'] });
    // where they name neither, nothing is missing
    expect(lastOf(SHOPS, MONDAY, said('pie', words({ refs: [at('s1')], basis: { encodings: {}, filters: basis.filters } })))).toEqual({ keys: ['selection:bars'], says: [missing], marks: [] });
    expect(lastOf(SHOPS, MONDAY, said('pie', words()), said('pie', null))).toEqual({ keys: [], says: [missing], marks: [] });
  });
});

describe('words that are taken back', () => {
  it('stand on nothing', () => {
    expect(lastOf(SHOPS, CUT, said('bars', words()), said('bars', null))).toEqual(uses());
  });
});
