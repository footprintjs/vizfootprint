/**
 * THE ROWS A MOMENT SELECTS — `session.rowsAt(commitId)`, a read for a pointer.
 *
 * | case | answer |
 * |---|---|
 * | a step with a selection in force | the rows it picks, by the same read a saved selection with the same conditions answers |
 * | a later step with two selections in force | ANDed |
 * | a step whose selection a later step changed | the selection in force AT that step, never the cursor's |
 * | a step on another path | read: the fold at that commit is the selection in force there |
 * | a commit the session does not hold | refused `not-held` |
 * | a step with no selection in force (before any, or after a clear) | refused `no-selection` — never every row |
 * | a walk in force | refused `walk` |
 * | a column gone, a window refused, data refreshed while read, too many rows | refused with the saved read's code; the sentence names the step |
 * | two tables joined by a relation | the carried rows, as the saved read carries them |
 * | the read itself | lands nothing, moves no cursor |
 */
import { describe, expect, it } from 'vitest';
import type { Cause } from '../cause/index.js';
import { buildDashboard, layerAddress, type DashboardDef } from '../def/index.js';
import type { RelationEdge } from '../def/types.js';
import type { PositionRows } from './positionRows.js';
import { readMomentRows, type MomentRowsReads } from './momentRows.js';
import { SAVED_ROWS_LIMIT } from './savedRows.js';
import type { InteractionSession, ViewQuery, ViewQueryResult } from './index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user' };
const BOOKS = [
  { id: 'b1', shelf: 'poetry', binding: 'paperback', year: 1955 },
  { id: 'b2', shelf: 'poetry', binding: 'hardback', year: 1971 },
  { id: 'b3', shelf: 'atlases', binding: 'hardback', year: 1971 },
  { id: 'b4', shelf: 'letters', binding: 'paperback', year: 1988 },
  { id: 'b5', shelf: 'poetry', binding: 'paperback', year: 1990 },
];

const library = (): InteractionSession =>
  buildDashboard({
    meta: { title: 'the library' },
    data: { books: { rows: BOOKS, key: 'id' } },
    actors: { shelves: { actor: 'user' }, years: { actor: 'user' }, bindings: { actor: 'user' } },
    defaultTable: 'books',
  }).createSession();

async function act(s: InteractionSession, action: Parameters<InteractionSession['dispatch']>[0]): Promise<string> {
  const r = await s.dispatch(action);
  if (!r.ok || r.commit === undefined) throw new Error(`act refused: ${JSON.stringify(r)}`);
  return r.commit.id;
}

const picked = (r: Awaited<ReturnType<InteractionSession['rowsAt']>>): unknown => (r.ok ? r.rowIds : r.reason);

