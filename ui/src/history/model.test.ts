import { describe, it, expect } from 'vitest';
import { mapPollState, type RawPollState } from '../adapter/sessionView.js';
import { stepWriter, timeTravelModel, timeTravelOf } from './model.js';
import { orderedBookmarks, currentBookmarkIndex } from './presentBookmark.js';

const at = { by: 'user' as const, madeAt: '2026-01-01T00:00:00.000Z' };
// r → a → b (head); a → c (a sibling leaf)
const RAW: RawPollState = {
  records: [
    { id: 'r', parent: null, viewId: 'scatter', kind: 'interval', field: 'price', value: [0, 100], cause: { requestedBy: 'user' } },
    { id: 'a', parent: 'r', viewId: 'bar', kind: 'point', field: 'category', value: 'Formal', cause: { requestedBy: 'agent', intent: 'narrow it' } },
    { id: 'b', parent: 'a', viewId: 'scatter', kind: 'interval', field: 'price', value: [40, 60], cause: { requestedBy: 'user' } },
    { id: 'c', parent: 'a', viewId: 'scatter', kind: 'interval', field: 'price', value: [70, 90], cause: { requestedBy: 'agent' } },
  ],
  bookmarks: [
    { label: 'start', commitId: 'r', ts: 10, ...at },
    { label: 'mid', commitId: 'b', ts: 20, ...at },
  ],
  branches: [
    { tip: 'b', length: 3, actor: 'user', active: true },
    { tip: 'c', length: 3, actor: 'agent', active: false },
  ],
  cursor: 'b',
  head: 'b',
};
const S = mapPollState(RAW);
const base = { commits: S.commits, head: S.head, bookmarks: S.bookmarks, pathCount: 2 };
const ids = (m: ReturnType<typeof timeTravelModel>): string[] => m.explore.bars.map((b) => b.id);
const marks = (m: ReturnType<typeof timeTravelModel>, key: 'cursor' | 'head' | 'ahead' | 'bookmarked'): string[] => m.explore.bars.filter((b) => b[key]).map((b) => b.id);

describe('timeTravelModel — explore', () => {
  it('draws the head lineage, root first, with the cursor, the head and the bookmarks marked', () => {
    const m = timeTravelModel({ ...base, cursor: 'b' });
    expect(ids(m)).toEqual(['r', 'a', 'b']);
    expect(marks(m, 'cursor')).toEqual(['b']);
    expect(marks(m, 'head')).toEqual(['b']);
    expect(marks(m, 'ahead')).toEqual([]);
    expect(marks(m, 'bookmarked')).toEqual(['r', 'b']);
    expect(m.explore.bars[1]).toMatchObject({ actor: 'agent', intent: 'narrow it' });
    expect('intent' in m.explore.bars[0]!).toBe(false);
    expect(m.cursorLabel).toBe(S.commits[2]!.label);
  });

  it('a cursor behind the head leaves the later bars ahead of it, and says where a step lands', () => {
    const m = timeTravelModel({ ...base, cursor: 'a' });
    expect(marks(m, 'ahead')).toEqual(['b']);
    expect(m.explore.back).toBe('r');
    // a has two children; the one on the head's lineage is the step forward
    expect(m.explore.forward).toBe('b');
  });

  it('follows the cursor onto another lane, keeps the path name off those bars, and reports it', () => {
    const m = timeTravelModel({ ...base, cursor: 'c', pathName: 'main' });
    expect(ids(m)).toEqual(['r', 'a', 'c']);
    expect(marks(m, 'cursor')).toEqual(['c']);
    expect(marks(m, 'head')).toEqual([]);
    expect(m.explore.coverage).toEqual({ shown: 3, total: 4, pathCount: 2, offLane: true, cursorMissing: false });
    expect(timeTravelModel({ ...base, cursor: 'b', pathName: 'main' }).explore.coverage.pathName).toBe('main');
  });

  it('an empty cursor id is no cursor: nothing is reported missing', () => {
    const m = timeTravelModel({ ...base, cursor: '' });
    expect(ids(m)).toEqual(['r', 'a', 'b']);
    expect(m.explore.coverage).toMatchObject({ offLane: false, cursorMissing: false });
  });

  it('an empty intent is no intent', () => {
    const commits = S.commits.map((c) => (c.id === 'a' ? { ...c, intent: '' } : c));
    expect('intent' in timeTravelModel({ ...base, commits, cursor: 'b' }).explore.bars[1]!).toBe(false);
  });

  it('no cursor: the head lineage, no bar marked as the cursor, nowhere to step', () => {
    const m = timeTravelModel({ ...base, cursor: null });
    expect(ids(m)).toEqual(['r', 'a', 'b']);
    expect(marks(m, 'cursor')).toEqual([]);
    expect(marks(m, 'ahead')).toEqual([]);
    expect([m.explore.back, m.explore.forward, m.cursorLabel]).toEqual([null, null, undefined]);
  });

  it('a cursor that is not in the log: the head lineage is still drawn, and the gap is stated', () => {
    const m = timeTravelModel({ ...base, cursor: 'gone' });
    expect(ids(m)).toEqual(['r', 'a', 'b']);
    expect(marks(m, 'cursor')).toEqual([]);
    expect(m.cursor).toBe('gone');
    expect('cursorLabel' in m).toBe(false);
    expect(m.explore.coverage).toMatchObject({ offLane: false, cursorMissing: true });
  });

  it('an empty log, and a log with no head, draw nothing and count what exists', () => {
    const empty = timeTravelModel({ commits: [], cursor: null, head: null });
    expect(empty.explore).toEqual({ bars: [], stop: null, at: null, behind: null, back: null, forward: null, coverage: { shown: 0, total: 0, pathCount: 0, offLane: false, cursorMissing: false } });
    expect(empty.present).toEqual({ stops: [], index: -1, exact: false, previous: null, next: null, elsewhere: 0 });
    expect(empty.suggestedBookmarkName).toBe('bookmark-1');
    const headless = timeTravelModel({ commits: S.commits, cursor: null, head: null });
    expect(headless.explore.coverage).toMatchObject({ shown: 0, total: 4 });
  });

  it('a parent cycle ends the lineage instead of looping', () => {
    const loop = [
      { ...S.commits[0]!, id: 'x', parent: 'y' },
      { ...S.commits[0]!, id: 'y', parent: 'x' },
    ];
    expect(ids(timeTravelModel({ commits: loop, cursor: 'x', head: 'x' }))).toEqual(['y', 'x']);
  });

  it('a bookmark with no commit, or an empty one, flags no bar', () => {
    const m = timeTravelModel({ ...base, cursor: 'b', bookmarks: [{ label: 'floating', commitId: null, ts: 1, ...at }, { label: 'blank', commitId: '', ts: 2, ...at }] });
    expect(marks(m, 'bookmarked')).toEqual([]);
    expect(m.suggestedBookmarkName).toBe('bookmark-3');
  });

  it('is pure: equal input gives an equal model and the input is untouched', () => {
    const input = Object.freeze({ ...base, cursor: 'a' });
    expect(timeTravelModel(input)).toEqual(timeTravelModel(input));
  });
});

