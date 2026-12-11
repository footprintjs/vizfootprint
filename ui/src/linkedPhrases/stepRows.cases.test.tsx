// @vitest-environment jsdom
/**
 * THE CASE TABLE, GENERATED: a cited phrase of each kind (commit, bookmark,
 * saved selection) in each state, drawn as a note draws it (`ProseText`) over a
 * real session, against an ORACLE written apart from the code.
 *
 * The oracle never asks the session or the library for rows: the rows a step
 * or a picture picks are found here by plain filters over the made-up data,
 * from the conditions the case states. The words are the laws' words, written
 * out (`ui/src/linkedPhrases/README.md`, `src/session/README.md`).
 *
 * | kind × state | pointing lights | the words say | a press |
 * |---|---|---|---|
 * | commit, held on this path | the rows its selection in force picks | how many of them are pointed at | seeks the commit |
 * | commit, on another path (no claim) | the rows the selection in force THERE picks | the same | seeks it |
 * | commit, not held | nothing: drawn broken | (the check's sentence beside it) | nothing |
 * | commit, no selection in force | nothing | `pointing lights nothing: no selection was in force at this step` | seeks it |
 * | commit, a walk in force | nothing | `… is a walk, asked over the rows of that step, and a pointer does not walk it again` | seeks it |
 * | commit, a column gone | nothing | `… no longer has the column "genre"` | seeks it |
 * | commit, data refreshed while read | nothing | the window's `version-moved` sentence | seeks it |
 * | commit, too many rows | nothing | `… holds 10001 rows, more than the 10000 a pointer lights — go to that step to see them` | seeks it |
 * | commit, a table with a relation | its rows, and the rows the relation carries | how many are pointed at | seeks it |
 * | bookmark, each state | as the commit it names (a bookmark on another path stays a live seek) | the same | goes to the bookmark |
 * | saved, held | the rows it holds | how many are pointed at | applies it |
 * | saved, "on another path" | as held: a picture stands at no moment | the same | applies it |
 * | saved, not held | nothing: drawn broken | (the check's sentence) | nothing |
 * | saved, no condition | nothing | `pointing lights nothing: "…" names no condition` | applies it |
 * | saved, walk / column gone / data refreshed / too many / relation | as the commit, in the picture's words (`— apply it to see them`) | | applies it |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import type { JSX } from 'react';
import { buildDashboard, type DashboardDef } from 'vizfootprint/def';
import type { InteractionSession, MomentRowsResult, SavedRowsResult, ViewQueryResult } from 'vizfootprint/session';
import { polyfillPointerEvent } from '../contract/pointerEvent.coverage.helpers.js';
import { ProseText } from '../panels/ProseText.js';
import type { ProseRefView } from '../adapter/types.js';
import { createDashboardHover, usePhraseLinking, type DashboardHover, type SavedRowsSource } from './index.js';
import type { TableHover } from '../charts/hover/index.js';
import { readMomentRows } from '../../../src/session/momentRows.js';
import { readSavedRows } from '../../../src/session/savedRows.js';

polyfillPointerEvent();
afterEach(cleanup);

const cause = { requestedBy: 'user', computedBy: 'user' } as const;
const KINDS = ['commit', 'bookmark', 'saved'] as const;
const STATES = ['held', 'other-path', 'not-held', 'no-selection', 'walk', 'column-gone', 'version-moved', 'too-many', 'relation'] as const;
type Kind = (typeof KINDS)[number];
type State = (typeof STATES)[number];

// ── made-up data ──
const BOOKS = [
  { id: 'b1', shelf: 'poetry', binding: 'paperback', year: 1955 },
  { id: 'b2', shelf: 'poetry', binding: 'hardback', year: 1971 },
  { id: 'b3', shelf: 'atlases', binding: 'hardback', year: 1971 },
  { id: 'b4', shelf: 'letters', binding: 'paperback', year: 1988 },
  { id: 'b5', shelf: 'poetry', binding: 'paperback', year: 1990 },
];
const NUMBERED = [
  { id: 1, shelf: 'atlases' },
  { id: 2, shelf: 'poetry' },
  { id: 3, shelf: 'letters' },
  { id: 4, shelf: 'poetry' },
];
const LOANS = [
  { id: 1, book: 2, month: 'jan' },
  { id: 2, book: 1, month: 'jan' },
  { id: 3, book: 4, month: 'feb' },
  { id: 4, book: 3, month: 'mar' },
  { id: 5, book: 2, month: 'mar' },
];
const MANY = Array.from({ length: 10_001 }, (_, i) => ({ id: `m${String(i)}`, kind: 'x' }));

// ── THE ORACLE: plain filters over the data, from the conditions each case states, and the laws' words ──
interface Want {
  /** What pointing lights, or `null`. */
  readonly lights: TableHover | null;
  /** The phrase's description while it is pointed at, or the refusal it says; `undefined` for a broken link. */
  readonly words?: string;
  /** The element: a seek or an apply button, or a broken span. */
  readonly link: 'seek' | 'apply' | 'broken';
  /** The host door a press reaches, with the id; `null` for none. */
  readonly press: readonly [door: 'onSeek' | 'onBookmark' | 'onSaved', id: string] | null;
}
const ids = <T extends { readonly id: string | number }>(rows: readonly T[], keep: (r: T) => boolean): string[] => rows.filter(keep).map((r) => String(r.id));
const pointed = (n: number): string => (n === 1 ? 'its one row is pointed at' : `all ${String(n)} rows of this phrase are pointed at`);
const refused = (why: string): string => `pointing lights nothing: ${why}`;

