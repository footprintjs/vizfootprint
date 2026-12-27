/**
 * A ROLLUP THROUGH A REAL SESSION: every book of a library holds how many
 * loans are tied to it. The act, a filter in another view, a step back in
 * time, a replay from an export, the other table loaded again, and each
 * refusal followed to the way out it names. The arithmetic is
 * `../calculations/derived/rollup/index/`'s own tests; the laws are `../calculations/derived/rollup/README.md`.
 */
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { vizAsTools } from '../agent/index.js';
import { buildDashboard, buildDashboardAsync, layerAddress, type DashboardDef, type SourceAdapter } from '../def/index.js';
import { duckdbConnection } from '../data/duckdbConnection.js';
import type { InteractionSession } from './index.js';
import { allCalculations } from '../calculations/index.js';

const BOOKS = [{ id: 'atlas', shelf: 'maps' }, { id: 'novel', shelf: 'stories' }, { id: 'poems', shelf: 'stories' }];
const LOANS = [
  { loan: 1, book: 'atlas', next: 'novel', day: 'mon', days: 3 },
  { loan: 2, book: 'atlas', next: null, day: 'tue', days: 5 },
  { loan: 3, book: 'novel', next: 'atlas', day: 'tue', days: 14 },
  { loan: 4, book: 'sold', next: null, day: 'tue', days: 1 },
];
const POINTS = { from: { table: 'loans', column: 'book' }, to: { table: 'books', column: 'id' } };
const WAITS = { from: { table: 'loans', column: 'next' }, to: { table: 'books', column: 'id' } };
const LENT = { builtin: 'rollup', table: 'books', from: 'loans', measures: [{ as: 'lent', expr: { op: 'count', args: [{ col: 'loan' }] } }] } as const;
const DAYS = { as: 'days', expr: { op: 'sum', args: [{ col: 'days' }] } } as const;
const LOANS_AT = layerAddress('desk', 'loans');
const cause = { requestedBy: 'user', computedBy: 'user' } as const;

const library = (over: Partial<DashboardDef> = {}): DashboardDef => ({
  meta: { title: 'a library' },
  data: { books: { rows: BOOKS, key: 'id' }, loans: { rows: LOANS, key: 'loan' } },
  relations: [POINTS],
  actors: { desk: { actor: 'user', label: 'The desk' } },
  encodings: [{ viewId: 'desk', chartKind: 'network', channels: ['x', 'y'], layers: [
    { layerId: 'books', table: 'books', chartKind: 'point', channels: ['x', 'y'], initial: {} },
    { layerId: 'loans', table: 'loans', chartKind: 'line', channels: ['x', 'y'], initial: {} },
  ] }],
  defaultTable: 'books',
  analyses: { lent: LENT },
  ...over,
});
const sessionOn = (def: DashboardDef = library()) => buildDashboard(def, { analyses: allCalculations }).createSession();

async function column(s: InteractionSession, name: string, table = 'books'): Promise<unknown> {
  const res = await s.viewQuery({ table, columns: [name], limit: 50 });
  return res.ok ? res.rows.map((row) => row[name]) : res.rejected;
}
const onTuesday = (s: InteractionSession) => s.dispatch({ verb: 'select', viewId: LOANS_AT, field: 'day', value: 'tue', cause });

