import type { HistogramBinDatum } from '../histogramBins.js';
import type { RenderSelection } from '../../contract/types.js';
import type { HoverPort } from '../hover/index.js';
import type { LocatePort, MarkScreen } from '../../contract/locate.js';
import type { RecordRef } from '../../compose/links/types.js';
import type { ColumnView, FitView, ViewEncoding } from '../../adapter/types.js';
import type { TitledColumn } from 'vizfootprint/def';
import type { ChartEmission } from 'vizfootprint/selection';
import type { ChartDomain } from '../../primitives/scales.js';
import type { UndrawnRows } from '../../contract/marks/types.js';

export interface VizHistogramProps {
  /** Supplied measurements with fixed field bindings. Omit to use normal encoding controls. */
  readonly measurement?: import('../measurement.js').ChartMeasurement;
  /** The chart's accessible name — the prose plane's `altShort` lands here; absent = the chart names itself from its bindings. */
  readonly ariaLabel?: string;
  readonly viewId?: string;
  /** READY bins, in edge order — host-computed (the chart never bins or counts). */
  readonly data: readonly HistogramBinDatum[];
  /** The DATA field the buckets divide (also the brush emit field) — a default, overridden by `encoding.x`. */
  readonly field?: string;
  /** Words for the axis label. Given, they win over the binding — the caller chose them. */
  readonly label?: string;
  /** What a bin counts, said in its name and tooltip (default `'rows'`: `1,204 rows`). A sign is written over the bins too (`'%'`: `13.3%`). */
  readonly countLabel?: string;
  /** CSS colour of a bin’s solid highlighted part. Defaults to the bin colour. */
  readonly highlightColor?: string;
  /** The clause-addressable crossfilter selection (RP-1) — the own-interval outline + click-again-clear derive from it. */
  readonly selection?: RenderSelection;
  /** The host's hover and the `hover` verb (`./hover`): a bin any of whose rows is hovered wears the outline (dashed when only some are) and says how many in its name; the pointer over a bin, or focus on it, says the bin's row ids. */
  readonly hover?: HoverPort;
  /** The host's locate port (`../contract/locate.ts`): asked where an x value or edge, a count, a range, a box or a bin (by its `x0` or a row id in its `rowIds`) is on screen, the chart answers from its own scales. */
  readonly locate?: LocatePort;
  /** Read counts for individual bin hit columns, excluding grouped outlines from this mount. */
  readonly screen?: MarkScreen;
  /** Optional companion outlines for a visible ungrouped bin. The original rows and count travel together. */
  readonly recordRef?: (bin: HistogramBinDatum) => RecordRef | undefined;
  /** Columns offered by the encoding picker (from adapter state). */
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
   * WINS over the field prop below — see {@link boundField}: one binding,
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
   * THE FRAME'S SCALES (protocol 1.5): `x` in the binned column's own units (the
   * value axis the buckets sit on) and `y` as the COUNT axis's ceiling, so a
   * histogram and a line stacked on one frame measure the same way. The count
   * BASELINE stays zero whatever is passed — a bin's height is read from zero,
   * the law the def validator enforces on a shared quantitative channel.
   * Absent = the buckets' own span and this chart's own maximum, and every bin
   * is byte-identical to the chart before the prop existed.
   */
  readonly domain?: ChartDomain;
  /** Draw this chart's own axis line, bucket-edge ticks and axis label. Default `true`; `false` while the FRAME draws one merged guide for the stack. */
  readonly axes?: boolean;
  /**
   * THE FIELD THE GROUPS COME FROM, which overlays one histogram per group on
   * the same bins: each group's bins drawn as an outline step (no fill), in its
   * own colour AND its own dash, so overlaps stay readable and colour is never
   * the only cue (Observable Plot's `rectY` + `binX` with `stroke`, ggplot2's
   * `geom_step`). Rows are one per bin and group, counted by the host on shared
   * edges. A press or a drag selects bins, as without groups. More than
   * `MAX_GROUPS` groups are refused in words. Absent = an ordinary histogram,
   * byte-identical. `colorOf(group)` names a group's colour where given.
   */
  readonly groupField?: string;
  readonly colorOf?: (group: string) => string;
  /** Draw the groups' key inside this chart's own box. Default `true`; `false` on a frame, which draws every layer's key beside the plot. */
  readonly groupKey?: boolean;
  /**
   * WHY A CHART WITH NO BIN IS EMPTY: the count a marks door gave for the rows it drew nothing for
   * (`histogramMarks(…).undrawn`). Read only while nothing is drawn, to say "every row is filtered out" or the door's
   * own sentence instead of "no rows" (`../primitives/nothingDrawn.tsx`).
   */
  readonly undrawn?: UndrawnRows;
}
