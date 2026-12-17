/**
 * memoryProvider — the D24 "memory" engine: in-JS predicates over arrays /
 * parsed CSV. D24's cited proof this pattern works: `bench/x4/runner.mjs:46-50`
 * ran real `@uwdata/mosaic-core` Selection/clause code with the DuckDB-WASM
 * connector STUBBED OUT and measured zero main-thread cost — i.e. the
 * commit/clause machinery this engine sits behind was already proven not to
 * need a real query engine underneath for correctness.
 *
 * Zero new runtime dependencies (D24 build step 2: "no new heavy dep") — CSV
 * parsing is `./csv.ts` (hand-rolled) and predicate SQL text is
 * `./predicate.ts` (hand-derived from the real Mosaic AST, not imported).
 *
 * Internal storage LAYOUT is a constructor option (`'row' | 'column'`) and
 * is intentionally exercised as a real fork in the code below — not a
 * cosmetic flag — because the D24 invariant test pins that the PUBLIC
 * surface (`evaluate().sql`, `.rows`, `.count`) is byte-identical regardless
 * of which internal representation backs it. That is the structural proof
 * that "engine" (or, here, even just internal engine-INTERNALS) never
 * leaks into commit semantics.
 */

import {
  type RowsInput, type MemoryProviderOptions, type Layout, type TableStore, toRowStore,
  toColumnStore, storeRowCount, columnsOf, storeColumnNames, rowAt, allRowsOf, onlyColumns,
  inferType,
} from './memoryProvider/stores.js';
import {
  type DataProvider, type DataProviderCapabilities, type SortSpec, reject,
  type PredicateClause, type EvaluateOptions, type EvaluateResult,
  type DataProviderRejection, clauseList, clauseFields, type FindOptions, type FindResult,
  badFindReason, type Row, type RelandOptions, type RelandResult,
} from './types.js';
import { SORT_CACHE_PER_TABLE, sortKey, sortPermutation, collectMatches, findInOrder } from './memoryProvider/filter.js';
import { resolvePredicateSQL } from './predicate.js';
import { deltaByKey } from './delta.js';
import { setCell } from './rowRecord.js';
export { type Layout, type RowsInput, type MemoryProviderOptions, columnNamesOf } from './memoryProvider/stores.js';
export { SORT_CACHE_PER_TABLE } from './memoryProvider/filter.js';

/**
 * The D24 "memory" engine. `input` is either a single table's data (array of
 * row objects or CSV text — table name defaults to `options.tableName ??
 * 'data'`) or a map of `{ [table]: RowsInput }` for a multi-table provider
 * (matching a Mosaic-spec-style `data` record — SPEC.md §7's
 * `DashboardDef.data`, `node_modules/@uwdata/mosaic-spec/dist/src/parse-spec.js:60`).
 */
