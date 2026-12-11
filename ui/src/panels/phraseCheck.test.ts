/**
 * The words for a ref's check, read from what the session served and never
 * recomputed — table-driven, so a sibling case cannot drift from its row.
 */
import { describe, it, expect } from 'vitest';
import { NOT_CHECKED_REASONS } from 'vizfootprint/prose';
import { REASON_WORDS } from './reasonWords.js';
import { citedWords, phraseCheck } from './phraseCheck.js';
import type { ClaimCheckView, ProseRefView } from '../adapter/types.js';

describe('phraseCheck', () => {
  const rows: readonly [string, ProseRefView, ReturnType<typeof phraseCheck>][] = [
    ['a commit, no check', { span: [0, 1], commit: 's2' }, { linked: true, tone: 'quiet', position: 's2' }],
    ['a bookmark, no check: no position is known', { span: [0, 1], bookmark: 'b1' }, { linked: true, tone: 'quiet' }],
    ['a saved selection, no check', { span: [0, 1], saved: 'p1' }, { linked: true, tone: 'quiet' }],
    ['holds', { span: [0, 1], commit: 's2', check: { status: 'holds', recorded: 8, at: 's2' } }, { linked: true, tone: 'holds', sentence: 'holds at #s2', position: 's2' }],
    ['differs', { span: [0, 1], commit: 's2', check: { status: 'differs', recorded: 3, at: 's2' } }, { linked: true, tone: 'differs', sentence: 'record holds 3 at #s2', position: 's2' }],
    ['differs with no number served (by hand): no number is invented', { span: [0, 1], commit: 's2', check: { status: 'differs', at: 's2' } }, { linked: true, tone: 'differs', sentence: 'the record differs at #s2', position: 's2' }],
    ['a bookmark that cites its commit: its words name the commit, but it has no position of its own', { span: [0, 1], bookmark: 'b1', check: { status: 'cites', at: 's3' } }, { linked: true, tone: 'cites', sentence: 'cites #s3' }],
    ['a saved selection with a stray `at` (by hand): never a position', { span: [0, 1], saved: 'p1', check: { status: 'cites', at: 's3' } }, { linked: true, tone: 'cites', sentence: 'cites #s3' }],
    ['a saved selection cited: no position, so its name', { span: [0, 1], saved: 'p1', label: 'coastal', check: { status: 'cites' } }, { linked: true, tone: 'cites', sentence: 'cites saved selection "coastal"' }],
    ['a commit not held', { span: [0, 1], commit: 's9', check: { status: 'not-held' } }, { linked: false, tone: 'not-held', sentence: 'cited #s9, not held' }],
    ['a saved selection not held, with no name known: its kind beside its id, never the id alone', { span: [0, 1], saved: 'p4', check: { status: 'not-held' } }, { linked: false, tone: 'not-held', sentence: 'cited saved selection p4, not held' }],
    ['a bookmark not held, named by the name its ref carried', { span: [0, 1], bookmark: 'b4', label: 'Start', check: { status: 'not-held' } }, { linked: false, tone: 'not-held', sentence: 'cited bookmark "Start", not held' }],
    ['a commit off the path: a broken link', { span: [0, 1], commit: 's5', check: { status: 'off-branch', at: 's5' } }, { linked: false, tone: 'off-branch', sentence: 'cites #s5, on another path' }],
    ['a bookmark off the path: still a live seek (a bookmark is a named position on any path), its name and the path said', { span: [0, 1], bookmark: 'b2', named: 'Later', label: 'Old name', check: { status: 'off-branch', at: 's5' } }, { linked: true, tone: 'off-branch', sentence: 'bookmark "Later" is on another path' }],
    ['a bookmark off the path, no name known', { span: [0, 1], bookmark: 'b2', check: { status: 'off-branch' } }, { linked: true, tone: 'off-branch', sentence: 'bookmark b2 is on another path' }],
    ['not checked, a reason', { span: [0, 1], commit: 's2', check: { status: 'not-checked', at: 's2', reason: 'data-replaced' } }, { linked: true, tone: 'not-checked', sentence: 'not checked: the data was replaced since this point', position: 's2' }],
    ['not checked, no reason', { span: [0, 1], commit: 's2', check: { status: 'not-checked' } }, { linked: true, tone: 'not-checked', sentence: 'not checked', position: 's2' }],
  ];
  for (const [name, ref, want] of rows) it(name, () => expect(phraseCheck(ref)).toEqual(want));

  it('keeps an unrecognized reason private, including inherited property names', () => {
    for (const reason of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']) {
      const look = phraseCheck({ span: [0, 1], commit: 's2', check: { status: 'not-checked', reason } as unknown as ClaimCheckView });
      expect(look.sentence, reason).toBe('not checked: reason not stated');
    }
  });

  describe('echo: a `cites` sentence that would only repeat the phrase', () => {
    const cites: ProseRefView = { span: [0, 3], commit: 's2', check: { status: 'cites', at: 's2' } };
    it('a `#s2` that cites `#s2` is an echo', () => expect(phraseCheck(cites, '#s2').echo).toBe(true));
    it('other words citing it are not', () => {
      expect(phraseCheck(cites, 'the start').echo).toBeUndefined();
      expect(phraseCheck(cites, '#s3').echo).toBeUndefined();
      expect(phraseCheck(cites).echo).toBeUndefined();
    });
    const shown: readonly [string, ClaimCheckView, string][] = [
      ['holds', { status: 'holds', recorded: 8, at: 's2' }, '#s2'],
      ['differs', { status: 'differs', recorded: 3, at: 's2' }, '#s2'],
      ['not-checked', { status: 'not-checked', at: 's2' }, '#s2'],
      ['not-held', { status: 'not-held' }, '#s2'],
      ['off-branch, which says more than the commit', { status: 'off-branch', at: 's2' }, '#s2'],
    ];
    for (const [name, check, words] of shown) it(`${name} is always drawn`, () => expect(phraseCheck({ span: [0, 3], commit: 's2', check }, words).echo).toBeUndefined());
  });

  it('names every reason the session lists, and no other', () => {
    expect(Object.keys(REASON_WORDS).sort()).toEqual([...NOT_CHECKED_REASONS, 'count-refused', 'unstated'].sort());
  });

  it('names what a ref cites', () => {
    expect(citedWords({ span: [0, 1], commit: 's1' })).toBe('#s1');
    expect(citedWords({ span: [0, 1], bookmark: 'b1' })).toBe('bookmark b1');
    expect(citedWords({ span: [0, 1], bookmark: 'b1', label: 'Start' })).toBe('bookmark "Start"');
    expect(citedWords({ span: [0, 1], bookmark: 'b1', label: 'Start', named: 'Opening' })).toBe('bookmark "Opening"'); // the name the session holds now wins over the one the ref carried
    expect(citedWords({ span: [0, 1], saved: 'p1', label: '' })).toBe('saved selection p1');
    expect(citedWords({ span: [0, 1] })).toBe('bookmark');
  });
});