describe('the act', () => {
  it('lands a count on every row, 0 included, and carries the record that made it', async () => {
    const s = sessionOn();
    const out = await s.declareAnalysis('lent');
    expect(out).toMatchObject({ materialized: ['lent'], result: { ok: true, output: { tied: { total: 4, counted: 3, skipped: 1 } } } });
    expect(await column(s, 'lent')).toEqual([2, 1, 0]);
    expect(s.log.records.at(-1)!.value).toMatchObject({ id: 'lent', table: 'books', def: LENT });
    expect((await s.overview()).columns['books']!.find((c) => c.field === 'lent')).toMatchObject({ type: 'number' });
  });

  it('is a column like any other: a filter keeps rows by it, and a formula reads it', async () => {
    const s = sessionOn(library({ analyses: { lent: LENT, twice: { builtin: 'formula', expression: 'lent * 2', name: 'twice', table: 'books' } } }));
    await s.declareAnalysis('lent');
    await s.declareAnalysis('twice');
    expect(await column(s, 'twice')).toEqual([4, 2, 0]);
    await s.dispatch({ verb: 'filter', viewId: layerAddress('desk', 'books'), field: 'lent', range: [1, 9], cause });
    expect((await s.selectedRows()).map((row) => row['id'])).toEqual(['atlas', 'novel']);
  });

  it('two rollups follow two relations, each `by` its own, under the names their author chose', async () => {
    const named = (by: string, as: string) => ({ ...LENT, by, measures: [{ ...LENT.measures[0], as }] });
    const s = sessionOn(library({ relations: [POINTS, WAITS], analyses: { taken: named('book', 'taken'), wanted: named('next', 'wanted') } }));
    expect((await s.declareAnalysis('taken')).materialized).toEqual(['taken']);
    expect(await s.declareAnalysis('wanted')).toMatchObject({ materialized: ['wanted'], result: { output: { tied: { total: 4, counted: 2, skipped: 2 } } } });
    expect([await column(s, 'taken'), await column(s, 'wanted')]).toEqual([[2, 1, 0], [1, 1, 0]]);
  });

  it('its commit says which relation was followed, for the definition\'s own record and an act\'s alike', async () => {
    const s = sessionOn();
    await s.declareAnalysis('lent');
    await s.declareAnalysis('mine', { def: { ...LENT, measures: [DAYS] } as never });
    await s.declareAnalysis('lent', { def: LENT as never }); // the same record again, so the declaration in force stands
    expect(s.log.records.map((record) => (record.value as { def: { by?: string } }).def.by)).toEqual(['book', 'book', 'book']);
    expect(s.analysisDeclaredBy('lent')).toMatchObject({ by: 'definition' });
  });

  it('counts 0 everywhere while nothing over there holds a row', async () => {
    const s = sessionOn(library({ data: { books: { rows: BOOKS, key: 'id' }, loans: { rows: [] } } }));
    expect((await s.declareAnalysis('lent')).gap).toBeUndefined();
    expect(await column(s, 'lent')).toEqual([0, 0, 0]);
  });

  it('ties no row the other table does not vouch for, under the absence law that table declares', async () => {
    const loans = LOANS.map((loan) => ({ ...loan, state: loan.loan === 1 ? 'unknown' : 'present' }));
    const s = sessionOn(library({ data: { books: { rows: BOOKS, key: 'id' }, loans: { rows: loans, absence: { field: 'state', states: ['present', 'unknown'] } } } }));
    expect(await s.declareAnalysis('lent')).toMatchObject({ result: { output: { tied: { total: 4, counted: 2, skipped: 2 } } } });
    expect(await column(s, 'lent')).toEqual([1, 1, 0]);
  });

  it('is an assistant\'s to declare and to run', async () => {
    const s = sessionOn(library({ analyses: {} }));
    const answer = await vizAsTools(s).call('viz.declare_analysis', { analysisId: 'mine', table: 'books', def: { ...LENT, measures: [DAYS] } });
    expect(answer).toMatchObject({ ok: true });
    expect(await column(s, 'days')).toEqual([8, 14, null]);
  });
});

it.each([
  { keys: 'text', of: (id: string) => id },
  { keys: 'number', of: (id: string) => id.length * 10 + id.charCodeAt(0) },
])('says the same when the table it reads is in DuckDB, joined on $keys keys', async ({ of }) => {
  const connection = await duckdbConnection()();
  const books = BOOKS.map(({ id }) => ({ id: of(id) }));
  const loans = LOANS.map(({ book, ...loan }) => ({ ...loan, book: of(book) }));
  const lands = async (engine: 'memory' | 'wasm') => {
    const def = library({ data: { books: { rows: books, key: 'id' }, loans: { rows: loans, engine } }, analyses: { lent: { ...LENT, measures: [...LENT.measures, DAYS] } } });
    const s = buildDashboard(def, { analyses: allCalculations, openSqlConnection: async () => connection }).createSession();
    expect((await s.declareAnalysis('lent')).gap).toBeUndefined();
    return [await column(s, 'lent'), await column(s, 'days')];
  };
  for (const engine of ['memory', 'wasm'] as const) expect(await lands(engine), engine).toEqual([[2, 1, 0], [8, 14, null]]);
  await connection.close?.();
});

