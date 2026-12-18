/**
 * WHAT A BAR CHART IS HANDED: one host-aggregated datum per category, and the
 * props of `<VizBar>` (`./VizBar.tsx`, which draws them).
 */
import type { RecordRef } from '../compose/links/types.js';
import type { TitledColumn } from 'vizfootprint/def';
import type { ChartEmission } from 'vizfootprint/selection';
import type { ColumnView, ViewEncoding, FitView } from '../adapter/types.js';
import type { RenderSelection } from '../contract/types.js';
import type { ChartDomain } from '../primitives/scales.js';
import type { HoverPort, HoverRows } from './hover/index.js';
import type { BarScreen, LocatePort, MarkScreen } from '../contract/locate.js';
import type { UndrawnRows } from '../contract/marks/types.js';

export interface BarDatum extends HoverRows {
  readonly category: string;
  /** The signed value when `measure` is supplied. A negative row count is omitted with a warning. */
  readonly count: number;
  /**
   * How many rows this bar represents when its height measures something
   * else. For a latency of 7312 µs from one row, pass `count: 7312` and
   * `rowCount: 1`. Hover uses this nonnegative safe integer, or `count`
   * when omitted or invalid. It always counts at least the listed rows.
   */
  readonly rowCount?: number;
  /**
   * THE CATEGORY CELL AS THE ROW HOLDS IT, when the label is not it — `true`
   * under the slot `"true"`, `63` under the slot `"63"`. A band's labels are
   * `String(cell)` all the way down and a clause carries the COLUMN's own
   * value, so this is what a click and a drag-run land
   * (`../primitives/slotValues.ts`, the one owner, shared with `VizLine`'s band
   * arms so one pixel over one band cannot mean two things). Absent = the
   * label IS the value, which is every band over a string column and keeps
   * that band byte-identical.
   */
  readonly cell?: unknown;
  /**
   * THE DISTINCT CELLS THE BAR'S ROWS HOLD, when there is more than one: a
   * column holding `7` and `"7"` draws one bar under the slot `"7"` over both
   * rows. Only rows count: a fixed category's own value (`barMarks`'
   * `categories`) stands in, as `cell`, only when no row is behind the bar, so
   * `categories: [7]` over one row holding `'7'` is a bar of the one cell
   * `'7'`. The press reads them all (`../primitives/slotValues.ts` ·
   * `slotPress`), so it refuses out loud rather than landing one value and
   * dropping the other rows; a drag-run lands the set. Absent = the bar
   * stands for `cell` alone.
   */
  readonly cells?: readonly unknown[];
  /**
   * THE GROUP CELL of this bar, read only when the chart is given a
   * `groupField`: one row per category and group, each drawn in its group's
   * sub-slot of the category's band. A cell that names no group (null, an
   * empty string) is not drawn, and the chart says how many (`./groups`).
   */
  readonly group?: unknown;
}

