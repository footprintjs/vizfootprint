import type { DashboardUpdate } from './snapshot.js';
export type { DashboardUpdate } from './snapshot.js';
import type { DashboardContextOptions, DashboardSnapshot, ChartDescription } from './types.js';
import { chartCoverage } from './declared.js';

export const MAX_CONTEXT_CHARTS = 32;

export function isContextViewId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 160;
}

type Position = Pick<DashboardSnapshot, 'cursor' | 'dataVersion'>;
type Listener = () => void;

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
  const expected = new Set<ReadonlySet<string>>();
  // Cache the comparison key only for published, deeply frozen descriptions.
  // A retained turn can outlive several renders without pinning an old dashboard.
  const encoded = new WeakMap<ChartDescription, string>();
  const listeners = new Set<Listener>();
  const issued = new WeakSet<DashboardSnapshot>();
  let position: Position = {};
  let snapshot: DashboardSnapshot = freeze({ revision: 0, charts: [], omittedCharts: 0 });
  let dirty = false, queued = false;
  let notified = snapshot;
  const read = (): DashboardSnapshot => {
    if (dirty) {
      dirty = false;
      const coverage = chartCoverage(expected, charts);
      const current: ChartDescription[] = [];
      for (const [id, chart] of charts) {
        if (current.length === MAX_CONTEXT_CHARTS) break;
        if (!isContextViewId(chart.viewId) || coverage?.withhold(chart)) continue;
        const before = snapshot.charts[current.length];
        if (chart === before) {
          current.push(chart);
          continue;
        }
        const json = JSON.stringify(chart);
        if (before && encoded.get(before) === json) {
          charts.set(id, before);
          current.push(before);
        } else {
          encoded.set(chart, json);
          current.push(freeze(chart));
        }
      }
      const omittedCharts = charts.size - current.length + (coverage?.missing ?? 0);
      if (snapshot.cursor !== position.cursor || snapshot.dataVersion !== position.dataVersion ||
          snapshot.omittedCharts !== omittedCharts || snapshot.charts.length !== current.length ||
          current.some((chart, index) => chart !== snapshot.charts[index])) {
        snapshot = Object.freeze({ revision: snapshot.revision + 1, charts: Object.freeze(current), omittedCharts, ...position });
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
      // Include the JSON envelope and array separators without serializing every sibling again.
      let fullSize = JSON.stringify({ ...full, charts: [] }).length + Math.max(0, now.charts.length - 1);
      const changed = [];
      for (const [index, chart] of now.charts.entries()) {
        const before = retained.charts[index]!;
        if (before.viewId !== chart.viewId || before.kind !== chart.kind) return full;
        const json = encoded.get(chart)!;
        fullSize += json.length;
        if (before !== chart && json !== encoded.get(before)) changed.push({ index, chart });
      }
      const delta = { kind: 'delta' as const, base: retained.revision, revision: now.revision, cursor: now.cursor, changed };
      return JSON.stringify(delta).length + 64 < fullSize ? delta : full;
    },
    subscribe(fn: Listener) {
      if (!listeners.size) notified = read();
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    commit(id: object, chart: ChartDescription) { charts.set(id, chart); change(); },
    detach(id: object) { charts.delete(id); change(); },
    expectCharts(addresses: readonly string[]) {
      const group = new Set(addresses);
      expected.add(group);
      change();
      return () => { expected.delete(group); change(); };
    },
    setPosition(next: Position) { position = next; change(); },
  };
}