describe('a filter in another view, and time', () => {
  it('a filter on the table read moves the answer, why() names it, and a filter on the table written does not', async () => {
    const s = sessionOn();
    const pick = await onTuesday(s);
    await s.dispatch({ verb: 'select', viewId: layerAddress('desk', 'books'), field: 'shelf', value: 'maps', cause });
    const out = await s.declareAnalysis('lent');
    expect(out).toMatchObject({ result: { output: { tied: { total: 3, counted: 2, skipped: 1 } } } });
    expect(await column(s, 'lent')).toEqual([1]); // of the books, only the one the view on them still shows
    await s.dispatch({ verb: 'select', viewId: layerAddress('desk', 'books'), field: 'shelf', value: null, cause });
    expect(await column(s, 'lent')).toEqual([1, 1, 0]);
    const why = s.why({ kind: 'column', column: 'lent' });
    expect(why.ok && why.commits.filter((c) => c.kind === 'input-selection').map((c) => c.id)).toEqual([pick.ok && pick.commit!.id]);
  });

  it('a step back shows the column as it stood there, and none before the act', async () => {
    const s = sessionOn();
    const start = await s.dispatch({ verb: 'select', viewId: layerAddress('desk', 'books'), field: 'shelf', value: null, cause });
    const first = await s.declareAnalysis('lent');
    const pick = await onTuesday(s);
    await s.declareAnalysis('lent');
    expect(await column(s, 'lent')).toEqual([1, 1, 0]);
    expect(s.seek(pick.ok ? pick.commit!.id : '').ok).toBe(true);
    expect(await column(s, 'lent')).toEqual([2, 1, 0]);
    expect(s.seek(first.commit!.id).ok).toBe(true);
    expect(await column(s, 'lent')).toEqual([2, 1, 0]);
    expect(s.seek(start.ok ? start.commit!.id : '').ok).toBe(true);
    expect((await s.overview()).columns['books']!.map((c) => c.field)).not.toContain('lent');
  });

  it('is rebuilt from an export alone, the filter with it, by a dashboard that declares no analysis', async () => {
    const s = sessionOn();
    await s.declareAnalysis('lent');
    await onTuesday(s);
    await s.declareAnalysis('lent');
    const fresh = sessionOn(library({ analyses: {} }));
    expect(await fresh.replay(JSON.stringify(s.log.records))).toMatchObject({ ok: true, landed: 3, reran: 2, filed: 0 });
    expect(await column(fresh, 'lent')).toEqual(await column(s, 'lent'));
  });

  it('replays the same after a second relation is declared: the column, a formula over it, and the relation followed', async () => {
    const twice = { builtin: 'formula', expression: 'lent * 2', name: 'twice', table: 'books' } as const;
    const s = sessionOn(library({ analyses: { lent: LENT, twice } }));
    await s.declareAnalysis('lent');
    await s.declareAnalysis('twice');
    for (const analyses of [{ lent: LENT, twice }, {}] as DashboardDef['analyses'][]) {
      const fresh = sessionOn(library({ relations: [WAITS, POINTS], analyses }));
      expect(await fresh.replay(JSON.stringify(s.log.records))).toMatchObject({ ok: true, reran: 2, filed: 0 });
      expect([await column(fresh, 'lent'), await column(fresh, 'twice')]).toEqual([[2, 1, 0], [4, 2, 0]]);
      // the declaration the log brought is in force, so a run after the replay still knows which
      expect((await fresh.declareAnalysis('lent')).materialized).toEqual(['lent']);
    }
  });

  it('files a gap in words where the relation it followed is no longer declared', async () => {
    const s = sessionOn();
    await s.declareAnalysis('lent');
    const fresh = sessionOn(library({ relations: [WAITS], analyses: {} }));
    expect(await fresh.replay(JSON.stringify(s.log.records))).toMatchObject({ reran: 0, filed: 1 });
    expect(fresh.gaps().at(-1)!.detail).toContain('by "book", but no declared relation points there from that column; by may be "next"');
  });

  it('an export replayed where no relation is declared files a gap in words and lands no column', async () => {
    const s = sessionOn();
    await s.declareAnalysis('lent');
    const fresh = sessionOn(library({ relations: [], analyses: {} }));
    expect(await fresh.replay(JSON.stringify(s.log.records))).toMatchObject({ reran: 0, filed: 1 });
    expect(fresh.gaps().at(-1)!.detail).toContain('no declared relation points from "loans" at "books" — declare the relation first');
    expect((await fresh.overview()).columns['books']!.map((c) => c.field)).not.toContain('lent');
  });
});

