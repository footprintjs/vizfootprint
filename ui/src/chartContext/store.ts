import type { DashboardContextOptions, DashboardSnapshot, ChartDescription } from './types.js';

export const MAX_CONTEXT_CHARTS = 32;

export function isContextViewId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 160;
}

type Position = Pick<DashboardSnapshot, 'cursor' | 'dataVersion'>;
type Listener = () => void;

/** Replace changed charts by index in the exact retained snapshot, preserving chart order. */
export type DashboardUpdate = (DashboardSnapshot & { readonly kind: 'full' }) | {
  readonly kind: 'delta';
  readonly base: number;
  readonly revision: number;
  readonly cursor: DashboardSnapshot['cursor'];
  readonly changed: readonly { readonly index: number; readonly chart: ChartDescription }[];
};

export interface DashboardContext {
  /** A stable, frozen snapshot suitable for useSyncExternalStore. */
  readonly read: () => DashboardSnapshot;
  /** Pass the actual prior read only if the receiver still has it, for this same conversation and grant. */
  readonly forTurn: (retained?: DashboardSnapshot) => DashboardUpdate;
  /** Multiple charts committing together trigger one notification. */
  readonly subscribe: (notify: Listener) => () => void;
}

/** A separately mounted React root can join the local dashboard by its own handshake identity. */
export const mountContexts = new WeakMap<object, DashboardContext>();
const stores = new WeakMap<DashboardContext, ReturnType<typeof registry>>();
export function storeFor(context: DashboardContext) {
  return stores.get(context)!;
}

/** One per live dashboard. Keep this instance out of render, or create it with a lazy state initializer. */
export function createDashboardContext(options: DashboardContextOptions = {}): DashboardContext {
  const store = registry(options);
  const context = { read: store.read, subscribe: store.subscribe, forTurn: store.forTurn };
  stores.set(context, store);
  return context;
}

function freeze<T>(item: T): T {
  if (item && typeof item === 'object') {
    for (const child of Object.values(item)) freeze(child);
    Object.freeze(item);
  }
  return item;
}

function registry(options: DashboardContextOptions) {
  const charts = new Map<object, ChartDescription>();
  const listeners = new Set<Listener>();
  const issued = new WeakSet<DashboardSnapshot>();
  let position: Position = {};
  let snapshot: DashboardSnapshot = freeze({ revision: 0, charts: [], omittedCharts: 0 });
  let dirty = false, queued = false;
  let notified = snapshot;
  const read = (): DashboardSnapshot => {
    if (dirty) {
      dirty = false;
      const current: ChartDescription[] = [];
      for (const chart of charts.values()) {
        if (current.length === MAX_CONTEXT_CHARTS) break;
        if (isContextViewId(chart.viewId)) current.push(chart);
      }
      const next = { revision: snapshot.revision, charts: current, omittedCharts: charts.size - current.length, ...position };
      if (JSON.stringify(next) !== JSON.stringify(snapshot)) {
        snapshot = freeze({ ...next, revision: snapshot.revision + 1 });
        issued.add(snapshot);
      }
    }
    return snapshot;
  };
  function change() {
    dirty = true;
    if (queued || !listeners.size) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      if (read() === notified) return;
      notified = snapshot;
      for (const fn of listeners) fn();
    });
  }
  return {
    options, read,
    forTurn(retained?: DashboardSnapshot): DashboardUpdate {
      const now = read();
      const full = { kind: 'full' as const, ...now };
      if (!retained || !issued.has(retained) || retained.dataVersion !== now.dataVersion ||
          now.omittedCharts || retained.omittedCharts || retained.charts.length !== now.charts.length) return full;
      const changed = [];
      for (const [index, chart] of now.charts.entries()) {
        const before = retained.charts[index]!;
        if (before.viewId !== chart.viewId || before.kind !== chart.kind) return full;
        if (before !== chart && JSON.stringify(chart) !== JSON.stringify(before)) changed.push({ index, chart });
      }
      const delta = { kind: 'delta' as const, base: retained.revision, revision: now.revision, cursor: now.cursor, changed };
      return JSON.stringify(delta).length + 64 < JSON.stringify(full).length ? delta : full;
    },
    subscribe(fn: Listener) {
      if (!listeners.size) notified = read();
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    commit(id: object, chart: ChartDescription) { charts.set(id, chart); change(); },
    detach(id: object) { charts.delete(id); change(); },
    setPosition(next: Position) { position = next; change(); },
  };
}
