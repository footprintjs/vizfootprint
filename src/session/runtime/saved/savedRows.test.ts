/**
 * THE ROWS A SAVED SELECTION HOLDS — a read for a pointer, never an act.
 *
 * | case | before | after |
 * |---|---|---|
 * | a picture of one point condition, keyed table | no door: a picture is logic, it named no rows | its rows by the key's value, one per row; every view draws all of them |
 * | two conditions on two views | — | ANDed: only rows that pass both |
 * | a selection on the picture's OWN view (`select shelves = atlases`) | one global `shown: 0`: "2 of 2 filtered out" while the shelves chart drew both | per view: shelves draws all (its own clause is left off), the others none |
 * | a filter elsewhere removes some of its rows | — | `rowIds` still lists every row it holds; each view says what its own window keeps |
 * | a table that declares no key | — | the ids a window names rows by (`<version>#<index>`) |
 * | a second table keyed `1..N` like the first, no relation | ids carried bare: pointing lit loan 2 for book 2 | the loans layer is `unrelated`; nothing carried |
 * | the same two tables joined by one relation | — | the loans whose `book` is a held book, by the loans' own ids; the layer counts them, a month selected on it left off its own count |
 * | joined by two relations | — | `ambiguous`: nothing carried rather than a guess |
 * | an aggregate's table, after its act | — | carried by the relation the act MINTED (group column → the derived key) |
 * | the same layer before the act | — | `not-here` |
 * | an aggregate's group the picture holds only some of (`paperbacks`: b1 b4 b5; the poetry group also holds hardback b2) | the poetry bar drawn `all`, "2/2" and no words | `partly: ['poetry']`; the letters group (b4 alone) is whole; the layer counts 1 partly |
 * | one-to-many, the picture on the ONE side (books → their loans) | — | each loan stands for one book: nothing partly |
 * | one-to-many, the picture on the MANY side (loans in jan → their books) | — | book 2 also has a loan in mar: partly; book 1 is whole |
 * | a picture the store does not hold | — | refused `not-held`, in words |
 * | the read itself | — | lands nothing on the log, moves no cursor |
 * | a condition on a view gone, on another table, a walk, an unreadable one, a column gone, no conditions | — | refused with its own code and sentence, never fewer rows |
 * | more rows than the limit, on its table or a carried one | — | refused `too-many`, never cut short |
 * | a window refused, or a table refreshed while read | — | refused `engine` / `version-moved` with the window's words |
 * | windows that could not judge (behind the head over replaced data) | — | `notJudged`, each table and reason once |
 */
import { describe, expect, it } from 'vitest';
import type { Cause } from '../../../cause/index.js';
import { buildDashboard, layerAddress, type DashboardDef } from '../../../def/index.js';
import type { RelationEdge, SavedSelection } from '../../../def/types.js';
import { SAVED_ROWS_LIMIT, readSavedRows, type SavedRowsReads } from '../../savedRows.js';
import type { InteractionSession, ViewQuery, ViewQueryResult } from '../../index.js';
import { allCalculations } from '../../../calculations/index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user' };
const BOOKS = [
  { id: 'b1', shelf: 'poetry', binding: 'paperback', year: 1955 },
  { id: 'b2', shelf: 'poetry', binding: 'hardback', year: 1971 },
  { id: 'b3', shelf: 'atlases', binding: 'hardback', year: 1971 },
  { id: 'b4', shelf: 'letters', binding: 'paperback', year: 1988 },
  { id: 'b5', shelf: 'poetry', binding: 'paperback', year: 1990 },
];
const POETRY = [{ viewId: 'shelves', kind: 'point', field: 'shelf', value: 'poetry' }] as const;

function library(keyed = true): InteractionSession {
  return buildDashboard({
    meta: { title: 'the library' },
    data: { books: { source: { format: 'rows', via: 'inline', at: BOOKS }, ...(keyed ? { key: 'id' } : {}) } },
    actors: { shelves: { actor: 'user' }, years: { actor: 'user' }, bindings: { actor: 'user' } },
    defaultTable: 'books',
  }, { analyses: allCalculations }).createSession();
}

