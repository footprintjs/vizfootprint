import { isContextViewId, storeFor, type DashboardContext } from '../chartContext/store.js';
import type { ChartDescription } from '../chartContext/types.js';
import type { MarkScreen, ScreenBar } from '../contract/locate.js';
import { overview, visibleRows } from './describe.js';

export interface ChartAccessSnapshot {
  readonly title: string;
  readonly summary: string;
  readonly unit: string;
  readonly rows?: readonly ScreenBar[];
}

export interface ChartAccessOptions {
  readonly viewId: string;
  /** Unit of the measured marks, including any host-approved conversion already on screen. */
  readonly unit: string;
  /** Optional existing measurement port for this same address. */
  readonly screen?: MarkScreen;
}

export interface ChartAccessSource {
  readonly screen: MarkScreen;
  read(): ChartAccessSnapshot | undefined;
  subscribe(listener: () => void): () => void;
}

// The box plot exposes a count, not its vertical statistic. Maps and heatmaps
// expose the colour value. Horizontal plots put categories on y and measures on x.
function displayedUnit({ kind, channels }: ChartDescription) {
  if (kind === 'boxplot') return;
  if (kind === 'map' || kind === 'heatmap') return channels.color?.unit;
  const horizontal = channels.y?.scale === 'band' || (kind === 'custom' && !channels.y);
  const measure = channels.value ?? (horizontal ? channels.x : channels.y);
  return measure?.unit;
}

/** One local reader per address and permission scope. No conversation cursor is advanced. */
export function createChartAccess(
  context: DashboardContext, { viewId, unit, screen }: ChartAccessOptions,
): ChartAccessSource {
  if (!isContextViewId(viewId) || !unit.trim()) throw new TypeError('Supply a view and its measured unit');
  const values = storeFor(context).options.includeValues !== false;
  type Reader = Parameters<MarkScreen['attach']>[0];
  const readers = new Set<Reader>();
  const listeners = new Set<() => void>();
  let generation = 0;
  let queued = false;
  let last: ChartAccessSnapshot | undefined;
  let encoded: string | undefined;
  let stop: (() => void) | undefined;

  function changed() {
    generation++;
    if (queued || !listeners.size) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      for (const notify of listeners) notify();
    });
  }

  function current() {
    const charts = context.read().charts.filter(c => c.viewId === viewId);
    return charts.length === 1 ? charts[0] : undefined;
  }

  function watch() {
    let previous = current();
    return context.subscribe(() => {
      const chart = current();
      if (previous === chart) return;
      previous = chart;
      changed();
    });
  }

  function snapshot(): ChartAccessSnapshot | undefined {
    const chart = current();
    if (!chart || chart.unavailable || readers.size > 1) return;
    const before = generation;
    let measured;
    if (values && readers.size) {
      try {
        measured = visibleRows([...readers][0]!());
      } catch {
        return;
      }
      // A custom adapter can invalidate the chart during a measurement.
      if (before !== generation || current() !== chart) return;
    }
    const rows = measured?.rows;
    const incomplete = rows && chart.marks !== rows.length;
    const summary = overview(chart, rows, measured?.omitted) + (incomplete ? ' The table covers measurable marks only.' : '');
    return Object.freeze({ title: chart.title || viewId, summary, unit, rows });
  }

  return {
    screen: {
      attach(read) {
        const reader: Reader = () => {
          const chart = current();
          if (!chart || chart.unavailable || readers.size !== 1 || !readers.has(reader)) return;
          const declared = displayedUnit(chart);
          if (declared && unit !== declared) return;
          const before = generation;
          const frame = read();
          if (before === generation && current() === chart) return frame;
        };
        const detach = values ? screen?.attach(reader) : undefined;
        readers.add(reader);
        changed();
        return () => {
          readers.delete(reader);
          changed();
          detach?.();
        };
      },
      changed() {
        changed();
        if (values) screen?.changed?.();
      },
    },
    read() {
      const next = snapshot();
      const key = JSON.stringify(next);
      if (encoded !== key) {
        encoded = key;
        last = next;
      }
      return last;
    },
    subscribe(listener) {
      stop ??= watch();
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (!listeners.size) {
          stop!();
          stop = undefined;
        }
      };
    },
  };
}
