/**
 * A DATE RANGE ON A LIVE MOSAIC `Selection` KEEPS THE ROWS THE SQL PROVIDER
 * KEEPS — run on a real Mosaic `Coordinator` over a real DuckDB.
 *
 * The adapter used to build a date range with Mosaic's own factories: two
 * kept ends as `BETWEEN "2026-01-01" AND "2026-02-01"` (the ends read as
 * column names, a statement the engine cannot bind), an end that leaves its
 * value out as a comparison of text. Neither is the comparison the data
 * engines run. It builds the range from the rule's own SQL now
 * (`../data/predicate.ts` · `executablePredicateSQL`), so there is one
 * comparison.
 *
 * FOUR ANSWERS, SIDE BY SIDE, for every range: the live selection (a Mosaic
 * client filtered by the `Selection`, queried through the coordinator), the
 * SQL provider (`wasmProvider` over the same connection), the memory engine,
 * and THE ORACLE: each row's moment written here as a number (`Date.UTC`),
 * compared with the ends' numbers by plain arithmetic.
 *
 * TWO VIEWS ON ONE CROSSFILTER: the brushing view's own client and another
 * view's client (and a third that asks an aggregate) share one `Selection`.
 * The range the first sets filters the others and never itself. Run with
 * Mosaic's pre-aggregation off and on; a control shows pre-aggregation is
 * live in the harness (it answers a point clause from a table it built) and
 * answers no date range, whose `meta` names no scales to pre-aggregate over.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Coordinator, MosaicClient, Selection } from '@uwdata/mosaic-core';
import { Query, count, type FilterExpr } from '@uwdata/mosaic-sql';
import type { Cause } from '../cause/index.js';
import { clauseMatcher, executablePredicateSQL, isRejection, wasmProvider } from '../data/index.js';
import { duckdbConnection } from '../data/duckdbConnection.js';
import type { SqlConnection } from '../data/sqlConnection.js';
import type { CellClause, IntervalClause, PredicateClause } from '../data/index.js';
import { SourceRegistry, builtinSelection, isRejection as isPortRejection } from '../selection/index.js';
import type { CauseClauseSpec } from '../selection/index.js';
import { mosaicSelection } from './index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a range of dates' };

/** The rows: a text column in several documented spellings, the same moments in a native column, and a group. `at` is the moment, in milliseconds. */
const ROWS: readonly { readonly id: string; readonly when: string; readonly at: number | null; readonly kind: string }[] = [
  { id: 'r1', when: '2026-01-01', at: Date.UTC(2026, 0, 1), kind: 'a' },
  { id: 'r2', when: '2026-01-31T23:00:00-05:00', at: Date.UTC(2026, 1, 1, 4), kind: 'a' }, // its text sorts inside January; its moment is in February
  { id: 'r3', when: '2026-01-15 10:00', at: Date.UTC(2026, 0, 15, 10), kind: 'b' },
  { id: 'r4', when: '2026-02-01T00:00:00Z', at: Date.UTC(2026, 1, 1), kind: 'a' },
  { id: 'r5', when: '2025-12-31T23:30:00-01:00', at: Date.UTC(2026, 0, 1, 0, 30), kind: 'a' }, // its text sorts before 2026; its moment is inside it
  { id: 'r6', when: '2026-03-01T12:00:00+00:00', at: Date.UTC(2026, 2, 1, 12), kind: 'b' },
  { id: 'r7', when: 'Jan 5 2026', at: null, kind: 'a' }, // not a documented date: kept by no range
];

type OracleEnd = { readonly at: number; readonly exclusive: boolean } | null;
interface Case {
  readonly name: string;
  readonly range: readonly [unknown, unknown];
  readonly lo: OracleEnd;
  readonly hi: OracleEnd;
}

const JAN1 = Date.UTC(2026, 0, 1);
const FEB1 = Date.UTC(2026, 1, 1);
const MID = Date.UTC(2026, 0, 15, 10);

