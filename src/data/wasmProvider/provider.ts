import type { WasmProviderOptions } from './options.js';
import {
  type DataProvider, type Row, type DataProviderRejection, reject, type ColumnInfo,
  type PredicateClause, type EvaluateOptions, type EvaluateResult, clauseList,
  clauseFields, type FindOptions, type FindResult, type RelandOptions, type RelandResult,
} from '../types.js';
import {
  type TableFacts, type Asked, causeOf, describeSQL, tableFactsOf, type DateShape,
  relandCountsOf, describeAnswer, keyTextOf, countFrom, indicesOf, withoutRowOrder,
  numberOf, foundRowOf,
} from './result.js';
import { type SqlConnection, type LoadingConnection, canLoad } from '../sqlConnection.js';
import {
  openFailedSentence, wasmConnectionRefusal, backendRefusedSentence, capabilities,
  unknownTableSentence, unknownColumnSentence, cannotRelandSentence, stagingFailedSentence,
} from './capabilities.js';
import { emptyStagingSQL, dropStagingSQL, type RelandStatements, RELAND_KEY_COLUMN, stagingTableOf, relandSQL } from '../sqlReland.js';
import type { RefreshDelta } from '../delta.js';
import { ROW_ORDER_COLUMN, windowSQL, WindowRefusal, findSQL, FIND_POSITION_COLUMN, FIND_ORDINAL_COLUMN } from '../sqlWindow.js';
import { resolvePredicateSQL, executablePredicateSQL } from '../predicate.js';

// ── The provider. ────────────────────────────────────────────────────────

/**
 * Open a wasm-engine provider over a SQL connection. Synchronous, inert: the
 * connection (if it must be opened at all) is opened by the first read that
 * needs one, and reused by every read after it.
 */
