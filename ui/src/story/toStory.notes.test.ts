/**
 * THE NOTES ARE TOLD — a notebook becomes a story.
 *
 * The case table (where each note of `notes.fixture.ts` is told, and why):
 *
 * | note | cites                                             | told at                     | beat                         |
 * |------|---------------------------------------------------|-----------------------------|------------------------------|
 * | n1   | commit 1 (on the path); a title added at 13       | 1 (the last moment cited)   | its own, before any bookmark |
 * | n2   | bookmark b1 (names 2)                             | 2                           | joins bookmark "Start"       |
 * | n3   | nothing                                           | 7 (written)                 | its own                      |
 * | n4   | a saved selection, a side commit, a bookmark gone | 10 (no moment on the path)  | its own, past the last bookmark |
 * | n5   | (taken away at 12)                                | not told                    | —                            |
 */
import { describe, expect, it } from 'vitest';
import { mapPollState } from '../adapter/sessionView.js';
import type { RawPollState } from '../adapter/sessionView.js';
import { storyBody, toStory } from './index.js';
import { NOTES_RAW, noteRec, rec } from './notes.fixture.js';

const post = toStory(mapPollState(NOTES_RAW));

/** A log of `records` on one main path ending at the last of them, with the bookmarks given. */
const logOf = (records: RawPollState['records'], bookmarks: RawPollState['bookmarks'] = []): RawPollState => {
  const tip = records[records.length - 1]!.id;
  return { defaultTable: 'data', records, bookmarks, head: tip, paths: { current: 'main', detachedAt: null, list: [{ name: 'main', tip, steps: records.length, lastTs: records.length, active: true }] } };
};

