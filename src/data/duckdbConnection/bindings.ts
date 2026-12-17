import type { DuckDBReadConfig } from './imports.js';

// ── The data: the sliver of DuckDB-WASM this adapter actually touches. ───

/** What `AsyncDuckDBConnection.query` answers, narrowed to the one method this module reads. */
export interface DuckDBResult {
  toArray(): readonly unknown[];
}

/** An open DuckDB-WASM connection (`AsyncDuckDBConnection`), structurally. */
export interface DuckDBHandle {
  query(sql: string): Promise<DuckDBResult>;
  close(): Promise<void>;
}

/** The database behind it (`AsyncDuckDB`), structurally — it owns the virtual file system and the worker. */
export interface DuckDBDatabase {
  /** The one door a landing goes through: the CSV's bytes under a file name. (`AsyncDuckDB` transfers the buffer to its worker.) */
  registerFileBuffer(name: string, bytes: Uint8Array): Promise<void>;
  terminate(): Promise<void>;
}

/** One connection of the node bundle's BLOCKING bindings (`DuckDBConnection`), structurally — sync where the browser's is async. */
export interface DuckDBNodeConnection {
  query(sql: string): DuckDBResult;
  close(): void;
}

/**
 * The node bundle's bindings (`DuckDBNodeBindings`), structurally: the database
 * AND its file system in one object, and every method synchronous.
 */
export interface DuckDBNodeBindings {
  instantiate(): Promise<unknown>;
  /** The database's own configuration door — where {@link READ_CONFIG} is set, before the first connection. */
  open(config: DuckDBReadConfig): void;
  connect(): DuckDBNodeConnection;
  /** The same door, synchronous: the bytes are copied into the wasm heap before this returns. */
  registerFileBuffer(name: string, bytes: Uint8Array): void;
  reset(): void;
}

/**
 * One bundle a host chooses between: the wasm module, and the worker script
 * that ships beside it. In the browser both are URLs; in node both are paths.
 */
export interface DuckDBBundle {
  readonly mainModule: string;
  readonly mainWorker: string;
}

/**
 * Both flavours — the shape the package's own `selectBundle` (browser) and
 * `createDuckDB` (node) run their platform-feature check over: `eh` where
 * WebAssembly exceptions are available, `mvp` otherwise. Both entries are
 * needed to choose between; a missing one is a resolution error at open time,
 * not a fallback.
 */
export interface DuckDBBundles {
  readonly mvp: DuckDBBundle;
  readonly eh: DuckDBBundle;
}

/** The node arm's names for the same two shapes — kept, so nothing that named them moves. */
export type DuckDBNodeBundle = DuckDBBundle;
export type DuckDBNodeBundles = DuckDBBundles;

/** The node bundle's own module surface, narrowed to the four names this adapter reads. */
export interface DuckDBNodeModule {
  createDuckDB(bundles: DuckDBNodeBundles, logger: unknown, runtime: unknown): Promise<DuckDBNodeBindings>;
  readonly NODE_RUNTIME: unknown;
  readonly ConsoleLogger: new () => unknown;
  readonly VoidLogger: new () => unknown;
}
