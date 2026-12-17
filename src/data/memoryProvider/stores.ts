import type { Row, ColumnType, ColumnInfo } from '../types.js';
import { TypeTally, foldOnce, columnTypes, columnar } from '../fold.js';
import { parseCSVTyped } from '../csv.js';
import { copyRow, nameRecord, rowFromEntries, setCell, cellOf } from '../rowRecord.js';

export type Layout = 'row' | 'column';

/** One table's worth of raw input: pre-parsed row objects, or CSV text. */
export type RowsInput = readonly Row[] | string;

export interface MemoryProviderOptions {
  /** Default `'row'`. See file header — this is the axis the invariant test varies. */
  readonly layout?: Layout;
  /** Used only when a bare `RowsInput` (not a `{ [table]: RowsInput }` map) is passed. Default `'data'`. */
  readonly tableName?: string;
  readonly csvDelimiter?: string;
  /** How many sort permutations to keep per table (default `SORT_CACHE_PER_TABLE`). A dial: 4 bytes per row per kept sort. */
  readonly sortCache?: number;
}

// ── Internal per-layout table stores. ───────────────────────────────────────

interface RowStore {
  readonly layout: 'row';
  rows: Row[];
  columnTypes: Record<string, ColumnType>;
}

interface ColumnStore {
  readonly layout: 'column';
  columns: Record<string, unknown[]>;
  order: string[]; // column insertion order, for stable columns() output
  rowCount: number;
  columnTypes: Record<string, ColumnType>;
}

export type TableStore = RowStore | ColumnStore;

/** One column's type from its values — the same TypeTally rule the fold's recorder runs. */
export function inferType(values: readonly unknown[]): ColumnType {
  const t = new TypeTally();
  for (const v of values) t.see(v);
  return t.type();
}

/**
 * THE RULE FOR "WHICH COLUMNS DID THESE ROWS BRING" — one owner, because a
 * second copy of it could name a column this engine cannot read, or miss one it
 * can. Exported since the build door began judging a LANDING against the def's
 * declaration (`../def/declaredTable.ts`): that judgement quotes the arrived
 * names, and quoting names the engine does not agree with would be a refusal
 * about a table nobody has. `../data/landing.ts` · `rowsLandingOf` reads the
 * same rule for the wasm engine's header, spelled where a landing may not
 * import this engine.
 */
export function columnNamesOf(rows: readonly Row[]): string[] {
  // Homogeneous-rows assumption (documented): column set comes from the
  // first row. Typical tabular/CSV data satisfies this; a caller loading
  // ragged objects should materialize missing keys as `null` up front.
  return rows.length > 0 ? Object.keys(rows[0]!) : [];
}

export function toRowStore(input: RowsInput, csvDelimiter?: string): RowStore {
  // Clone each row, not just the array — `materializeColumn` mutates row
  // objects in place for this layout, and the caller's own input array must
  // never be a hidden alias for our internal storage. The copy keeps every
  // OWN cell, `__proto__` included (./rowRecord.ts · copyRow).
  const rows: Row[] =
    typeof input === 'string'
      ? [...parseCSVTyped(input, { delimiter: csvDelimiter }).rows]
      : input.map(copyRow);
  const names = columnNamesOf(rows);
  // one walk answers every column's type (one pass, not one per column)
  const { types } = foldOnce(rows, { types: columnTypes(names) });
  return { layout: 'row', rows, columnTypes: Object.assign(nameRecord<ColumnType>(), types) };
}

export function toColumnStore(input: RowsInput, csvDelimiter?: string): ColumnStore {
  const rows: Row[] = typeof input === 'string' ? [...parseCSVTyped(input, { delimiter: csvDelimiter }).rows] : [...input];
  const order = columnNamesOf(rows);
  // one walk builds every column AND answers every column's type
  const folded = foldOnce(rows, { columns: columnar(order), types: columnTypes(order) });
  // the recorder promises its callers read-only columns; the store owns these arrays and grows them on materializeColumn
  return { layout: 'column', columns: Object.assign(nameRecord<unknown[]>(), folded.columns as Record<string, unknown[]>), order, rowCount: rows.length, columnTypes: Object.assign(nameRecord<ColumnType>(), folded.types) };
}

export function storeColumnNames(store: TableStore): string[] {
  return store.layout === 'row' ? columnNamesOf(store.rows) : [...store.order];
}

export function storeRowCount(store: TableStore): number {
  return store.layout === 'row' ? store.rows.length : store.rowCount;
}

/** The schema as `columns()` answers it — one reader, so a reland reports the same names and types the next `columns()` call will. */
export function columnsOf(store: TableStore): readonly ColumnInfo[] {
  return storeColumnNames(store).map((name): ColumnInfo => {
    /* v8 ignore next -- the `?? 'unknown'` fallback is structurally unreachable: `storeColumnNames`
     * and `columnTypes` are always populated in lockstep (construction derives both from the same
     * rows/order snapshot; materializeColumn extends both together — see its two call sites below),
     * so every name this map() sees already has a columnTypes entry. */
    const type = store.columnTypes[name] ?? 'unknown';
    return { name, type };
  });
}

/** Every row of the store as a row object, in source order — the OLD side of a reland's compare. The row layout's own objects are borrowed (they are about to be let go of), the column layout's are materialised. */
export function allRowsOf(store: TableStore): readonly Row[] {
  if (store.layout === 'row') return store.rows;
  return Array.from({ length: store.rowCount }, (_, i) => rowAt(store, i));
}

/** A row restricted to `keep` — what an old row looks like once the columns the new rows do not carry are stripped from it. */
export function onlyColumns(row: Row, keep: ReadonlySet<string>): Row {
  return rowFromEntries(Object.entries(row).filter(([column]) => keep.has(column)));
}

/** Materialize a row object for index `i`, honoring an optional column projection. */
export function rowAt(store: TableStore, i: number, projection?: readonly string[]): Row {
  if (store.layout === 'row') {
    const r = store.rows[i]!;
    if (!projection) return r;
    const out: Row = {};
    for (const c of projection) setCell(out, c, cellOf(r, c));
    return out;
  }
  const cols = projection ?? store.order;
  const out: Row = {};
  for (const c of cols) setCell(out, c, store.columns[c]?.[i]);
  return out;
}

/** The one field-value reader both layouts funnel through, by the reading law (./rowRecord.ts). */
export function fieldAt(store: TableStore, field: string, i: number): unknown {
  return store.layout === 'row' ? cellOf(store.rows[i]!, field) : store.columns[field]?.[i];
}
