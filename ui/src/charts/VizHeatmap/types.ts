import type { RenderSelection } from '../../contract/types.js';
import type { ColumnView, FitView, ViewEncoding } from '../../adapter/types.js';
import type { TitledColumn } from 'vizfootprint/def';
import type { ChartEmission } from 'vizfootprint/selection';
import type { ChartDomain } from '../../primitives/scales.js';
import type { LocatePort, MarkScreen } from '../../contract/locate.js';

/** One HOST-computed cell: x bucket edges (numeric or ISO-date), the category row, its count. */
export interface HeatmapCellDatum {
  /** Inclusive lower x edge. */
  readonly x0: number | string;
  /** Upper x edge (host counting is right-open except the last bucket). */
  readonly x1: number | string;
  /** The category row this cell belongs to. */
  readonly y: string;
  readonly count: number;
  /**
   * THE ROW'S CELL AS THE DATA HOLDS IT, when the label is not it — `true`
   * under the row `"true"`, `63` under the row `"63"`. The y side of this
   * chart's cell clause is a BAND exactly as a bar's axis is, so it takes the
   * `BarDatum.cell` law through the same one owner
   * (`../primitives/slotValues.ts`); the x side never needed one, because
   * bucket EDGES already ride here as the numbers or ISO strings they are.
   * Absent = the label IS the value.
   */
  readonly yCell?: number | string | boolean;
}

export interface VizHeatmapProps {
  /** The chart's accessible name — the prose plane's `altShort` lands here; absent = the chart names itself from its bindings. */
  readonly ariaLabel?: string;
  readonly viewId?: string;
  /** READY cells, host-computed (the chart never bins or counts). */
  readonly data: readonly HeatmapCellDatum[];
  /** The bucketed x field (the cell emission's first side). */
  readonly xField?: string;
  /** The category y field (the cell emission's second side). */
  readonly yField?: string;
  /** The unit word for tooltips/legend (default `'rows'`). */
  readonly countLabel?: string;
  /** The clause-addressable crossfilter selection (RP-1) — the selected-cell outline + click-again-clear derive from it. */
  readonly selection?: RenderSelection;
  /** Columns offered by the encoding pickers (from adapter state). */
  readonly columns?: readonly ColumnView[];
  /**
   * The label and unit declared for the fields this chart draws, as a contract renderer is handed them
   * (`RenderState.fieldLabels`, protocol 2.3). Read for the axis titles only, per field: a field's entry
   * here wins over its entry in `columns` (which also feeds the encoding picker), and a field it does not
   * name is still titled from `columns`. A caller's own words win over both. Absent = the titles are read
   * off `columns`, as before.
   */
  readonly fieldLabels?: readonly TitledColumn[];
  /** The encoding plane's verdicts per channel (`views[].fits` on the wire) — the built-in picker greys with the session's own sentences. */
  readonly fits?: Readonly<Record<string, readonly FitView[]>>;
  /**
   * The session's live channel→field map at the cursor. A channel it names
   * WINS over the field props below — see {@link boundField}: one binding,
   * named on the axis and emitted on a gesture alike.
   */
  readonly encoding?: ViewEncoding;
  readonly onEmit?: (emission: ChartEmission) => void;
  readonly onReencode?: (viewId: string, channel: string, field: string) => void;
  /** Contract mode (RP-1 `reencodeRequest`): an axis click asks the HOST instead of opening the built-in picker. */
  readonly onReencodeRequest?: (channel: string) => void;
  readonly width?: number;
  readonly height?: number;
  readonly className?: string;
  /**
   * THE FRAME'S SCALES (protocol 1.5): `x` in EPOCH MILLISECONDS (the bucket
   * axis this chart positions dates on), so a heatmap and a line over the same
   * weeks agree about where a week is. Its ROWS are categories and its colour
   * is the magnitude, so `domain.y` has no quantitative axis here and is not
   * read — a heatmap really owns most of its own frame, which is why the frame
   * renderer refuses one as a layer. Absent = the buckets' own span, and every
   * cell is byte-identical to the chart before the prop existed.
   */
  readonly domain?: ChartDomain;
  /** Draw this chart's own baseline, edge ticks, row headers and axis labels. Default `true`; `false` while the FRAME draws one merged guide. */
  readonly axes?: boolean;
  /**
   * The host's locate port (`../contract/locate.ts`): asked where an x value or range, a row, a box or a CELL is
   * on screen, the chart answers from its own scales. A cell is named by its bucket on x (`[x0, x1]`, as the
   * chart was given it) and its row on y; its box is the rect drawn for it.
   */
  readonly locate?: LocatePort;
  /** Read supplied cell counts, excluding unknown and unsupplied grid positions from this mount. */
  readonly screen?: MarkScreen;
}
