// @vitest-environment jsdom
/**
 * THE ROWS EACH CITED STEP SELECTS, asked when a phrase first asks and kept for a render tree.
 *
 * | case | answer |
 * |---|---|
 * | a source with no `rowsAt` (or none at all) | no reader: a step phrase is the seek it always was |
 * | a commit asked | `undefined` while read, then the session's answer; asked once however often it is asked again |
 * | a bookmark | read at the commit the source's bookmarks name; a bookmark the source does not hold is refused `not-held`, in words |
 * | a source that lists no bookmarks | a bookmark is refused `not-read`, in words — never left reading |
 * | a commit and a bookmark naming it | one read |
 * | a bookmark made, moved or forgotten at one `when` | looked up again on the next ask: the new commit's rows, or `not-held` |
 * | `when` changes | earlier answers dropped at once, each step asked again when a phrase asks; a late answer from the earlier `when` never read |
 * | a source that throws (an Error, or anything) | a refusal in its words (`engine`) |
 * | unmount before the answer | nothing set after |
 * | pointer moves (re-renders at one `when`) | no read |
 */
import { describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import type { JSX } from 'react';
import type { MomentRowsResult } from 'vizfootprint/session';
import type { CitedTarget } from './citedLinkProps.js';
import { useMomentRows } from './momentRows.js';
import type { SavedRowsSource } from './savedRows.js';

const answer = (commitId: string, rowIds: string[]): MomentRowsResult => ({ ok: true, commitId, table: 'd', rowIds, related: [], views: [] });
const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)));

function Probe({ source, when, read }: { readonly source: SavedRowsSource | undefined; readonly when: unknown; readonly read: readonly CitedTarget[] }): JSX.Element {
  const rowsOf = useMomentRows(source, when);
  return <span>{rowsOf === undefined ? 'no reader' : JSON.stringify(read.map((r) => rowsOf(r) ?? null))}</span>;
}

const source = (over: Partial<SavedRowsSource> = {}): SavedRowsSource => ({
  savedRows: () => {
    throw new Error('not asked here');
  },
  rowsAt: vi.fn(async (id: string) => answer(id, [`${id}-row`])),
  bookmarks: () => [{ id: 'b1', commitId: 's2' }],
  ...over,
});

