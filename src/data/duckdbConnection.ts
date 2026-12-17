/**
 * duckdbConnection — THE ONE PLACE `@duckdb/duckdb-wasm` IS NAMED, IT IS NAMED
 * LATE, AND IT NOW NAMES TWO HOSTS.
 *
 * The law: nothing in this library imports DuckDB-WASM statically. Not the
 * data barrel, not `wasmProvider`, not this module's own top. The import sits
 * inside {@link duckdbConnection}'s returned function, which the provider
 * calls at most once, on the first read that actually needs a backend — so an
 * app that never chose the wasm engine never fetches a WASM bundle, and a
 * bench that merely imports the data seam never spawns a worker
 * (`bench/x4/runner.mjs` had to stub `@uwdata/mosaic-core` precisely because
 * ITS barrel imports DuckDB eagerly).
 *
 * WHICH host is decided at CALL time, never at import, and there are two:
 *
 *   browser — `@duckdb/duckdb-wasm`, an `AsyncDuckDB` over a Worker off a blob.
 *   node    — `@duckdb/duckdb-wasm/blocking`, the BLOCKING bindings the same
 *             package ships for node: no worker, the `.wasm` read off disk.
 *
 * NOTHING IS FETCHED AFTER THE BUNDLE, IN EITHER HOST. Landing `rows` writes
 * CSV with every column's type declared (`landing.ts`), and DuckDB's CSV
 * reader is statically linked; a `csv` landing is CSV already, its types
 * declared by the same law. The JSON carrier this adapter used to write made
 * the bundle autoload its `json` extension from the vendor's extension
 * repository — one request off the origin, in both hosts — so an offline or
 * CSP-restricted page could not land rows. `ui/gallery/wasm.smoke.test.ts`
 * pins the count of requests that leave the origin at ZERO. And where the
 * bundle itself comes from is the caller's to say: `bundles`
 * ({@link DuckDBConnectionOptions}) hands the browser arm a self-hosted map in
 * place of the CDN's.
 *
 * THE CARRIER IS BYTES. What a landing registers is ONE `Uint8Array`
 * (`registerFileBuffer`, in both hosts — the engine's `registerFileText` is
 * nothing but `TextEncoder.encode` and then that), never a string: a string
 * is capped by V8 at ~512 MiB and the rows writer used to build one, so the
 * port refused tables the engine could hold (`landing.ts`, the header —
 * the CSV is now encoded in chunks of whole lines and concatenated once). The
 * browser arm TRANSFERS that array's buffer to the worker, so the array holds
 * the CSV and nothing else.
 *
 * WHY the blocking bundle and not `dist/duckdb-node.cjs`: the
 *             async node bundle wants a `worker_threads` worker per database,
 *             and this engine asks one statement at a time through a port that
 *             is already a promise — a second thread would buy nothing and cost
 *             a worker script to locate. It is also what lets the cross-engine
 *             invariant be proven against a REAL DuckDB in the test suite
 *             (`engineInvariant.test.ts`) and measured in `bench/step0-wasm`.
 *
 * First customer: `wasmProvider({ open: duckdbConnection() })` — the only
 * caller, and the reason the return type is a FUNCTION rather than a
 * connection.
 *
 * How the file is arranged so it can be judged without a database in the room:
 * everything that can be tested is a small pure adapter over a structural
 * handle ({@link sqlConnectionOver}, {@link nodeConnectionOver}, {@link rowsOf},
 * {@link landingOf}, {@link nodeBundles}, {@link browserBundlesOf},
 * {@link duckdbHostOf}) and is; the one part that cannot — instantiating a real
 * database — is a dozen lines per host that do nothing but hand those adapters
 * a real handle.
 */

import type { DuckDBBundles, DuckDBNodeModule, DuckDBNodeBindings } from './duckdbConnection/bindings.js';
import type { DuckDBConnectionOptions } from './duckdbConnection/options.js';
import type { SqlConnection } from './sqlConnection.js';
import { READ_CONFIG } from './duckdbConnection/imports.js';
import { sqlConnectionOver, nodeConnectionOver } from './duckdbConnection/connections.js';
import { type DuckDBHost, duckdbHostOf, hostFactsOf, type HostGlobals, NO_DUCKDB_HOST } from './duckdbConnection/host.js';
import { DuckDBStartupError } from './duckdbStartupError.js';
export type {
  DuckDBResult, DuckDBHandle, DuckDBDatabase, DuckDBNodeConnection, DuckDBNodeBindings,
  DuckDBBundle, DuckDBBundles, DuckDBNodeBundle, DuckDBNodeBundles, DuckDBNodeModule,
} from './duckdbConnection/bindings.js';
export { type DuckDBReadConfig, READ_CONFIG, type Landing, landingOf } from './duckdbConnection/imports.js';
export { type DuckDBHost, type HostFacts, type HostGlobals, hostFactsOf, duckdbHostOf, NO_DUCKDB_HOST } from './duckdbConnection/host.js';
export { rowOf, rowsOf, sqlConnectionOver, nodeConnectionOver } from './duckdbConnection/connections.js';
export type { DuckDBConnectionOptions } from './duckdbConnection/options.js';