describe('the other table loaded again', () => {
  it('the next act counts the new rows; the act before stays what it was over the old ones', async () => {
    let now: { rows: readonly Record<string, unknown>[]; version: string } = { rows: LOANS, version: 'v1' };
    const carrier: SourceAdapter = {
      via: 'http',
      open: async () => ({ capabilities: { live: false, pushdown: false as const }, snapshot: async () => ({ ...now, retrievedAt: 'now' }), close: async () => {} }),
    };
    const def = library({ data: { books: { rows: BOOKS, key: 'id' }, loans: { source: { format: 'rows', via: 'http', at: 'https://example.test/loans' }, key: 'loan' } } } as Partial<DashboardDef>);
    const dash = await buildDashboardAsync(def, { analyses: allCalculations, sources: [carrier] });
    const s = dash.createSession();
    const before = await s.declareAnalysis('lent');
    now = { rows: [...LOANS, { loan: 5, book: 'poems', next: null, day: 'wed', days: 2 }], version: 'v2' };
    expect((await dash.refresh(['loans'])).tables['loans']).toMatchObject({ changed: true, rows: 5 });
    expect(await column(s, 'lent')).toEqual([2, 1, 0]);
    expect(before.commit!.data).toMatchObject({ loans: 'v1' });
    const again = await s.declareAnalysis('lent');
    expect(await column(s, 'lent')).toEqual([2, 1, 1]);
    expect(again.commit!.data).toMatchObject({ loans: 'v2' });
  });
});