describe('presentBookmark pure logic', () => {
  it('orders bookmarks by ts and drops null commitIds', () => {
    const ck = orderedBookmarks([...S.bookmarks, { label: 'floating', commitId: null, ts: 5, by: 'user' as const, madeAt: '2026-01-01T00:00:00.000Z' }]);
    expect(ck.map((c) => c.label)).toEqual(['start', 'mid']);
  });
  it('finds the exact bookmark, else the nearest ancestor bookmark, else -1', () => {
    expect(currentBookmarkIndex(S.bookmarks, S.commits, 'b')).toBe(1); // exact = mid
    expect(currentBookmarkIndex(S.bookmarks, S.commits, 'r')).toBe(0); // exact = start
    expect(currentBookmarkIndex(S.bookmarks, S.commits, 'a')).toBe(0); // a's nearest ancestor bookmark = start(r)
    expect(currentBookmarkIndex([], S.commits, 'b')).toBe(-1);
  });
});

describe('timeTravelModel — present', () => {
  it('orders the bookmarks along the presented lineage and marks the one the cursor stands on', () => {
    const m = timeTravelModel({ ...base, cursor: 'b' });
    expect(m.present.stops).toEqual([
      { target: 'r', commitId: 'r', label: 'start', current: false, position: 1, of: 2 },
      { target: 'b', commitId: 'b', label: 'mid', current: true, position: 2, of: 2 },
    ]);
    expect(m.present).toMatchObject({ index: 1, exact: true, previous: 'r', next: null });
  });

  it('between bookmarks the nearest one behind the cursor is current', () => {
    expect(timeTravelModel({ ...base, cursor: 'a' }).present).toMatchObject({ index: 0, exact: true, previous: null, next: 'b' });
  });

  it('a cursor with no bookmark at or behind it shows the first stop and says it is not exact', () => {
    const m = timeTravelModel({ ...base, cursor: 'a', bookmarks: [{ label: 'mid', commitId: 'b', ts: 20, ...at }] });
    expect(m.present).toMatchObject({ index: 0, exact: false, previous: null, next: null });
    expect(m.present.stops[0]!.current).toBe(true);
  });

  it('a bookmark seeks to the moment it NAMES, not to the act of naming it', () => {
    const m = timeTravelModel({ ...base, cursor: 'b', bookmarks: [{ label: 'named', commitId: 'b', at: 'a', ts: 1, ...at }] });
    expect(m.present.stops).toEqual([{ target: 'a', commitId: 'b', label: 'named', current: true, position: 1, of: 1 }]);
  });

  it('bookmarks off the presented lineage are not stops; with no head the cursor is the tip', () => {
    const off = timeTravelModel({ ...base, cursor: 'b', bookmarks: [{ label: 'elsewhere', commitId: 'c', ts: 1, ...at }] });
    expect(off.present.stops).toEqual([]);
    expect(off.present.elsewhere, 'the one bookmark belongs to another path\'s tour').toBe(1);
    const headless = timeTravelModel({ commits: S.commits, head: null, cursor: 'c', bookmarks: [{ label: 'elsewhere', commitId: 'c', ts: 1, ...at }] });
    expect(headless.present.stops.map((s) => s.label)).toEqual(['elsewhere']);
  });
});

