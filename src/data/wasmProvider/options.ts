import type { SqlConnection } from '../sqlConnection.js';

// ── The data: what a caller declares, what this engine can do, and the ───
// ── words for everything it cannot. ──────────────────────────────────────

export interface WasmProviderOptions {
  /**
   * The tables this provider serves — `tables()` is exactly this list.
   *
   * WHY names and not a `{ kind, fileName }` declaration per table: this
   * provider never lands a byte and never will (the BUILD does —
   * `../def/wasmBackend.ts`), so a shape describing WHERE bytes come from was
   * read for its keys and nothing else. A `kind: 'parquet'` nobody landed read
   * as a promise this engine had never made.
   */
  readonly sources?: readonly string[];
  /**
   * A connection already open — a host's own, or a test's fake. Used as-is;
   * never closed by this provider, which did not open it.
   *
   * Each table's `DESCRIBE` is asked ONCE through it and remembered for the
   * life of the provider: a schema is read by every window and changes only
   * when a table is re-landed. The one re-landing this provider knows about is
   * its own `replaceRows`, which forgets and re-reads the schema itself. A host
   * that re-lands a table under this same connection BEHIND this provider must
   * build a new one — this one would keep judging clauses against the columns
   * the old bytes had.
   */
  readonly connection?: SqlConnection;
  /**
   * …or the way to open one, called at most ONCE, on the first read that needs
   * it (`duckdbConnection()` is the shipped one).
   *
   * WHOEVER OPENED IT CLOSES IT: a connection this option opened is closed by
   * the party that passed the opener, never by this provider — which cannot
   * know whether the reader after it is another provider sharing the same
   * database. A def's build is that party, and it owns a `close()` for exactly
   * this (`../def/wasmBackend.ts`).
   */
  readonly open?: () => Promise<SqlConnection>;
}
