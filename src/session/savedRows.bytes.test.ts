/**
 * THE SAVED-SELECTION READ ANSWERS BYTE FOR BYTE AS IT DID BEFORE ITS FACTORING.
 *
 * `readSavedRows` became a thin wrapper over the one rows read
 * (`./savedRows.ts` · `readRows`), which the moment read (`rowsAt`) shares. This
 * scenario was run against main `8e9b792b`, before that factoring; the SHA-256
 * below is of its JSON there. It asks every kind of answer the read gives — rows
 * on one table, rows carried by a relation, a group only partly in it, a view
 * that is unrelated, ambiguous or not here, each refusal with its sentence — and
 * the test hashes it again now. Nothing is masked: no answer holds a clock.
 * To see the bytes the hash stands for, print `JSON.stringify(await scenario(), null, 1)`.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Cause } from '../cause/index.js';
import { buildDashboard, type DashboardDef } from '../def/index.js';
import type { RelationEdge, SavedSelection } from '../def/types.js';
import { SAVED_ROWS_LIMIT, readSavedRows, type SavedRowsReads } from './savedRows.js';
import type { InteractionSession, ViewQuery, ViewQueryResult } from './index.js';
import { allCalculations } from '../calculations/index.js';

/** Main `8e9b792b`'s bytes for this scenario (hashed there, before the factoring). */
const MAIN_SHA256 = 'f1e65095b86fad9bffae9e1a2ec36e072e358e926506cf911aa41694f598976c';

const cause: Cause = { requestedBy: 'user', computedBy: 'user' };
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
const POETRY = [{ viewId: 'shelves', kind: 'point', field: 'shelf', value: 'poetry' }] as const;
const LOANS_BOOK = { from: { table: 'loans', column: 'book' }, to: { table: 'books', column: 'id' } };

const library = (keyed = true): InteractionSession =>
  buildDashboard({
    meta: { title: 'the library' },
    data: { books: { source: { format: 'rows', via: 'inline', at: BOOKS }, ...(keyed ? { key: 'id' } : {}) } },
    actors: { shelves: { actor: 'user' }, years: { actor: 'user' }, bindings: { actor: 'user' } },
    defaultTable: 'books',
  }, { analyses: allCalculations }).createSession();

const twoTables = (relations: readonly unknown[]): InteractionSession =>
  buildDashboard({
    meta: { title: 'books and loans' },
    data: { books: { rows: NUMBERED, key: 'id' }, loans: { rows: LOANS, key: 'id' } },
    actors: { shelves: { actor: 'user' }, ledger: { actor: 'user', label: 'loans by month' } },
    encodings: [{ viewId: 'ledger', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'loans', table: 'loans', chartKind: 'bar', channels: ['x'], initial: { x: 'month' }, label: 'loans by month' }] }],
    ...(relations.length > 0 ? { relations } : {}),
    defaultTable: 'books',
  } as unknown as DashboardDef, { analyses: allCalculations }).createSession();

const aggregated = (): InteractionSession =>
  buildDashboard({
    data: { books: { rows: BOOKS, key: 'id' } },
    actors: { shelves: { actor: 'user' }, bars: { actor: 'user' } },
    analyses: { byShelf: { builtin: 'aggregate', table: 'books', name: 'by_shelf', ops: 1, groupBy: ['shelf'], measures: [{ as: 'n', expr: { op: 'sum', args: [{ col: 'year' }] } }] } },
    encodings: [{ viewId: 'bars', chartKind: 'bar', channels: ['x', 'y'], layers: [{ layerId: 'agg', table: 'by_shelf', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'shelf', y: 'n' } }] }],
    defaultTable: 'books',
  } as unknown as DashboardDef, { analyses: allCalculations }).createSession();

function save(s: InteractionSession, name: string, conditions: SavedSelection['conditions']): string {
  const made = s.saveSelection(name, { conditions });
  if (!made.ok) throw new Error(made.rejected);
  return made.saved.id;
}

// ── the hand port the refusals are asked through ──
const picture = (conditions: SavedSelection['conditions']): SavedSelection => ({ id: 'p1', name: 'pic', conditions, by: 'user', at: '2026-01-01T00:00:00Z' });
const point = { viewId: 'shelves', kind: 'point', field: 'shelf', value: 'poetry' } as const;
type Win = Extract<ViewQueryResult, { ok: true }>;
const win = (rowIds: readonly string[], over: Partial<Win> = {}): ViewQueryResult =>
  ({ ok: true, columns: [], rows: rowIds.map((id) => ({ id })), rowIds, positional: false, count: rowIds.length, start: 0, version: null, cursor: null, clauses: [], ...over }) as ViewQueryResult;
function reads(saved: SavedSelection | undefined, over: Partial<SavedRowsReads> & { readonly answer?: (q: ViewQuery) => ViewQueryResult | undefined } = {}): SavedRowsReads {
  const { answer, ...rest } = over;
  return {
    table: 'books',
    saved: () => saved,
    holdsView: () => true,
    tableFor: () => 'books',
    columns: async () => [{ name: 'shelf' }, { name: 'year' }],
    tablesHere: () => ['books', 'loans'],
    relations: () => [{ ...LOANS_BOOK, kind: 'many-to-one' } as RelationEdge],
    places: () => [{ address: 'shelves', table: 'books' }, { address: 'ledger~loans', table: 'loans', label: 'loans by month' }],
    window: async (q) => answer?.(q) ?? (q.viewId === null ? (q.table === 'books' ? win(['r0', 'r1']) : win(['l0'])) : win([], { count: 1 })),
    ...rest,
  };
}
const engineSays = { ok: false, reason: 'engine', rejected: 'the engine fell over' } as const;
const moved = { ok: false, reason: 'version-moved', rejected: 'table "books" was refreshed while the window was read — ask again' } as const;