describe('rowsAt — the rows the selection in force at a step picks', () => {
  it('a step picks what a saved selection of the same conditions holds, field for field', async () => {
    const s = library();
    const poetry = await act(s, { verb: 'select', viewId: 'shelves', field: 'shelf', value: 'poetry', cause });
    const both = await act(s, { verb: 'filter', viewId: 'years', field: 'year', range: [1960, 2000], cause });
    const made = s.saveSelection('both', { live: 'all' });
    if (!made.ok) throw new Error(made.rejected);
    const step = await s.rowsAt(both);
    const saved = await s.savedRows(made.saved.id);
    expect(step).toMatchObject({ ok: true, commitId: both, table: 'books', rowIds: ['b2', 'b5'] });
    if (!step.ok || !saved.ok) throw new Error('refused');
    const { ok: _a, commitId: _c, ...fromStep } = step;
    const { ok: _b, savedId: _s, name: _n, ...fromSaved } = saved;
    expect(fromStep).toEqual(fromSaved);
    expect(picked(await s.rowsAt(poetry))).toEqual(['b1', 'b2', 'b5']);
  });

  it('a step whose selection a later step changed answers the selection in force AT that step, not at the cursor', async () => {
    const s = library();
    const poetry = await act(s, { verb: 'select', viewId: 'shelves', field: 'shelf', value: 'poetry', cause });
    const atlases = await act(s, { verb: 'select', viewId: 'shelves', field: 'shelf', value: 'atlases', cause });
    expect(picked(await s.rowsAt(poetry))).toEqual(['b1', 'b2', 'b5']);
    expect(picked(await s.rowsAt(atlases))).toEqual(['b3']);
  });

  it('a step on another path is read: the fold at that commit is still the selection in force there', async () => {
    const s = library();
    const poetry = await act(s, { verb: 'select', viewId: 'shelves', field: 'shelf', value: 'poetry', cause });
    const narrowed = await act(s, { verb: 'filter', viewId: 'years', field: 'year', range: [1960, 2000], cause });
    const forked = s.newPathAt(poetry, 'paperbacks');
    expect(forked.ok).toBe(true);
    const other = await act(s, { verb: 'select', viewId: 'bindings', field: 'binding', value: 'paperback', cause });
    // the cursor now stands on the other path: its step grew from `poetry`, and `narrowed` is not behind it
    expect(s.log.records.find((r) => r.id === other)?.parent).toBe(poetry);
    expect(picked(await s.rowsAt(other))).toEqual(['b1', 'b5']);
    expect(picked(await s.rowsAt(narrowed))).toEqual(['b2', 'b5']);
  });

  it('a commit the session does not hold is refused in words', async () => {
    expect(await library().rowsAt('s99')).toEqual({ ok: false, commitId: 's99', reason: 'not-held', rejected: 'no commit "s99" is held' });
  });

  it('a step with no selection in force picks no rows: refused, never every row', async () => {
    const s = library();
    await act(s, { verb: 'select', viewId: 'shelves', field: 'shelf', value: 'poetry', cause });
    const cleared = await act(s, { verb: 'select', viewId: 'shelves', field: 'shelf', value: null, cause });
    expect(await s.rowsAt(cleared)).toEqual({ ok: false, commitId: cleared, reason: 'no-selection', rejected: 'no selection was in force at this step' });
  });

  it('two tables joined by one relation: the step carries its rows there as a saved selection does', async () => {
    const s = buildDashboard({
      meta: { title: 'books and loans' },
      data: { books: { rows: [{ id: 1, shelf: 'atlases' }, { id: 2, shelf: 'poetry' }], key: 'id' }, loans: { rows: [{ id: 1, book: 2, month: 'jan' }, { id: 2, book: 1, month: 'jan' }, { id: 3, book: 2, month: 'mar' }], key: 'id' } },
      actors: { shelves: { actor: 'user' }, ledger: { actor: 'user', label: 'loans by month' } },
      encodings: [{ viewId: 'ledger', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'loans', table: 'loans', chartKind: 'bar', channels: ['x'], initial: { x: 'month' } }] }],
      relations: [{ from: { table: 'loans', column: 'book' }, to: { table: 'books', column: 'id' } }],
      defaultTable: 'books',
    } as unknown as DashboardDef).createSession();
    const step = await act(s, { verb: 'select', viewId: 'shelves', field: 'shelf', value: 'poetry', cause });
    const r = await s.rowsAt(step);
    expect(r).toMatchObject({ ok: true, rowIds: ['2'], related: [{ table: 'loans', rowIds: ['1', '3'], via: { near: 'id', far: 'book' } }] });
    expect(r.ok && r.views.find((v) => v.viewId === layerAddress('ledger', 'loans'))).toMatchObject({ reach: 'rows', held: 2, drawn: 2 });
  });

  it('a layer selection on another table in force at the step: refused, as a saved selection on it is', async () => {
    const s = buildDashboard({
      data: { books: { rows: BOOKS, key: 'id' }, loans: { rows: [{ id: 1, month: 'jan' }], key: 'id' } },
      actors: { ledger: { actor: 'user' } },
      encodings: [{ viewId: 'ledger', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'loans', table: 'loans', chartKind: 'bar', channels: ['x'], initial: { x: 'month' } }] }],
      defaultTable: 'books',
    } as unknown as DashboardDef).createSession();
    const step = await act(s, { verb: 'select', viewId: layerAddress('ledger', 'loans'), field: 'month', value: 'jan', cause });
    expect(await s.rowsAt(step)).toMatchObject({ ok: false, reason: 'other-table', rejected: `its condition on "${layerAddress('ledger', 'loans')}" reads table "loans", not "books"` });
  });

  it('the read lands nothing on the log and moves no cursor', async () => {
    const s = library();
    const step = await act(s, { verb: 'select', viewId: 'shelves', field: 'shelf', value: 'poetry', cause });
    await act(s, { verb: 'filter', viewId: 'years', field: 'year', range: [1960, 2000], cause });
    const before = { records: s.log.records.length, cursor: s.cursor() };
    await s.rowsAt(step);
    expect({ records: s.log.records.length, cursor: s.cursor() }).toEqual(before);
  });
});

// ── the refusals a step shares with the saved read, through a hand port ──

type Win = Extract<ViewQueryResult, { ok: true }>;
const win = (rowIds: readonly string[], over: Partial<Win> = {}): ViewQueryResult =>
  ({ ok: true, columns: [], rows: rowIds.map((id) => ({ id })), rowIds, positional: false, count: rowIds.length, start: 0, version: null, cursor: null, clauses: [], ...over }) as ViewQueryResult;
