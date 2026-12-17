/**
 * wasmProvider — D24's "wasm" engine: A REAL SQL ENGINE BEHIND A PORT THAT
 * OPENS ONLY WHEN SOMEONE ACTUALLY ASKS A QUESTION.
 *
 * The law this file keeps, and the three consequences that follow from it:
 *
 *   Constructing a provider is INERT. `wasmProvider()` imports no DuckDB,
 *   spawns no worker, fetches no bundle and opens no connection — choosing an
 *   engine is not the same act as asking it something.
 *
 *   1. The backend arrives through {@link SqlConnection}, never as DuckDB
 *      itself: either a `connection` already open (a host's own, and every
 *      test's fake), or an `open` function called ONCE, on the first read.
 *      The real one lives in `duckdbConnection.ts` behind a DYNAMIC import —
 *      a static one anywhere in this tree would drag a WASM bundle into every
 *      build that merely mentions the data seam (`bench/x4/runner.mjs` had to
 *      stub `@uwdata/mosaic-core` for exactly that reason).
 *   2. The rows come back in the order the WINDOW asked for, and each row's
 *      identity is READ from `__row` (`sqlWindow.ts`), never inferred from the
 *      order the scan happened to deliver. `__row` is this engine's own
 *      bookkeeping: it is stripped from every row and answered as `indices`,
 *      and `columns()` never lists it.
 *   3. `evaluate().sql` is `resolvePredicateSQL`'s string — the SAME descriptor
 *      the memory engine returns for the same clause, which is the D24
 *      invariant the commit log rests on. The statement this engine actually
 *      RUNS is the same predicate wrapped by `windowSQL`, with its numbers
 *      written so DuckDB reads the doubles they were written from
 *      (`executablePredicateSQL`): one renderer, two spellings of a number.
 *      Plain decimal text is read as a fixed-point DECIMAL, and a filter
 *      whose bound is a value in the data could then leave that row out, so
 *      this engine and the memory engine disagreed. The two are different
 *      strings on purpose, and only the descriptor is ever reported.
 *   4. The VALUES come back as this library's own, not as DuckDB's wire types.
 *      Two halves, and both of them are load-bearing rather than cosmetic: the
 *      database is opened with `castBigIntToDouble`/`castDecimalToDouble`
 *      (`duckdbConnection.ts`), because a rows landing declares BIGINT for
 *      every integer column (`landing.ts`) and a `15n` where `columns()` promised a `number`
 *      is a value `JSON.stringify` throws on and every fold in `bins.ts` /
 *      `boxSummary.ts` reads as ABSENT; and a date column's epoch number is
 *      read back as the ISO string the memory engine holds
 *      ({@link withoutRowOrder}), so one `EvaluateResult` means one value
 *      whichever engine answered.
 *
 *   5. A REFRESH IS COMPUTED WHERE THE ROWS LIVE. `replaceRows` lands the new
 *      rows as a staging table through the connection's own `load`, asks SQL
 *      for the delta (`sqlReland.ts` — the same `RefreshDelta` the memory
 *      engine's `deltaByKey` answers, proven one answer in
 *      `engineInvariant.test.ts`), replaces the table atomically, drops the
 *      staging table and re-DESCRIBEs. No row comes out of the database to be
 *      diffed in JavaScript, and the provider stays the same object.
 *
 * What is NOT here yet, and says so at the door rather than pretending:
 * `materializeColumn` (`canMaterialize: false` — landing a column is an
 * `ALTER TABLE` a later step wires). LOADING a declared `sources` entry's FIRST
 * bytes is not this file's job either, and never will be: `loadTableSQL` in
 * `sqlConnection.ts` is the statement, and the caller that runs it is the
 * BUILD (`../def/wasmBackend.ts`, which lands a def's bytes in the connection
 * this provider shares); a reland lands the NEW rows of a table this provider
 * already serves, which is a different act. A table this provider was declared
 * with but whose bytes never reached the connection is refused by the backend,
 * in the backend's own words.
 */

export type { WasmProviderOptions } from './wasmProvider/options.js';
export { wasmConnectionRefusal } from './wasmProvider/capabilities.js';
export { wasmProvider } from './wasmProvider/provider.js';
