import type { FacetDecl } from 'vizfootprint/def';
import { describe } from '../chartContext/describe.js';
import { createDashboardContext, mountContexts, storeFor, type DashboardContext } from '../chartContext/store.js';
import type { DashboardSnapshot, FacetPanelDescription } from '../chartContext/types.js';
import type { HostHandshake } from '../contract/types.js';
import type { FacetGridState } from './grid.js';

interface Panel {
  id: string;
  context: DashboardContext;
}

export interface PanelCapture {
  panel: Panel;
  label: string;
  rows: number;
}

/** Read what the mounted point layer committed, including its own clipping and refusal decisions. */
function readPanel({ panel, label, rows }: PanelCapture, includeValues: boolean, snapshot: DashboardSnapshot): FacetPanelDescription {
  const point = snapshot.charts.find(c => c.kind === 'scatter');
  const oversized = includeValues && label.length > 160;
  const base = { id: panel.id, rows, label: includeValues && !oversized ? label : undefined };
  if (!point || point.unavailable) return { ...base, partial: true, unavailable: 'Panel unavailable' };
  return {
    ...base,
    marks: point.marks,
    // Some rows are omitted before the layer receives its normalized marks.
    omitted: point.marks === undefined ? undefined : rows - point.marks,
    actions: point.actions,
    domains: includeValues ? { x: point.channels.x?.domain, y: point.channels.y?.domain } : undefined,
    ...(oversized || point.partial || point.marks === undefined ? { partial: true } : {}),
  };
}

/** Child roots are private. Only the bounded, ordered summary joins the host dashboard. */
export function facetContext(dashboard: DashboardContext, viewId: string) {
  const store = storeFor(dashboard);
  const includeValues = store.options.includeValues !== false;
  const slot = {};
  let serial = 0;
  let listeners: (() => void)[] = [];
  function pause() {
    for (const unsubscribe of listeners) unsubscribe();
    listeners = [];
  }
  return {
    includeValues,
    pause,
    clear() {
      pause();
      store.detach(slot);
    },
    unavailable(reason: string) {
      // A notice can name the number of groups. It still belongs to the grid.
      const parent = describe({ viewId, kind: 'scatter', channels: {}, unavailable: reason }, store.options);
      store.commit(slot, { ...parent, facets: null });
    },
    mount(handshake: HostHandshake): Panel {
      const context = createDashboardContext({ includeValues });
      mountContexts.set(handshake, context);
      return { id: 'p' + ++serial, context };
    },
    publish(
      panels: PanelCapture[], state: FacetGridState, facet: FacetDecl,
      complete: boolean, current: () => boolean,
    ) {
      const { x, y, facet: field } = state.encodings;
      const parent = describe({
        viewId, kind: 'scatter', selection: state.selection, fieldLabels: state.fieldLabels,
        hover: { hovered: new Set(state.hover), partly: new Set(state.hoverPartly) },
        channels: { facet: { field }, x: { field: x }, y: { field: y } },
      }, store.options);
      const scales = { x: facet.scales?.x ?? 'shared', y: facet.scales?.y ?? 'shared' };
      const seen: DashboardSnapshot[] = [];
      let entries: FacetPanelDescription[] = [];
      function refresh(changed?: { index: number; snapshot: DashboardSnapshot }) {
        entries = panels.map((p, i) => {
          const next = changed?.index === i ? changed.snapshot : p.panel.context.read();
          if (next === seen[i]) return entries[i]!;
          seen[i] = next;
          return readPanel(p, includeValues, next);
        });
        if (!current()) return;
        store.commit(slot, {
          ...parent,
          facets: { membership: complete ? 'complete' : 'observed', scales, panels: entries },
          ...(!complete || entries.some(p => p.partial) ? { partial: true } : {}),
        });
      }
      // The first notification observes every panel already committed in this batch.
      // A later drawing slice still publishes immediately, without a second microtask.
      listeners = panels.map(({ panel }, index) => panel.context.subscribe(() => {
        const snapshot = panel.context.read();
        if (snapshot !== seen[index]) refresh({ index, snapshot });
      }));
      refresh();
    },
  };
}