async function saved(s: InteractionSession, name: string, conditions: SavedSelection['conditions']): Promise<string> {
  const made = s.saveSelection(name, { conditions });
  if (!made.ok) throw new Error(made.rejected);
  return made.saved.id;
}

const drawnBy = (r: Awaited<ReturnType<InteractionSession['savedRows']>>): Record<string, unknown> =>
  r.ok ? Object.fromEntries(r.views.map((v) => [v.viewId, v.reach === 'rows' ? `${String(v.drawn)}/${String(v.held)}${v.partly === undefined ? '' : ` (${String(v.partly)} partly)`}` : v.reach])) : { refused: r.rejected };

describe('savedRows — the rows a saved selection holds, read for a pointer', () => {
  it('a point condition on a keyed table: every row it holds, by its key, and every view draws all of them', async () => {
    const s = library();
    const id = await saved(s, 'poetry', [...POETRY]);
    const r = await s.savedRows(id);
    expect(r).toMatchObject({ ok: true, savedId: id, name: 'poetry', table: 'books', rowIds: ['b1', 'b2', 'b5'], related: [] });
    expect(drawnBy(r)).toEqual({ shelves: '3/3', years: '3/3', bindings: '3/3' });
    expect(r.ok ? r.notJudged : 'refused').toBeUndefined();
  });

  it('two conditions are ANDed, the way applying the picture would leave them', async () => {
    const s = library();
    const id = await saved(s, 'poetry in paperback', [...POETRY, { viewId: 'bindings', kind: 'match', field: 'binding', value: { values: ['paperback'] } }]);
    expect(await s.savedRows(id)).toMatchObject({ ok: true, rowIds: ['b1', 'b5'] });
  });

  it("a selection on the picture's own view: that view still draws every row (its own clause is left off), the others none", async () => {
    const s = library();
    const id = await saved(s, 'poetry', [...POETRY]);
    await s.dispatch({ verb: 'select', viewId: 'shelves', field: 'shelf', value: 'atlases', cause });
    expect(drawnBy(await s.savedRows(id))).toEqual({ shelves: '3/3', years: '0/3', bindings: '0/3' });
  });

  it('a filter elsewhere: every held row is still listed, and each view counts what its own window keeps', async () => {
    const s = library();
    const id = await saved(s, 'poetry', [...POETRY]);
    await s.dispatch({ verb: 'filter', viewId: 'years', field: 'year', range: [1960, 2000], cause });
    const r = await s.savedRows(id);
    expect(r).toMatchObject({ ok: true, rowIds: ['b1', 'b2', 'b5'] });
    expect(drawnBy(r)).toEqual({ shelves: '2/3', years: '3/3', bindings: '2/3' });
  });

  it('a table with no declared key: the ids a window names its rows by', async () => {
    const s = library(false);
    const id = await saved(s, 'atlases', [{ viewId: 'shelves', kind: 'point', field: 'shelf', value: 'atlases' }]);
    const window = await s.viewQuery({ columns: ['shelf'] });
    if (!window.ok) throw new Error(window.rejected);
    expect(await s.savedRows(id)).toMatchObject({ ok: true, rowIds: [window.rowIds[2]] });
  });

  it('a picture the store does not hold is refused in words', async () => {
    expect(await library().savedRows('p9')).toEqual({ ok: false, savedId: 'p9', reason: 'not-held', rejected: 'no saved selection "p9" is held' });
  });

  it('the read lands nothing on the log and moves no cursor', async () => {
    const s = library();
    const id = await saved(s, 'poetry', [...POETRY]);
    await s.dispatch({ verb: 'filter', viewId: 'years', field: 'year', range: [1960, 2000], cause });
    const before = { records: s.log.records.length, cursor: s.cursor() };
    await s.savedRows(id);
    expect({ records: s.log.records.length, cursor: s.cursor() }).toEqual(before);
  });
});

