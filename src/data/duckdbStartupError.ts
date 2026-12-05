/** A failure opening the library's DuckDB connection, before it accepted any tables. */
export class DuckDBStartupError extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
  }
}
