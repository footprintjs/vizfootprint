/**
 * The time bar's words: the writer of a step (person, agent, system, or not
 * recorded — never a person by default), the slider's value text, a tick's
 * hover text, how far the step in view is behind now, and why Present is off.
 */
import { describe, expect, it } from 'vitest';
import { timeTravelModel, type ExploreModel } from '../history/model.js';
import { RAIL_KEYS_HINT, flagTitle, presentOffWords, stepPlaceWords, stepValueText, tickTitle, whereWords, writerWords } from './railWords.js';
import type { CommitView } from '../adapter/types.js';

const commit = (id: string, parent: string | null, actor: string, intent?: string): CommitView =>
  ({ id, parent, viewId: 'v', kind: 'point', field: 'f', value: id, actor, label: `select ${id}`, ...(intent !== undefined ? { intent } : {}) }) as unknown as CommitView;
const LINE = [commit('c1', null, 'user'), commit('c2', 'c1', 'agent', 'narrow it'), commit('c3', 'c2', 'system'), commit('c4', 'c3', 'mystery')];
const at = (cursor: string | null, extra: Partial<Parameters<typeof timeTravelModel>[0]> = {}): ExploreModel => timeTravelModel({ commits: LINE, head: 'c4', cursor, ...extra }).explore;

describe('writerWords', () => {
  it('says each writer, and an unrecorded one as unrecorded', () => {
    expect(['person', 'agent', 'system', 'unknown'].map((w) => writerWords(w as never))).toEqual(['by a person', 'by an agent', 'by the system', 'writer not recorded']);
  });
});

describe('stepValueText — the slider’s value, in words', () => {
  it('the step, its place, who wrote it and what it was; bookmarks by name; now', () => {
    expect(stepValueText(at('c2'))).toBe('Step 2 of 4, by an agent: select c2');
    expect(stepValueText(at('c4'))).toBe('Step 4 of 4, writer not recorded: select c4, now');
    const flagged = at('c1', { bookmarks: [{ label: 'start', commitId: 'c1', ts: 1, by: 'user', madeAt: '' }, { label: 'again', commitId: 'c1', ts: 2, by: 'user', madeAt: '' }] });
    expect(stepValueText(flagged)).toBe('Step 1 of 4, by a person: select c1, bookmarked “start”, “again”');
  });

  it('no step in view, and why when the record says why', () => {
    expect(stepValueText(at(null))).toBe('No step in view');
    expect(stepValueText(at('gone'))).toBe('No step in view: the cursor is not among the recorded steps');
  });
});

describe('a step this rail leaves out', () => {
  /** The rail leaves these commits out, the way a host leaves out its own bookkeeping. */
  const without = (cursor: string, ...ids: string[]): ExploreModel => at(cursor, { skip: (c) => ids.includes(c.id) });

  it('is said by the last step it comes after, on the bar and in the slider’s value', () => {
    const after = without('c3', 'c3');
    expect(stepPlaceWords(after)).toBe('After 2');
    expect(stepValueText(after)).toBe('After step 2 of 3. The current step is hidden on this rail');
  });

  it('or by the first step, when none comes before it', () => {
    const before = without('c1', 'c1');
    expect(stepPlaceWords(before)).toBe('Before 1');
    expect(stepValueText(before)).toBe('Before step 1 of 3. The current step is hidden on this rail');
  });

  it('says only that it is hidden when every step is', () => {
    expect(stepValueText(without('c1', 'c1', 'c2', 'c3', 'c4'))).toBe('The current step is hidden on this rail');
  });
});

describe('stepPlaceWords — the step in view, in two words, read on into “of 4”', () => {
  it('the step, or that there is none', () => {
    expect(stepPlaceWords(at('c2'))).toBe('Step 2');
    expect(stepPlaceWords(at(null))).toBe('No step');
    expect(stepPlaceWords(at('gone'))).toBe('No step');
  });
});

describe('tickTitle — a tick’s hover text', () => {
  it('the place, the writer, the commit, the intent, the flags and now', () => {
    const bars = at('c2', { bookmarks: [{ label: 'here', commitId: 'c3', ts: 1, by: 'user', madeAt: '' }] }).bars;
    expect(bars.map(tickTitle)).toEqual([
      'Step 1 · by a person · #c1 select c1',
      'Step 2 · by an agent · #c2 select c2 · narrow it',
      'Step 3 · by the system · #c3 select c3 · ⚑ here',
      'Step 4 · writer not recorded · #c4 select c4 · now',
    ]);
  });
});

describe('flagTitle — a flag’s hover text', () => {
  it('names every bookmark on the step and the commit they name', () => {
    const bookmarks = [
      { label: 'here', commitId: 'c3', ts: 1, by: 'user' as const, madeAt: '' },
      { label: 'again', commitId: 'c3', ts: 2, by: 'user' as const, madeAt: '' },
    ];
    expect(flagTitle(at('c2', { bookmarks }).bars[2]!)).toBe('Bookmarked at #c3: “here”, “again”');
  });
});

describe('whereWords — how far behind now', () => {
  it('says nothing unless the session says the step in view is in the past', () => {
    expect(whereWords(at('c1'), false)).toBe(null);
  });

  it('counts the steps when the model could, one and many', () => {
    expect(whereWords(at('c3'), true)).toBe('1 step behind now');
    expect(whereWords(at('c1'), true)).toBe('3 steps behind now');
  });

  it('says no number when none could be counted on this rail', () => {
    expect(whereWords(at('gone'), true)).toBe('Viewing the past');
    expect(whereWords(at('c4'), true)).toBe('Viewing the past');
  });
});

describe('presentOffWords — why Present is off', () => {
  it('nothing when there is a bookmark to present; else name one, or switch to the path that has them', () => {
    expect(presentOffWords(2, 0)).toBe(null);
    expect(presentOffWords(0, 0)).toBe('Name a bookmark first: the bookmarks are the slides.');
    expect(presentOffWords(0, 3)).toBe('Your bookmarks are on another path: switch to it to present them.');
  });
});

it('the keys hint names every key the rail answers', () => {
  for (const words of ['Left or Down goes back one step', 'Right or Up goes forward one step', 'Page Up and Page Down 10 steps', 'Home and End']) expect(RAIL_KEYS_HINT).toContain(words);
});