export interface VizBarProps {
  /** Supplied measurements with fixed field bindings. Omit to use normal encoding controls. */
  readonly measurement?: import('./measurement.js').ChartMeasurement;
  /** The chart's accessible name — the chart text layer's `altShort` lands here; absent = the chart names itself from its bindings. */
  readonly ariaLabel?: string;
  readonly viewId?: string;
  readonly data: readonly BarDatum[];
  /**
   * What a bar's height measures, when it is not a number of rows. The chart is named by it
   * (`Share delayed by airline`), and each value is written with its unit: a sign over the bar and in
   * its words (`13.3%`), a word in its name and tooltip only (`3,775 flights`). Absent = the bars
   * count rows. A measurement may be negative. Its scale always includes zero,
   * with a negative value extending down from the baseline. Set `rowCount`
   * independently to tell hover how many rows contributed.
   */
  readonly measure?: TitledColumn;
  /**
   * THE HIGHLIGHTED PART of each bar: the same categories, each `count` the part
   * of that bar's total a highlight keeps. Host-computed, like `data`. Absent, or
   * naming no bar of this chart = an ordinary chart. Once it names any bar, a
   * count that is not a number from 0 to the bar's total (and a bar it does not
   * name) is drawn as not known (`./share/README.md`, the shared rule).
   */
  readonly highlight?: readonly BarDatum[];
  /** The DATA field the category axis encodes (also the emit field) — a default, overridden by `encoding.category`. */
  readonly field?: string;
  /** Words for the axis label. Given, they win over the binding — the caller chose them. */
  readonly label?: string;
  readonly colorOf?: (category: string) => string;
  /** The selected category (controlled). Omit it and the outline derives from `selection`'s own point clause. */
  readonly selected?: string | null;
  /** The clause-addressable crossfilter selection — feeds the `selected` derivation. */
  readonly selection?: RenderSelection;
  /** The host's hover and the `hover` verb (`./hover`): a bar any of whose rows is hovered wears the outline (dashed when only some are) and says how many in its name; the pointer over a bar, or focus on it, says the bar's row ids. */
  readonly hover?: HoverPort;
  /** The host's locate port (`../contract/locate.ts`): asked where a category, a count, a range, a box or a bar (by its category or a row id in its `rowIds`) is on screen, the chart answers from its own scales. */
  readonly locate?: LocatePort;
  /** Opt in to sharing the rendered category aggregates and their selection outlines with the host's screen tools. */
  readonly screen?: BarScreen;
  /** Share individual painted bars, including a grouped bar's own slot. Zero-height bars count as omitted. */
  readonly markScreen?: MarkScreen;
  /** Optional local preview binding for a drawn bar. No keys are sent to screen tools. */
  readonly recordRef?: (datum: BarDatum) => RecordRef | undefined;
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
   * WINS over the field prop — see {@link boundField}: one binding, named on
   * the axis and emitted on a gesture alike.
   */
  readonly encoding?: ViewEncoding;
  readonly onEmit?: (emission: ChartEmission) => void;
  readonly onReencode?: (viewId: string, channel: string, field: string) => void;
  /** Contract mode (`reencodeRequest`): an axis click asks the HOST instead of opening the built-in picker. */
  readonly onReencodeRequest?: (channel: string) => void;
  readonly width?: number;
  readonly height?: number;
  readonly className?: string;
  /**
   * THE FRAME'S SCALES (protocol 1.5): `y` is the COUNT axis's ceiling in count
   * units, so a bar and a line stacked on one frame measure heights the same
   * way. The BASELINE stays zero whatever is passed — a bar's height is read
   * from zero, which is the same law the def validator enforces on a shared
   * quantitative channel (`../../src/def/README.md`, "The frame", law 9). This
   * chart uses both ends of `y` for a signed measurement, extending the
   * domain to include zero and clipping measurements outside it. It has
   * no quantitative x (its x is a band per category), so a `domain.x`
   * has nothing here to scale and is not read. Absent = the chart's own maximum,
   * and every bar is byte-identical to the chart before the prop existed.
   *
   * A BAR CHART HAS NO LOGARITHMIC AXIS, so `transform` (protocol 1.6) is not
   * read on either channel and this chart draws linear bars whatever it is
   * handed. Both halves of that: its x is a band per category, which has no
   * curve to traverse, and its y is a count read as a LENGTH from a baseline —
   * on a logarithmic axis a bar four times as long is not four times the value.
   * The second half is the def door's law 11c (`zeroAnchorsChannel`), which
   * refuses the declaration outright, so nothing legitimate is being ignored
   * here; this is only the second fence.
   */
  readonly domain?: ChartDomain;
  /**
   * Draw this chart's own axis line, category ticks and axis label. Default
   * `true`; `false` while the FRAME draws one merged guide for the stack.
   *
   * `'y'`: ONLY the COUNT axis, on the LEFT edge — this bar's counts are one
   * scale of a two-scale frame whose x is the frame's, drawn once by it
   * (`VizFrame`, the two-axis figure; a bar may take the FIRST scale and never
   * the second, `mayTakeFirstScale` — so there is no `axisSide` here, the one
   * edge a bar can be handed being the one it draws on). Its BASELINE is the
   * frame's x axis: a bar's count is read from zero, so the two are the same
   * line and this chart never draws a second one.
   *
   * WHY `true` draws no count axis when `'y'` does: on its own this chart puts
   * its numbers ON the bars (`showValues`) and keeps the plot for them, which
   * is the picture it has always drawn. On a two-scale frame those labels are
   * not a scale — a reader has to be able to read this layer's heights off an
   * EDGE, and the left edge is the one a bar's extent may be read from. The
   * axis carries no label of its own: this chart's margin (`PAD.l`) is the
   * room the frame aligns every layer's plot by and may not grow, so it holds
   * the ticks and nothing more — the frame's own sentence is what NAMES both
   * scales (`twoScalesSentence`, law 3).
   */
  readonly axes?: boolean | 'y';
  /**
   * THE INK OF THIS SCALE — the hue a two-scale frame handed this layer
   * (`FrameLayerDraw.scaleHue`, `VizFrame` its one owner; a CSS variable
   * reference such as `var(--vzf-scale-left)`). This chart's OWN count axis —
   * its line and its ticks — is drawn in it, and so are its BARS when nothing
   * else names them: a chart given `colorOf` keeps those colours, because
   * identity is never colour-alone and a scale may not take a hue that already
   * names something. Absent = `var(--vzf-brand)`, byte-identical to this chart
   * before the prop existed.
   */
  readonly scaleHue?: string;
  /**
   * THE FIELD THE GROUPS COME FROM, which makes this a grouped bar chart: each
   * category's band holds one bar per group side by side (Vega-Lite's
   * `xOffset`, ggplot2's `position_dodge`), in the order the groups first
   * appear in `data`, the same place in every band. A category with no row for
   * a group leaves that place empty. Each group wears its own colour (the
   * group palette, or `colorOf(group)` where given), and its name in the key
   * and in every bar's accessible name. More than `MAX_GROUPS` groups are
   * refused in words. Absent = an ordinary bar chart, byte-identical.
   */
  readonly groupField?: string;
  /** Draw the groups' key inside this chart's own box. Default `true`; `false` on a frame, which draws every layer's key beside the plot. */
  readonly groupKey?: boolean;
  /**
   * WHY A CHART WITH NO BAR IS EMPTY: the count a marks door gave for the rows it drew nothing for
   * (`barMarks(…).undrawn`). Read only while nothing is drawn, to say "every row is filtered out" or the door's
   * own sentence instead of "no rows" (`../primitives/nothingDrawn.tsx`).
   */
  readonly undrawn?: UndrawnRows;
}
