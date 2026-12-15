import { isContextViewId, storeFor, type DashboardContext } from '../chartContext/store.js';
import { projectDescription } from '../chartContext/describe.js';
import type { MarkFrame, MarkScreen } from '../contract/locate.js';
import type { ChartContextAdapter, ContextSink } from './types.js';

export interface ChartBindingOptions {
  /** Stable, unique view or layer address chosen by the dashboard owner. */
  readonly viewId: string;
  /** Omit this to drive the returned sink directly after each committed draw. */
  readonly adapter?: ChartContextAdapter;
  /** Pass the assistant's marks function only for a view approved for measurements. */
  readonly marks?: (viewId: string) => MarkScreen;
}

/** Bind one mount. A pending render withholds the view until its next successful commit. */
export function bindChartContext(
  dashboard: DashboardContext, { viewId, marks, adapter }: ChartBindingOptions,
): ContextSink {
  if (!isContextViewId(viewId)) throw new TypeError('A chart needs a nonempty viewId of at most 160 characters');
  const store = storeFor(dashboard);
  const screen = store.options.includeValues === false ? undefined : marks?.(viewId);
  const owner = {};
  const unexpect = store.expectCharts([viewId]);
  // Reserve this position through redraws. Otherwise detach/reinsert would reorder
  // the charts and turn a single changed view into a full dashboard packet.
  const pending = { viewId, kind: 'custom', channels: {}, selections: [], unavailable: 'pending' } as const;
  store.commit(owner, pending);
  let closed = false;
  let generation = 0;
  let readFrame: (() => MarkFrame | undefined) | undefined;
  let detach: (() => void) | undefined;
  let stop: (() => void) | undefined;

  function invalidate() {
    if (closed) return;
    generation++;
    readFrame = undefined;
    store.commit(owner, pending);
    screen?.changed?.();
  }

  function dispose() {
    if (closed) return;
    closed = true;
    generation++;
    readFrame = undefined;
    store.detach(owner);
    unexpect();
    try { detach?.(); } finally { stop?.(); }
  }

  const sink: ContextSink = {
    invalidate, dispose,
    commit(input, read) {
      if (closed) return;
      const ticket = ++generation;
      try {
        const chart = projectDescription(input, store.options, viewId, 'external');
        if (ticket !== generation) return;
        for (const count of [chart.marks, chart.omitted]) {
          if (count !== undefined && (!Number.isSafeInteger(count) || count < 0)) {
            throw new TypeError('marks and omitted must be nonnegative counts');
          }
        }
        readFrame = chart.unavailable ? undefined : read;
        store.commit(owner, chart);
      } catch (error) {
        if (ticket === generation) invalidate();
        throw error;
      }
      screen?.changed?.();
    },
  };
  try {
    detach = screen?.attach(() => {
      const ticket = generation;
      const chart = dashboard.read().charts.find(item => item.viewId === viewId);
      if (!chart || !readFrame) return;
      const frame = readFrame();
      // A reader can trigger a redraw. Never pair the new marks with the old description.
      if (!frame) return;
      if (Array.isArray(frame.marks) && chart.marks !== undefined && frame.marks.length !== chart.marks) return;
      if (chart.omitted !== undefined && frame.omitted !== chart.omitted) return;
      // Another renderer may have claimed this address inside the reader.
      if (ticket !== generation || !dashboard.read().charts.includes(chart)) return;
      return frame;
    });
    stop = adapter?.(sink);
    // A renderer may already have been destroyed during synchronous setup.
    if (closed) stop?.();
    return sink;
  } catch (error) {
    dispose();
    throw error;
  }
}
