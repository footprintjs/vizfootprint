import type { TableData } from '../data/index.js';
import { DashboardDefError } from './validate.js';

/** Dashboard-wide limits. Only the fallback limit applies to a host opener. */
export interface WasmLimits {
  /** Aggregate UTF-8 CSV and JSON row inputs admitted on startup failure. Default 64 MiB. Zero disables fallback. */
  readonly maxFallbackBytes?: number;
  /** Milliseconds to open the library's database, including the optional import. Default 20,000. */
  readonly startupTimeoutMs?: number;
  /** Milliseconds per load or SQL statement. No deadline unless supplied. */
  readonly operationTimeoutMs?: number;
  /** Overlapping loads and statements per connection. Excess operations report backend-busy before dispatch. */
  readonly maxConcurrentOperations?: number;
}

/** Snapshot the host policy before a source can yield, even for a lazy dashboard. */
export function wasmLimits(input: WasmLimits = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new DashboardDefError(['wasmLimits must be an object']);
  const { maxFallbackBytes = 64 * 1024 * 1024, startupTimeoutMs = 20_000, operationTimeoutMs, maxConcurrentOperations } = input;
  const policy = { maxFallbackBytes, startupTimeoutMs, operationTimeoutMs, maxConcurrentOperations };
  for (const key of Object.keys(input)) {
    if (!Object.hasOwn(policy, key)) throw new DashboardDefError([`Unknown wasmLimits.${key}`]);
  }
  for (const [key, value] of Object.entries(policy)) {
    if (value === undefined) continue;
    const max = key.endsWith('TimeoutMs') ? 2_147_483_647 : Number.MAX_SAFE_INTEGER;
    const min = key === 'maxFallbackBytes' ? 0 : 1;
    if (!Number.isSafeInteger(value) || value < min || value > max) {
      throw new DashboardDefError([`wasmLimits.${key} must be an integer between ${min} and ${max}`]);
    }
  }
  return policy;
}

function measureCell(_key: string, value: unknown) {
  // Count even keys with absent values, which JSON would otherwise omit.
  if (value === undefined) return null;
  if (typeof value === 'bigint') return String(value);
  if (Array.isArray(value)) {
    // Structured cloning retains named properties, but JSON only counts indexed items.
    for (const key of Object.keys(value)) {
      if (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= value.length) {
        throw new Error('cannot measure a named array property for memory fallback');
      }
    }
    return value;
  }
  // JSON would count an arbitrary Map, Set or buffer as an empty object.
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) !== Object.prototype) {
    throw new Error('cannot measure a non-JSON cell for memory fallback');
  }
  return value;
}

/** Charge each table once before opening any memory provider. Keep the exact rows that were counted. */
export function admitFallback(tables: ReadonlyMap<string, TableData>, max: number): Map<string, TableData> {
  if (max === 0) throw new Error('memory fallback disabled by wasmLimits.maxFallbackBytes');
  const admitted = new Map<string, TableData>();
  const encoder = new TextEncoder();
  let left = max;
  const buffer = new Uint8Array(16 * 1024);
  const exceeded = () => new Error(`memory fallback exceeds wasmLimits.maxFallbackBytes (${max} bytes)`);
  function charge(text: string) {
    // Every UTF-16 unit requires at least one UTF-8 byte. Never encode a whole CSV into a second buffer.
    if (text.length > left) throw exceeded();
    for (let offset = 0; offset < text.length;) {
      const { read, written } = encoder.encodeInto(text.slice(offset), buffer);
      left -= written;
      if (left < 0) throw exceeded();
      offset += read;
    }
  }
  for (const [name, data] of tables) {
    if (data.kind === 'csv') {
      const { text } = data;
      charge(text);
      admitted.set(name, { kind: 'csv', text });
    } else {
      charge('[]');
      const rows: Record<string, unknown>[] = [];
      for (const row of data.rows) {
        if (rows.length) charge(',');
        const fields = { ...row };
        if (typeof fields.toJSON === 'function') throw new Error('cannot measure memory fallback for a custom row serializer');
        // The snapshot must own nested values too. Keep bigint typed in memory,
        // charging its quoted decimal representation only for the byte limit.
        const snapshot = structuredClone(fields);
        charge(JSON.stringify(snapshot, measureCell));
        rows.push(snapshot);
      }
      admitted.set(name, { kind: 'rows', rows });
    }
  }
  return admitted;
}
