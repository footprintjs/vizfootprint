/**
 * A window act in words (`./windowWords.ts`), through the one owner of commit
 * words (`commitWords`) and of act sentences (`actSentence`).
 */
import { describe, expect, it } from 'vitest';
import { quoted } from '../../../prose/quoted.js';
import { userCause, windowSession } from '../../viewWindow.fixture.js';
import { actSentence } from './actSentence.js';
import { commitWords } from './commitWords.js';
import { windowViewOf, windowWords } from './windowWords.js';

const commit = (value: unknown, viewId = 'layout:window:scatter', field = 'window') => ({ viewId, kind: 'point' as const, field, value });

describe('windowWords', () => {
  it.each([
    ['one channel', '{"x":{"field":"price","lo":60,"hi":80}}', 'showing x (price) from 60 to 80 on scatter; nothing is filtered'],
    ['two channels', '{"x":{"field":"price","lo":60,"hi":80},"y":{"field":"rating","lo":2.5,"hi":3}}', 'showing x (price) from 60 to 80 and y (rating) from 2.5 to 3 on scatter; nothing is filtered'],
    ['a narrow window keeps its digits', '{"x":{"field":"price","lo":60.00012,"hi":60.00019}}', 'showing x (price) from 60.0001 to 60.0002 on scatter; nothing is filtered'],
    ['dates', '{"x":{"field":"day","lo":"2020-01-05","hi":"2020-01-15"}}', 'showing x (day) from 2020-01-05 to 2020-01-15 on scatter; nothing is filtered'],
    ['the whole range', '{}', 'showing the whole range of scatter again; nothing is filtered'],
    ['a value it cannot read', 'zoomed', 'a window on scatter (a value these words cannot say)'],
    ['a value that is not text', 42, 'a window on scatter (a value these words cannot say)'],
  ])('%s', (_name, value, words) => {
    expect(windowWords(commit(value))).toBe(words);
    expect(commitWords(commit(value))).toBe(words);
  });

  it('names the view by its label when the caller gives labels, and by its id otherwise', () => {
    const c = commit('{"x":{"field":"price","lo":60,"hi":80}}');
    expect(windowWords(c, undefined, { scatter: 'Price and rating' })).toBe('showing x (price) from 60 to 80 on Price and rating; nothing is filtered');
    expect(windowWords(c, undefined, { other: 'Other' })).toContain('on scatter;');
    expect(windowWords(c, undefined, null as never)).toContain('on scatter;');
  });

  it('in the commit log, a labelled view is named as a labelled chart is, and only once', () => {
    const c = commit('{"x":{"field":"price","lo":60,"hi":80}}');
    expect(commitWords(c, undefined, { labels: { scatter: 'Price and rating' } })).toBe('showing x (price) from 60 to 80 on "Price and rating"; nothing is filtered');
    expect(commitWords(c, undefined, { labels: { other: 'Other' } })).toBe('showing x (price) from 60 to 80 on scatter; nothing is filtered');
  });

  it('prints outside text through the caller’s strategy', () => {
    const c = commit('{"x":{"field":"pr\\"ice","lo":"2020-01-01","hi":"2020-02-01"}}', 'layout:window:sc"at');
    expect(windowWords(c, quoted)).toBe(`showing x (${quoted('pr"ice')}) from ${quoted('2020-01-01')} to ${quoted('2020-02-01')} on ${quoted('sc"at')}; nothing is filtered`);
    expect(windowWords(c, 'not a function' as never)).toContain('on sc"at;');
  });

  it('is not a window commit unless the id and the prop are a window’s', () => {
    expect(windowWords(commit('{}', 'layout:dashboard', 'window'))).toBeUndefined();
    expect(windowWords(commit('{}', 'layout:window:scatter', 'preset'))).toBeUndefined();
    expect(windowWords(commit('{}', 'layout:window:', 'window'))).toBeUndefined();
    expect(windowWords(null as never)).toBeUndefined();
    expect(windowViewOf(7, 'window')).toBeUndefined();
    expect(commitWords(commit('grid', 'layout:dashboard', 'preset'))).toBe('preset = grid');
  });

  it('a recorded window act reads the same in the history sentence', async () => {
    const s = windowSession();
    const res = await s.dispatch({ verb: 'navigate', viewId: 'trend', window: { x: ['2020-01-05', '2020-01-15'] }, cause: userCause() });
    const c = res.ok ? res.commit! : undefined;
    expect(commitWords(c!)).toBe('showing x (day) from 2020-01-05 to 2020-01-15 on trend; nothing is filtered');
    expect(actSentence({ kind: 'navigate', by: 'user', viewId: c!.viewId, field: c!.field, value: c!.value }))
      .toBe('user: showing x (day) from 2020-01-05 to 2020-01-15 on trend; nothing is filtered');
  });
});
