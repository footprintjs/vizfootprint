import { describe, expect, it } from 'vitest';
import { serializeLog } from '../log/index.js';
import { logOf, picked, ran, said } from './logs.coverage.helpers.js';
import { pathOf } from './path.js';
import { SessionRecordError } from './types.js';

/** `s1` with two paths from it: `s2`, and `s3` with `s4`. */
const LOG = logOf(
  picked('bars', 'day', 'Mon'),
  picked('dots', 'cups', [1, 5]),
  picked('dots', 'cups', [6, 9], { parent: 's1', cause: { requestedBy: 'agent', computedBy: 'agent', intent: 'The busy hours first, please' } }),
  ran('link'),
);
const idsOf = (to?: string | null): readonly string[] => pathOf(LOG, to).steps.map(({ id }) => id);

describe('the steps of one path', () => {
  it('lead to the last step of the log, or to the step that is asked for', () => {
    expect(idsOf()).toEqual(['select#1', 'filter#3', 'analyze#4']);
    expect(idsOf('s4')).toEqual(idsOf());
    expect(idsOf('s3')).toEqual(['select#1', 'filter#3']);
    expect(idsOf('s2')).toEqual(['select#1', 'filter#2']);
  });

  it('are none before the first step, and none in an empty log', () => {
    expect(idsOf(null)).toEqual([]);
    expect(pathOf([], undefined).steps).toEqual([]);
  });

  it('are the commits, each with the words that name a path born there', () => {
    const { steps } = pathOf(LOG, undefined);
    expect(steps.map(({ commit }) => commit.id)).toEqual(['s1', 's3', 's4']);
    expect(steps.map(({ name }) => name)).toEqual(['day-mon', 'the-busy-hours-first', 'analysis']);
  });

  it('are numbered by their place in the log, whatever the ids of the commits look like', () => {
    const [first, second] = logOf(picked('bars', 'day', 'Mon'), picked('bars', 'day', 'Tue'));
    const { steps } = pathOf([{ ...first!, id: 's9' }, { ...second!, id: 'opened: 2', parent: 's9' }], 'opened: 2');
    expect(steps.map(({ id }) => id)).toEqual(['select#1', 'select#2']);
  });

  it.each([
    ['select', picked('bars', 'day', 'Mon')],
    ['filter', picked('bars', 'cups', [1, 5])],
    ['analyze', ran('link')],
    ['annotate', { viewId: 'annotation:kim', field: 's1', value: 'look here' }],
    ['reencode', { viewId: 'encoding:bars', field: 'x', value: 'day' }],
    ['link', { viewId: 'link:bars:point→dots', field: 'response', value: null }],
    ['describe', said('bars', null)],
    ['navigate', { viewId: 'layout:dashboard', field: 'columns', value: '2' }],
    // these two come from no verb: an assistant's chart, and a bookmark, which only an older version wrote into the log
    ['chart', { viewId: 'chart:one', field: '__chart__', value: '{}' }],
    ['bookmark', { viewId: 'bookmark:1', field: '__bookmark__', value: 'the start' }],
  ])('are named by what they are: %s', (verb, step) => {
    expect(pathOf(logOf(step), undefined).steps).toMatchObject([{ verb, id: `${verb}#1` }]);
  });

  it('know every commit of the log by its name, also one of another path', () => {
    const path = pathOf(LOG, 's2');
    expect(['s1', 's3', 's4'].map((id) => path.isCommit(id))).toEqual([true, true, true]);
    expect(path.isCommit('bars')).toBe(false);
  });
});

describe('a log that is no log', () => {
  it('is refused in words', () => {
    const [first, second] = LOG;
    expect(() => pathOf('{ not a log', undefined)).toThrow(new SessionRecordError('the log is not JSON'));
    expect(() => pathOf('{}', undefined)).toThrow(/^vizfootprint record: .+/);
    expect(() => pathOf([{ ...first!, kind: 'some' }], undefined)).toThrow(SessionRecordError);
    expect(() => pathOf([second!], undefined)).toThrow(/s1/); // its parent is not in the log
    expect(() => pathOf([second!, first!], undefined)).toThrow(new SessionRecordError('commit "s2" stands before its parent "s1", so this log is not in the order in which its steps landed'));
    expect(() => pathOf(LOG, 's17')).toThrow(new SessionRecordError('the log has no commit "s17", so no path ends there'));
  });

  it('may be the text that a page saved', () => {
    expect(pathOf(serializeLog(LOG), 's3').steps).toEqual(pathOf(LOG, 's3').steps);
  });
});