function oracle(kind: Kind, state: State): Want {
  const press = (id: string): Want['press'] => (kind === 'commit' ? ['onSeek', id] : kind === 'bookmark' ? ['onBookmark', id] : ['onSaved', id]);
  const link = kind === 'saved' ? 'apply' : 'seek';
  const id = { commit: 'STEP', bookmark: 'MARK', saved: 'PICTURE' }[kind];
  const moment = kind !== 'saved';
  const see = moment ? 'go to that step to see them' : 'apply it to see them';
  const subject = moment ? 'the selection in force at this step' : '"the picture"';
  switch (state) {
    case 'held': {
      // the step (and the picture) pick poetry in hardback
      const rows = ids(BOOKS, (b) => b.shelf === 'poetry' && b.binding === 'hardback');
      return { lights: { table: 'books', ids: rows }, words: pointed(rows.length), link, press: press(id) };
    }
    case 'other-path': {
      // the step on the other path picks poetry from 1960 to 2000; a picture stands at no moment, so it is as held
      const rows = moment ? ids(BOOKS, (b) => b.shelf === 'poetry' && b.year >= 1960 && b.year <= 2000) : ids(BOOKS, (b) => b.shelf === 'poetry' && b.binding === 'hardback');
      return { lights: { table: 'books', ids: rows }, words: pointed(rows.length), link, press: press(id) };
    }
    case 'not-held':
      return { lights: null, link: 'broken', press: null };
    case 'no-selection':
      return { lights: null, words: refused(moment ? 'no selection was in force at this step' : '"the picture" names no condition'), link, press: press(id) };
    case 'walk':
      return { lights: null, words: refused(`its condition on "graph" is a walk, ${moment ? 'asked over the rows of that step, and a pointer does not walk it again' : 'asked again only when the selection is applied'}`), link, press: press(id) };
    case 'column-gone':
      return { lights: null, words: refused('table "books" no longer has the column "genre"'), link, press: press(id) };
    case 'version-moved':
      return { lights: null, words: refused('table "books" was refreshed while the window was read — ask again'), link, press: press(id) };
    case 'too-many':
      return { lights: null, words: refused(`${subject} holds 10001 rows, more than the 10000 a pointer lights — ${see}`), link, press: press(id) };
    case 'relation': {
      // poetry books, and the loans whose book is one of them
      const books = ids(NUMBERED, (b) => b.shelf === 'poetry');
      const loans = ids(LOANS, (l) => books.includes(String(l.book)));
      return { lights: { table: 'books', ids: books, related: [{ table: 'loans', ids: loans }] }, words: pointed(books.length), link, press: press(id) };
    }
  }
}

