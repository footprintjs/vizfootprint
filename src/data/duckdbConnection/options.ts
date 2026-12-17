import type { DuckDBHost } from './host.js';
import type { DuckDBBundles } from './bindings.js';

// ── The one heavy step. ──────────────────────────────────────────────────

export interface DuckDBConnectionOptions {
  /** Let DuckDB log to the console. Off by default: a library does not print into someone else's app. */
  readonly log?: boolean;
  /**
   * Which host opens the database, when the caller knows better than the
   * judgement ({@link duckdbHostOf}). Omitted, today's judgement stands.
   *
   * WHY a caller ever knows better: jsdom defines a `Worker`, so a jsdom test
   * of a browser app is judged 'browser' and reaches for a CDN bundle over a
   * network the test does not have. `host: 'node'` is that suite saying which
   * host it really is. A named host is not checked against the environment: it
   * is an assertion, and a wrong one fails inside the bundle it named.
   */
  readonly host?: Exclude<DuckDBHost, 'neither'>;
  /**
   * Where the BROWSER arm's bundles are, when they are not on the CDN: a map
   * of the two flavours, each a wasm module URL and a worker script URL, read
   * by `openInBrowser` in place of the package's jsDelivr map. Omitted, the
   * CDN's. The node arm reads the peer off disk and never consults it.
   *
   * WHY absolute URLs: the worker is spawned off a `blob:` URL that
   * `importScripts` the worker script, and a `blob:` URL is no base for a
   * relative one — spell `mainWorker` out in full.
   *
   *   duckdbConnection({ bundles: {
   *     mvp: { mainModule: `${origin}/duckdb/duckdb-mvp.wasm`, mainWorker: `${origin}/duckdb/duckdb-browser-mvp.worker.js` },
   *     eh:  { mainModule: `${origin}/duckdb/duckdb-eh.wasm`,  mainWorker: `${origin}/duckdb/duckdb-browser-eh.worker.js` },
   *   } })
   */
  readonly bundles?: DuckDBBundles;
}
