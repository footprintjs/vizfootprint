import type { DataProvider, Engine } from '../data/index.js';

/** A read already waiting for startup follows the same provider as later reads. */
export function startupProvider(sql: DataProvider, fallback?: () => DataProvider | undefined, beforeRead?: () => Promise<void>): DataProvider {
  const current = () => fallback?.() ?? sql;
  async function read<T>(ask: (provider: DataProvider) => Promise<T>): Promise<T> {
    if (beforeRead) await beforeRead();
    const before = current();
    const result = await ask(before);
    const after = current();
    return after === before ? result : ask(after);
  }
  return {
    get engine() { return current().engine; },
    get capabilities() { return current().capabilities; },
    tables: () => current().tables(),
    columns: (...args) => read(p => p.columns(...args)),
    evaluate: (...args) => read(p => p.evaluate(...args)),
    find: (...args) => read(p => p.find!(...args)),
    replaceRows: (...args) => read(p => p.replaceRows!(...args)),
    materializeColumn: (...args) => read(p => p.materializeColumn(...args)),
  };
}

export interface StartupFailure {
  cause: string;
  tables: string[];
  refusal?: string;
}

/** Frozen dashboard and session snapshots share one change when a lazy first read discovers the failure. */
export function engineInfo(engines: Readonly<Record<string, Engine>>, notes: readonly string[], failure: () => StartupFailure | undefined, lazyNote: (table: string) => string) {
  const initial = { engines, notes };
  let changed: typeof initial | undefined;
  return () => {
    const failed = failure();
    if (!failed) return initial;
    if (!changed) {
      const actual = { ...engines };
      if (!failed.refusal) for (const table of failed.tables) actual[table] = 'memory';
      const pending = new Set(failed.tables.map(lazyNote));
      const message = failed.refusal ?? `Using the memory engine for ${failed.tables.map(t => JSON.stringify(t)).join(', ')} because DuckDB-WASM could not start (${failed.cause}).`;
      changed = { engines: Object.freeze(actual), notes: Object.freeze([...notes.filter(note => !pending.has(note)), message]) };
    }
    return changed;
  };
}
