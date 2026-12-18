# SQL provider

The provider sequences operations over a supplied connection. Read capabilities for refusal messages, result for decoding counts and dates, and options for construction.

[capabilities](capabilities.ts) · [options](options.ts) · [provider](provider.ts) · [result](result.ts)

## Opening and refreshing a connection

Constructing the provider performs no import of DuckDB, worker launch, download or query. Pass an existing `SqlConnection` or an opener invoked on first use. Keep the DuckDB adapter lazy so choosing the data layer alone never loads WASM.

The dashboard build loads the first table. A window query uses source-order column `__row` for identity, removes it from results and returns its values as `indices`. A table missing that bookkeeping cannot answer queries that require it.

The reported predicate uses `resolvePredicateSQL`, shared with the memory engine. The statement sent through `windowSQL` uses `executablePredicateSQL` so DuckDB compares doubles at the correct precision. Numeric casts for BIGINT and DECIMAL keep returned measures usable in JSON and numeric folds. The decoder converts epoch dates to ISO strings.

For `replaceRows`, load a staging table, compute the delta by key in SQL, replace the table atomically, drop staging and refresh the schema. The provider keeps its identity. The connection needs `load` for this operation. Column write-back remains unsupported (`canMaterialize: false`).

The owned dashboard connection can refuse a statement before dispatch with `backend-busy` if `maxConcurrentOperations` is reached. This differs from a missing connection or driver failure (`no-backend-connection`). Read the typed reason, leaving `detail` for display. No statement is retried automatically. Run `src/def/wasmBusy.test.ts` in the repository for the capacity and recovery checks.

Run `../engineInvariant.test.ts` to compare the memory and SQL results.
