/**
 * THE ROWS A SAVED SELECTION HOLDS — a read for a pointer, never an act.
 *
 * | case | before | after |
 * |---|---|---|
 * | a picture of one point condition, keyed table | no door: a picture is logic, it named no rows | its rows by the key's value, one per row, `shown` = all of them |
 * | two conditions on two views | — | ANDed: only rows that pass both |
 * | a live filter elsewhere removes some of its rows | — | `rowIds` still lists every row it holds; `shown` counts the kept ones |
 * | a table that declares no key | — | the ids a window names rows by (`<version>#<index>`) |
 * | a picture the store does not hold | — | refused `not-held`, in words |
 * | the read itself | — | lands nothing on the log, moves no cursor |
 * | a condition on a view gone, on another table, a walk, an unreadable one, a column gone, no conditions | — | refused with its own code and sentence, never fewer rows |
 * | more rows than the limit | — | refused `too-many`, never cut short |
 * | an engine refusal, on the rows or on the count under the live selections | — | refused `engine` with the engine's words |
 * | an engine that answers rows without their indices | — | each row is named with no index (a keyed table's ids need none) |
 */
import { describe, expect, it } from 'vitest';
import type { Cause } from '../cause/index.js';
import { buildDashboard } from '../def/index.js';
import type { DataProviderRejection, EvaluateResult } from '../data/types.js';
import type { SavedSelection } from '../def/types.js';
import { SAVED_ROWS_LIMIT, readSavedRows, type SavedRowsReads } from './savedRows.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user' };
const BOOKS = [
  { id: 'b1', shelf: 'poetry', binding: 'paperback', year: 1955 },
  { id: 'b2', shelf: 'poetry', binding: 'hardback', year: 1971 },
  { id: 'b3', shelf: 'atlases', binding: 'hardback', year: 1971 },
  { id: 'b4', shelf: 'letters', binding: 'paperback', year: 1988 },
  { id: 'b5', shelf: 'poetry', binding: 'paperback', year: 1990 },
];

function library(keyed = true) {
  return buildDashboard({
    meta: { title: 'the library' },
    data: { books: { source: { format: 'rows', via: 'inline', at: BOOKS }, ...(keyed ? { key: 'id' } : {}) } },
    actors: { shelves: { actor: 'user' }, years: { actor: 'user' }, bindings: { actor: 'user' } },
    defaultTable: 'books',
  }).createSession();
}

describe('savedRows — the rows a saved selection holds, read for a pointer', () => {
  it('a point condition on a keyed table: every row it holds, by its key, and all of them shown', async () => {
    const s = library();
    const saved = s.saveSelection('poetry', { conditions: [{ viewId: 'shelves', kind: 'point', field: 'shelf', value: 'poetry' }] });
    if (!saved.ok) throw new Error(saved.rejected);
    expect(await s.savedRows(saved.saved.id)).toEqual({ ok: true, savedId: saved.saved.id, name: 'poetry', table: 'books', rowIds: ['b1', 'b2', 'b5'], shown: 3 });
  });

  it('two conditions are ANDed, the way applying the picture would leave them', async () => {
    const s = library();
    const saved = s.saveSelection('poetry in paperback', {
      conditions: [
        { viewId: 'shelves', kind: 'point', field: 'shelf', value: 'poetry' },
        { viewId: 'bindings', kind: 'match', field: 'binding', value: { values: ['paperback'] } },
      ],
    });
    if (!saved.ok) throw new Error(saved.rejected);
    expect(await s.savedRows(saved.saved.id)).toMatchObject({ ok: true, rowIds: ['b1', 'b5'], shown: 2 });
  });

  it('a live filter that removes some of its rows: every held row is still listed, and `shown` counts what the filter keeps', async () => {
    const s = library();
    const saved = s.saveSelection('poetry', { conditions: [{ viewId: 'shelves', kind: 'point', field: 'shelf', value: 'poetry' }] });
    if (!saved.ok) throw new Error(saved.rejected);
    await s.dispatch({ verb: 'filter', viewId: 'years', field: 'year', range: [1960, 2000], cause });
    expect(await s.savedRows(saved.saved.id)).toMatchObject({ ok: true, rowIds: ['b1', 'b2', 'b5'], shown: 2 });
  });

  it('a table with no declared key: the ids a window names its rows by', async () => {
    const s = library(false);
    const saved = s.saveSelection('atlases', { conditions: [{ viewId: 'shelves', kind: 'point', field: 'shelf', value: 'atlases' }] });
    if (!saved.ok) throw new Error(saved.rejected);
    const window = await s.viewQuery({ columns: ['shelf'] });
    if (!window.ok) throw new Error(window.rejected);
    expect(await s.savedRows(saved.saved.id)).toMatchObject({ ok: true, rowIds: [window.rowIds[2]], shown: 1 });
  });

  it('a picture the store does not hold is refused in words', async () => {
    expect(await library().savedRows('p9')).toEqual({ ok: false, savedId: 'p9', reason: 'not-held', rejected: 'no saved selection "p9" is held' });
  });

  it('the read lands nothing on the log and moves no cursor', async () => {
    const s = library();
    const saved = s.saveSelection('poetry', { conditions: [{ viewId: 'shelves', kind: 'point', field: 'shelf', value: 'poetry' }] });
    if (!saved.ok) throw new Error(saved.rejected);
    await s.dispatch({ verb: 'filter', viewId: 'years', field: 'year', range: [1960, 2000], cause });
    const before = { records: s.log.records.length, cursor: s.cursor() };
    await s.savedRows(saved.saved.id);
    expect({ records: s.log.records.length, cursor: s.cursor() }).toEqual(before);
  });
});