describe('timeTravelModel — where the step in view stands, who wrote each step, the flags', () => {
  it('says the step in view by its place, counted from 1, and how far it is behind now', () => {
    expect(timeTravelModel({ ...base, cursor: 'b' }).explore).toMatchObject({ at: 3, behind: 0 });
    expect(timeTravelModel({ ...base, cursor: 'a' }).explore).toMatchObject({ at: 2, behind: 1 });
    expect(timeTravelModel({ ...base, cursor: 'r' }).explore).toMatchObject({ at: 1, behind: 2 });
  });

  it('counts nothing it cannot count on this rail: another lane, no cursor, a cursor not in the log, no head', () => {
    expect(timeTravelModel({ ...base, cursor: 'c' }).explore).toMatchObject({ at: 3, behind: null }); // now is on another lane
    expect(timeTravelModel({ ...base, cursor: null }).explore).toMatchObject({ at: null, behind: null });
    expect(timeTravelModel({ ...base, cursor: 'gone' }).explore).toMatchObject({ at: null, behind: null });
    expect(timeTravelModel({ commits: S.commits, head: null, cursor: 'b' }).explore).toMatchObject({ at: 3, behind: null });
  });

  it('a generated history: "behind" is the head\'s place minus the cursor\'s, wherever the cursor stands', () => {
    for (const length of [1, 2, 5, 23]) {
      const line = Array.from({ length }, (_, i) => ({ ...S.commits[0]!, id: `s${String(i)}`, parent: i === 0 ? null : `s${String(i - 1)}` }));
      for (let cursor = 0; cursor < length; cursor += 1) {
        const m = timeTravelModel({ commits: line, head: `s${String(length - 1)}`, cursor: `s${String(cursor)}` });
        expect(m.explore.at).toBe(cursor + 1);
        expect(m.explore.behind).toBe(length - 1 - cursor);
        expect(m.explore.bars.filter((b) => b.ahead)).toHaveLength(length - 1 - cursor);
      }
    }
  });

  it('names the writer of each step from the record, and a writer the record does not name is unknown, never a person', () => {
    expect(timeTravelModel({ ...base, cursor: 'b' }).explore.bars.map((b) => b.writer)).toEqual(['person', 'agent', 'person']);
    const table: [unknown, string][] = [['user', 'person'], ['agent', 'agent'], ['system', 'system'], [undefined, 'unknown'], ['', 'unknown'], ['robot', 'unknown'], [null, 'unknown']];
    for (const [actor, writer] of table) expect(stepWriter(actor)).toBe(writer);
    const odd = S.commits.map((c) => (c.id === 'a' ? { ...c, actor: 'robot' as never } : c));
    expect(timeTravelModel({ ...base, commits: odd, cursor: 'b' }).explore.bars[1]!.writer).toBe('unknown');
  });

  it('carries the names of the bookmarks on each step, in the order they were given', () => {
    const two = [...S.bookmarks, { label: 'again', commitId: 'b', ts: 30, ...at }];
    expect(timeTravelModel({ ...base, cursor: 'b', bookmarks: two }).explore.bars.map((b) => b.bookmarkNames)).toEqual([['start'], [], ['mid', 'again']]);
  });
});

describe('timeTravelOf — the model of a session state', () => {
  it('reads the commits, cursor, head, bookmarks and path count from the state', () => {
    const m = timeTravelOf(S);
    expect(ids(m)).toEqual(['r', 'a', 'b']);
    expect(m.explore.coverage.pathCount).toBe(2);
    expect('pathName' in m.explore.coverage).toBe(false);
  });

  it('names the path only when the story is on one', () => {
    const named = timeTravelOf({ ...S, paths: { ...S.paths, current: 'main' } });
    expect(named.explore.coverage.pathName).toBe('main');
  });
});
