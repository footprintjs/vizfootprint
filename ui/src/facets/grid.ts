import { isFacetDecl, type ViewEncodingDecl } from 'vizfootprint/def';
import {
  observeFacetQuery,
  sameFacetQueryOwner,
  wholeViewWindow,
  type ViewQuery,
  type ViewQueryResult,
} from 'vizfootprint/session';
import { FRAME_ROW_LIMIT } from '../adapter/frame.js';
import type { DashboardContext } from '../chartContext/store.js';
import { layeredRenderer } from '../contract/renderers.js';
import type { MarkScreen } from '../contract/locate.js';
import {
  RENDERER_PROTOCOL_VERSION,
  type MountedRenderer,
  type RendererCallbacks,
  type RenderState,
} from '../contract/types.js';
import { completeFacetWindow, INCOMPLETE_WINDOW, INCOMPLETE_MEMBERSHIP, planGrid, type FacetCell } from './plan.js';
import { facetContext, type PanelCapture } from './context.js';
import { facetScreen } from './screen.js';
import { amountText } from '../primitives/amount.js';

/** One host-authorized read scope. Replace its identity when the session, position, version or permission changes. */
export interface FacetSource {
  readonly cursor: string | null;
  readonly version: string | null;
  viewQuery(query: ViewQuery): ViewQueryResult | Promise<ViewQueryResult>;
  /** Optional, separately permitted complete group membership. The caller receives the logical view and an exact column-only table query. */
  readUniverse?(viewId: string, query: ViewQuery): ViewQueryResult | Promise<ViewQueryResult>;
}
export interface FacetGridOptions {
  readonly view: ViewEncodingDecl;
  readonly table: string;
  readonly callbacks: RendererCallbacks;
  /** Enroll this view in the authorized dashboard. Each panel remains inside its one slot. */
  readonly dashboardContext?: DashboardContext;
  /** Explicitly register committed points for the same view. Requires a value-enabled dashboard context. */
  readonly screen?: MarkScreen;
  current(): FacetSource | undefined;
}
export type FacetGridState = Pick<
  RenderState,
  'encodings' | 'selection' | 'hover' | 'hoverPartly' | 'size' | 'theme' | 'fieldLabels'
>;
export interface MountedFacetGrid {
  update(state: FacetGridState): Promise<void>;
  unmount(): void;
}

const GAP = 12;
interface MountedCell {
  figure: HTMLElement;
  caption: HTMLElement;
  chart: MountedRenderer;
  panel?: PanelCapture['panel'];
}