/** How a file inside `@duckdb/duckdb-wasm` becomes a path on disk (node's `require.resolve`, injected so the four names below are pinned without resolving anything). */
export type FileResolver = (specifier: string) => string;

/**
 * The two bundles the node bindings choose between, as paths on disk — the
 * node arm's own map, resolved off the installed peer (see {@link DuckDBBundles}
 * for why both are needed when one is instantiated).
 */
export function nodeBundles(resolve: FileResolver): DuckDBBundles {
  const at = (file: string): string => resolve(`@duckdb/duckdb-wasm/dist/${file}`);
  return {
    mvp: { mainModule: at('duckdb-mvp.wasm'), mainWorker: at('duckdb-node-mvp.worker.cjs') },
    eh: { mainModule: at('duckdb-eh.wasm'), mainWorker: at('duckdb-node-eh.worker.cjs') },
  };
}

/**
 * The node bundle's module, however the loader answered it: named exports (node's
 * own ESM-over-CJS lexer) or the CJS `default` (a bundler that kept the namespace).
 */
export function nodeModuleOf(imported: unknown): DuckDBNodeModule {
  const namespace = imported as { readonly default?: unknown; readonly createDuckDB?: unknown };
  return (typeof namespace.createDuckDB === 'function' ? namespace : namespace.default) as DuckDBNodeModule;
}

/** The logger the node bundle is opened with: silent unless the caller asked for DuckDB's own output, exactly like the browser arm. */
export function nodeLoggerOf(duckdb: DuckDBNodeModule, log: boolean | undefined): unknown {
  return log === true ? new duckdb.ConsoleLogger() : new duckdb.VoidLogger();
}

/**
 * The map the browser arm selects from: the caller's, or the CDN's asked for
 * only when the caller gave none — so a self-hosting page never computes a
 * jsDelivr URL it will not use.
 */
export function browserBundlesOf<Cdn>(given: DuckDBBundles | undefined, cdn: () => Cdn): DuckDBBundles | Cdn {
  return given ?? cdn();
}

/** What node lends this adapter through `process`, narrowed to the one call it makes. */
interface NodeBuiltins {
  getBuiltinModule(name: 'module'): { createRequire(from: string): { resolve: FileResolver } };
}

/**
 * The node bundle's specifier — deliberately a CONST, and deliberately not the
 * package's own `./blocking` subpath.
 *
 * WHY it is not written inside the `import(…)`: a bundler resolves every literal
 * specifier it can see, including one in an arm that only node ever reaches. This
 * package ships the node-blocking bundle as CJS ONLY, while its `./blocking` entry
 * names an `.mjs` file that is not in the tarball — so a browser build of an app
 * that merely imports the data seam FAILS at that unresolvable file. (This repo's
 * own demo bundles did exactly that: their `stub-duckdb-wasm` plugins stub the BARE
 * specifier only, so a subpath reaches the resolver — which is how a consumer's build
 * would meet it too.) A specifier a bundler cannot see statically is one it cannot try
 * to resolve, and node resolves it at run time — where the file really is.
 */
const NODE_BUNDLE = '@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs';

/**
 * How long a browser bundle is given to instantiate before its worker is
 * presumed stuck. Not a network budget — a "this will never load" backstop: a
 * worker that throws while compiling a 404'd module (measured: a
 * `WebAssembly.compile` `TypeError`, thrown INSIDE the worker) never rejects
 * the `instantiate()` promise the main thread is holding — the worker's own
 * uncaught exception does not cross that boundary, so `instantiate()` hangs
 * FOREVER, not merely slowly, on a self-hosted `bundles` path that is wrong.
 * Twenty seconds is generous beside every measured instantiate in this suite
 * (low hundreds of milliseconds, `bench/step0-wasm`) and short beside a person
 * watching a blank page.
 */