const CASES: readonly Case[] = [
  { name: 'two kept ends', range: ['2026-01-01', '2026-02-01'], lo: { at: JAN1, exclusive: false }, hi: { at: FEB1, exclusive: false } },
  { name: 'a high end that leaves its value out', range: ['2026-01-01', { exclusive: '2026-02-01' }], lo: { at: JAN1, exclusive: false }, hi: { at: FEB1, exclusive: true } },
  { name: 'a low end that leaves its value out', range: [{ exclusive: '2026-01-01' }, '2026-02-01'], lo: { at: JAN1, exclusive: true }, hi: { at: FEB1, exclusive: false } },
  { name: 'both ends left out', range: [{ exclusive: '2026-01-01' }, { exclusive: '2026-02-01' }], lo: { at: JAN1, exclusive: true }, hi: { at: FEB1, exclusive: true } },
  { name: 'no high end', range: ['2026-01-15T10:00:00Z', null], lo: { at: MID, exclusive: false }, hi: null },
  { name: 'no low end', range: [null, '2026-01-15T05:00:00-05:00'], lo: null, hi: { at: MID, exclusive: false } },
  { name: 'after a moment', range: [{ exclusive: '2026-01-15 10:00' }, null], lo: { at: MID, exclusive: true }, hi: null },
  { name: 'before a moment', range: [null, { exclusive: '2026-01-15T10:00:00Z' }], lo: null, hi: { at: MID, exclusive: true } },
];

/** The oracle: plain arithmetic on the rows' own milliseconds. */
function oracle(test: Case, also: (row: (typeof ROWS)[number]) => boolean = () => true): string[] {
  const inside = (at: number): boolean =>
    (test.lo === null || (test.lo.exclusive ? at > test.lo.at : at >= test.lo.at)) && (test.hi === null || (test.hi.exclusive ? at < test.hi.at : at <= test.hi.at));
  return ROWS.filter((row) => row.at !== null && inside(row.at) && also(row)).map((row) => row.id).sort();
}

/** A Mosaic client that asks for the ids its filter keeps: what a host's view does through the coordinator. */
class Ids extends MosaicClient {
  ids: string[] | undefined;
  failure: Error | undefined;
  sql: string | undefined;
  constructor(selection: Selection, private readonly table: string) {
    super(selection);
  }
  override query(filter: FilterExpr = []): Query {
    const query = Query.from(this.table).select('id').where(filter);
    this.sql = String(query);
    return query;
  }
  override queryResult(data: unknown): this {
    this.failure = undefined;
    this.ids = (data as readonly Record<string, unknown>[]).map((row) => String(row['id'])).sort();
    return this;
  }
  override queryError(error: Error): this {
    this.ids = undefined;
    this.failure = error;
    return this;
  }
}

/** A Mosaic client that asks for a count per kind: an aggregate over the filtered rows, as a bar chart of a linked view asks. */
class Counts extends MosaicClient {
  counts: Record<string, number> | undefined;
  failure: Error | undefined;
  constructor(selection: Selection, private readonly table: string) {
    super(selection);
  }
  override query(filter: FilterExpr = []): Query {
    return Query.from(this.table).select({ kind: 'kind', n: count() }).groupby('kind').where(filter);
  }
  override queryResult(data: unknown): this {
    this.failure = undefined;
    this.counts = Object.fromEntries((data as readonly Record<string, unknown>[]).map((row) => [String(row['kind']), Number(row['n'])]));
    return this;
  }
  override queryError(error: Error): this {
    this.counts = undefined;
    this.failure = error;
    return this;
  }
}

/** The count per kind of these rows, by the rows' own `kind`. */
function countsOf(ids: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of ROWS) if (ids.includes(row.id)) counts[row.kind] = (counts[row.kind] ?? 0) + 1;
  return counts;
}