const POINT = { viewId: 'shelves', clause: { kind: 'point', field: 'shelf', value: 'poetry' } } as const;
const WALK = { viewId: 'graph', clause: { kind: 'neighbourhood', fields: ['a', 'b'], ids: ['x'] } } as const;
const GONE = { viewId: 'shelves', clause: { kind: 'point', field: 'genre', value: 'x' } } as const;

function reads(over: Partial<MomentRowsReads> & { readonly answer?: (q: ViewQuery) => ViewQueryResult | undefined } = {}): MomentRowsReads {
  const { answer, ...rest } = over;
  return {
    table: 'books',
    selectionsAt: () => [POINT],
    holdsView: () => true,
    tableFor: () => 'books',
    columns: async () => [{ name: 'shelf' }],
    tablesHere: () => ['books', 'loans'],
    relations: () => [{ from: { table: 'loans', column: 'book' }, to: { table: 'books', column: 'id' }, kind: 'many-to-one' } as RelationEdge],
    places: () => [{ address: 'shelves', table: 'books' }],
    window: async (q) => answer?.(q) ?? (q.viewId === null ? win(['r0']) : win([], { count: 1 })),
    standingAt: () => ({}),
    ...rest,
  };
}
const moved = { ok: false, reason: 'version-moved', rejected: 'table "books" was refreshed while the window was read — ask again' } as const;

describe('rowsAt — what a step refuses rather than light rows it cannot vouch for', () => {
  it.each([
    ['walk', reads({ selectionsAt: () => [POINT, WALK] }), 'its condition on "graph" is a walk, asked over the rows of that step, and a pointer does not walk it again'],
    ['column', reads({ selectionsAt: () => [GONE] }), 'table "books" no longer has the column "genre"'],
    ['view', reads({ holdsView: () => false }), 'its condition on "shelves" names a view no longer on the dashboard'],
    ['version-moved', reads({ answer: (q) => (q.viewId === null ? moved : undefined) }), moved.rejected],
    ['too-many', reads({ answer: (q) => (q.table === 'books' ? win(['r0'], { count: SAVED_ROWS_LIMIT + 1 }) : undefined) }), `the selection in force at this step holds ${String(SAVED_ROWS_LIMIT + 1)} rows, more than the ${String(SAVED_ROWS_LIMIT)} a pointer lights — go to that step to see them`],
    ['too-many', reads({ places: () => [{ address: 'ledger~loans', table: 'loans' }], answer: (q) => (q.table === 'loans' ? win(['l0'], { count: SAVED_ROWS_LIMIT + 1 }) : undefined) }), `the selection in force at this step holds ${String(SAVED_ROWS_LIMIT + 1)} rows on table "loans", more than the ${String(SAVED_ROWS_LIMIT)} a pointer lights — go to that step to see them`],
  ] as const)('%s', async (reason, port, rejected) => {
    expect(await readMomentRows('s4', port)).toEqual({ ok: false, commitId: 's4', reason, rejected });
  });

  it.each([
    ['data-replaced', 'the rows of "loans" were replaced since this step, so the rows it picked are not known'],
    ['version-unknown', 'this step names no data version for "loans", so the rows it picked are not known'],
    ['version-incomparable', 'the data version this step names for "loans" cannot be compared with today\'s, so the rows it picked are not known'],
  ] as const)('a table whose rows then are not known now (%s): refused, on whichever table the read reaches', async (reason, rejected) => {
    const port = reads({ places: () => [{ address: 'ledger~loans', table: 'loans' }], standingAt: (_, table): PositionRows => (table === 'loans' ? { reason } : {}) });
    expect(await readMomentRows('s4', port)).toEqual({ ok: false, commitId: 's4', reason, rejected });
  });

  it('each window is asked where its table stood at the commit', async () => {
    const asked: [string | null | undefined, unknown][] = [];
    const port = reads({ standingAt: (commit, table) => (commit === 's4' && table === 'books' ? { extent: 8 } : {}) });
    await readMomentRows('s4', { ...port, window: async (q, also, stood) => (asked.push([q.viewId, stood]), port.window(q, also, stood)) });
    expect(asked).toEqual([[null, { extent: 8 }], ['shelves', { extent: 8 }]]);
  });

  it('a window that could not judge is said, as the saved read says it', async () => {
    const notJudged = [{ table: 'books', reason: 'data-replaced' }] as const;
    expect(await readMomentRows('s4', reads({ answer: () => win(['r0'], { notJudged }) }))).toMatchObject({ ok: true, commitId: 's4', rowIds: ['r0'], notJudged });
  });
});
