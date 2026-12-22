import type { Renderer } from '../types.js';
import { boundField } from '../../charts/binding.js';
import { cellOf, num, edge } from '../rowValues.js';
import { slotName } from '../../primitives/slotValues.js';
import { VizHeatmap } from '../../charts/VizHeatmap.js';
import { reactRenderer } from './react.js';
import { labelsOf } from './view.js';

/**
 * A ROW-LABEL CELL as the y side of a cell clause can carry it — `CellSide`'s
 * point arm (`vizfootprint/data`), which is a scalar or a date. Anything else offers
 * no typed clause value. A present non-scalar keeps its existing display label.
 */
function rowCell(v: unknown): number | string | boolean | Date | undefined {
  if (v instanceof Date || typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') return v;
  return v == null ? undefined : slotName(v);
}

// ── heatmap ────────────────────────────────────────────────────────────────────

export interface HeatmapRendererOptions {
  /** The row field carrying the HOST-computed lower x edge. Default `'x0'`. */
  readonly x0Field?: string;
  /** The row field carrying the HOST-computed upper x edge. Default `'x1'`. */
  readonly x1Field?: string;
  /** The row field carrying the category row label. Default `'y'`. */
  readonly yRowField?: string;
  /** The row field carrying the HOST-computed cell count. Default `'count'`. */
  readonly countField?: string;
  /** The unit word for tooltips/legend. Default `'rows'`. */
  readonly countLabel?: string;
}

/**
 * The D30 CELL renderer (protocol 1.1): one cell click emits the compound
 * two-field emission — `emissionKinds: ['cell']`, honestly the ONLY kind it
 * produces. Rows arrive host-BINNED 2-D: one row per cell carrying its x
 * edges, category row, and count — the chart never bins or counts (the
 * transform-ownership rule, one dimension up from the histogram). Both axis
 * labels ask the host to re-encode.
 */
export function heatmapRenderer(options: HeatmapRendererOptions = {}): Renderer {
  return reactRenderer({
    capabilities: {
      canBrush: false,
      canPointSelect: false,
      canHighlight: false,
      canReencode: true,
      canPanZoom: false,
      emissionKinds: ['cell'],
    },
    render(state, handshake) {
      const xField = boundField(state.encodings, 'x', 'value');
      const yField = boundField(state.encodings, 'y', 'category');
      const x0Field = options.x0Field ?? 'x0';
      const x1Field = options.x1Field ?? 'x1';
      const yRowField = options.yRowField ?? 'y';
      const countField = options.countField ?? 'count';
      const data = state.rows.map((r) => ({
        x0: edge(cellOf(r, x0Field)),
        x1: edge(cellOf(r, x1Field)),
        y: slotName(cellOf(r, yRowField)),
        // the y side of a cell clause is a BAND, so the row's own cell rides beside the label it is
        // drawn under (`HeatmapCellDatum.yCell` — the `BarDatum.cell` law; the x side never needed one
        // because bucket EDGES already travel as the numbers or ISO strings they are)
        yCell: rowCell(cellOf(r, yRowField)),
        count: num(cellOf(r, countField)),
      }));
      return (
        <VizHeatmap
          viewId={handshake.viewId}
          data={data}
          xField={xField}
          yField={yField}
          countLabel={options.countLabel}
          {...labelsOf(state.fieldLabels)}
          selection={state.selection}
          width={state.size.width}
          height={state.size.height}
          onEmit={handshake.callbacks.emit}
          onReencodeRequest={handshake.callbacks.reencodeRequest}
        />
      );
    },
  });
}