/** Mount a single-table point grid. Cells share the original view's callback bundle. */
export function mountFacetGrid(el: Element, options: FacetGridOptions): MountedFacetGrid {
  const { view, table, callbacks, current } = options;
  const context = options.dashboardContext && facetContext(options.dashboardContext, view.viewId);
  function readScope() {
    try {
      return current();
    } catch {
      // A failed grant check cannot leave the previous picture readable.
      return undefined;
    }
  }
  const layout = el.ownerDocument.createElement('div');
  layout.className = 'vzf-facet-grid';
  el.append(layout);
  const points = context?.includeValues && options.screen ? facetScreen(layout, options.screen) : undefined;
  const membershipNote = el.ownerDocument.createElement('p');
  membershipNote.setAttribute('role', 'status');
  membershipNote.textContent = INCOMPLETE_MEMBERSHIP;
  const cells = new Map<string, MountedCell>();
  let generation = 0;
  let live = true;
  let previous: FacetSource | undefined;
  let key: string | undefined;
  let facetField: string | undefined;
  const clear = () => {
    points?.pause();
    context?.clear();
    for (const cell of cells.values()) cell.chart.unmount();
    cells.clear();
    membershipNote.remove();
    layout.replaceChildren();
  };
  const notice = (message: string) => {
    clear();
    layout.style.display = 'block';
    const status = el.ownerDocument.createElement('p');
    status.setAttribute('role', 'status');
    status.textContent = message;
    layout.append(status);
    context?.unavailable(message);
  };
  const mountCell = (id: string) => {
    const doc = el.ownerDocument;
    const figure = doc.createElement('figure');
    figure.style.margin = '0';
    const caption = doc.createElement('figcaption');
    const plot = doc.createElement('div');
    figure.append(caption, plot);
    const handshake = {
      viewId: view.viewId,
      protocolVersion: RENDERER_PROTOCOL_VERSION,
      callbacks,
    };
    const panel = context?.mount(handshake);
    const pointScreen = panel && points?.mount(panel);
    const renderer = layeredRenderer({ layers: { points: { kind: 'point', idField: key, pointScreen } } });
    const chart = renderer.mount(plot, handshake);
    const cell = { figure, caption, chart, panel };
    cells.set(id, cell);
    return cell;
  };
  function paint(plan: readonly FacetCell[], state: FacetGridState, columns: number) {
    const keep = new Set(plan.map((group) => group.id));
    for (const [id, cell] of cells)
      if (!keep.has(id)) {
        cell.chart.unmount();
        cell.figure.remove();
        cells.delete(id);
      }
    layout.querySelector(':scope > [role="status"]')?.remove();
    const n = Math.min(columns, plan.length);
    const lines = Math.ceil(plan.length / n);
    layout.style.display = 'grid';
    layout.style.gridTemplateColumns = `repeat(${n}, minmax(0, 1fr))`;
    layout.style.gap = `${GAP}px`;
    layout.style.width = `${state.size.width}px`;
    const width = Math.max(1, (state.size.width - GAP * (n - 1)) / n);
    const height = Math.max(1, (state.size.height - GAP * (lines - 1)) / lines - 24);
    const panels: PanelCapture[] = [];
    plan.forEach((group, i) => {
      const { figure, caption, chart, panel } = cells.get(group.id) ?? mountCell(group.id);
      const title = `${group.label} · ${amountText(group.rows.length, group.rows.length === 1 ? 'row' : 'rows')}`;
      caption.textContent = title;
      caption.dir = 'auto';
      figure.setAttribute('aria-label', title);
      if (layout.children[i] !== figure) layout.insertBefore(figure, layout.children[i] ?? null);
      chart.update({
        ...state,
        size: { width, height },
        rows: group.rows,
        frame: group.frame,
        layers: [
          {
            layerId: 'points',
            table,
            rows: group.rows,
            encodings: state.encodings,
            fieldLabels: state.fieldLabels,
          },
        ],
      });
      if (panel) panels.push({ panel, label: group.label, rows: group.rows.length });
    });
    return panels;
  }
  return {
    async update(state) {
      if (!live) return;
      const request = ++generation;
      points?.pause();
      context?.pause();
      // The host can call update or unmount synchronously inside current().
      const ownsUpdate = () => live && request === generation;
      const scope = readScope();
      if (!ownsUpdate()) return;
      if (!scope || previous !== scope || (context && facetField !== state.encodings.facet)) clear();
      previous = scope;
      if (!scope) return notice('Facet rows are unavailable for this view.');
      if (!isFacetDecl(view.facet) || view.layers?.length || !['point', 'scatter'].includes(view.chartKind)) {
        return notice('Declare a facet on a single-table point or scatter view to draw this grid.');
      }
      const field = state.encodings.facet;
      facetField = field;
      const { x, y } = state.encodings;
      if (!field || !x || !y) return notice('Bind a facet field and both point axes to draw this grid.');
      const stillCurrent = () => {
        if (!ownsUpdate()) return false;
        const active = readScope();
        if (!ownsUpdate()) return false;
        if (active === scope) return true;
        notice('The facet input changed. Refresh the grid for the current position and permission.');
        return false;
      };
      try {
        const readUniverse = scope.readUniverse;
        const ask = { viewId: view.viewId, table, limit: FRAME_ROW_LIMIT };
        const observed = readUniverse
          ? await observeFacetQuery(ask, field, (q) => scope.viewQuery(q))
          : { window: await scope.viewQuery(ask) };
        if (!stillCurrent()) return;
        const visible = observed.window;
        if (!visible.ok) return notice(INCOMPLETE_WINDOW);
        const membership =
          readUniverse && completeFacetWindow(visible, scope.cursor, scope.version, [field, x, y])
            ? await observeFacetQuery({ ...ask, viewId: null, columns: [field] }, field, (q) =>
                readUniverse.call(scope, view.viewId, q),
              ).catch(() => undefined)
            : undefined;
        if (!stillCurrent()) return;
        const window = membership?.window;
        if (window?.ok && !wholeViewWindow(window, FRAME_ROW_LIMIT)) return notice(INCOMPLETE_WINDOW);
        const universe =
          window?.ok &&
          window.clauses.length === 0 &&
          membership &&
          sameFacetQueryOwner(observed, membership) &&
          completeFacetWindow(window, scope.cursor, scope.version, [field])
            ? window
            : undefined;
        const plan = planGrid(
          view.facet,
          state.encodings,
          view.frame,
          scope.cursor,
          scope.version,
          visible,
          universe,
        );
        if ('message' in plan) return notice(plan.message);
        if (key !== plan.key) {
          clear();
          key = plan.key;
        }
        const panels = paint(plan.cells, state, view.facet.columns ?? Math.ceil(Math.sqrt(plan.cells.length)));
        if (universe) membershipNote.remove();
        else layout.after(membershipNote);
        points?.publish(panels, visible, stillCurrent);
        context?.publish(panels, state, view.facet, !!universe, stillCurrent);
      } catch {
        if (stillCurrent()) notice('The facet input could not be read or drawn. Refresh the grid.');
      }
    },
    unmount() {
      live = false;
      clear();
      points?.detach();
      layout.remove();
    },
  };
}
