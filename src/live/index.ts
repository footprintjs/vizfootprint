/** A table publishes one immutable picture after draining consecutive source versions. */
export type LiveRow = { readonly id: string };
export interface LiveSnapshot<R extends LiveRow> {
  readonly version: number;
  readonly rows: readonly Readonly<R>[];
}
export type LiveChange<R extends LiveRow> =
  | { readonly op: 'put'; readonly row: R }
  | { readonly op: 'delete'; readonly id: string };
export interface LiveDelta<R extends LiveRow> {
  readonly version: number;
  readonly changes: readonly LiveChange<R>[];
}
export interface LiveOptions<R extends LiveRow> {
  readonly rows: readonly R[];
  readonly version?: number;
  readonly maxRows: number;
  /** Number of future versions held while waiting for a gap. Zero requests replay instead. */
  readonly maxPending?: number;
  /** Upper bound on changes in each version. Defaults to 1,024. */
  readonly maxChanges?: number;
}
export interface LiveStatus {
  readonly version: number;
  readonly pending: number;
  /** First version required from the producer, including an update refused at a bound. */
  readonly missing: number | null;
}
export type LiveReceipt = LiveStatus & {
  readonly status: 'buffered' | 'committed' | 'stale' | 'duplicate' | 'backpressure' | 'capacity';
};
export type LiveSelection<R extends LiveRow> =
  | { readonly ok: true; readonly rows: readonly Readonly<R>[] }
  | { readonly ok: false; readonly reason: 'stale' | 'missing' };
export interface LiveTable<R extends LiveRow> {
  read(): LiveSnapshot<R>;
  status(): LiveStatus;
  push(delta: LiveDelta<R>): LiveReceipt;
  /** Pass the actual snapshot held at gesture start, even after a redraw. */
  select(snapshot: LiveSnapshot<R>, ids: readonly string[]): LiveSelection<R>;
  /** Subscribe to both new snapshots and changes in the missing version. */
  subscribe(listener: () => void): () => void;
}

function integer(n: number, min: number) {
  if (!Number.isSafeInteger(n) || n < min) throw new RangeError('Invalid live table version or bound');
}

function key(id: string) {
  if (typeof id !== 'string' || !id) throw new TypeError('Expected a nonempty string row id');
  return id;
}

// Restrict rows to plain scalar records. Freezing the copy then protects buffered
// changes and retained snapshots without freezing objects owned by the producer.
function copy<R extends LiveRow>(row: R): Readonly<R> {
  const detached = { ...row };
  key(detached.id);
  for (const field of Reflect.ownKeys(detached)) {
    const value: unknown = Reflect.get(detached, field);
    if (typeof field !== 'string' ||
        (value !== null && typeof value !== 'string' && typeof value !== 'boolean' && !Number.isFinite(value))) {
      throw new TypeError('Expected only string, finite number, boolean or null cells');
    }
  }
  return Object.freeze(detached);
}

type Batch<R extends LiveRow> = Map<string, Readonly<R> | null>;

function prepare<R extends LiveRow>(changes: readonly LiveChange<R>[]): Batch<R> {
  const batch: Batch<R> = new Map();
  for (const change of changes) {
    if (change.op !== 'put' && change.op !== 'delete') throw new TypeError('Unknown live change');
    const row = change.op === 'put' ? copy(change.row) : null;
    const id = change.op === 'delete' ? key(change.id) : row!.id;
    if (batch.has(id)) throw new TypeError('Repeated key within one version');
    batch.set(id, row);
  }
  return batch;
}

export function createLiveTable<R extends LiveRow>({
  rows, version = 0, maxRows, maxPending = 16, maxChanges = 1024,
}: LiveOptions<R>): LiveTable<R> {
  integer(version, 0);
  integer(maxRows, 1);
  integer(maxPending, 0);
  integer(maxChanges, 1);
  if (rows.length > maxRows) throw new RangeError('Initial live table exceeds maxRows');
  const current = new Map<string, Readonly<R>>();
  for (const row of rows) {
    const value = copy(row);
    if (current.has(value.id)) throw new TypeError('Repeated initial row id');
    current.set(value.id, value);
  }
  const pending = new Map<number, Batch<R>>();
  const listeners = new Set<() => void>();
  function capture(): LiveSnapshot<R> {
    return Object.freeze({ version, rows: Object.freeze(Array.from(current.values())) });
  }
  let snapshot = capture();
  let highest = version;
  let status: LiveStatus = Object.freeze({ version, pending: 0, missing: null });
  function receipt(result: LiveReceipt['status']): LiveReceipt {
    const missing = highest > version ? version + 1 : null;
    const changed = status.version !== version || pending.size !== status.pending || status.missing !== missing;
    if (status.version !== version) snapshot = capture();
    if (changed) status = Object.freeze({ version, pending: pending.size, missing });
    const response = { status: result, ...status };
    if (changed) for (const listener of listeners) listener();
    return response;
  }

  // Count net growth first. A replacement at the row limit is atomic in either order.
  function fits(batch: Batch<R>) {
    let size = current.size;
    for (const [id, row] of batch) {
      if (current.has(id)) size -= 1;
      if (row) size += 1;
    }
    return size <= maxRows;
  }
  return {
    read: () => snapshot,
    status: () => status,
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    push({ version: next, changes }) {
      integer(next, 1);
      if (next <= version) return receipt('stale');
      if (pending.has(next)) return receipt('duplicate');
      const ahead = next > version + 1;
      if (changes.length > maxChanges || (ahead && pending.size >= maxPending)) {
        highest = Math.max(highest, next);
        return receipt('backpressure');
      }
      let batch: Batch<R> | undefined = prepare(changes);
      highest = Math.max(highest, next);
      if (ahead) {
        pending.set(next, batch);
        return receipt('buffered');
      }
      // Always admit the missing version, even with a full reorder buffer.
      while (batch) {
        if (!fits(batch)) return receipt('capacity');
        for (const [id, row] of batch) {
          if (row) current.set(id, row);
          else current.delete(id);
        }
        version++;
        batch = pending.get(version + 1);
        pending.delete(version + 1);
      }
      return receipt('committed');
    },
    select(start, ids) {
      if (start !== snapshot) return { ok: false, reason: 'stale' };
      const matches: Readonly<R>[] = [];
      for (const id of ids) {
        const row = current.get(id);
        if (!row) return { ok: false, reason: 'missing' };
        matches.push(row);
      }
      return { ok: true, rows: Object.freeze(matches) };
    },
  };
}
