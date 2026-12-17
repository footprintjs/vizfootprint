import type { DataProviderCapabilities } from '../types.js';

export const capabilities: DataProviderCapabilities = {
  // Measured by what this engine DOES, not by what it plans: it runs the
  // resolved predicate against DuckDB, and it renders the window's ORDER BY —
  // so the session's pre-flight sort gate may hand it a sorted window.
  canEvaluateSQL: true,
  canSort: true,
  // It answers a find in SQL — `ROW_NUMBER()` over the same order a window
  // renders, so a position it hands back is the offset that window opens at.
  canFind: true,
  // Landing a computed column is an ALTER TABLE this engine does not issue
  // yet. Declared false so a caller branches BEFORE the call, and refused in
  // those words at the door if it calls anyway.
  canMaterialize: false,
  // A refresh is computed where the rows live: the new rows are landed as a
  // staging table and the delta is asked of SQL (`sqlReland.ts`) — no row
  // comes out of the database to be diffed in JavaScript.
  canReland: true,
};

/**
 * No connection was ever supplied — the one refusal a caller can fix from the
 * constructor, and the one a DIRECT caller of this factory meets. A def never
 * does: the build door always hands over an opener (`../def/wasmBackend.ts`),
 * so a def-declared table's refusals are about opening or landing, never about
 * a provider constructed with neither.
 */
export const wasmConnectionRefusal = (table: string): string =>
  `the "wasm" engine has no connection to answer "${table}" with — pass { connection } (an open SqlConnection) or { open } (a function that opens one, e.g. duckdbConnection()) to wasmProvider`;

/** …and the one they cannot: the open they DID supply threw. The cause is quoted; the open is not asked again. */
export const openFailedSentence = (table: string, cause: string): string =>
  `opening a connection for "${table}" failed: ${cause} — the open function is asked ONCE per provider; fix the cause and construct a new provider`;

/** The backend was there and said no. The statement and the engine's own words, both quoted — neither is ever parsed. */
export const backendRefusedSentence = (table: string, statement: string, cause: string): string =>
  `the backend refused this engine's query for "${table}": ${cause} — the statement was: ${statement}`;

/** The connection reads fine but cannot be asked to LAND a table — the one reland refusal the party that opened the connection can fix. Word for word the build's own sentence for the same fact (`../def/wasmBackend.ts`). */
export const cannotRelandSentence = (table: string): string =>
  `the SQL connection this engine reads through cannot re-land "${table}": it answers queries only (no load) — pass an opener that can (openSqlConnection: duckdbConnection())`;

/** A reland's staging table could not be landed. The cause is quoted; the old rows are untouched. */
export const stagingFailedSentence = (table: string, cause: string): string =>
  `re-landing "${table}" failed before any row moved: ${cause} — the table still holds its previous rows`;

/** A table nobody declared. The remedy is the list, so a typo is visible without a second call. */
export const unknownTableSentence = (table: string, declared: readonly string[]): string =>
  declared.length === 0
    ? `no such table "${table}" — this provider was declared with no tables at all`
    : `no such table "${table}" — this provider was declared with ${declared.map((t) => `"${t}"`).join(', ')}`;

/** Word for word the memory engine's sentence: one wording for the same fact, whichever engine found it. */
export const unknownColumnSentence = (table: string, column: string): string => `table "${table}" has no column "${column}"`;
