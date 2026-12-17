// ── The judgement: which host can open a database HERE. ──────────────────

/** The one bundle each host opens, and the word for an environment that is neither. */
export type DuckDBHost = 'browser' | 'node' | 'neither';

/** The two facts the choice rests on. Data, so all three answers can be measured from one environment. */
export interface HostFacts {
  readonly worker: boolean;
  readonly node: boolean;
}

/**
 * The globals the facts are read off, passed in rather than reached for.
 *
 * WHY `process.getBuiltinModule` and not a `node:` import: the node arm needs
 * `createRequire` to find the `.wasm` file on disk, and a bare `node:module`
 * specifier ANYWHERE in this file — even inside a dynamic import in an arm a
 * browser never reaches — is a module every browser bundler must resolve, warn
 * about and stub in each build that merely mentions the data seam. Asking
 * `process` for the same builtin passes a string no bundler reads. It also
 * dates the floor honestly: node 22.3 / 20.16, where that method landed.
 */
export interface HostGlobals {
  readonly Worker?: unknown;
  readonly process?: { readonly getBuiltinModule?: unknown };
}

/** What this environment says about itself. */
export function hostFactsOf(globals: HostGlobals): HostFacts {
  return { worker: typeof globals.Worker === 'function', node: typeof globals.process?.getBuiltinModule === 'function' };
}

/**
 * Which host opens the database.
 *
 * WHY the browser is asked first: an Electron renderer answers to BOTH
 * questions, and there a real `Worker` and a fetched bundle are what the page
 * already runs on — the node arm would read a `.wasm` off the app's own disk
 * layout instead.
 */
export function duckdbHostOf(facts: HostFacts): DuckDBHost {
  if (facts.worker) return 'browser';
  if (facts.node) return 'node';
  return 'neither';
}

/** Neither host: the refusal an exotic runtime meets instead of a stack from inside a worker. */
export const NO_DUCKDB_HOST =
  'duckdbConnection() opens DuckDB-WASM in a browser (a Worker) or in node 22.3+/20.16+ (the bundle it ships for node): this environment is neither, ' +
  'so no database can be spawned — run the wasm engine in one of those, or hand wasmProvider its own { connection }';
