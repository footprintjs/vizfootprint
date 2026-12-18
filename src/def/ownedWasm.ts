import { DuckDBBusyError } from '../data/duckdbBusyError.js';
import { DuckDBStartupError } from '../data/duckdbStartupError.js';
import { openDuckDB } from '../data/duckdbConnection.js';
import { canLoad, type LoadingConnection, type SqlConnection } from '../data/index.js';
import type { wasmLimits } from './wasmLimits.js';

type OpenDatabase = (signal: AbortSignal) => Promise<SqlConnection>;

async function dispose(connection: SqlConnection) {
  try { await connection.close?.(); } catch { /* Dashboard.close() never masks a failed build or read. */ }
}

/** One owner per dashboard. A timed-out statement may still be mutating the database, so retire it. */
export function ownedWasm(limits: ReturnType<typeof wasmLimits>, opener: OpenDatabase = signal => openDuckDB({}, signal)) {
  const controller = new AbortController();
  const pending = new Set<(reason: Error) => void>();
  let database: SqlConnection | undefined;
  let stopped: Error | undefined;
  let releasing: Promise<void> | undefined;

  function stop(reason: Error) {
    if (stopped) return releasing;
    stopped = reason;
    if (pending.size) controller.abort(reason);
    for (const reject of pending) reject(reason);
    if (database) releasing = dispose(database);
    return releasing;
  }

  async function run<T>(kind: string, ms: number | undefined, start: () => Promise<T>): Promise<T> {
    if (stopped) throw stopped;
    const cap = limits.maxConcurrentOperations;
    if (cap !== undefined && pending.size >= cap) throw new DuckDBBusyError(`DuckDB maxConcurrentOperations (${cap}) reached`);
    let cancel!: (reason: Error) => void;
    const cancelled = new Promise<never>((_, reject) => { cancel = reject; });
    pending.add(cancel);
    const deadline = ms === undefined ? Infinity : performance.now() + ms;
    const expire = () => {
      const error = new Error(`DuckDB ${kind} exceeded ${ms}ms. The connection is closed.`);
      // Only an unopened database can safely switch all its tables to memory.
      void stop(kind === 'startup' ? new DuckDBStartupError(error) : error);
    };
    const timer = ms === undefined ? undefined : setTimeout(expire, ms);
    try {
      // A driver may throw synchronously while initiating an operation.
      const started = new Promise<T>(resolve => resolve(start()));
      const outcome = await Promise.race([started, cancelled]).then(
        value => ({ ok: true as const, value }),
        error => ({ ok: false as const, error }),
      );
      // Blocking Node bindings cannot yield to a timer. Refuse a late answer before handing it back.
      if (ms !== undefined && performance.now() >= deadline) expire();
      if (stopped) throw stopped;
      if (!outcome.ok) throw outcome.error;
      return outcome.value;
    } finally {
      clearTimeout(timer);
      pending.delete(cancel);
    }
  }

  return {
    async open(): Promise<SqlConnection> {
      const connection = await run('startup', limits.startupTimeoutMs, async () => {
        const opened = await opener(controller.signal);
        if (stopped) await dispose(opened);
        else database = opened;
        return opened;
      });
      const guarded: SqlConnection = {
        query: sql => run('query', limits.operationTimeoutMs, () => connection.query(sql)),
      };
      if (!canLoad(connection)) return guarded;
      const loader: LoadingConnection = {
        ...guarded,
        load: (table, data) => run('load', limits.operationTimeoutMs, () => connection.load(table, data)),
      };
      return loader;
    },
    async close() { await stop(new Error('The dashboard DuckDB connection is closed.')); },
  };
}