// ── the worlds the cases are drawn in: real sessions, and the one read through a hand port where a session
// cannot be brought there by acts (a walk, a column gone, a table refreshed mid-read) ──
interface World {
  readonly source: SavedRowsSource;
  readonly ref: ProseRefView;
  /** The ids the oracle names, as this world spells them. */
  readonly named: Readonly<Record<'STEP' | 'MARK' | 'PICTURE', string>>;
}

async function act_(s: InteractionSession, action: Parameters<InteractionSession['dispatch']>[0]): Promise<string> {
  const r = await s.dispatch(action);
  if (!r.ok || r.commit === undefined) throw new Error(`refused: ${JSON.stringify(r)}`);
  return r.commit.id;
}
function bookmark(s: InteractionSession, name: string, commitId: string): string {
  const b = s.bookmark(name, commitId);
  if (!b.ok) throw new Error(name);
  return b.bookmark.id;
}
function picture(s: InteractionSession, name: string, conditions: Parameters<InteractionSession['saveSelection']>[1]): string {
  const p = s.saveSelection(name, conditions);
  if (!p.ok) throw new Error(p.rejected);
  return p.saved.id;
}

/** Books on two paths: the cursor ends on `alt`, at a head with nothing selected. */
async function library(): Promise<{ readonly s: InteractionSession; readonly held: string; readonly other: string; readonly none: string; readonly saved: string }> {
  const s = buildDashboard({ data: { books: { rows: BOOKS, key: 'id' } }, actors: { shelves: { actor: 'user' }, years: { actor: 'user' }, bindings: { actor: 'user' } }, defaultTable: 'books' }).createSession();
  await act_(s, { verb: 'select', viewId: 'bindings', field: 'binding', value: 'paperback', cause });
  const none = await act_(s, { verb: 'select', viewId: 'bindings', field: 'binding', value: null, cause });
  const poetry = await act_(s, { verb: 'select', viewId: 'shelves', field: 'shelf', value: 'poetry', cause });
  const other = await act_(s, { verb: 'filter', viewId: 'years', field: 'year', range: [1960, 2000], cause });
  if (!s.newPathAt(poetry, 'alt').ok) throw new Error('no path');
  const held = await act_(s, { verb: 'select', viewId: 'bindings', field: 'binding', value: 'hardback', cause });
  const saved = picture(s, 'the picture', { conditions: [{ viewId: 'shelves', kind: 'point', field: 'shelf', value: 'poetry' }, { viewId: 'bindings', kind: 'point', field: 'binding', value: 'hardback' }] });
  await act_(s, { verb: 'select', viewId: 'bindings', field: 'binding', value: null, cause });
  await act_(s, { verb: 'select', viewId: 'shelves', field: 'shelf', value: null, cause });
  return { s, held, other, none, saved };
}

const win = (rowIds: string[]): ViewQueryResult => ({ ok: true, columns: [], rows: rowIds.map((id) => ({ id })), rowIds, positional: false, count: rowIds.length, start: 0, version: null, cursor: null, clauses: [] }) as unknown as ViewQueryResult;

/** What a hand port answers: one table, one view, and a window that answers or is refused. */
function handReads(fault: 'version-moved' | 'none') {
  return {
    table: 'books',
    holdsView: () => true,
    tableFor: () => 'books',
    columns: async () => [{ name: 'shelf' }],
    tablesHere: () => ['books'],
    relations: () => [],
    places: () => [{ address: 'shelves', table: 'books' }],
    window: async (): Promise<ViewQueryResult> => (fault === 'version-moved' ? { ok: false, reason: 'version-moved', rejected: 'table "books" was refreshed while the window was read — ask again' } : win(['b1'])),
  };
}