describe('what is refused, and the way out each sentence names', () => {
  const refusal = async (over: Partial<DashboardDef>) => {
    const s = sessionOn(library(over));
    const out = await s.declareAnalysis('lent');
    expect(out.commit).toBeUndefined();
    expect(s.log.records).toHaveLength(0);
    return out.gap!;
  };

  it('no relation: the words every read of a second table gets', async () => {
    expect(await refusal({ relations: [] })).toMatchObject({ code: 'guard-failed', detail: 'analysis "lent" reads table "loans", which no declared relation joins to "books" — declare the relation first' });
  });

  it('a relation that points the other way', async () => {
    const back = library({ analyses: { lent: { ...LENT, table: 'loans', from: 'books', measures: [{ as: 'n', expr: { op: 'count', args: [{ col: 'id' }] } }] } } });
    const out = await sessionOn(back).declareAnalysis('lent', { table: 'loans' });
    expect(out.gap!.detail).toBe('analysis "lent" rolls "books" up onto "loans", but no declared relation points from "books" at "loans" — declare the relation first');
  });

  it('two relations and no word on which, or a column none points from: naming one of those listed lands', async () => {
    const relations = [POINTS, WAITS];
    expect(await refusal({ relations })).toMatchObject({ code: 'derive-invalid', detail: 'analysis "lent" rolls "loans" up onto "books", and 2 declared relations point there; say which one to follow with by, one of "book", "next"' });
    expect((await refusal({ relations, analyses: { lent: { ...LENT, by: 'day' } } })).detail).toBe('analysis "lent" rolls "loans" up onto "books" by "day", but no declared relation points there from that column; by may be one of "book", "next"');
    for (const by of ['book', 'next']) expect((await sessionOn(library({ relations, analyses: { lent: { ...LENT, by } } })).declareAnalysis('lent')).materialized).toEqual(['lent']);
  });

  it('a measure over a column that is not there, or of a kind it cannot take, in an aggregate\'s words', async () => {
    const measured = (expr: object) => refusal({ analyses: { lent: { ...LENT, measures: [{ as: 'n', expr }] } as never } });
    expect(await measured({ op: 'sum', args: [{ col: 'pages' }] })).toMatchObject({ code: 'derive-invalid', detail: 'measure "n": this column reads "pages", which table "loans" does not have — it has loan, book, next, day, days' });
    expect((await measured({ op: 'sum', args: [{ col: 'day' }] })).detail).toMatch(/^measure "n": .*day/);
  });

  it('a table that cannot say what its columns are, as a source refusal that names it', async () => {
    const def = library({ data: { books: { rows: BOOKS, key: 'id' }, loans: { rows: LOANS, engine: 'wasm' } } });
    const s = buildDashboard(def, { analyses: allCalculations, openSqlConnection: () => Promise.reject(new Error('no database here')) }).createSession();
    const out = await s.declareAnalysis('lent');
    expect(out.commit).toBeUndefined();
    expect(out.gap).toMatchObject({ code: 'derive-source-refused' });
    expect(out.gap!.detail).toContain('analysis "lent" could not be judged against table "loans"');
  });

  it('a name the table already declares: the session\'s own law, and another name lands', async () => {
    const named = (as: string) => library({ analyses: { lent: { ...LENT, measures: [{ ...LENT.measures[0], as }] } } });
    const out = await sessionOn(named('shelf')).declareAnalysis('lent');
    expect([out.result.ok, out.commit]).toEqual([false, undefined]);
    expect(out.gap!.detail).toBe('analysis "lent" would write column "shelf" over the declared source column "shelf" of table "books" — a computed column may not take a source column\'s name');
    expect((await sessionOn(named('lent')).declareAnalysis('lent')).gap).toBeUndefined();
  });

  it('a key that names two rows, and one key held as two types', async () => {
    const over = (books: readonly object[], loans: readonly object[]) => sessionOn(library({ data: { books: { rows: books as never, key: 'id' }, loans: { rows: loans as never } } })).declareAnalysis('lent');
    await expect(over([{ id: 'a' }, { id: 'a' }], [{ loan: 1, book: 'a' }])).rejects.toThrow('keep one row per "id"');
    await expect(over([{ id: 1 }], [{ loan: 1, book: '1' }])).rejects.toThrow('make the two columns one type');
    expect((await over([{ id: '1' }], [{ loan: 1, book: '1' }])).gap).toBeUndefined();
  });
});

it('the definition door refuses a record that is not a rollup, before anything is built', () => {
  const door = (record: object) => () => buildDashboard(library({ analyses: { lent: record as never } }), { analyses: allCalculations });
  expect(door({ builtin: 'rollup', table: 'books' })).toThrow('analyses["lent"].from');
  expect(door({ ...LENT, joins: [] })).toThrow('joins');
  expect(door({ ...LENT, by: ['book'] })).toThrow('by');
  expect(door({ ...LENT, measures: [{ as: 'n' }] })).toThrow('measures');
  expect(door({ ...LENT, where: 'day' })).toThrow('where');
});

it('the runnable example in the guide lands what the guide says', async () => {
  const shown = vi.spyOn(console, 'table').mockImplementation(() => undefined);
  try {
    await import(/* @vite-ignore */ fileURLToPath(new URL('../../examples/roll-up.mjs', import.meta.url))); // it checks its own answers
    expect(shown.mock.calls.at(-1)?.[0]).toHaveLength(3);
  } finally {
    shown.mockRestore();
  }
});