describe('toStory — the notes are told beside the moment they describe', () => {
  it('each note is told at the last moment its refs cite on the lineage, else where it was written; a bookmark’s moment is that bookmark’s beat', () => {
    expect(post.sections.map((s) => [s.key, s.label, s.heading])).toEqual([
      ['note-1-big-orders', 'Note', 'Big orders'],
      ['bookmark-1-start', 'Bookmark 1', 'Start'],
      ['note-2-a-note-by-a-person', 'Note', 'A note by a person'],
      ['bookmark-2-end', 'Bookmark 2', 'End'],
      ['note-3-a-note-by-the-analyst-model-m-7-edited-by-ada', 'Note', 'A note by the analyst (model m-7), edited by Ada'],
    ]);
    expect(post.bookmarks.map((b) => [b.index, b.at, b.commitId, b.kind, b.notes?.map((n) => n.id), b.steps.map((s) => s.commitId)])).toEqual([
      [0, '1', null, 'notes', ['n1'], ['1']],
      [1, '2', '3', undefined, ['n2'], ['2']],
      [2, '7', null, 'notes', ['n3'], ['5']], // writing a note is told by the note, not by a step as well
      [3, '8', '9', undefined, undefined, ['8']],
      [4, '10', null, 'notes', ['n4'], []],
    ]);
    expect(post.meta).toMatchObject({ bookmarkCount: 2, noteCount: 4, tip: '13' }); // n5 was taken away before the tip: not told
  });

  it('a note carries its words, its author in words, the commit that wrote them, and its refs landed by the one rule', () => {
    expect(post.bookmarks[0]!.notes![0]).toEqual({
      id: 'n1',
      words: { title: 'Big orders', caption: 'Casual leads from the first pick.' },
      author: { kind: 'agent', model: 'm-7' },
      byline: 'by the analyst, model m-7',
      written: '13', // the title came last; the note is still told at the moment it cites
      refs: [{ slot: 'caption', span: [0, 6], commit: '1', label: 'Casual', at: { section: 'note-1-big-orders', step: 0 } }],
    });
    expect(post.bookmarks[1]!.notes![0]).toMatchObject({ byline: 'by Ada', refs: [{ bookmark: 'b1', at: { section: 'bookmark-1-start' } }] });
    expect(post.bookmarks[2]!.notes![0]).toEqual({ id: 'n3', words: { caption: 'Formal is thin.' }, author: { kind: 'human' }, byline: 'by a person', written: '7' });
    expect(post.bookmarks[4]!.notes![0]).toMatchObject({
      byline: "the analyst's words, edited by Ada, model m-7",
      refs: [{ slot: 'caption', span: [0, 7], saved: 'p1', label: 'coastal' }], // a saved selection stands at no moment: no position
      dropped: [
        { slot: 'caption', span: [13, 17], commit: 'x1', label: 'side', reason: 'off-path' },
        { slot: 'caption', span: [22, 30], bookmark: 'b9', label: 'gone', reason: 'not-held' },
      ],
    });
    // a note's refs are its own: the sections carry only the dashboard's words' refs
    expect(post.sections.every((s) => s.refs === undefined && s.dropped === undefined)).toBe(true);
  });

  it('the body quotes each note under its beat’s steps, with its byline, and says which kind of beat came before', () => {
    expect(post.bodyMd).toBe(
      [
        '<!--section:note-1-big-orders-->',
        'How we got here:',
        '',
        '- pick casual',
        '',
        '> **Big orders**',
        '>',
        '> Casual leads from the first pick.',
        '>',
        '> — by the analyst, model m-7',
        '',
        '<!--section:bookmark-1-start-->',
        'Since the previous note:',
        '',
        '- pick blue',
        '',
        '> Blue held at the start.',
        '>',
        '> — by Ada',
        '',
        '<!--section:note-2-a-note-by-a-person-->',
        'Since the previous bookmark:',
        '',
        '- pick formal',
        '',
        '> Formal is thin.',
        '>',
        '> — by a person',
        '',
        '<!--section:bookmark-2-end-->',
        'Since the previous note:',
        '',
        '- pick L',
        '',
        '<!--section:note-3-a-note-by-the-analyst-model-m-7-edited-by-ada-->',
        '> Coastal, the side and the gone one.',
        '>',
        "> — the analyst's words, edited by Ada, model m-7",
        '',
      ].join('\n'),
    );
    // a page that draws a section's words itself still gets the notes in the Markdown: they are not the section's words
    expect(storyBody(post.bookmarks, new Set(post.sections.map((s) => s.key)))).toBe(post.bodyMd);
    // a page that draws a section's NOTES itself gets that section without them — its words and steps stay, every other section is untouched
    const without = storyBody(post.bookmarks, new Set(), new Set(['bookmark-1-start']));
    expect(without).toBe(post.bodyMd.replace('> Blue held at the start.\n>\n> — by Ada\n\n', ''));
    expect(storyBody(post.bookmarks, new Set(), new Set(post.sections.map((s) => s.key)))).not.toContain('> ');
  });

  it('a notes’ beat’s slide names its notes and no bookmark; a bookmark’s slide names the notes that joined it', () => {
    expect(post.deckSlides.map((s) => s.html.split('\n')[0])).toEqual([
      '<section class="vzf-slide" data-vzf-commit="1" data-vzf-notes="n1">',
      '<section class="vzf-slide" data-vzf-bookmark="1" data-vzf-commit="2" data-vzf-bookmark-commit="3" data-vzf-notes="n2">',
      '<section class="vzf-slide" data-vzf-commit="7" data-vzf-notes="n3">',
      '<section class="vzf-slide" data-vzf-bookmark="3" data-vzf-commit="8" data-vzf-bookmark-commit="9">',
      '<section class="vzf-slide" data-vzf-commit="10" data-vzf-notes="n4">',
    ]);
  });

  it('notes alone make a story', () => {
    const alone = toStory(mapPollState({ ...NOTES_RAW, bookmarks: [] }));
    expect(alone.sections.map((s) => s.key)).toEqual(['note-1-big-orders', 'note-2-a-note-by-ada', 'note-3-a-note-by-a-person', 'note-4-a-note-by-the-analyst-model-m-7-edited-by-ada']);
    expect(alone.meta).toMatchObject({ bookmarkCount: 0, noteCount: 4 });
    // n2's bookmark is no longer held: the note is told where it was written, and its ref is named as dropped
    expect(alone.bookmarks[1]).toMatchObject({ at: '6', notes: [{ id: 'n2', dropped: [{ bookmark: 'b1', reason: 'not-held' }] }] });
    expect(alone.bodyMd.split('\n')[1]).toBe('How we got here:');
    expect(alone.bodyMd).toContain('Since the previous note:');
  });

  it('the notes at one moment share one beat; at a moment two bookmarks name, they join the first', () => {
    const shared = logOf([
      rec('1', null, 'bar', 'category', 'A', 'pick a'),
      noteRec('2', '1', 'a', 'caption', { text: 'one', author: { kind: 'human' }, refs: [{ span: [0, 3], commit: '1' }] }),
      noteRec('3', '2', 'b', 'caption', { text: 'two', author: { kind: 'human' }, refs: [{ span: [0, 3], commit: '1' }] }),
      noteRec('4', '3', 'b', 'title', { text: 'Second', author: { kind: 'human' } }),
    ]);
    const together = toStory(mapPollState(shared));
    expect(together.sections).toEqual([{ key: 'note-1-second', label: 'Notes', heading: 'Second', slides: ['note-1-second'] }]);
    expect(together.bookmarks[0]!.notes!.map((n) => n.id)).toEqual(['a', 'b']);
    const untitled = toStory(mapPollState(logOf(shared.records.slice(0, 3))));
    // authors who gave no name are not known to be one person, nor two
    expect(untitled.sections[0]).toMatchObject({ label: 'Notes', heading: 'Notes whose authors gave no name' });

    const twice = logOf(
      [rec('1', null, 'bar', 'category', 'A', 'pick a'), rec('2', '1', 'bookmark:0', '__bookmark__', 'First'), rec('3', '2', 'bookmark:1', '__bookmark__', 'Second'), noteRec('4', '3', 'a', 'caption', { text: 'at one', author: { kind: 'human' }, refs: [{ span: [0, 2], commit: '1' }] })],
      [
        { id: 'b1', label: 'First', commitId: '2', at: '1', ts: 2, by: 'user', madeAt: '2026-01-01T00:00:00.000Z' },
        { id: 'b2', label: 'Second', commitId: '3', at: '1', ts: 3, by: 'user' as const, madeAt: '2026-01-01T00:00:00.000Z' },
      ],
    );
    const joined = toStory(mapPollState(twice));
    expect(joined.bookmarks.map((b) => [b.label, b.notes?.map((n) => n.id)])).toEqual([['First', ['a']], ['Second', undefined]]);
  });

  it('a note with a title only is told by its title’s author', () => {
    const titled = toStory(mapPollState(logOf([rec('1', null, 'bar', 'category', 'A', 'pick a'), noteRec('2', '1', 'a', 'title', { text: 'Just a title', author: { kind: 'agent' } }, 'agent')])));
    expect(titled.bookmarks[0]!.notes![0]).toEqual({ id: 'a', words: { title: 'Just a title' }, author: { kind: 'agent' }, byline: 'by the analyst', written: '2' });
    expect(titled.bodyMd).toContain('> **Just a title**\n>\n> — by the analyst\n');
    const symbols = toStory(mapPollState(logOf([rec('1', null, 'bar', 'category', 'A', 'pick a'), noteRec('2', '1', 'a', 'title', { text: '★★', author: { kind: 'human' } })])));
    expect(symbols.sections[0]).toMatchObject({ key: 'note-1-untitled', heading: '★★' }); // a title with nothing a key can spell keys as untitled
  });

  it('a note is told where its links point: the act of naming a bookmark belongs to that bookmark’s beat', () => {
    const records = [
      rec('1', null, 'bar', 'category', 'A', 'pick a'),
      rec('2', '1', 'bar', 'category', 'B', 'pick b'),
      rec('3', '2', 'bookmark:0', '__bookmark__', 'Start'),
      rec('4', '3', 'bar', 'category', 'C', 'pick c'),
      noteRec('5', '4', 'n', 'caption', { text: 'named', author: { kind: 'human' }, refs: [{ span: [0, 5], commit: '3' }] }),
    ];
    const b1 = { id: 'b1', label: 'Start', commitId: '3', at: '2', ts: 3, by: 'user' as const, madeAt: '2026-01-01T00:00:00.000Z' };
    const told = toStory(mapPollState(logOf(records, [b1])));
    expect(told.bookmarks.map((b) => [b.key, b.notes?.map((n) => n.id)])).toEqual([['bookmark-1-start', ['n']]]);
    expect(told.bookmarks[0]!.notes![0]!.refs![0]!.at).toEqual({ section: 'bookmark-1-start' }); // its link lands there too
    // two bookmarks at one moment: a note that names the second is told in the second's beat
    const b2 = { id: 'b2', label: 'Again', commitId: '4', at: '2', ts: 4, by: 'user' as const, madeAt: '2026-01-01T00:00:00.000Z' };
    const second = [...records.slice(0, 3), rec('4', '3', 'bookmark:1', '__bookmark__', 'Again'), noteRec('5', '4', 'n', 'caption', { text: 'again', author: { kind: 'human' }, refs: [{ span: [0, 5], bookmark: 'b2' }] })];
    expect(toStory(mapPollState(logOf(second, [b1, b2]))).bookmarks.map((b) => [b.label, b.notes?.map((n) => n.id)])).toEqual([['Start', undefined], ['Again', ['n']]]);
  });

  it('a link to the writing of a note lands where that note is told, not where on the path it was written', () => {
    const by = { kind: 'human' } as const;
    // n1 is written at 3 about moment 1; the caption at 4 cites that writing; n2 is written past every bookmark, about moment 2
    const records = [
      rec('1', null, 'bar', 'category', 'A', 'pick a'),
      rec('2', '1', 'bar', 'category', 'B', 'pick b'),
      noteRec('3', '2', 'n1', 'caption', { text: 'A leads.', author: by, refs: [{ span: [0, 1], commit: '1' }] }),
      rec('4', '3', 'prose:dashboard', 'caption', { text: 'As noted.', author: by, refs: [{ span: [3, 8], commit: '3' }, { span: [0, 2], commit: '7' }] }),
      rec('5', '4', 'bar', 'category', 'C', 'pick c'),
      rec('6', '5', 'bookmark:0', '__bookmark__', 'End'),
      noteRec('7', '6', 'n2', 'caption', { text: 'B follows.', author: by, refs: [{ span: [0, 1], commit: '2' }] }),
    ];
    const end = { id: 'b1', label: 'End', commitId: '6', at: '5', ts: 6, by: 'user' as const, madeAt: '2026-01-01T00:00:00.000Z' };
    const told = toStory(mapPollState(logOf(records, [end])));
    expect(told.sections.map((s) => s.key)).toEqual(['note-1-a-note-by-a-person', 'note-2-a-note-by-a-person', 'bookmark-1-end']);
    expect(told.sections[2]!.refs!.map((r) => [r.commit, r.at])).toEqual([
      ['3', { section: 'note-1-a-note-by-a-person' }], // written inside the bookmark's stretch, told sections before it
      ['7', { section: 'note-2-a-note-by-a-person' }], // written past the last beat, and still told
    ]);
    // a note the post does not tell has no section of its own: its writing is a step like any other
    const bare = toStory(mapPollState(logOf(records, [end])), { notes: false });
    expect(bare.sections[0]!.refs!.map((r) => [r.commit, r.at])).toEqual([['3', { section: 'bookmark-1-end', step: 2 }]]);
    expect(bare.sections[0]!.dropped!.map((r) => [r.commit, r.reason])).toEqual([['7', 'untold']]);
  });

  it('a slot taken away moves where an uncited note is told, and the commit that wrote it', () => {
    const told = toStory(
      mapPollState(
        logOf([
          rec('1', null, 'bar', 'category', 'A', 'pick a'),
          noteRec('2', '1', 'n', 'title', { text: 'T', author: { kind: 'human' } }),
          noteRec('3', '2', 'n', 'caption', { text: 'words', author: { kind: 'human' } }),
          rec('4', '3', 'bar', 'category', 'B', 'pick b'),
          noteRec('5', '4', 'n', 'title', null),
        ]),
      ),
    );
    expect(told.bookmarks.map((b) => [b.at, b.notes?.map((n) => [n.id, n.written, n.words])])).toEqual([['5', [['n', '5', { caption: 'words' }]]]]);
  });

  it('a title another author wrote is credited to them: the byline says each slot’s author', () => {
    const split = toStory(
      mapPollState(
        logOf([
          rec('1', null, 'bar', 'category', 'A', 'pick a'),
          noteRec('2', '1', 'n', 'title', { text: 'T', author: { kind: 'human', by: 'A' } }),
          noteRec('3', '2', 'n', 'caption', { text: 'words', author: { kind: 'agent', model: 'm' } }, 'agent'),
        ]),
      ),
    ).bookmarks[0]!.notes![0]!;
    expect([split.author, split.titleAuthor, split.byline]).toEqual([{ kind: 'agent', model: 'm' }, { kind: 'human', by: 'A' }, 'title by A; words by the analyst (model m)']);
    // the same author for both: one byline, no `titleAuthor`
    const same = toStory(
      mapPollState(logOf([rec('1', null, 'bar', 'category', 'A', 'pick a'), noteRec('2', '1', 'n', 'title', { text: 'T', author: { kind: 'human', by: 'A' } }), noteRec('3', '2', 'n', 'caption', { text: 'words', author: { kind: 'human', by: 'A' } })])),
    ).bookmarks[0]!.notes![0]!;
    expect([same.byline, 'titleAuthor' in same]).toEqual(['by A', false]);
  });

  it('a blank title is no title: not a heading, not a line of the quote', () => {
    const blank = (title: string) =>
      toStory(mapPollState(logOf([rec('1', null, 'bar', 'category', 'A', 'pick a'), noteRec('2', '1', 'n', 'title', { text: title, author: { kind: 'human', by: 'Sam' } }), noteRec('3', '2', 'n', 'caption', { text: 'words', author: { kind: 'human', by: 'Sam' } })])));
    for (const title of ['', '   ', '\n\t']) {
      const post = blank(title);
      expect([post.sections[0]!.heading, post.bookmarks[0]!.notes![0]!.words]).toEqual(['A note by Sam', { caption: 'words' }]);
      expect(post.bodyMd).not.toContain('****');
    }
    // a note whose only words are a blank title has nothing to tell
    const only = toStory(mapPollState(logOf([rec('1', null, 'bar', 'category', 'A', 'pick a'), noteRec('2', '1', 'n', 'title', { text: ' ', author: { kind: 'human' } })])));
    expect([only.sections.length, only.meta.noteCount]).toEqual([0, undefined]);
  });

  it('a beat whose notes have no title is headed by who wrote them, from the record’s author', () => {
    const at = (...notes: { readonly id: string; readonly author: Record<string, string> }[]) =>
      toStory(
        mapPollState(
          logOf([
            rec('1', null, 'bar', 'category', 'A', 'pick a'),
            ...notes.map((n, i) => noteRec(String(i + 2), String(i + 1), n.id, 'caption', { text: 'seen', author: n.author as never, refs: [{ span: [0, 4], commit: '1' }] })),
          ]),
        ),
      ).sections.map((s) => s.heading);
    const cases: [Parameters<typeof at>, string][] = [
      [[{ id: 'a', author: { kind: 'human', by: 'Sam' } }], 'A note by Sam'],
      [[{ id: 'a', author: { kind: 'human' } }], 'A note by a person'],
      [[{ id: 'a', author: { kind: 'agent' } }], 'A note by the analyst'],
      [[{ id: 'a', author: { kind: 'agent', model: 'm-7' } }], 'A note by the analyst (model m-7)'],
      [[{ id: 'a', author: { kind: 'derived' } }], 'A note by the library'],
      [[{ id: 'a', author: { kind: 'humanEdited', model: 'm-7' } }], 'A note by the analyst (model m-7), edited'],
      [[{ id: 'a', author: { kind: 'humanEdited', by: 'Ada' } }], 'A note by the analyst, edited by Ada'],
      [[{ id: 'a', author: { kind: 'human', by: 'Sam' } }, { id: 'b', author: { kind: 'human', by: 'Sam' } }], 'Notes by Sam'],
      [[{ id: 'a', author: { kind: 'human', by: 'Sam' } }, { id: 'b', author: { kind: 'agent', model: 'm-7' } }], 'Notes by Sam and the analyst (model m-7)'],
      [[{ id: 'a', author: { kind: 'human', by: 'Sam' } }, { id: 'b', author: { kind: 'human' } }, { id: 'c', author: { kind: 'derived' } }], 'Notes by Sam, a person and the library'],
      [[{ id: 'a', author: { kind: 'human' } }, { id: 'b', author: { kind: 'human', by: 'Ada' } }, { id: 'c', author: { kind: 'human' } }], 'Notes by Ada, and others whose authors gave no name'],
      [[{ id: 'a', author: { kind: 'human' } }, { id: 'b', author: { kind: 'human' } }], 'Notes whose authors gave no name'],
    ];
    for (const [notes, heading] of cases) expect(at(...notes)).toEqual([heading]);
  });

  it('nothing in a note can leave its quote or re-split the post', () => {
    const hostile = toStory(
      mapPollState(
        logOf([
          rec('1', null, 'bar', 'category', 'A', 'pick a'),
          noteRec('2', '1', 'a', 'caption', { text: 'line one\n<!--section:forged-->\n# a heading', author: { kind: 'human', by: 'Eve\n<!--section:also-->' } }),
          noteRec('3', '2', 'a', 'title', { text: 'Two\nlines', author: { kind: 'human' } }),
        ]),
      ),
    );
    const quoted = hostile.bodyMd.split('\n').slice(hostile.bodyMd.split('\n').indexOf('> **Two'));
    expect(quoted).toEqual(['> **Two', '> lines**', '>', '> line one', '> <\\!--section:forged-->', '> # a heading', '>', '> — title by a person; words by Eve', '> <\\!--section:also-->', '']);
    expect(hostile.bodyMd.match(/^<!--section:/gm)).toHaveLength(1);
    // every line ending CommonMark accepts ends a quoted line: a lone CR and CRLF too
    const ends = toStory(mapPollState(logOf([rec('1', null, 'bar', 'category', 'A', 'pick a'), noteRec('2', '1', 'a', 'caption', { text: 'ok\r# Forged heading\r\n- forged item', author: { kind: 'human', by: 'Eve\r# by' } })])));
    expect(ends.bodyMd.split('\n').slice(ends.bodyMd.split('\n').indexOf('> ok'))).toEqual(['> ok', '> # Forged heading', '> - forged item', '>', '> — by Eve', '> # by', '']);
  });

  it('`notes: false` tells the bookmarks alone', () => {
    const off = toStory(mapPollState(NOTES_RAW), { notes: false });
    expect(off.sections.map((s) => s.key)).toEqual(['bookmark-1-start', 'bookmark-2-end']);
    expect(off.meta.noteCount).toBeUndefined();
    expect(off.bookmarks.every((b) => b.notes === undefined && b.kind === undefined)).toBe(true);
  });
});
