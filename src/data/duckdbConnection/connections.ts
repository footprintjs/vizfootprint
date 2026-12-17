import { rowFromEntries, copyRow } from '../rowRecord.js';
import type { DuckDBResult, DuckDBDatabase, DuckDBHandle, DuckDBNodeBindings } from './bindings.js';
import { type LoadingConnection, type TableData, loadTableSQL } from '../sqlConnection.js';
import { landingOf } from './imports.js';

// ── The adapters — every line of them runnable without a WASM bundle. ────

/**
 * One Arrow row as a plain row whose cells are all its own (`./rowRecord.ts`).
 *
 * WHY the three arms: `Table.toArray()` hands back `StructRowProxy` objects,
 * whose fields are reachable but whose OWN enumerable properties are not what
 * a spread would copy. Such a row iterates its `[name, value]` pairs, which is
 * read first: Arrow's own `toJSON()` assigns each field onto a plain `{}`, so a
 * column named `__proto__` would vanish there, and reading the proxy by name
 * answers the row class's own `constructor`. A row that only answers `toJSON()`
 * (a fake, another driver) is asked for it; one that already is a plain object
 * is copied as it is. Every arm copies only OWN cells.
 */
export function rowOf(value: unknown): Record<string, unknown> {
  const row = value as { toJSON?: () => Record<string, unknown>; [Symbol.iterator]?: unknown };
  if (typeof row[Symbol.iterator] === 'function') return rowFromEntries(value as Iterable<readonly [string, unknown]>);
  return copyRow(typeof row.toJSON === 'function' ? row.toJSON() : (value as Record<string, unknown>));
}

/** A whole result as the port's rows. */
export function rowsOf(result: DuckDBResult): readonly Record<string, unknown>[] {
  return result.toArray().map(rowOf);
}

/**
 * The port over an already-open DuckDB handle: read, load, close.
 *
 * WHY `load` lands the bytes through the virtual file system rather than a
 * `VALUES` list: a table of any size becomes ONE registered buffer and one
 * `CREATE TABLE … AS SELECT`, and the source order the rows are read in is the
 * order the reader hands them over — which is the order `loadTableSQL` writes
 * into `__row`, in that same statement.
 */
export function sqlConnectionOver(database: DuckDBDatabase, handle: DuckDBHandle): LoadingConnection {
  return {
    async query(sql: string): Promise<readonly Record<string, unknown>[]> {
      return rowsOf(await handle.query(sql));
    },

    async load(table: string, data: TableData): Promise<void> {
      const { file, bytes, from } = landingOf(table, data);
      await database.registerFileBuffer(file, bytes);
      await handle.query(loadTableSQL(table, from));
    },

    async close(): Promise<void> {
      // Both, in this order: the connection is the database's, and a terminated
      // database leaves a worker running if its connection was never closed.
      try {
        await handle.close();
      } finally {
        await database.terminate();
      }
    },
  };
}

/**
 * The port over the node bundle's blocking bindings — the SAME port, promised.
 *
 * WHY it ends in `sqlConnectionOver` instead of building its own object: the
 * load statement, the registered file name and the closing order are laws, and
 * a second implementation of them is a second place they can drift. All this
 * function does is promise four synchronous calls.
 */
export function nodeConnectionOver(bindings: DuckDBNodeBindings): LoadingConnection {
  const connection = bindings.connect();
  return sqlConnectionOver(
    {
      async registerFileBuffer(name: string, bytes: Uint8Array): Promise<void> {
        bindings.registerFileBuffer(name, bytes);
      },
      async terminate(): Promise<void> {
        // WHY `reset` is what "terminate" means here: the blocking bindings own no
        // worker to stop, so letting go of the database IS the whole release.
        bindings.reset();
      },
    },
    {
      async query(sql: string): Promise<DuckDBResult> {
        return connection.query(sql);
      },
      async close(): Promise<void> {
        connection.close();
      },
    },
  );
}