/** A source whose reads are the library's own read over a hand port that holds the fault. */
function handPort(fault: 'walk' | 'column-gone' | 'version-moved'): SavedRowsSource {
  const conditions = fault === 'walk' ? [{ viewId: 'graph', clause: { kind: 'neighbourhood', fields: ['a', 'b'], ids: ['x'] } as const }] : [{ viewId: 'shelves', clause: { kind: 'point', field: fault === 'column-gone' ? 'genre' : 'shelf', value: 'poetry' } as const }];
  const reads = handReads(fault === 'version-moved' ? 'version-moved' : 'none');
  const unused = {
    table: 'books',
    holdsView: () => true,
    tableFor: () => 'books',
    columns: async () => [{ name: 'shelf' }],
    tablesHere: () => ['books'],
    relations: () => [],
    places: () => [{ address: 'shelves', table: 'books' }],
  };
  void unused;
  const saved = { id: 'p1', name: 'the picture', by: 'user', at: '2026-01-01T00:00:00Z', conditions: conditions.map(({ viewId, clause }) => (clause.kind === 'neighbourhood' ? { viewId, kind: 'neighbourhood', field: 'a ↔ b', fields: ['a', 'b'], value: { seed: 'x', derivation: 'ego', hops: 1, ids: ['x'] } } : { viewId, kind: 'point', field: clause.field, value: clause.value })) } as const;
  return {
    savedRows: (id): Promise<SavedRowsResult> => readSavedRows(id, { ...reads, saved: (asked) => (asked === 'p1' ? (saved as never) : undefined) }),
    rowsAt: (commitId): Promise<MomentRowsResult> => readMomentRows(commitId, { ...reads, selectionsAt: (asked) => (asked === 's1' ? conditions : undefined), standingAt: () => ({}) }),
    bookmarks: () => [{ id: 'b1', commitId: 's1' }],
  };
}

async function world(kind: Kind, state: State): Promise<World> {
  const at = (target: { commit?: string; bookmark?: string; saved?: string }, check?: ProseRefView['check']): ProseRefView => ({ span: [0, 9], ...target, ...(check === undefined ? {} : { check }) });
  const ref = (named: World['named']): ProseRefView => (kind === 'commit' ? at({ commit: named.STEP }) : kind === 'bookmark' ? at({ bookmark: named.MARK }) : at({ saved: named.PICTURE }));
  if (state === 'walk' || state === 'column-gone' || state === 'version-moved') {
    const named = { STEP: 's1', MARK: 'b1', PICTURE: 'p1' };
    return { source: handPort(state), ref: ref(named), named };
  }
  if (state === 'too-many') {
    const s = buildDashboard({ data: { books: { rows: MANY, key: 'id' } }, actors: { kinds: { actor: 'user' } }, defaultTable: 'books' }).createSession();
    const step = await act_(s, { verb: 'select', viewId: 'kinds', field: 'kind', value: 'x', cause });
    const named = { STEP: step, MARK: bookmark(s, 'all of them', step), PICTURE: picture(s, 'the picture', { conditions: [{ viewId: 'kinds', kind: 'point', field: 'kind', value: 'x' }] }) };
    await act_(s, { verb: 'select', viewId: 'kinds', field: 'kind', value: null, cause });
    return { source: s as SavedRowsSource, ref: ref(named), named };
  }
  if (state === 'relation') {
    const s = buildDashboard({
      data: { books: { rows: NUMBERED, key: 'id' }, loans: { rows: LOANS, key: 'id' } },
      actors: { shelves: { actor: 'user' }, ledger: { actor: 'user' } },
      encodings: [{ viewId: 'ledger', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'loans', table: 'loans', chartKind: 'bar', channels: ['x'], initial: { x: 'month' } }] }],
      relations: [{ from: { table: 'loans', column: 'book' }, to: { table: 'books', column: 'id' } }],
      defaultTable: 'books',
    } as unknown as DashboardDef).createSession();
    const step = await act_(s, { verb: 'select', viewId: 'shelves', field: 'shelf', value: 'poetry', cause });
    const named = { STEP: step, MARK: bookmark(s, 'poetry', step), PICTURE: picture(s, 'the picture', { conditions: [{ viewId: 'shelves', kind: 'point', field: 'shelf', value: 'poetry' }] }) };
    await act_(s, { verb: 'select', viewId: 'shelves', field: 'shelf', value: null, cause });
    return { source: s as SavedRowsSource, ref: ref(named), named };
  }
  const lib = await library();
  const { s } = lib;
  if (state === 'not-held') {
    const named = { STEP: 's99', MARK: 'b99', PICTURE: 'p99' };
    // the session serves a check on a ref whose target it no longer holds (5.5.0): the link is drawn broken
    return { source: s as SavedRowsSource, ref: at(kind === 'commit' ? { commit: 's99' } : kind === 'bookmark' ? { bookmark: 'b99' } : { saved: 'p99' }, { status: 'not-held' }), named };
  }
  if (state === 'no-selection') {
    const named = { STEP: lib.none, MARK: bookmark(s, 'before anything', lib.none), PICTURE: 'p1' };
    // a picture with no condition: the store refuses one at save and at restore, so only a hand port can hold it
    if (kind === 'saved') return { source: { savedRows: (id) => readSavedRows(id, { ...handReads('none'), saved: () => ({ id: 'p1', name: 'the picture', by: 'user', at: '2026-01-01T00:00:00Z', conditions: [] }) }) }, ref: ref(named), named };
    return { source: s as SavedRowsSource, ref: ref(named), named };
  }
  const step = state === 'held' ? lib.held : lib.other;
  const named = { STEP: step, MARK: bookmark(s, 'the moment', step), PICTURE: lib.saved };
  return { source: s as SavedRowsSource, ref: ref(named), named };
}

