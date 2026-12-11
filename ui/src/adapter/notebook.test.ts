/**
 * THE NOTEBOOK — every note on the head's lineage, whatever step is in view.
 *
 * | case                                              | `notes` (at the cursor) | `notebook`                                  |
 * |---------------------------------------------------|-------------------------|---------------------------------------------|
 * | the cursor at the head                            | every note              | every note, none after the cursor           |
 * | seek back before a note was written               | the note leaves         | the note stays, `afterCursor: true`         |
 * | seek back between a note's first words and an edit| the earlier words       | the head's words, `afterCursor: true`       |
 * | a note whose every slot was taken away            | absent                  | absent                                      |
 * | the cursor on another path                        | that path's notes       | the head's notes, after the cursor          |
 * | a record with no text or no author, another slot  | —                       | not a note's words                          |
 * | a slot taken away after the step in view          | the slot still shown    | `at` = the taking away, `afterCursor: true` |
 */
import { describe, expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { makeDashboardDef, SAMPLE_ROWS } from '../../../src/session/dashboard.fixture.js';
import { NOTES_RAW, noteRec, rec } from '../story/notes.fixture.js';
import { notebookOf, notesAt, rememberedNotebook } from './notebook.js';
import { createSessionView, mapPollState, sessionSource } from './sessionView.js';

const at = (cursor: string) => mapPollState({ ...NOTES_RAW, cursor });

describe('notebook — the notes on the head’s lineage, read off the log by the library’s fold', () => {
  it('lists every note standing at the head, oldest first, with the commit that wrote its words', () => {
    const book = at('13').notebook!;
    expect(book.map((n) => [n.id, n.at, n.afterCursor, n.words.map((w) => `${w.slot}@${w.commitId}`)])).toEqual([
      ['n1', '13', false, ['title@13', 'caption@4']],
      ['n2', '6', false, ['caption@6']],
      ['n3', '7', false, ['caption@7']],
      ['n4', '10', false, ['caption@10']],
    ]); // n5 was taken away at 12: its commits stay, the note does not
    expect(book[0]!.words[1]).toEqual({ slot: 'caption', text: 'Casual leads from the first pick.', author: { kind: 'agent', model: 'm-7' }, refs: [{ span: [0, 6], commit: '1', label: 'Casual' }], commitId: '4' });
    // a cited bookmark or saved selection is named as this same read holds it; one the read does not hold is left as stored
    expect(book[3]!.words[0]!.refs!.map((r) => r.named)).toEqual(['coastal', undefined, undefined]);
    expect(book[1]!.words[0]!.refs![0]!.named).toBe('Start');
  });

  it('a slot taken away is a write: the note is marked after the step that still shows the slot', () => {
    const log = {
      defaultTable: 'data',
      records: [
        rec('1', null, 'bar', 'category', 'A', 'pick a'),
        noteRec('2', '1', 'n', 'title', { text: 'T', author: { kind: 'human' } }),
        noteRec('3', '2', 'n', 'caption', { text: 'words', author: { kind: 'human' } }),
        rec('4', '3', 'bar', 'category', 'B', 'pick b'),
        noteRec('5', '4', 'n', 'title', null),
      ],
      bookmarks: [],
      head: '5',
      cursor: '4',
      paths: { current: 'main', detachedAt: null, list: [{ name: 'main', tip: '5', steps: 5, lastTs: 5, active: true }] },
    } as const;
    expect(mapPollState(log as never).notebook!.map((n) => [n.id, n.at, n.afterCursor, n.words.map((w) => w.slot)])).toEqual([['n', '5', true, ['caption']]]);
    expect(notebookOf(mapPollState(log as never).commits, '5', '5').map((n) => [n.at, n.afterCursor])).toEqual([['5', false]]);
  });

  it('marks the words written after the step in view, and keeps them on the list', () => {
    expect(at('6').notebook!.map((n) => [n.id, n.afterCursor])).toEqual([
      ['n1', true], // its caption (4) stands at 6, but the words listed were finished at 13
      ['n2', false],
      ['n3', true],
      ['n4', true],
    ]);
    expect(at('x1').notebook!.every((n) => n.afterCursor)).toBe(true); // the cursor on the side path holds none of them
  });

  it('reads only a note’s title and caption, and only records with words and an author', () => {
    const odd = mapPollState({
      defaultTable: 'data',
      records: [
        rec('1', null, 'bar', 'category', 'A'),
        noteRec('2', '1', 'a', 'caption', { text: 42, author: { kind: 'human' } }),
        noteRec('3', '2', 'b', 'caption', { text: 'no author' }),
        noteRec('4', '3', 'c', 'caption', { text: 'unknown author', author: { kind: 'robot' } }),
        rec('5', '4', 'prose:note:d', 'altShort', { text: 'not a note slot', author: { kind: 'human' } }),
        rec('6', '5', 'prose:dashboard', 'caption', { text: 'the dashboard’s', author: { kind: 'human' } }),
        rec('7', '6', 'prose:note:bad id', 'caption', { text: 'not a note id', author: { kind: 'human' } }),
        noteRec('8', '7', 'e', 'caption', { text: 'kept', author: { kind: 'human', by: 7, model: null, at: '2026-01-01' } }),
      ],
      head: '8',
      cursor: '8',
    });
    expect(odd.notebook).toEqual([{ id: 'e', words: [{ slot: 'caption', text: 'kept', author: { kind: 'human', at: '2026-01-01' }, commitId: '8' }], at: '8', afterCursor: false }]);
  });

  it('is empty on an empty log, and the fold is the same for any tip', () => {
    expect(mapPollState({ defaultTable: 'data', records: [] }).notebook).toEqual([]);
    expect(notebookOf([], null, null)).toEqual([]);
    expect(notesAt(mapPollState(NOTES_RAW).commits, 'x1')).toEqual([]); // the side path holds no note
  });
});

describe('notebook — a real session', () => {
  it('a note written after the step in view stays on the list while `notes` drops it', async () => {
    const dash = buildDashboard({ ...makeDashboardDef(), data: { data: { source: { format: 'rows', via: 'inline', at: SAMPLE_ROWS } } } });
    const session = dash.createSession();
    const view = createSessionView(sessionSource(session), { as: 'user' });
    const cause = { requestedBy: 'user', computedBy: 'user' } as const;
    const picked = await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause });
    const pick = picked.ok ? picked.commit!.id : '';
    const written = await view.describe('note:n1', 'caption', { text: 'Formal leads.', author: { kind: 'agent', model: 'm-3' }, basis: { filters: {} }, refs: [{ span: [0, 6], commit: pick }] });
    expect(written).toEqual({ ok: true });
    await view.refresh();
    expect(view.getState().notes!.map((n) => n.id)).toEqual(['n1']);
    expect(view.getState().notebook!.map((n) => [n.id, n.afterCursor])).toEqual([['n1', false]]);

    await view.seek(pick); // back to the step the note cites
    expect(view.getState().notes).toEqual([]);
    const [listed] = view.getState().notebook!;
    expect(listed).toMatchObject({ id: 'n1', afterCursor: true, words: [{ slot: 'caption', text: 'Formal leads.', author: { kind: 'agent', model: 'm-3' } }] });
    expect(listed!.at).toBe(session.log.records[session.log.records.length - 1]!.id);
    view.dispose();
  });
});