export const BUNDLE_INSTANTIATE_TIMEOUT_MS = 20_000;

/**
 * The sentence a stuck `instantiate()` is refused in — the bundle's own two
 * paths, so a wrong one is named, not guessed at. `mainWorker` is typed
 * nullable here (and only here) because that is how the package's own
 * `selectBundle` answers it — every bundle THIS adapter builds or accepts
 * ({@link DuckDBBundle}) always has one.
 */
export function bundleTimeoutSentence(bundle: { readonly mainModule: string; readonly mainWorker: string | null }, ms: number): string {
  return `DuckDB-WASM did not open within ${String(ms)}ms — the module ("${bundle.mainModule}") or the worker ("${String(bundle.mainWorker)}") did not finish starting`;
}

/**
 * `promise`, or `sentence` — whichever answers first.
 *
 * WHY this exists at all: {@link BUNDLE_INSTANTIATE_TIMEOUT_MS}'s doc names the
 * hang this races against. A timeout that fires AFTER `promise` settled would
 * leak a timer for the life of the page, so the winning side always clears it.
 */
export function withTimeout<T>(promise: Promise<T>, ms: number, sentence: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(sentence)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error as Error);
      },
    );
  });
}

/**
 * The one line of script the browser worker is started from: `importScripts`
 * of the bundle's worker address.
 *
 * THE ADDRESS IS WRITTEN AS DATA. It used to be pasted between two quote marks,
 * so an address holding a quote mark ended the string and the rest of it ran
 * as script inside the worker. It is parsed as an absolute URL first (the blob
 * the worker starts from is no base for a relative one, so a relative address
 * never worked) and then written with `JSON.stringify`, whose output is one
 * JavaScript string literal whatever the address holds.
 *
 * Which addresses a page may load a worker from is the host's decision, made
 * with its own content security policy; this function only makes sure the
 * address stays an address.
 */
export function workerScriptFor(mainWorker: unknown): string {
  if (typeof mainWorker !== 'string' || mainWorker.length === 0) {
    throw new Error('vizfootprint: the DuckDB bundle names no worker script (`mainWorker`) — pass `bundles` with an absolute URL for each flavour');
  }
  let address: string;
  try {
    address = new URL(mainWorker).href;
  } catch {
    throw new Error(`vizfootprint: the DuckDB worker script address must be an absolute URL — got ${JSON.stringify(mainWorker)}`);
  }
  return `importScripts(${JSON.stringify(address)});`;
}

/** DuckDB-WASM in a browser: a bundle off the caller's map or the CDN's, a worker off a blob, an async database. */
async function openInBrowser(options: DuckDBConnectionOptions, signal?: AbortSignal): Promise<SqlConnection> {
  // Handle the optional import at its call site. Bundlers can then leave a
  // missing peer out of in-memory charts and still split the installed peer.
  const duckdb = await import('@duckdb/duckdb-wasm').catch((cause: unknown) => {
    throw new Error('Could not load the optional @duckdb/duckdb-wasm browser engine.', { cause });
  });
  signal?.throwIfAborted();
  const bundle = await duckdb.selectBundle(browserBundlesOf(options.bundles, duckdb.getJsDelivrBundles));
  signal?.throwIfAborted();
  // The worker is loaded from a blob that imports the bundle's own script — the recipe
  // DuckDB-WASM documents and Mosaic's own connector uses (`connectors/wasm.js`, `initDatabase`).
  const workerUrl = URL.createObjectURL(new Blob([workerScriptFor(bundle.mainWorker)], { type: 'text/javascript' }));
  let worker: Worker | undefined;
  // A blocked worker can emit an error without ever settling DuckDB's instantiate promise.
  let reportError: ((event: ErrorEvent) => void) | undefined;
  let interrupt: (() => void) | undefined;
  try {
    worker = new Worker(workerUrl);
    const logger = options.log === true ? new duckdb.ConsoleLogger() : new duckdb.VoidLogger();
    const database = new duckdb.AsyncDuckDB(logger, worker);
    const failed = new Promise<never>((_, reject) => {
      reportError = event => reject(new Error(event.message || `the browser reported a startup error for DuckDB worker "${String(bundle.mainWorker)}"`));
      interrupt = () => reject(signal!.reason);
    });
    signal?.addEventListener('abort', interrupt!);
    worker.addEventListener('error', reportError!);
    const start = async (): Promise<SqlConnection> => {
      await database.instantiate(bundle.mainModule, bundle.pthreadWorker);
      signal?.throwIfAborted();
      await database.open(READ_CONFIG);
      signal?.throwIfAborted();
      const handle = await database.connect();
      return sqlConnectionOver(database, {
        query: sql => {
          // File registration is asynchronous. A timed-out load must never submit its CREATE afterwards.
          signal?.throwIfAborted();
          return handle.query(sql);
        },
        // A hung worker cannot acknowledge disconnect. Termination must not wait for it.
        close: () => signal?.aborted ? Promise.resolve() : withTimeout(handle.close(), BUNDLE_INSTANTIATE_TIMEOUT_MS, 'DuckDB disconnect timed out'),
      });
    };
    const opening = Promise.race([start(), failed]);
    // The owner starts its deadline before import. Standalone connections retain the bundle timeout.
    return await (signal ? opening : withTimeout(opening, BUNDLE_INSTANTIATE_TIMEOUT_MS, bundleTimeoutSentence(bundle, BUNDLE_INSTANTIATE_TIMEOUT_MS)));
  } catch (error) {
    worker?.terminate();
    throw error;
  } finally {
    if (reportError) worker!.removeEventListener('error', reportError);
    if (interrupt) signal?.removeEventListener('abort', interrupt);
    URL.revokeObjectURL(workerUrl);
  }
}