export function wasmProvider(options: WasmProviderOptions = {}): DataProvider {
  const declaredTables = [...(options.sources ?? [])];
  const schemas = new Map<string, TableFacts>();
  let opening: Promise<SqlConnection> | undefined;
  let openCause: string | undefined;

  /** The connection, opening it at most once. WHY the cause is remembered rather than the sentence: the sentence names the table that asked, and the next asker is a different table. */
  const connectionFor = async (table: string): Promise<Asked<SqlConnection>> => {
    if (options.connection !== undefined) return { ok: true, value: options.connection };
    if (openCause !== undefined) return { ok: false, detail: openFailedSentence(table, openCause) };
    if (options.open === undefined) return { ok: false, detail: wasmConnectionRefusal(table) };
    try {
      // WHY the promise and not the function is what gets reused: two reads
      // that start before the first one lands must join the SAME open, not
      // race two DuckDB instances into existence.
      opening ??= options.open();
      return { ok: true, value: await opening };
    } catch (error) {
      openCause = causeOf(error);
      return { ok: false, detail: openFailedSentence(table, openCause) };
    }
  };

  const ask = async (connection: SqlConnection, statement: string, table: string): Promise<Asked<readonly Record<string, unknown>[]>> => {
    try {
      return { ok: true, value: await connection.query(statement) };
    } catch (error) {
      return { ok: false, detail: backendRefusedSentence(table, statement, causeOf(error)) };
    }
  };

  /** The table's columns, asked once per table and remembered — a schema is read far more often than it changes, and every read judges its clause against it (see `WasmProviderOptions.connection` for how long "once" lasts). */
  const schemaFor = async (connection: SqlConnection, table: string): Promise<Asked<TableFacts>> => {
    const remembered = schemas.get(table);
    if (remembered !== undefined) return { ok: true, value: remembered };
    const described = await ask(connection, describeSQL(table), table);
    if (!described.ok) return described;
    const facts = tableFactsOf(described.value);
    schemas.set(table, facts);
    return { ok: true, value: facts };
  };

  /** Table judged, connection opened, schema read — the three steps every read shares, in the order a reader meets their refusals. */
  const readyFor = async (table: string): Promise<Asked<{ readonly connection: SqlConnection; readonly schema: TableFacts }> | 'unknown-table'> => {
    if (!declaredTables.includes(table)) return 'unknown-table';
    const opened = await connectionFor(table);
    if (!opened.ok) return opened;
    const schema = await schemaFor(opened.value, table);
    if (!schema.ok) return schema;
    return { ok: true, value: { connection: opened.value, schema: schema.value } };
  };

  /**
   * The new rows into the staging table. Zero rows keep the old schema
   * (`emptyStagingSQL`); any other count lands through the connection's own
   * `load`, which is what assigns the staging table its source order.
   */
  const landStaging = async (connection: LoadingConnection, table: string, staging: string, rows: readonly Row[]): Promise<Asked<void>> => {
    if (rows.length === 0) {
      const emptied = await ask(connection, emptyStagingSQL(table, staging), table);
      return emptied.ok ? { ok: true, value: undefined } : emptied;
    }
    try {
      await connection.load(staging, { kind: 'rows', rows });
      return { ok: true, value: undefined };
    } catch (error) {
      return { ok: false, detail: causeOf(error) };
    }
  };

  /** A refusal met before the replace: the staging table is dropped (best effort — the refusal already names the cause) and the old rows stay. */
  const refusedBeforeReplace = async (connection: SqlConnection, staging: string, detail: string): Promise<DataProviderRejection> => {
    await ask(connection, dropStagingSQL(staging), staging);
    return reject('wasm', 'replaceRows', 'no-backend-connection', detail);
  };

  /**
   * The delta, asked of the backend. WHY `rowCount` is a parameter and not a
   * statement: `replaced` and the `keyAbsent` test are about how many rows the
   * CALLER handed over, which `deltaByKey` reads as `after.length` — the number
   * was known before the staging table existed.
   */
  const deltaOf = async (
    connection: SqlConnection,
    table: string,
    statements: RelandStatements,
    rowCount: number,
    oldDates: ReadonlyMap<string, DateShape>,
    newDates: ReadonlyMap<string, DateShape>,
  ): Promise<Asked<RefreshDelta>> => {
    if (statements.delta === undefined) return { ok: true, value: { keyed: false, replaced: rowCount } };
    const { key, samples } = statements.delta;
    const counted = await ask(connection, statements.delta.counts, table);
    if (!counted.ok) return counted;
    const counts = relandCountsOf(counted.value);
    if (typeof counts === 'string') return { ok: false, detail: `the reland delta for "${table}" came back without a number for ${counts} — the backend answered ${describeAnswer(counted.value)}` };
    // every new row was unkeyed: the delta cannot be exact, and says so — `deltaByKey`'s own test, in its own order
    if (counts.keyed === 0 && rowCount > 0) return { ok: true, value: { keyed: false, replaced: rowCount, keyAbsent: key } };
    const sampleOf = async (statement: string, dates: ReadonlyMap<string, DateShape>): Promise<Asked<readonly string[]>> => {
      const asked = await ask(connection, statement, table);
      return asked.ok ? { ok: true, value: asked.value.map((row) => keyTextOf(row[RELAND_KEY_COLUMN], dates.get(key))) } : asked;
    };
    // one statement at a time: the port is one connection, not a pool (`../def/wasmBackend.ts`)
    const added = await sampleOf(samples.added, newDates);
    if (!added.ok) return added;
    const updated = await sampleOf(samples.updated, newDates);
    if (!updated.ok) return updated;
    const removed = await sampleOf(samples.removed, oldDates);
    if (!removed.ok) return removed;
    return { ok: true, value: { keyed: true, key, added: counts.added, updated: counts.updated, removed: counts.removed, sample: { added: added.value, updated: updated.value, removed: removed.value }, unkeyed: counts.unkeyed } };
  };

  return {
    engine: 'wasm',
    capabilities,

    async tables(): Promise<readonly string[] | DataProviderRejection> {
      // The declared list, and no connection asked for: which tables this
      // provider serves is a fact about the DECLARATION, and answering it must
      // not be the thing that spawns a WASM worker.
      return declaredTables;
    },

    async columns(table: string): Promise<readonly ColumnInfo[] | DataProviderRejection> {
      const ready = await readyFor(table);
      if (ready === 'unknown-table') return reject('wasm', 'columns', 'unknown-table', unknownTableSentence(table, declaredTables));
      if (!ready.ok) return reject('wasm', 'columns', 'no-backend-connection', ready.detail);
      return ready.value.schema.columns;
    },

    async evaluate(
      table: string,
      clause: PredicateClause | readonly PredicateClause[] | null,
      evalOptions: EvaluateOptions = {},
    ): Promise<EvaluateResult | DataProviderRejection> {
      const ready = await readyFor(table);
      if (ready === 'unknown-table') return reject('wasm', 'evaluate', 'unknown-table', unknownTableSentence(table, declaredTables));
      if (!ready.ok) return reject('wasm', 'evaluate', 'no-backend-connection', ready.detail);
      const { connection, schema } = ready.value;
      const names = schema.columns.map((column) => column.name);

      const clauses = clauseList(clause);
      // EVERY column any clause reads must exist — judged here, in this
      // library's words, rather than left to the backend's syntax error.
      const missing = clauses.flatMap((one) => clauseFields(one)).find((field) => !names.includes(field));
      if (missing !== undefined) return reject('wasm', 'evaluate', 'unknown-column', unknownColumnSentence(table, missing));

      // …and so must every column the PROJECTION names, in both modes and
      // BEFORE any statement runs: the same law the memory engine keeps
      // (src/data/README.md). Left to DuckDB it arrived as a Binder Error
      // filed under `no-backend-connection` — a typo reported as a missing
      // database.
      //
      // WHY the row-order column counts as readable while `columns()` never
      // offers it: the table really carries it, and a window already names it
      // itself (`sqlWindow.ts` projects it for `indices` and orders by it for
      // the tie-break). Offering it as an ENCODABLE column would let a sheet
      // draw the load order as data; refusing to read a column the statement
      // itself reads would be a rule this engine breaks on every sorted window.
      const readable = schema.hasRowOrder ? [...names, ROW_ORDER_COLUMN] : names;
      const unreadable = (evalOptions.columns ?? []).find((column) => !readable.includes(column));
      if (unreadable !== undefined) return reject('wasm', 'evaluate', 'unknown-column', `${unknownColumnSentence(table, unreadable)} to return`);

      // THE EXTENT, REFUSED IN WORDS RATHER THAN IGNORED (`./types.ts` ·
      // `EvaluateOptions.extent`). A bound this engine dropped would answer over
      // every row it holds and call the number the prefix's — the one failure a
      // growing source exists to make impossible. The row-order column this
      // engine already keeps is the shape a future bound would be built on, and
      // it is not built here: what it would owe is a pin that the load order
      // really is source order after a RELAND, which is its own measurement. So
      // a `growing` source is a memory-engine table at the def door
      // (`../def/validate.ts`), and this is the second lock on the same law.
      if (evalOptions.extent !== undefined) {
        return reject('wasm', 'evaluate', 'not-implemented', `table "${table}" was asked for the first ${evalOptions.extent} rows in source order, and the wasm engine cannot bound a read to an extent — a growing source's table declares engine "memory"`);
      }

      // The DESCRIPTOR — what the result reports, byte-identical to the memory engine's for the same clause.
      const sql = resolvePredicateSQL(clauses);
      // …and the predicate every STATEMENT of this call runs: the same one, with its numbers written
      // so DuckDB reads the doubles they were written from (`executablePredicateSQL`). Plain decimal
      // text is read as a DECIMAL, whose conversion can leave out the very row a bound was taken from.
      // The descriptor above is reported and never run.
      const runnable = executablePredicateSQL(clauses);
      let statement: string;
      try {
        statement = windowSQL(table, runnable, evalOptions, { hasRowOrder: schema.hasRowOrder });
      } catch (error) {
        /* v8 ignore next -- windowSQL throws WindowRefusal and nothing else (sqlWindow.ts); rethrowing anything else is how a bug there stays visible instead of arriving as a data refusal */
        if (!(error instanceof WindowRefusal)) throw error;
        return reject('wasm', 'evaluate', error.reason, error.message);
      }
      const missingSort = (evalOptions.sort ?? []).map((key) => key.field).find((field) => !readable.includes(field));
      if (missingSort !== undefined) return reject('wasm', 'evaluate', 'unknown-column', `${unknownColumnSentence(table, missingSort)} to sort by`);

      if (evalOptions.mode === 'count') {
        const counted = countFrom(await ask(connection, statement, table), table);
        if (!counted.ok) return reject('wasm', 'evaluate', 'no-backend-connection', counted.detail);
        return { sql, count: counted.value };
      }

      const answered = await ask(connection, statement, table);
      if (!answered.ok) return reject('wasm', 'evaluate', 'no-backend-connection', answered.detail);
      // WHY a second statement: `count` is how many rows MATCH, and the first
      // statement deliberately returned only the window's own rows. Counting
      // the rows it handed back would report the window's size as the size of
      // the selection — the number a gap check reads.
      const counted = countFrom(await ask(connection, windowSQL(table, runnable, { mode: 'count' }), table), table);
      if (!counted.ok) return reject('wasm', 'evaluate', 'no-backend-connection', counted.detail);
      const count = counted.value;

      const indices = evalOptions.indices === true ? indicesOf(answered.value) : undefined;
      if (evalOptions.indices === true && indices === undefined) {
        return reject('wasm', 'evaluate', 'unknown-column', `${unknownColumnSentence(table, ROW_ORDER_COLUMN)} — this engine's tables carry a source-order column assigned at load, so this table was not loaded by it`);
      }
      return {
        sql,
        count,
        rows: answered.value.map((row) => withoutRowOrder(row, schema.dates)),
        ...(evalOptions.offset !== undefined ? { start: Math.min(evalOptions.offset, count) } : {}),
        ...(indices !== undefined ? { indices } : {}),
      };
    },

    async find(
      table: string,
      clause: PredicateClause | readonly PredicateClause[] | null,
      findOptions: FindOptions,
    ): Promise<FindResult | DataProviderRejection> {
      const ready = await readyFor(table);
      if (ready === 'unknown-table') return reject('wasm', 'find', 'unknown-table', unknownTableSentence(table, declaredTables));
      if (!ready.ok) return reject('wasm', 'find', 'no-backend-connection', ready.detail);
      const { connection, schema } = ready.value;
      const names = schema.columns.map((column) => column.name);
      const clauses = clauseList(clause);
      // The judgements in `evaluate`'s order and `evaluate`'s words — a find over
      // a view is the same view, so it cannot refuse it differently.
      const missing = clauses.flatMap((one) => clauseFields(one)).find((field) => !names.includes(field));
      if (missing !== undefined) return reject('wasm', 'find', 'unknown-column', unknownColumnSentence(table, missing));
      const readable = schema.hasRowOrder ? [...names, ROW_ORDER_COLUMN] : names;
      const unsearchable = findOptions.columns.find((column) => !readable.includes(column));
      if (unsearchable !== undefined) return reject('wasm', 'find', 'unknown-column', `${unknownColumnSentence(table, unsearchable)} to look in`);
      // A POSITION needs a total order, and this engine's total order is the
      // source-order column (`sqlWindow.ts`). A table it did not load has none,
      // so the position would be whatever the scan chose — refused in the same
      // words `indices: true` is refused in on the same table.
      if (!schema.hasRowOrder) {
        return reject('wasm', 'find', 'unknown-column', `${unknownColumnSentence(table, ROW_ORDER_COLUMN)} — a find answers a POSITION, and this engine's tables carry a source-order column assigned at load, so this table was not loaded by it`);
      }

      // The DESCRIPTOR is the VIEW's, byte-identical to what `evaluate` reports
      // for the same clause: the text searched for is not part of what the view IS.
      const sql = resolvePredicateSQL(clauses);
      let statements: { readonly hit: string; readonly matches: string };
      try {
        // the statements run the same predicate with exact numbers, as `evaluate`'s does
        statements = findSQL(table, executablePredicateSQL(clauses), findOptions);
      } catch (error) {
        /* v8 ignore next -- findSQL throws WindowRefusal and nothing else (sqlWindow.ts); rethrowing anything else is how a bug there stays visible instead of arriving as a data refusal */
        if (!(error instanceof WindowRefusal)) throw error;
        return reject('wasm', 'find', error.reason, error.message);
      }
      const missingSort = (findOptions.sort ?? []).map((key) => key.field).find((field) => !readable.includes(field));
      if (missingSort !== undefined) return reject('wasm', 'find', 'unknown-column', `${unknownColumnSentence(table, missingSort)} to sort by`);

      // WHY the count runs whatever the hit says: a direction with no match ahead
      // still owes the reader how many there are (they are behind), and a count
      // read from the hit row would vanish with it.
      const counted = countFrom(await ask(connection, statements.matches, table), table);
      if (!counted.ok) return reject('wasm', 'find', 'no-backend-connection', counted.detail);
      const answered = await ask(connection, statements.hit, table);
      if (!answered.ok) return reject('wasm', 'find', 'no-backend-connection', answered.detail);
      const raw = answered.value[0];
      if (raw === undefined) return { sql, matches: counted.value, position: null };
      const position = numberOf(raw[FIND_POSITION_COLUMN]);
      const ordinal = numberOf(raw[FIND_ORDINAL_COLUMN]);
      const index = numberOf(raw[ROW_ORDER_COLUMN]);
      // The hit statement NAMES all three numbers and the table was just checked
      // to carry `__row`, so a hit row without them is a backend that broke its
      // own answer — refused, never reported as a position of NaN.
      if (position === undefined || ordinal === undefined || index === undefined) {
        return reject('wasm', 'find', 'no-backend-connection', `finding in "${table}" came back without a position — the backend answered ${describeAnswer(answered.value)}`);
      }
      return { sql, matches: counted.value, position, ordinal, index, row: foundRowOf(raw, schema.dates) };
    },

    async replaceRows(table: string, rows: readonly Row[], relandOptions: RelandOptions = {}): Promise<RelandResult | DataProviderRejection> {
      const ready = await readyFor(table);
      if (ready === 'unknown-table') return reject('wasm', 'replaceRows', 'unknown-table', unknownTableSentence(table, declaredTables));
      if (!ready.ok) return reject('wasm', 'replaceRows', 'no-backend-connection', ready.detail);
      const { connection, schema } = ready.value;
      if (!canLoad(connection)) return reject('wasm', 'replaceRows', 'no-backend-connection', cannotRelandSentence(table));
      // The delta compares each key's FIRST row in source order — the rule
      // `deltaByKey` keeps — and this engine's source order IS the column its
      // loader assigned. A table it did not load has none, refused in the words
      // `find` and `indices: true` already refuse it in.
      if (!schema.hasRowOrder) {
        return reject('wasm', 'replaceRows', 'unknown-column', `${unknownColumnSentence(table, ROW_ORDER_COLUMN)} — a reland compares each key's first row in source order, and this engine's tables carry a source-order column assigned at load, so this table was not loaded by it`);
      }
      const staging = stagingTableOf(table);
      const landed = await landStaging(connection, table, staging, rows);
      if (!landed.ok) return reject('wasm', 'replaceRows', 'no-backend-connection', stagingFailedSentence(table, landed.detail));
      // Everything from here to the replace can still leave the old rows exactly
      // where they are — so on any refusal the staging table is dropped first.
      const described = await ask(connection, describeSQL(staging), table);
      if (!described.ok) return refusedBeforeReplace(connection, staging, described.detail);
      const staged = tableFactsOf(described.value);
      const statements = relandSQL(table, staging, relandOptions.key, { old: schema.columns, new: staged.columns });
      const delta = await deltaOf(connection, table, statements, rows.length, schema.dates, staged.dates);
      if (!delta.ok) return refusedBeforeReplace(connection, staging, delta.detail);
      const replaced = await ask(connection, statements.replace, table);
      if (!replaced.ok) return refusedBeforeReplace(connection, staging, replaced.detail);
      // THE ROWS MOVED — a refusal from here on would break RefreshOutcome's law
      // (`../def/buildDashboard.ts`: "why nothing moved" — a refusal promises
      // nothing did). The remembered schema is the OLD bytes' from here, and it
      // is forgotten unconditionally so the next read re-DESCRIBEs the real
      // table rather than serve stale columns either way.
      schemas.delete(table);
      // The drop and the re-DESCRIBE below are CLEANUP, not the commit: `staged`
      // already named the replaced table's exact schema a moment ago (`replace`
      // is literally `SELECT * FROM staging`), so a failure here answers `ok`
      // from that reading rather than refuse an act that already happened. A
      // drop that fails leaks `__reland_<table>` harmlessly — the next reland's
      // own `CREATE OR REPLACE` on that same name (`landStaging`/
      // `emptyStagingSQL`) overwrites it without anyone needing to know it was
      // there.
      const dropped = await ask(connection, statements.drop, table);
      if (!dropped.ok) return { ok: true, delta: delta.value, columns: staged.columns };
      const fresh = await schemaFor(connection, table);
      if (!fresh.ok) return { ok: true, delta: delta.value, columns: staged.columns };
      return { ok: true, delta: delta.value, columns: fresh.value.columns };
    },

    async materializeColumn(
      table: string,
      _name: string,
      _values: readonly unknown[],
    ): Promise<{ readonly ok: true } | DataProviderRejection> {
      // Its own words, and its own reason: this door is closed by a DECLARED
      // capability a caller can read before calling — not by a missing
      // connection, which may well be open.
      return reject(
        'wasm',
        'materializeColumn',
        'not-implemented',
        `the wasm engine does not support write-back materialization on "${table}" (canMaterialize: false) — materialize on a memory table, or land the column in the table you loaded`,
      );
    },
  };
}