// ── two tables whose ids collide: a row id is never carried across tables bare ──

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
const LEDGER = layerAddress('ledger', 'loans');

function twoTables(relations: readonly { from: { table: string; column: string }; to: { table: string; column: string } }[]): InteractionSession {
  return buildDashboard({
    meta: { title: 'books and loans' },
    data: { books: { rows: NUMBERED, key: 'id' }, loans: { rows: LOANS, key: 'id' } },
    actors: { shelves: { actor: 'user' }, ledger: { actor: 'user', label: 'loans by month' } },
    encodings: [{ viewId: 'ledger', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'loans', table: 'loans', chartKind: 'bar', channels: ['x'], initial: { x: 'month' }, label: 'loans by month' }] }],
    ...(relations.length > 0 ? { relations } : {}),
    defaultTable: 'books',
  } as unknown as DashboardDef, { analyses: allCalculations }).createSession();
}

describe('savedRows — another table lights only through a relation the session holds', () => {
  const POETRY_SHELF = [{ viewId: 'shelves', kind: 'point', field: 'shelf', value: 'poetry' }] as const;

  it('books and loans both keyed 1..N, no relation: book 2 is never loan 2 — the loans layer is unrelated and nothing is carried', async () => {
    const s = twoTables([]);
    const r = await s.savedRows(await saved(s, 'poetry', [...POETRY_SHELF]));
    expect(r).toMatchObject({ ok: true, table: 'books', rowIds: ['2', '4'], related: [] });
    expect(drawnBy(r)[LEDGER]).toBe('unrelated');
  });

  it('one relation (loans.book → books.id): the loans of the held books, by the loans’ own ids, and the layer counts them', async () => {
    const s = twoTables([{ from: { table: 'loans', column: 'book' }, to: { table: 'books', column: 'id' } }]);
    const id = await saved(s, 'poetry', [...POETRY_SHELF]);
    const r = await s.savedRows(id);
    expect(r).toMatchObject({ ok: true, rowIds: ['2', '4'], related: [{ table: 'loans', rowIds: ['1', '3', '5'], via: { near: 'id', far: 'book' } }] });
    expect(r.ok && r.related[0]!.partly).toBeUndefined(); // one-to-many from the ONE side: each loan stands for one book
    expect(drawnBy(r)[LEDGER]).toBe('3/3');
    // a month selected on the layer is ITS clause, left off its own window; it travels the relation and narrows the shelves view to book 2
    const jan = await s.dispatch({ verb: 'select', viewId: LEDGER, field: 'month', value: 'jan', cause });
    expect(jan.ok).toBe(true);
    const after = drawnBy(await s.savedRows(id));
    expect({ ledger: after[LEDGER], shelves: after['shelves'] }).toEqual({ ledger: '3/3', shelves: '1/2' });
  });

  it('two relations join the tables: ambiguous — nothing carried rather than a guess', async () => {
    const s = twoTables([
      { from: { table: 'loans', column: 'book' }, to: { table: 'books', column: 'id' } },
      { from: { table: 'loans', column: 'id' }, to: { table: 'books', column: 'id' } },
    ]);
    const r = await s.savedRows(await saved(s, 'poetry', [...POETRY_SHELF]));
    expect(r).toMatchObject({ ok: true, related: [] });
    expect(drawnBy(r)[LEDGER]).toBe('ambiguous');
  });
});