/** Every kind of answer the read gives, in one list. */
export async function scenario(): Promise<unknown[]> {
  const out: unknown[] = [];
  // one table: plain, ANDed, own view selected, a filter elsewhere, no key, not held
  {
    const s = library();
    const poetry = save(s, 'poetry', [...POETRY]);
    const both = save(s, 'poetry in paperback', [...POETRY, { viewId: 'bindings', kind: 'match', field: 'binding', value: { values: ['paperback'] } }]);
    out.push(await s.savedRows(poetry), await s.savedRows(both));
    await s.dispatch({ verb: 'select', viewId: 'shelves', field: 'shelf', value: 'atlases', cause });
    out.push(await s.savedRows(poetry));
    await s.dispatch({ verb: 'filter', viewId: 'years', field: 'year', range: [1960, 2000], cause });
    out.push(await s.savedRows(poetry), await s.savedRows('p9'));
  }
  {
    const s = library(false);
    out.push(await s.savedRows(save(s, 'atlases', [{ viewId: 'shelves', kind: 'point', field: 'shelf', value: 'atlases' }])));
  }
  // two tables: unrelated, one relation (and a month selected on the layer), two relations
  {
    const s = twoTables([]);
    out.push(await s.savedRows(save(s, 'poetry', [...POETRY])));
  }
  {
    const s = twoTables([LOANS_BOOK]);
    const id = save(s, 'poetry', [...POETRY]);
    out.push(await s.savedRows(id));
    await s.dispatch({ verb: 'select', viewId: 'ledger~loans', field: 'month', value: 'jan', cause });
    out.push(await s.savedRows(id));
  }
  {
    const s = twoTables([LOANS_BOOK, { from: { table: 'loans', column: 'id' }, to: { table: 'books', column: 'id' } }]);
    out.push(await s.savedRows(save(s, 'poetry', [...POETRY])));
  }
  // the many side: a book only partly in it
  {
    const s = buildDashboard({
      meta: { title: 'loans and books' },
      data: { books: { rows: NUMBERED, key: 'id' }, loans: { rows: LOANS, key: 'id' } },
      actors: { months: { actor: 'user' }, shelfview: { actor: 'user' } },
      encodings: [{ viewId: 'shelfview', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'books', table: 'books', chartKind: 'bar', channels: ['x'], initial: { x: 'shelf' } }] }],
      relations: [LOANS_BOOK],
      defaultTable: 'loans',
    } as unknown as DashboardDef, { analyses: allCalculations }).createSession();
    out.push(await s.savedRows(save(s, 'january', [{ viewId: 'months', kind: 'point', field: 'month', value: 'jan' }])));
  }
  // an aggregate: not here, then minted; a group partly in it
  {
    const s = aggregated();
    const poetry = save(s, 'poetry', [...POETRY]);
    out.push(await s.savedRows(poetry));
    await s.declareAnalysis('byShelf', { cause });
    out.push(await s.savedRows(poetry), await s.savedRows(save(s, 'paperbacks', [{ viewId: 'shelves', kind: 'point', field: 'binding', value: 'paperback' }])));
  }
  // every refusal, through the hand port
  let sharing = 0;
  const cases: readonly [SavedSelection | undefined, Parameters<typeof reads>[1]][] = [
    [undefined, {}],
    [picture([]), {}],
    [picture([point]), { holdsView: () => false }],
    [picture([point]), { tableFor: () => 'loans' }],
    [picture([{ viewId: 'graph', kind: 'neighbourhood', field: 'a ↔ b', fields: ['a', 'b'], value: { seed: 'x', derivation: 'ego', hops: 1, ids: ['x'] } }]), {}],
    [picture([{ viewId: 'scatter', kind: 'cell', field: 'p × q', value: [[1, 2], [3, 4]] }]), {}],
    [picture([{ viewId: 'shelves', kind: 'point', field: 'genre', value: 'x' }]), {}],
    [picture([point]), { columns: async () => ({ rejected: 'the table cannot be described' }) }],
    [picture([point]), { answer: (q) => (q.table === 'books' ? engineSays : undefined) }],
    [picture([point]), { answer: (q) => (q.table === 'books' ? moved : undefined) }],
    [picture([point]), { answer: (q) => (q.table === 'loans' ? engineSays : undefined) }],
    [picture([point]), { answer: (q) => (q.viewId === 'ledger~loans' ? engineSays : undefined) }],
    [picture([point]), { answer: (q) => (q.table === 'books' ? win(['r0'], { count: SAVED_ROWS_LIMIT + 1 }) : undefined) }],
    [picture([point]), { answer: (q) => (q.table === 'loans' ? win(['l0'], { count: SAVED_ROWS_LIMIT + 1 }) : undefined) }],
    [picture([point]), { answer: (q) => (q.table === 'books' && q.columns?.[0] === 'id' && sharing++ > 0 ? win(['r0'], { count: SAVED_ROWS_LIMIT + 1 }) : undefined) }],
    [picture([point]), { answer: (q) => (q.table === 'books' && q.columns?.[0] === 'id' && sharing++ > 0 ? engineSays : undefined) }],
    [picture([point]), { answer: (q) => (q.viewId === null ? win(['r0'], { notJudged: [{ table: 'books', reason: 'data-replaced' }] }) : undefined) }],
  ];
  for (const [saved, over] of cases) {
    sharing = 0;
    out.push(await readSavedRows('p1', reads(saved, over)));
  }
  return out;
}

describe('savedRows — byte for byte as before the read was factored', () => {
  it("hashes to main's bytes", async () => {
    const bytes = JSON.stringify(await scenario());
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(MAIN_SHA256);
  });
});
