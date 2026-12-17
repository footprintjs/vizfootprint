import { tableSortProps } from '../arrangement/tableSort.js';
import type { Renderer } from '../types.js';
import { VizTable, type TableRow } from '../../charts/VizTable.js';
import { hoverPort } from '../../charts/hover/index.js';
import { reactRenderer } from './react.js';

// ── table ──────────────────────────────────────────────────────────────────────

export interface TableRendererOptions {
  /** Which fields to render, in order — the host knows its data shape. */
  readonly columns: readonly string[];
  /** The field a row click selects by. Default `'id'`. */
  readonly idField?: string;
  /** Optional column header overrides (field → display label). */
  readonly labels?: Readonly<Record<string, string>>;
}

/** Row gestures select by ID. Header gestures request a view layout change. */
export function tableRenderer(options: TableRendererOptions): Renderer {
  return reactRenderer({
    capabilities: {
      canArrange: true,
      canBrush: false,
      canPointSelect: true,
      canHighlight: true,
      canReencode: false,
      canPanZoom: false,
      emissionKinds: ['point', 'match'], // SET-1: shift-click adds to the view's own set
    },
    render(state, handshake) {
      return (
        <VizTable
          viewId={handshake.viewId}
          data={state.rows as readonly TableRow[]}
          {...tableSortProps(state.arrangement, handshake.callbacks.onArrange, state)}
          settledSortRequests={state.settledSortRequests}
          columns={options.columns}
          idField={options.idField}
          labels={options.labels}
          selection={state.selection}
          // the shared hover, both ways (`../charts/hover`): a row reads its id off `idField`, as a point does
          hover={hoverPort(state.hover, handshake.callbacks.hover, state.hoverPartly)}
          width={state.size.width}
          height={state.size.height}
          onEmit={handshake.callbacks.emit}
        />
      );
    },
  });
}
