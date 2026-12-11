// @vitest-environment jsdom
/**
 * The place that tells a person they are viewing the past says, too, when the
 * data moved since that point (`./notJudgedWords.ts`): the "n steps behind
 * now" chip's hover text and what a screen reader reads. One sentence per
 * table the session lists; nothing more when it lists none.
 */
import { describe, expect, it, afterEach } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { mapPollState, type RawPollState } from '../adapter/sessionView.js';
import { RawBar } from './rawBar.test.helper.js';
import { notJudgedSentence } from './notJudgedWords.js';

afterEach(cleanup);

const RAW: RawPollState = {
  records: [
    { id: 'r', parent: null, viewId: 'bar', kind: 'point', field: 'region', value: 'North', cause: { requestedBy: 'user' } },
    { id: 'a', parent: 'r', viewId: 'bar', kind: 'point', field: 'region', value: 'South', cause: { requestedBy: 'user' } },
  ],
  cursor: 'r',
  head: 'a',
  viewingPast: true,
};
const PAST = 'Viewing the past — act now (or step forward) to branch here.';
const REPLACED = 'Rows in "sales" are not judged here: the data was replaced since this point. The charts show today\'s rows.';
const UNKNOWN = 'Rows in "sales" are not judged here: this point does not record which data it saw. The charts show today\'s rows.';

describe('the past banner says when the data moved since this point', () => {
  it('the words, one per reason, each true wherever the session lists the table', () => {
    expect(notJudgedSentence({ table: 'sales', reason: 'data-replaced' })).toBe(REPLACED);
    expect(notJudgedSentence({ table: 'sales', reason: 'version-unknown' })).toBe(UNKNOWN);
  });

  const said = (container: HTMLElement): { title: string | null; spoken: string | null | undefined; shown: string | null | undefined } => {
    const mark = container.querySelector('[data-vzf="past-mark"]')!;
    return { title: mark.getAttribute('title'), spoken: mark.querySelector('.vzf-sr-only')?.textContent, shown: mark.firstChild?.textContent };
  };

  it('the chip adds the sentence, carried from the wire through the state, on hover and to a screen reader', () => {
    const state = mapPollState({ ...RAW, notJudged: [{ table: 'sales', reason: 'data-replaced' }] });
    const { container } = render(<RawBar commits={state.commits} cursor="r" head="a" viewingPast notJudged={state.notJudged} />);
    expect(said(container)).toEqual({ title: `${PAST} ${REPLACED}`, spoken: `${PAST} ${REPLACED}`, shown: '1 step behind now' });
  });

  it('an unfamiliar-version reason is said the same way', () => {
    const state = mapPollState(RAW);
    const { container } = render(<RawBar commits={state.commits} cursor="r" head="a" viewingPast notJudged={[{ table: 'sales', reason: 'version-unknown' }]} />);
    expect(said(container).title).toBe(`${PAST} ${UNKNOWN}`);
  });

  it('labels the 3.x version', () => {
    const state = mapPollState(RAW);
    const { container } = render(<RawBar commits={state.commits} cursor="r" head="a" viewingPast notJudged={[{ table: 'sales', reason: 'version-incomparable' }]} />);
    expect(said(container).spoken).toContain('3.x check and cannot be compared.');
  });

  it('with nothing listed the chip says exactly the past sentence', () => {
    const state = mapPollState(RAW);
    const { container } = render(<RawBar commits={state.commits} cursor="r" head="a" viewingPast notJudged={state.notJudged} />);
    expect(said(container).title).toBe(PAST);
  });
});
