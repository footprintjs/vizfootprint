import type { RenderSelection } from '../../contract/types.js';
import type { ColumnView, FitView, ViewEncoding } from '../../adapter/types.js';
import type { TitledColumn } from 'vizfootprint/def';
import type { ChartEmission } from 'vizfootprint/selection';
import type { ChartDomain } from '../../primitives/scales.js';
import type { LocatePort, MarkScreen } from '../../contract/locate.js';

/** One HOST-computed box-plot summary for a category (`src/data`'s `boxSummary` is the canonical source). */
export interface BoxPlotDatum {
  readonly category: string;
  /**
   * THE CATEGORY CELL AS THE ROW HOLDS IT, when the label is not it — the
   * `BarDatum.cell` law on the band this chart stands on, through the same one
   * owner (`../primitives/slotValues.ts`), so a box and a bar over one slot
   * cannot land two different clauses. Absent = the label IS the value.
   */
  readonly cell?: unknown;
  readonly q1: number | string;
  readonly median: number | string;
  readonly q3: number | string;
  /** The lowest ACTUAL data value inside the Tukey fence (never fabricated). */
  readonly whiskerLo: number | string;
  /** The highest ACTUAL data value inside the Tukey fence. */
  readonly whiskerHi: number | string;
  /** Values outside the fence — individually hoverable, NOT separately selectable (v1 honest scope, see the file header). */
  readonly outliers: readonly (number | string)[];
  /** The rows the summary stands for. `NaN` when the host does not say: the box is drawn and names no count. */
  readonly count: number;
}

export interface VizBoxPlotProps {
  /** The chart's accessible name — the prose plane's `altShort` lands here; absent = the chart names itself from its bindings. */
  readonly ariaLabel?: string;
  readonly viewId?: string;
  /** READY per-category summaries, host-computed (the chart never computes a quantile). */
  readonly data: readonly BoxPlotDatum[];
  /** The categorical field the boxes divide (also the point-emission field). */
  readonly xField?: string;
  /** The numeric/date field the box statistics summarize. */
  readonly yField?: string;
  readonly xLabel?: string;
  readonly yLabel?: string;
  /** The unit word for tooltips (default `'rows'`). */
  readonly countLabel?: string;
  /** The selected category (controlled). Omit it and the outline derives from `selection`'s own point clause. */
  readonly selected?: string | null;
  /** The clause-addressable crossfilter selection (RP-1) — feeds the `selected` derivation. */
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
   * THE FRAME'S SCALES (protocol 1.5): `y` in the value column's own units, so
   * a box and a line stacked on one frame put equal values at equal pixels.
   * This chart has no quantitative x (its x is a band per category), so a
   * `domain.x` has nothing here to scale and is not read. Absent = this chart's
   * own extent plus its 8% outer pad, and every box is byte-identical to the
   * chart before the prop existed.
   *
   * A frame's domain is taken AS the axis: the outer pad is this chart's own
   * breathing room around its own extent, and a shared axis has already been
   * folded to what the whole stack needs.
   *
   * A BOX PLOT HAS NO LOGARITHMIC AXIS, so `transform` (protocol 1.6) is not
   * read on either channel and this chart draws linear boxes whatever it is
   * handed. Its x is a band, which has no curve to traverse; its y is the
   * value column's own extent, read whisker-to-whisker — the same MAGNITUDE
   * shape a bar's height is, and the def door's law 11c refuses the
   * declaration outright for exactly that reason (`zeroAnchorsChannel`, which
   * treats `'boxplot'` identically to `'bar'`). Nothing legitimate is being
   * ignored here; this is only the second fence, the same one {@link VizBar}
   * keeps.
   */
  readonly domain?: ChartDomain;
  /** Draw this chart's own axes (lines, y ticks, category labels and the interactive axis labels). Default `true`; `false` while the FRAME draws one merged guide. */
  readonly axes?: boolean;
  /** The host's locate port (`../contract/locate.ts`): asked where a category, a value, a range or a box (by its category) is on screen, the chart answers from its own scales. */
  readonly locate?: LocatePort;
  /** Read the reported count of each drawn category box from this mount. */
  readonly screen?: MarkScreen;
}