describe('rememberedNotebook — the notebook is folded once per log change, not once per state build', () => {
  /** A poll's copy of the log: new objects every time, as the wire hands them over. */
  const polled = (raw = NOTES_RAW) => mapPollState(structuredClone(raw)).commits;

  it('counts the folds: equal logs and heads fold once; another cursor only re-marks; a changed log folds again', () => {
    const fold = vi.fn(notesAt);
    const read = rememberedNotebook(fold);
    const first = read(polled(), '13', '13');
    expect(read(polled(), '13', '13')).toBe(first); // the same answer, not a copy of it
    expect(fold).toHaveBeenCalledTimes(1);
    expect(read(polled(), '13', '6').map((n) => [n.id, n.afterCursor])).toEqual([['n1', true], ['n2', false], ['n3', true], ['n4', true]]);
    expect(fold).toHaveBeenCalledTimes(1); // a seek re-marks; it does not fold
    expect(read(polled(), '12', '12').map((n) => n.id)).toEqual(['n1', 'n2', 'n3', 'n4']); // another head folds again
    expect(fold).toHaveBeenCalledTimes(2);
    // a note's record changed under the same ids: folded again, and the answer says the new words
    const edited = { ...NOTES_RAW, records: NOTES_RAW.records.map((r) => (r.id === '7' ? { ...r, value: { text: 'Formal is wide.', author: { kind: 'human' } } } : r)) };
    expect(read(polled(edited), '12', '12')[2]!.words[0]!.text).toBe('Formal is wide.');
    expect(fold).toHaveBeenCalledTimes(3);
    // a commit appended, a parent moved, a commit's lane changed: each folds again
    const appended = { ...NOTES_RAW, records: [...NOTES_RAW.records, rec('14', '13', 'bar', 'category', 'Z')] };
    read(polled(appended), '12', '12');
    const moved = { ...appended, records: appended.records.map((r) => (r.id === '14' ? { ...r, parent: '12' } : r)) };
    read(polled(moved), '12', '12');
    const laned = { ...moved, records: moved.records.map((r) => (r.id === '14' ? { ...r, viewId: 'prose:note:z' } : r)) };
    read(polled(laned), '12', '12');
    const renamed = { ...laned, records: laned.records.map((r) => (r.id === '14' ? { ...r, id: '15' } : r)) };
    read(polled(renamed), '12', '12');
    expect(fold).toHaveBeenCalledTimes(7);
    // it answers what `notebookOf` answers
    expect(read(polled(), '13', '4')).toEqual(notebookOf(polled(), '13', '4'));
  });

  it('a view reads its notebook through its remembered reader, and answers as before', async () => {
    const session = buildDashboard({ ...makeDashboardDef(), data: { data: { source: { format: 'rows', via: 'inline', at: SAMPLE_ROWS } } } }).createSession();
    const view = createSessionView(sessionSource(session), { as: 'user' });
    const pick = await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause: { requestedBy: 'user', computedBy: 'user' } });
    await view.describe('note:n1', 'caption', { text: 'Formal leads.', author: { kind: 'human' }, refs: [{ span: [0, 6], commit: pick.ok ? pick.commit!.id : '' }] });
    await view.refresh();
    const before = view.getState().notebook!;
    await view.refresh();
    // the same notes, read from the remembered fold: equal words, the same note records underneath
    expect(view.getState().notebook).toEqual(before);
    expect(view.getState().notebook!.map((n) => n.at)).toEqual(before.map((n) => n.at));
  });
});