export function memoryProvider(
  input: RowsInput | Record<string, RowsInput>,
  options: MemoryProviderOptions = {},
): DataProvider {
  const layout: Layout = options.layout ?? 'row';
  const tableMap = new Map<string, TableStore>();

  const build = (raw: RowsInput): TableStore =>
    layout === 'row' ? toRowStore(raw, options.csvDelimiter) : toColumnStore(raw, options.csvDelimiter);

  if (typeof input === 'string' || Array.isArray(input)) {
    tableMap.set(options.tableName ?? 'data', build(input));
  } else {
    for (const [name, raw] of Object.entries(input)) tableMap.set(name, build(raw));
  }

  const capabilities: DataProviderCapabilities = {
    // Honest: this engine evaluates predicates in JS, never runs the
    // resolved SQL text against a real query engine.
    canEvaluateSQL: false,
    canMaterialize: true,
    canSort: true,
    // It answers over the SAME sort permutation a window walks, so a position a
    // find hands back is a position the next window can be opened at.
    canFind: true,
    // It holds its rows as arrays, so a reland is a diff of two arrays and a swap
    // of the store — in this process, in place, behind the same provider object.
    canReland: true,
  };
  // one sort-permutation cache per table, keyed by the sort spec alone (see sortPermutation); least recently used evicted
  const keep = options.sortCache ?? SORT_CACHE_PER_TABLE;
  const sortCache = new Map<string, Map<string, { readonly order: Int32Array; readonly rows: number }>>();
  const permutationFor = (table: string, store: TableStore, sort: readonly SortSpec[]): Int32Array => {
    let perTable = sortCache.get(table);
    if (perTable === undefined) {
      perTable = new Map();
      sortCache.set(table, perTable);
    }
    const key = sortKey(sort);
    const hit = perTable.get(key);
    if (hit !== undefined && hit.rows === storeRowCount(store)) {
      perTable.delete(key); // a hit moves to the back: a Map keeps insertion order, so the front is the least recently used
      perTable.set(key, hit);
      return hit.order;
    }
    const entry = { order: sortPermutation(store, sort), rows: storeRowCount(store) };
    perTable.delete(key);
    if (perTable.size >= keep) perTable.delete(perTable.keys().next().value!);
    perTable.set(key, entry);
    return entry.order;
  };
  const badWindowValue = (name: string, v: number | undefined): string | undefined => (v === undefined || (Number.isInteger(v) && v >= 0) ? undefined : `${name} must be a whole number at or above zero (got ${String(v)})`);

  const provider: DataProvider = {
    engine: 'memory',
    capabilities,

    async tables() {
      return [...tableMap.keys()];
    },

    async columns(table) {
      const store = tableMap.get(table);
      if (!store) return reject('memory', 'columns', 'unknown-table', `no such table "${table}"`);
      return columnsOf(store);
    },

    async evaluate(
      table: string,
      clause: PredicateClause | readonly PredicateClause[] | null,
      evalOptions: EvaluateOptions = {},
    ): Promise<EvaluateResult | DataProviderRejection> {
      const store = tableMap.get(table);
      if (!store) return reject('memory', 'evaluate', 'unknown-table', `no such table "${table}"`);
      const clauses = clauseList(clause);
      // EVERY column any clause reads must exist (both sides of a D30 cell).
      const names = storeColumnNames(store);
      const missing = clauses.flatMap((c) => clauseFields(c)).find((f) => !names.includes(f));
      if (missing !== undefined) {
        return reject('memory', 'evaluate', 'unknown-column', `table "${table}" has no column "${missing}"`);
      }

      // …and so must every column the PROJECTION names, in both modes and before
      // any window is walked: ONE law, both engines (src/data/README.md). Left
      // unjudged this engine answered `{ nope: undefined }` — a column that does
      // not exist, reported as a column with no value in it.
      //
      // WHY it is skipped for a table with NO columns: this engine reads a
      // row-major table's column names off its rows, so a table with zero rows
      // knows none at all and `columns()` honestly answers `[]` — an aggregate
      // whose group set came out empty lands exactly there. Judging a projection
      // against a schema the engine cannot see would report every column of it
      // as missing. A SQL engine has a schema without rows, which is why the
      // wasm door needs no such exception.
      const unprojectable = names.length === 0 ? undefined : (evalOptions.columns ?? []).find((c) => !names.includes(c));
      if (unprojectable !== undefined) {
        return reject('memory', 'evaluate', 'unknown-column', `table "${table}" has no column "${unprojectable}" to return`);
      }

      const sql = resolvePredicateSQL(clauses);
      // the window and the sort are judged the same way in both modes — a malformed one is refused, never clamped into something the caller did not ask
      const badWindow = badWindowValue('offset', evalOptions.offset) ?? badWindowValue('limit', evalOptions.limit) ?? badWindowValue('extent', evalOptions.extent);
      if (badWindow !== undefined) return reject('memory', 'evaluate', 'bad-window', badWindow);
      const sort = evalOptions.sort ?? [];
      const missingSort = sort.map((k) => k.field).find((f) => !names.includes(f));
      if (missingSort !== undefined) {
        return reject('memory', 'evaluate', 'unknown-column', `table "${table}" has no column "${missingSort}" to sort by`);
      }
      if (evalOptions.mode === 'count') {
        return { sql, count: collectMatches(store, clauses, undefined, 0, evalOptions.extent).count };
      }
      const order = sort.length > 0 ? permutationFor(table, store, sort) : undefined;
      const offset = evalOptions.offset ?? 0;
      const need = evalOptions.limit !== undefined ? offset + evalOptions.limit : undefined; // collect only what the window can show; count everything
      const { indices, count } = collectMatches(store, clauses, order, need, evalOptions.extent);
      const start = Math.min(offset, count);
      const windowed = indices.slice(start, evalOptions.limit !== undefined ? start + evalOptions.limit : undefined);
      const rows = windowed.map((i) => rowAt(store, i, evalOptions.columns));
      return {
        sql,
        count,
        rows,
        ...(evalOptions.offset !== undefined ? { start } : {}),
        ...(evalOptions.indices === true ? { indices: windowed } : {}),
      };
    },

    async find(
      table: string,
      clause: PredicateClause | readonly PredicateClause[] | null,
      findOptions: FindOptions,
    ): Promise<FindResult | DataProviderRejection> {
      const store = tableMap.get(table);
      if (!store) return reject('memory', 'find', 'unknown-table', `no such table "${table}"`);
      const clauses = clauseList(clause);
      const names = storeColumnNames(store);
      // The judgements in the order `evaluate` meets them, and in its words: the
      // clause's columns, then the columns the ask names, then the ask's own
      // numbers, then the sort's columns. A find over a view is the same view.
      const missing = clauses.flatMap((c) => clauseFields(c)).find((f) => !names.includes(f));
      if (missing !== undefined) return reject('memory', 'find', 'unknown-column', `table "${table}" has no column "${missing}"`);
      // the zero-column exception is `evaluate`'s, for its reason (see there): a
      // row-major table with no rows knows no column names, so judging an ask
      // against a schema this engine cannot see would refuse every column of it
      const unsearchable = names.length === 0 ? undefined : findOptions.columns.find((c) => !names.includes(c));
      if (unsearchable !== undefined) return reject('memory', 'find', 'unknown-column', `table "${table}" has no column "${unsearchable}" to look in`);
      const bad = badFindReason(findOptions);
      if (bad !== undefined) return reject('memory', 'find', 'bad-find', bad);
      const sort = findOptions.sort ?? [];
      const missingSort = sort.map((k) => k.field).find((f) => !names.includes(f));
      if (missingSort !== undefined) return reject('memory', 'find', 'unknown-column', `table "${table}" has no column "${missingSort}" to sort by`);

      const sql = resolvePredicateSQL(clauses);
      const order = sort.length > 0 ? permutationFor(table, store, sort) : undefined;
      const { matches, hit } = findInOrder(store, clauses, order, findOptions);
      // WHY the row rides WHOLE and not projected on `columns`: `columns` says
      // where to LOOK, not what to answer with, and the caller reads its own
      // identity off the row (the session mints a row id from the key column,
      // which a person searching a text column need never have named).
      if (hit === null) return { sql, matches, position: null };
      return { sql, matches, position: hit.position, ordinal: hit.ordinal, index: hit.index, row: rowAt(store, hit.index) };
    },

    async replaceRows(table: string, rows: readonly Row[], relandOptions: RelandOptions = {}): Promise<RelandResult | DataProviderRejection> {
      const store = tableMap.get(table);
      if (!store) return reject('memory', 'replaceRows', 'unknown-table', `no such table "${table}"`);
      // The new store is built the way the old one was — the SAME layout, so a
      // def that asked for columns keeps columns across a refresh (`Layout` is
      // this provider's, not the table's) — and BEFORE the delta, so a build that
      // throws leaves the old rows exactly where they were.
      const fresh = build(rows);
      const arrived = new Set(storeColumnNames(fresh));
      const before = allRowsOf(store);
      // Compared like with like, over the columns the new rows carry: a column the
      // old rows had and the new do not (one an analysis materialised, or one the
      // source dropped) is stripped before the compare — the caller reports it by
      // name — never read as "every row updated". Stripped only when something IS
      // gone: the common case borrows the old rows as they are. And never when the
      // new version is EMPTY: this engine reads a schema off its rows, so zero rows
      // know no columns at all — stripping to that would strip the KEY and report
      // a table that was emptied as "nothing removed, every row unkeyed".
      const gone = arrived.size > 0 && storeColumnNames(store).some((column) => !arrived.has(column));
      const base = gone ? before.map((row) => onlyColumns(row, arrived)) : before;
      const delta = deltaByKey(base, rows, relandOptions.key);
      tableMap.set(table, fresh);
      // A permutation was over the OLD rows. The cache checks a row COUNT, so a
      // refresh that keeps the count and changes the values would otherwise
      // serve a sorted window in the old order over the new rows.
      sortCache.delete(table);
      return { ok: true, delta, columns: columnsOf(fresh) };
    },

    async materializeColumn(table: string, name: string, values: readonly unknown[]) {
      const store = tableMap.get(table);
      if (!store) return reject('memory', 'materializeColumn', 'unknown-table', `no such table "${table}"`);
      sortCache.delete(table); // a column's values may have changed under a cached order
      const rowCount = storeRowCount(store);
      if (values.length !== rowCount) {
        return reject(
          'memory',
          'materializeColumn',
          'row-count-mismatch',
          `table "${table}" has ${rowCount} rows; got ${values.length} values`,
        );
      }
      if (store.layout === 'row') {
        store.rows.forEach((r, i) => {
          setCell(r, name, values[i]);
        });
      } else {
        store.columns[name] = [...values];
        if (!store.order.includes(name)) store.order.push(name);
      }
      store.columnTypes[name] = inferType(values);
      return { ok: true };
    },
  };

  return provider;
}
