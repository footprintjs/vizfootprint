import type { TableData } from '../sqlConnection.js';
import { csvLandingOf, csvReaderSQL, rowsLandingOf, rowsReaderSQL } from '../landing.js';

/**
 * The sliver of DuckDB-WASM's own `DuckDBConfig` this adapter sets, structurally
 * — so the config can be written, read and pinned without importing the package.
 */
export interface DuckDBReadConfig {
  readonly query: {
    readonly castBigIntToDouble: boolean;
    readonly castDecimalToDouble: boolean;
  };
}

/**
 * THE CONFIG EVERY DATABASE HERE IS OPENED WITH, in both hosts.
 *
 * WHY it is not a default anyone can live with: a landing declares BIGINT for
 * every integer column (`landing.ts`), and a host's own tables hold whatever
 * they hold — HUGEINT, DECIMAL. Unset, DuckDB then answers `amount: 15` as the JS bigint `15n`
 * — while `columns()` reports that column as a `number`. A bigint is a value
 * `JSON.stringify` THROWS on, `equalWidthBins` and `boxSummary` read as absent
 * (they test `typeof value === 'number'`), and no `===` in a predicate matches.
 * These two casts are DuckDB-WASM's own answer to it, and they are set once,
 * here, so neither host can be the one that forgot.
 *
 * WHAT IT DOES NOT COVER, measured against a real DuckDB (2026-09-10): a DATE
 * and a TIMESTAMP still arrive as epoch-millisecond NUMBERS — read back as this
 * library's ISO strings by `wasmProvider` (`withoutRowOrder`), which is where
 * the per-column type words live — and a TIME still arrives as a bigint of
 * microseconds, a value this library has no shape for and does not invent one
 * for.
 */
export const READ_CONFIG: DuckDBReadConfig = { query: { castBigIntToDouble: true, castDecimalToDouble: true } };

/** What one table's landing registers and reads: the file name, the bytes under it, and the reader `loadTableSQL` selects from. */
export interface Landing {
  readonly file: string;
  readonly bytes: Uint8Array;
  readonly from: string;
}

/**
 * The landing for a table's bytes — the ONE place both kinds are decided, so
 * the first landing of a def's table and a reland's staging landing
 * (`wasmProvider.replaceRows`, through the same `load`) carry rows one way,
 * and a `csv` table and the rows that later refresh it are typed by one law.
 *
 * `rows` are written as CSV with every column typed (`landing.ts` ·
 * `rowsLandingOf`); a `csv` text is registered as it came — DuckDB reads the
 * def's own bytes and detects their dialect — with its types declared from the
 * memory engine's own sniff of the same text (`csvLandingOf`). Both are CSV
 * bytes, so both register `<table>.csv`.
 */
export function landingOf(table: string, data: TableData): Landing {
  const file = `${table}.csv`;
  if (data.kind === 'csv') {
    const { bytes, columns } = csvLandingOf(data.text);
    return { file, bytes, from: csvReaderSQL(file, columns) };
  }
  const { bytes, columns } = rowsLandingOf(data.rows);
  return { file, bytes, from: rowsReaderSQL(file, columns) };
}