function Note({ w, hover, doors }: { readonly w: World; readonly hover: DashboardHover; readonly doors: Readonly<Record<'onSeek' | 'onBookmark' | 'onSaved', (id: string) => void>> }): JSX.Element {
  const linking = usePhraseLinking(hover, w.source, w.ref.saved === undefined ? [] : [w.ref.saved], 'now');
  return <ProseText text="the cited words" refs={[w.ref]} linking={linking} {...doors} />;
}

const CASES = KINDS.flatMap((kind) => STATES.map((state) => [kind, state] as const));

describe('the case table: every ref kind × every state, against the oracle', () => {
  it.each(CASES)('%s, %s', async (kind, state) => {
    const want = oracle(kind, state);
    const w = await world(kind, state);
    const hover = createDashboardHover();
    const doors = { onSeek: vi.fn(), onBookmark: vi.fn(), onSaved: vi.fn() };
    const view = render(<Note w={w} hover={hover} doors={doors} />);
    // the session's reads settle (an in-process session answers within a few turns)
    for (let i = 0; i < 5; i++) await act(async () => new Promise((r) => setTimeout(r, 0)));
    const el = view.container.querySelector<HTMLElement>('[data-vzf-link]')!;
    expect(el.getAttribute('data-vzf-link')).toBe(want.link);
    // pointing lights what the oracle says, and the words say what it says
    fireEvent.pointerEnter(el, { pointerType: 'mouse' });
    expect(hover.get()).toEqual(want.lights);
    if (want.words !== undefined) expect(el.getAttribute('aria-description')).toBe(want.words);
    fireEvent.pointerLeave(el, { pointerType: 'mouse' });
    expect(hover.get()).toBeNull();
    // the charts point at its rows: it is lit back, wholly
    if (want.lights !== null) {
      act(() => hover.set(want.lights));
      expect(el.getAttribute('data-hovered')).toBe('all');
      act(() => hover.set(null));
    }
    // the press: a seek, an apply, or nothing — never a pin, never a hover recorded
    fireEvent.click(el);
    const called = Object.entries(doors).flatMap(([door, f]) => f.mock.calls.map((c) => [door, c[0]]));
    const named = want.press === null ? [] : [[want.press[0], w.named[want.press[1] as 'STEP' | 'MARK' | 'PICTURE']]];
    expect([called, hover.pinned()]).toEqual([named, null]);
  });
});