describe('useMomentRows', () => {
  it('a source with no `rowsAt`, or none at all: no reader', async () => {
    const a = render(<Probe source={undefined} when={1} read={[{ commit: 's1' }]} />);
    const b = render(<Probe source={{ savedRows: () => ({ ok: false, savedId: 'p', reason: 'not-held', rejected: 'x' }) }} when={1} read={[{ commit: 's1' }]} />);
    await settle();
    expect([a.container.textContent, b.container.textContent]).toEqual(['no reader', 'no reader']);
  });

  it('a commit: read once, answered once in; a bookmark read at the commit it names, the two sharing one read', async () => {
    const s = source();
    const view = render(<Probe source={s} when={1} read={[{ commit: 's2' }, { bookmark: 'b1' }, { commit: 's2' }]} />);
    expect(JSON.parse(view.container.textContent!)).toEqual([null, null, null]);
    await settle();
    expect(JSON.parse(view.container.textContent!)).toEqual([answer('s2', ['s2-row']), answer('s2', ['s2-row']), answer('s2', ['s2-row'])]);
    // a re-render at the same `when` (a pointer move) reads nothing
    view.rerender(<Probe source={s} when={1} read={[{ commit: 's2' }, { bookmark: 'b1' }]} />);
    await settle();
    expect((s.rowsAt as ReturnType<typeof vi.fn>).mock.calls.map((c) => c[0])).toEqual(['s2']);
  });

  it('a bookmark the source does not hold, or a source that lists none: refused in words, never left reading', async () => {
    const held = render(<Probe source={source()} when={1} read={[{ bookmark: 'b9' }]} />);
    const none = render(<Probe source={source({ bookmarks: undefined })} when={1} read={[{ bookmark: 'b1' }]} />);
    await settle();
    expect(JSON.parse(held.container.textContent!)).toEqual([{ ok: false, bookmarkId: 'b9', reason: 'not-held', rejected: 'no bookmark "b9" is held' }]);
    expect(JSON.parse(none.container.textContent!)).toEqual([{ ok: false, bookmarkId: 'b1', reason: 'not-read', rejected: 'this page reads no bookmarks, so the step bookmark "b1" names is not known' }]);
  });

  it('a bookmark made, moved or forgotten without a new `when`: the next ask reads the list as it is now', async () => {
    let marks: { id: string; commitId: string }[] = [];
    const s = source({ bookmarks: () => marks });
    const view = render(<Probe source={s} when={1} read={[{ bookmark: 'b2' }]} />);
    await settle();
    expect(JSON.parse(view.container.textContent!)).toEqual([{ ok: false, bookmarkId: 'b2', reason: 'not-held', rejected: 'no bookmark "b2" is held' }]);
    marks = [{ id: 'b2', commitId: 's3' }]; // made (or restored) after the first ask
    view.rerender(<Probe source={s} when={1} read={[{ bookmark: 'b2' }]} />);
    await settle();
    expect(JSON.parse(view.container.textContent!)).toEqual([answer('s3', ['s3-row'])]);
    marks = [{ id: 'b2', commitId: 's4' }]; // the same name, now at another commit
    view.rerender(<Probe source={s} when={1} read={[{ bookmark: 'b2' }]} />);
    await settle();
    expect(JSON.parse(view.container.textContent!)).toEqual([answer('s4', ['s4-row'])]);
    marks = []; // forgotten
    view.rerender(<Probe source={s} when={1} read={[{ bookmark: 'b2' }]} />);
    expect(JSON.parse(view.container.textContent!)).toEqual([{ ok: false, bookmarkId: 'b2', reason: 'not-held', rejected: 'no bookmark "b2" is held' }]);
  });

  it('a new `when` drops the earlier answers at once and asks again; a late answer from the earlier one is never read', async () => {
    let release: ((r: MomentRowsResult) => void) | undefined;
    const rowsAt = vi
      .fn<(id: string) => Promise<MomentRowsResult>>()
      .mockImplementationOnce(async () => answer('s1', ['old']))
      .mockImplementationOnce(() => new Promise((r) => (release = r)))
      .mockImplementationOnce(async () => answer('s1', ['new']));
    const s = source({ rowsAt });
    const view = render(<Probe source={s} when={1} read={[{ commit: 's1' }]} />);
    await settle();
    expect(JSON.parse(view.container.textContent!)).toEqual([answer('s1', ['old'])]);
    view.rerender(<Probe source={s} when={2} read={[{ commit: 's1' }]} />);
    expect(JSON.parse(view.container.textContent!)).toEqual([null]); // the render that moved already reads nothing
    view.rerender(<Probe source={s} when={3} read={[{ commit: 's1' }]} />);
    await settle();
    expect(JSON.parse(view.container.textContent!)).toEqual([answer('s1', ['new'])]);
    await act(async () => release!(answer('s1', ['late'])));
    expect(JSON.parse(view.container.textContent!)).toEqual([answer('s1', ['new'])]);
  });

  it('a source that throws answers a refusal in its words', async () => {
    const s = source({
      rowsAt: (id: string) => {
        if (id === 's1') throw new Error('the engine fell over');
        throw 'no reason given';
      },
    });
    const view = render(<Probe source={s} when={1} read={[{ commit: 's1' }, { commit: 's2' }]} />);
    await settle();
    expect(JSON.parse(view.container.textContent!)).toEqual([
      { ok: false, commitId: 's1', reason: 'engine', rejected: 'the engine fell over' },
      { ok: false, commitId: 's2', reason: 'engine', rejected: 'no reason given' },
    ]);
  });

  it('unmounted before the answer: nothing is set after', async () => {
    let release: ((r: MomentRowsResult) => void) | undefined;
    const s = source({ rowsAt: () => new Promise((r) => (release = r)) });
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const view = render(<Probe source={s} when={1} read={[{ commit: 's1' }]} />);
    await settle();
    view.unmount();
    await act(async () => release!(answer('s1', ['late'])));
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
});