/** A hand port over one picture, for the refusals the real dashboard above cannot reach. */
function reads(saved: SavedSelection | undefined, over: Partial<SavedRowsReads> = {}): SavedRowsReads {
  const answer = (count: number): EvaluateResult => ({ sql: '', count, rows: Array.from({ length: Math.min(count, 2) }, (_, i) => ({ id: `r${String(i)}` })), indices: [0, 1] }) as unknown as EvaluateResult;
  return {
    table: 'books',
    saved: () => saved,
    holdsView: () => true,
    tableFor: () => 'books',
    columns: async () => [{ name: 'shelf' }, { name: 'year' }],
    live: async () => [],
    evaluate: async () => answer(2),
    rowId: (row) => String(row['id']),
    ...over,
  };
}

const picture = (conditions: SavedSelection['conditions']): SavedSelection => ({ id: 'p1', name: 'pic', conditions, by: 'user', at: '2026-01-01T00:00:00Z' });
const point = { viewId: 'shelves', kind: 'point', field: 'shelf', value: 'poetry' } as const;
const engineSays: DataProviderRejection = { ok: false, engine: 'memory', operation: 'evaluate', reason: 'no-backend-connection', detail: 'the engine fell over' };

describe('savedRows — what it refuses rather than answer with fewer rows', () => {
  it.each([
    ['empty', picture([]), {}, '"pic" names no condition'],
    ['view', picture([point]), { holdsView: () => false }, 'its condition on "shelves" names a view no longer on the dashboard'],
    ['other-table', picture([point]), { tableFor: () => 'loans' }, 'its condition on "shelves" reads table "loans", not "books"'],
    ['walk', picture([{ viewId: 'graph', kind: 'neighbourhood', field: 'a ↔ b', fields: ['a', 'b'], value: { seed: 'x', derivation: 'ego', hops: 1, ids: ['x'] } }]), {}, 'its condition on "graph" is a walk, asked again only when the selection is applied'],
    ['unreadable', picture([{ viewId: 'scatter', kind: 'cell', field: 'p × q', value: [[1, 2], [3, 4]] }]), {}, 'its condition on "scatter" cannot be read by this build'],
    ['column', picture([{ viewId: 'shelves', kind: 'point', field: 'genre', value: 'x' }]), {}, 'table "books" no longer has the column "genre"'],
    ['engine', picture([point]), { columns: async () => ({ rejected: 'the table cannot be described' }) }, 'the table cannot be described'],
    ['engine', picture([point]), { evaluate: async () => engineSays }, 'the engine fell over'],
    ['engine', picture([point]), { evaluate: async () => ({ ok: false, engine: 'memory', operation: 'evaluate', reason: 'no-backend-connection' }) as DataProviderRejection }, 'no-backend-connection'],
    ['engine', picture([point]), { evaluate: async (_c: unknown, o: { mode: string }) => (o.mode === 'count' ? engineSays : ({ sql: '', count: 1, rows: [{ id: 'r0' }], indices: [0] } as unknown as EvaluateResult)) }, 'the engine fell over'],
    ['engine', picture([point]), { evaluate: async (_c: unknown, o: { mode: string }) => (o.mode === 'count' ? ({ ok: false, engine: 'memory', operation: 'evaluate', reason: 'no-backend-connection' } as DataProviderRejection) : ({ sql: '', count: 1, rows: [{ id: 'r0' }], indices: [0] } as unknown as EvaluateResult)) }, 'no-backend-connection'],
    ['too-many', picture([point]), { evaluate: async () => ({ sql: '', count: SAVED_ROWS_LIMIT + 1 }) as unknown as EvaluateResult }, `"pic" holds ${String(SAVED_ROWS_LIMIT + 1)} rows, more than the ${String(SAVED_ROWS_LIMIT)} a pointer lights — apply it to see them`],
  ] as const)('%s: %s', async (reason, saved, over, rejected) => {
    expect(await readSavedRows('p1', reads(saved, over as Partial<SavedRowsReads>))).toEqual({ ok: false, savedId: 'p1', reason, rejected });
  });

  it('rows answered without indices are named with no index', async () => {
    const seen: (number | undefined)[] = [];
    const r = await readSavedRows('p1', reads(picture([point]), { evaluate: async () => ({ sql: '', count: 1, rows: [{ id: 'r0' }] }) as unknown as EvaluateResult, rowId: (row, index) => (seen.push(index), String(row['id'])) }));
    expect({ r, seen }).toMatchObject({ r: { ok: true, rowIds: ['r0'] }, seen: [undefined] });
  });

  it('an engine that answers no rows at all names none', async () => {
    expect(await readSavedRows('p1', reads(picture([point]), { evaluate: async () => ({ sql: '', count: 0 }) as unknown as EvaluateResult }))).toMatchObject({ ok: true, rowIds: [], shown: 0 });
  });

  it('exactly the limit is still answered', async () => {
    const r = await readSavedRows('p1', reads(picture([point]), { evaluate: async (_c, o) => ({ sql: '', count: o.mode === 'count' ? 1 : SAVED_ROWS_LIMIT, rows: [{ id: 'r0' }], indices: [0] }) as unknown as EvaluateResult }));
    expect(r).toMatchObject({ ok: true, rowIds: ['r0'], shown: 1 });
  });
});