describe('savedRows — one-to-many from the MANY side: a book stands for all its loans', () => {
  const SHELF = layerAddress('shelfview', 'books');
  it('loans in jan carry books 1 and 2; book 2 also has a loan in mar, so it is only partly in it', async () => {
    const s = buildDashboard({
      meta: { title: 'loans and books' },
      data: { books: { rows: NUMBERED, key: 'id' }, loans: { rows: LOANS, key: 'id' } },
      actors: { months: { actor: 'user' }, shelfview: { actor: 'user' } },
      encodings: [{ viewId: 'shelfview', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'books', table: 'books', chartKind: 'bar', channels: ['x'], initial: { x: 'shelf' } }] }],
      relations: [{ from: { table: 'loans', column: 'book' }, to: { table: 'books', column: 'id' } }],
      defaultTable: 'loans',
    } as unknown as DashboardDef, { analyses: allCalculations }).createSession();
    const r = await s.savedRows(await saved(s, 'january', [{ viewId: 'months', kind: 'point', field: 'month', value: 'jan' }]));
    expect(r).toMatchObject({ ok: true, table: 'loans', rowIds: ['1', '2'], related: [{ table: 'books', rowIds: ['1', '2'], via: { near: 'book', far: 'id' }, partly: ['2'] }] });
    expect(drawnBy(r)[SHELF]).toBe('2/2 (1 partly)');
  });
});

describe("savedRows — an aggregate's table lights through the relation its act minted", () => {
  const AGG = layerAddress('bars', 'agg');
  function aggregated(): InteractionSession {
    return buildDashboard({
      data: { books: { rows: BOOKS, key: 'id' } },
      actors: { shelves: { actor: 'user' }, bars: { actor: 'user' } },
      analyses: { byShelf: { builtin: 'aggregate', table: 'books', name: 'by_shelf', ops: 1, groupBy: ['shelf'], measures: [{ as: 'n', expr: { op: 'sum', args: [{ col: 'year' }] } }] } },
      encodings: [{ viewId: 'bars', chartKind: 'bar', channels: ['x', 'y'], layers: [{ layerId: 'agg', table: 'by_shelf', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'shelf', y: 'n' } }] }],
      defaultTable: 'books',
    } as unknown as DashboardDef, { analyses: allCalculations }).createSession();
  }

  it('before the act the layer’s table is not here; after it the poetry group is carried by the minted shelf → shelf edge', async () => {
    const s = aggregated();
    const id = await saved(s, 'poetry', [...POETRY]);
    expect(drawnBy(await s.savedRows(id))[AGG]).toBe('not-here');
    const made = await s.declareAnalysis('byShelf', { cause });
    expect(made.result).toMatchObject({ ok: true });
    const r = await s.savedRows(id);
    expect(r).toMatchObject({ ok: true, rowIds: ['b1', 'b2', 'b5'], related: [{ table: 'by_shelf', rowIds: ['poetry'], via: { near: 'shelf', far: 'shelf' } }] });
    expect(r.ok && r.related[0]!.partly).toBeUndefined(); // every poetry book is held: the poetry group is wholly in it
    expect(drawnBy(r)[AGG]).toBe('1/1');
  });

  it('a group the picture holds only some of is PARTLY in it; a group it holds every row of is whole', async () => {
    const s = aggregated();
    await s.declareAnalysis('byShelf', { cause });
    const id = await saved(s, 'paperbacks', [{ viewId: 'shelves', kind: 'point', field: 'binding', value: 'paperback' }]);
    const r = await s.savedRows(id);
    expect(r).toMatchObject({ ok: true, rowIds: ['b1', 'b4', 'b5'], related: [{ table: 'by_shelf', partly: ['poetry'] }] });
    expect(r.ok && [...r.related[0]!.rowIds].sort()).toEqual(['letters', 'poetry']);
    expect(drawnBy(r)[AGG]).toBe('2/2 (1 partly)');
  });
});

// ── what it refuses rather than answer with fewer rows, through a hand port ──

const picture = (conditions: SavedSelection['conditions']): SavedSelection => ({ id: 'p1', name: 'pic', conditions, by: 'user', at: '2026-01-01T00:00:00Z' });
const point = { viewId: 'shelves', kind: 'point', field: 'shelf', value: 'poetry' } as const;
const RELATED: RelationEdge = { from: { table: 'loans', column: 'book' }, to: { table: 'books', column: 'id' }, kind: 'many-to-one' } as RelationEdge;