/** DuckDB-WASM in node: the blocking bindings, the `.wasm` read off disk, no worker anywhere. */
async function openInNode(options: DuckDBConnectionOptions, signal?: AbortSignal): Promise<SqlConnection> {
  const duckdb = nodeModuleOf(await import(/* @vite-ignore */ NODE_BUNDLE));
  signal?.throwIfAborted();
  // Resolved from THIS module's own location, so a hoisted, nested or linked
  // copy of the peer is found the same way the import above found it.
  const { resolve } = (globalThis as unknown as { process: NodeBuiltins }).process.getBuiltinModule('module').createRequire(import.meta.url);
  const bindings = await duckdb.createDuckDB(nodeBundles(resolve), nodeLoggerOf(duckdb, options.log), duckdb.NODE_RUNTIME);
  return startNodeBindings(bindings, signal);
}

/** Keep responsibility for a partial database until its handle has been handed over. */
export async function startNodeBindings(bindings: DuckDBNodeBindings, signal?: AbortSignal): Promise<SqlConnection> {
  try {
    signal?.throwIfAborted();
    await bindings.instantiate();
    signal?.throwIfAborted();
    bindings.open(READ_CONFIG);
    return nodeConnectionOver(bindings);
  } catch (error) {
    try { bindings.reset(); } catch { /* A partially instantiated module may not yet support reset. */ }
    throw error;
  }
}

/**
 * The opener each host is served by.
 *
 * WHY a lookup and not an `if`: the browser arm cannot run where this suite
 * runs, and a branch nothing takes is a branch nothing PINS. A table says the
 * same thing and is read the same way in both hosts.
 */
const OPENERS: Readonly<Record<Exclude<DuckDBHost, 'neither'>, (options: DuckDBConnectionOptions, signal?: AbortSignal) => Promise<SqlConnection>>> = {
  browser: openInBrowser,
  node: openInNode,
};

/**
 * The `open` a `wasmProvider` takes: a function that, when finally
 * called, imports DuckDB-WASM, opens a database and answers a connection.
 *
 * Calling THIS function does none of that — it only makes the promise to.
 *
 * WHOEVER OPENED IT CLOSES IT: the connection this opener answers owns a worker
 * (browser) or a database instance (node), and its `close()` releases both. The
 * party that PASSED this opener is the one that closes it — a `wasmProvider`
 * never closes a connection it did not open, and a def's build surfaces the act
 * as `Dashboard.close()` (`../def/wasmBackend.ts`). Nothing in this library
 * closes it on your behalf.
 */
export function duckdbConnection(options: DuckDBConnectionOptions = {}): () => Promise<SqlConnection> {
  return () => openDuckDB(options);
}

/** Private to the build owning the database. A host opener never receives the build's interrupt. */
export async function openDuckDB(options: DuckDBConnectionOptions, signal?: AbortSignal): Promise<SqlConnection> {
  const host = options.host ?? duckdbHostOf(hostFactsOf(globalThis as HostGlobals));
  if (host === 'neither') throw new DuckDBStartupError(NO_DUCKDB_HOST);
  try {
    return await OPENERS[host](options, signal);
  } catch (cause) {
    throw new DuckDBStartupError(cause);
  }
}