describe('a date range on a live Mosaic Selection, on a real coordinator and a real DuckDB', () => {
  let connection: SqlConnection;
  beforeAll(async () => {
    connection = await duckdbConnection({ host: 'node' })();
    const text = ROWS.map((row) => `('${row.id}', '${row.when}', '${row.kind}')`).join(', ');
    await connection.query(`CREATE TABLE as_text AS SELECT * FROM (VALUES ${text}) t(id, "when", kind)`);
    const native = ROWS.map((row) => `('${row.id}', ${row.at === null ? 'NULL' : `TIMESTAMP '${new Date(row.at).toISOString().replace('T', ' ').replace('Z', '')}'`}, '${row.kind}')`).join(', ');
    await connection.query(`CREATE TABLE as_native AS SELECT * FROM (VALUES ${native}) t(id, "when", kind)`);
  });
  afterAll(async () => {
    await connection.close?.();
  });

  /** One live run: the spec stood on a fresh `Selection`, a client of `table` filtered by it and queried through a coordinator. */
  async function live(spec: (source: ReturnType<SourceRegistry['register']>) => CauseClauseSpec, table: string, everyId: readonly string[] = ROWS.map((row) => row.id)): Promise<{ readonly ids: string[] | undefined; readonly failure: Error | undefined; readonly predicate: string; readonly recorded: string | null; readonly builtin: string | null; readonly meta: unknown }> {
    const port = mosaicSelection();
    const source = new SourceRegistry().register('filter', { actor: 'user' });
    const coordinator = new Coordinator({ query: async (request: { sql: string }) => connection.query(request.sql) } as never, { cache: false, consolidate: false, logger: null, preagg: { enabled: false } });
    const client = new Ids(port.native().selection, table);
    coordinator.connect(client);
    await client.pending;
    expect(client.failure).toBeUndefined();
    expect(client.ids).toEqual([...everyId].sort()); // no clause yet: every row
    const clause = port.clause(spec(source));
    if (isPortRejection(clause)) throw new Error(clause.detail);
    port.update(clause);
    await client.pending;
    const native = port.native().selection.active!;
    const plain = builtinSelection().clause(spec(source));
    if (isPortRejection(plain)) throw new Error(plain.detail);
    return { ids: client.ids, failure: client.failure, predicate: String(native.predicate), recorded: clause.predicateSQL, builtin: plain.predicateSQL, meta: native.meta };
  }

  async function provided(table: string, clause: PredicateClause): Promise<string[]> {
    const result = await wasmProvider({ connection, sources: [table] }).evaluate(table, clause, { columns: ['id'] });
    if (isRejection(result)) throw new Error(result.detail);
    return (result.rows ?? []).map((row) => String(row['id'])).sort();
  }

  it('the cases tell the comparisons apart: text order and moment order disagree on two rows', () => {
    // r2 reads inside January as text and stands in February; r5 reads before 2026 as text and stands inside it
    expect(oracle(CASES[1]!)).toEqual(['r1', 'r3', 'r5']);
    const asText = ROWS.filter((row) => row.when >= '2026-01-01' && row.when < '2026-02-01').map((row) => row.id).sort();
    expect(asText).toEqual(['r1', 'r2', 'r3']);
    expect(CASES.every((test) => oracle(test).length > 0 && oracle(test).length < ROWS.length - 1)).toBe(true);
  });

  describe.each(['as_text', 'as_native'])('a column held %s', (table) => {
    it.each(CASES)('$name: the live selection, the SQL provider, memory and the oracle keep the same rows', async (test) => {
      const clause: IntervalClause = { kind: 'interval', field: 'when', value: test.range as IntervalClause['value'] };
      const ran = await live((source) => ({ kind: 'interval', source, field: 'when', value: test.range as IntervalClause['value'], cause }), table);
      const expected = oracle(test);
      expect(ran.failure).toBeUndefined();
      expect(ran.ids).toEqual(expected);
      expect(await provided(table, clause)).toEqual(expected);
      // one owner of the comparison: the predicate on the Selection is the provider's own text
      expect(ran.predicate).toBe(executablePredicateSQL(clause));
      // the record's byte is the one it always was, the built-in port's too
      expect(ran.recorded).toBe(ran.builtin);
      // no `scales` and no `bin`: pre-aggregation never answers this clause as a BETWEEN over the raw column
      expect(ran.meta).toEqual({ type: 'interval', cause });
      if (table === 'as_text') {
        const test_ = clauseMatcher(clause);
        expect(ROWS.filter((row) => test_(row)).map((row) => row.id).sort()).toEqual(expected);
      }
    });

    it.each([CASES[0]!, CASES[1]!, CASES[6]!])('a cell with a date side ($name) and a value side keeps the same rows everywhere', async (test) => {
      const clause: CellClause = { kind: 'cell', fields: ['when', 'kind'], value: [test.range as never, 'a'] };
      const ran = await live((source) => ({ kind: 'cell', source, fields: ['when', 'kind'], value: [test.range as never, 'a'], cause }), table);
      const expected = oracle(test, (row) => row.kind === 'a');
      expect(expected.length).toBeGreaterThan(0);
      expect(ran.failure).toBeUndefined();
      expect(ran.ids).toEqual(expected);
      expect(await provided(table, clause)).toEqual(expected);
      expect(ran.predicate).toBe(executablePredicateSQL(clause));
      expect(ran.recorded).toBe(ran.builtin);
      expect(ran.meta).toEqual({ type: 'cell', cause });
    });
  });

  /**
   * TWO CLIENTS ON ONE CROSSFILTER `Selection`, as two linked views are: the brushing view's own client (handed to
   * the port by `clientFor`, so Mosaic knows whose clause it is) and another view's client. `counted` is a third
   * client that asks an aggregate (a count per kind), the query shape Mosaic's pre-aggregation looks at.
   */
  async function twoViews(range: IntervalClause['value'], table: string, preagg: boolean) {
    const requests: string[] = [];
    const coordinator = new Coordinator({ query: async (request: { sql: string }) => { requests.push(request.sql); return connection.query(request.sql); } } as never, { cache: false, consolidate: false, logger: null, preagg: { enabled: preagg } });
    const source = new SourceRegistry().register('brush', { actor: 'user' });
    const selection = Selection.crossfilter();
    const brush = new Ids(selection, table);
    const other = new Ids(selection, table);
    const counted = new Counts(selection, table);
    const port = mosaicSelection(selection, { clientFor: (asked) => (asked === source ? brush : undefined) });
    for (const client of [brush, other, counted]) coordinator.connect(client);
    await Promise.all([brush.pending, other.pending, counted.pending]);
    const before = { brush: brush.ids, other: other.ids, counted: counted.counts };
    const clause = port.clause({ kind: 'interval', source, field: 'when', value: range, cause });
    if (isPortRejection(clause)) throw new Error(clause.detail);
    const asked = requests.length;
    port.update(clause);
    await Promise.all([brush.pending, other.pending, counted.pending]);
    return { before, brush, other, counted, ran: requests.slice(asked) };
  }

  describe.each([{ preagg: false }, { preagg: true }])('two views on one crossfilter Selection (pre-aggregation enabled: $preagg)', ({ preagg }) => {
    it.each(['as_text', 'as_native'].flatMap((table) => [CASES[0]!, CASES[2]!, CASES[5]!].map((test) => ({ table, test, name: `${table}, ${test.name}` }))))('$name: the range the brushing view sets filters the other view, and never the brushing view itself', async ({ table, test }) => {
      const every = ROWS.map((row) => row.id).sort();
      const run = await twoViews(test.range as IntervalClause['value'], table, preagg);
      expect(run.before).toEqual({ brush: every, other: every, counted: countsOf(every) });
      const expected = oracle(test);
      expect(expected.length).toBeGreaterThan(0);
      expect(expected.length).toBeLessThan(every.length);
      for (const client of [run.brush, run.other, run.counted]) expect(client.failure).toBeUndefined();
      // the other view, and the aggregate, are filtered by the rule's one comparison
      expect(run.other.ids).toEqual(expected);
      expect(run.counted.counts).toEqual(countsOf(expected));
      expect(run.other.sql).toContain(executablePredicateSQL({ kind: 'interval', field: 'when', value: test.range as IntervalClause['value'] }));
      // the brushing view is not filtered by its own range (a crossfilter): it still holds every row
      expect(run.brush.ids).toEqual(every);
      expect(run.brush.sql).not.toContain('epoch_us');
      // every statement the coordinator ran after the range was set reads the base table: no pre-aggregated table
      // was built or read for this clause, enabled or not (its `meta` names no scales to pre-aggregate over)
      expect(run.ran.length).toBeGreaterThan(0);
      for (const sql of run.ran) {
        expect(sql).toContain(`FROM "${table}"`);
        expect(sql).not.toMatch(/CREATE|preagg/i);
      }
      // and the SQL provider keeps the same rows for the same clause
      expect(await provided(table, { kind: 'interval', field: 'when', value: test.range as IntervalClause['value'] })).toEqual(expected);
    });
  });

  // THE CONTROL for the runs above with pre-aggregation enabled: in this same harness Mosaic's pre-aggregation is
  // live. It answers a POINT clause's aggregate from a table it built, and a date range's from the base table.
  it('the control: with pre-aggregation enabled, a point clause is answered from a pre-aggregated table here, a date range never', async () => {
    const run = async (spec: (source: ReturnType<SourceRegistry['register']>) => CauseClauseSpec) => {
      const requests: string[] = [];
      const coordinator = new Coordinator({ query: async (request: { sql: string }) => { requests.push(request.sql); return connection.query(request.sql); } } as never, { cache: false, consolidate: false, logger: null, preagg: { enabled: true } });
      const source = new SourceRegistry().register('brush', { actor: 'user' });
      const selection = Selection.crossfilter();
      const brush = new Ids(selection, 'as_text');
      const counted = new Counts(selection, 'as_text');
      const port = mosaicSelection(selection, { clientFor: (asked) => (asked === source ? brush : undefined) });
      for (const client of [brush, counted]) coordinator.connect(client);
      await Promise.all([brush.pending, counted.pending]);
      const clause = port.clause(spec(source));
      if (isPortRejection(clause)) throw new Error(clause.detail);
      const asked = requests.length;
      port.update(clause);
      await Promise.all([brush.pending, counted.pending]);
      expect(counted.failure).toBeUndefined();
      return { counts: counted.counts, ran: requests.slice(asked) };
    };
    const point = await run((source) => ({ kind: 'point', source, field: 'kind', value: 'a', cause }));
    expect(point.counts).toEqual(countsOf(ROWS.filter((row) => row.kind === 'a').map((row) => row.id)));
    expect(point.ran.some((sql) => /FROM "mosaic"\."preagg_/.test(sql))).toBe(true);
    const range = await run((source) => ({ kind: 'interval', source, field: 'when', value: ['2026-01-01', '2026-02-01'], cause }));
    expect(range.counts).toEqual(countsOf(oracle(CASES[0]!)));
    expect(range.ran.some((sql) => /preagg/.test(sql))).toBe(false);
    expect(range.ran.every((sql) => sql.includes('FROM "as_text"'))).toBe(true);
  });

  it('a range of numbers is still Mosaic\'s own clauseInterval, with the metadata its factory writes', async () => {
    await connection.query('CREATE OR REPLACE TABLE numbers AS SELECT * FROM (VALUES (\'n1\', 5), (\'n2\', 10), (\'n3\', 20), (\'n4\', 25)) t(id, v)');
    const ran = await live((source) => ({ kind: 'interval', source, field: 'v', value: [10, 20], cause }), 'numbers', ['n1', 'n2', 'n3', 'n4']);
    expect(ran.failure).toBeUndefined();
    expect(ran.ids).toEqual(['n2', 'n3']);
    expect(ran.predicate).toBe('("v" BETWEEN 10 AND 20)');
    expect(ran.recorded).toBe('("v" BETWEEN 10 AND 20)');
    expect(ran.meta).toEqual({ type: 'interval', scales: undefined, bin: undefined, pixelSize: 1, cause });
    expect(Object.keys(ran.meta as object)).toEqual(['type', 'scales', 'bin', 'pixelSize', 'cause']);
  });

  it('KNOWN LIMIT, not changed here: a range of numbers with one end absent is still Mosaic\'s BETWEEN … AND NULL on the live Selection, which keeps no row', async () => {
    await connection.query('CREATE OR REPLACE TABLE numbers AS SELECT * FROM (VALUES (\'n1\', 5), (\'n2\', 10), (\'n3\', 20), (\'n4\', 25)) t(id, v)');
    const ran = await live((source) => ({ kind: 'interval', source, field: 'v', value: [10, null], cause }), 'numbers', ['n1', 'n2', 'n3', 'n4']);
    expect(ran.predicate).toBe('("v" BETWEEN 10 AND NULL)');
    expect(ran.failure).toBeUndefined();
    expect(ran.ids).toEqual([]);
    // the SQL provider keeps the rows from 10 up for the same clause
    expect(await provided('numbers', { kind: 'interval', field: 'v', value: [10, null] })).toEqual(['n2', 'n3', 'n4']);
  });
});