type Win = Extract<ViewQueryResult, { ok: true }>;
const win = (rowIds: readonly string[], over: Partial<Win> = {}): ViewQueryResult =>
  ({ ok: true, columns: [], rows: rowIds.map((id) => ({ id })), rowIds, positional: false, count: rowIds.length, start: 0, version: null, cursor: null, clauses: [], ...over }) as ViewQueryResult;

/** A hand port: the held window answers `held`, a carried one `carried`, a view's window `drawn`. */
function reads(saved: SavedSelection | undefined, over: Partial<SavedRowsReads> & { readonly answer?: (q: ViewQuery) => ViewQueryResult } = {}): SavedRowsReads {
  const { answer, ...rest } = over;
  return {
    table: 'books',
    saved: () => saved,
    holdsView: () => true,
    tableFor: () => 'books',
    columns: async () => [{ name: 'shelf' }, { name: 'year' }],
    tablesHere: () => ['books', 'loans'],
    relations: () => [RELATED],
    places: () => [{ address: 'shelves', table: 'books' }, { address: 'ledger~loans', table: 'loans', label: 'loans by month' }],
    window: async (q) => answer?.(q) ?? (q.viewId === null ? (q.table === 'books' ? win(['r0', 'r1']) : win(['l0'])) : win([], { count: 1 })),
    ...rest,
  };
}

const refusedBy = (answer: (q: ViewQuery) => ViewQueryResult | undefined) => (q: ViewQuery) => answer(q) as ViewQueryResult;
const engineSays = { ok: false, reason: 'engine', rejected: 'the engine fell over' } as const;
/** The held window and the sharing window ask the same table and column: the second ask is the sharing one. */
let sharingAsked = 0;
const moved = { ok: false, reason: 'version-moved', rejected: 'table "books" was refreshed while the window was read — ask again' } as const;

describe('savedRows — what it refuses rather than answer with fewer rows', () => {
  it.each([
    ['empty', picture([]), {}, '"pic" names no condition'],
    ['view', picture([point]), { holdsView: () => false }, 'its condition on "shelves" names a view no longer on the dashboard'],
    ['other-table', picture([point]), { tableFor: () => 'loans' }, 'its condition on "shelves" reads table "loans", not "books"'],
    ['walk', picture([{ viewId: 'graph', kind: 'neighbourhood', field: 'a ↔ b', fields: ['a', 'b'], value: { seed: 'x', derivation: 'ego', hops: 1, ids: ['x'] } }]), {}, 'its condition on "graph" is a walk, asked again only when the selection is applied'],
    ['unreadable', picture([{ viewId: 'scatter', kind: 'cell', field: 'p × q', value: [[1, 2], [3, 4]] }]), {}, 'its condition on "scatter" cannot be read by this build'],
    ['column', picture([{ viewId: 'shelves', kind: 'point', field: 'genre', value: 'x' }]), {}, 'table "books" no longer has the column "genre"'],
    ['engine', picture([point]), { columns: async () => ({ rejected: 'the table cannot be described' }) }, 'the table cannot be described'],
    ['engine', picture([point]), { answer: refusedBy((q) => (q.table === 'books' ? engineSays : undefined)) }, 'the engine fell over'],
    ['version-moved', picture([point]), { answer: refusedBy((q) => (q.table === 'books' ? moved : undefined)) }, moved.rejected],
    ['engine', picture([point]), { answer: refusedBy((q) => (q.table === 'loans' ? engineSays : undefined)) }, 'the engine fell over'],
    ['engine', picture([point]), { answer: refusedBy((q) => (q.viewId === 'ledger~loans' ? engineSays : undefined)) }, 'the engine fell over'],
    ['too-many', picture([point]), { answer: refusedBy((q) => (q.table === 'books' ? win(['r0'], { count: SAVED_ROWS_LIMIT + 1 }) : undefined)) }, `"pic" holds ${String(SAVED_ROWS_LIMIT + 1)} rows, more than the ${String(SAVED_ROWS_LIMIT)} a pointer lights — apply it to see them`],
    ['too-many', picture([point]), { answer: refusedBy((q) => (q.table === 'loans' ? win(['l0'], { count: SAVED_ROWS_LIMIT + 1 }) : undefined)) }, `"pic" holds ${String(SAVED_ROWS_LIMIT + 1)} rows on table "loans", more than the ${String(SAVED_ROWS_LIMIT)} a pointer lights — apply it to see them`],
    ['too-many', picture([point]), { answer: refusedBy((q) => (q.table === 'books' && q.columns?.[0] === 'id' && q.limit === SAVED_ROWS_LIMIT && sharingAsked++ > 0 ? win(['r0'], { count: SAVED_ROWS_LIMIT + 1 }) : undefined)) }, `"pic" shares its "id" values with ${String(SAVED_ROWS_LIMIT + 1)} rows of "books", more than the ${String(SAVED_ROWS_LIMIT)} read to tell which rows of "loans" it fills — apply it to see them`],
    ['engine', picture([point]), { answer: refusedBy((q) => (q.table === 'books' && q.columns?.[0] === 'id' && sharingAsked++ > 0 ? engineSays : undefined)) }, 'the engine fell over'],
  ] as const)('%s: %s', async (reason, saved, over, rejected) => {
    sharingAsked = 0;
    expect(await readSavedRows('p1', reads(saved, over as Parameters<typeof reads>[1]))).toEqual({ ok: false, savedId: 'p1', reason, rejected });
  });

  it('exactly the limit is still answered', async () => {
    const r = await readSavedRows('p1', reads(picture([point]), { answer: refusedBy((q) => (q.table === 'books' ? win(['r0'], { count: SAVED_ROWS_LIMIT }) : undefined)) }));
    expect(r).toMatchObject({ ok: true, rowIds: ['r0'] });
  });

  it('a relation declared the other way round carries the same way, and each table is asked once however many views draw it', async () => {
    const asked: ViewQuery[] = [];
    const r = await readSavedRows(
      'p1',
      reads(picture([point]), {
        relations: () => [{ from: { table: 'books', column: 'id' }, to: { table: 'loans', column: 'book' }, kind: 'many-to-one' } as RelationEdge],
        places: () => [{ address: 'shelves', table: 'books' }, { address: 'a~loans', table: 'loans' }, { address: 'b~loans', table: 'loans' }],
        answer: (q) => (asked.push(q), q.viewId === null ? win(q.table === 'books' ? ['r0'] : ['l0']) : win([], { count: 1 })),
      }),
    );
    expect(r).toMatchObject({ ok: true, related: [{ table: 'loans', rowIds: ['l0'], via: { near: 'id', far: 'book' } }] });
    // the held rows, the carried rows, and the source rows sharing their values (what each carried row stands for)
    expect(asked.filter((q) => q.viewId === null).map((q) => q.table)).toEqual(['books', 'loans', 'books']);
    expect(asked[0]).toMatchObject({ columns: ['id'] });
  });

  it('a relation between two other tables carries nothing here, and is never projected on the held rows', async () => {
    const asked: ViewQuery[] = [];
    const r = await readSavedRows('p1', reads(picture([point]), { relations: () => [{ from: { table: 'a', column: 'x' }, to: { table: 'b', column: 'y' }, kind: 'many-to-one' } as RelationEdge], answer: (q) => (asked.push(q), q.viewId === null ? win(['r0']) : win([], { count: 1 })) }));
    expect(r).toMatchObject({ ok: true, related: [] });
    expect(asked[0]).toMatchObject({ columns: [] });
  });

  it('what windows could not judge is kept, each table and reason once', async () => {
    const notJudged = [{ table: 'books', reason: 'data-replaced' }] as const;
    const r = await readSavedRows('p1', reads(picture([point]), { answer: (q) => (q.viewId === null ? win(['r0'], { notJudged }) : win([], { count: 1, notJudged })) }));
    expect(r).toMatchObject({ ok: true, notJudged: [{ table: 'books', reason: 'data-replaced' }] });
  });
});
