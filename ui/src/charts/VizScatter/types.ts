import type { HoverRows, HoverPort } from '../hover/index.js';
import type { RenderRow, RenderSelection } from '../../contract/types.js';
import type { NearbyInput } from '../nearby/index.js';
import type { LocatePort, MarkScreen } from '../../contract/locate.js';
import type { ColumnView, FitView, ViewEncoding } from '../../adapter/types.js';
import type { TitledColumn } from 'vizfootprint/def';
import type { ChartEmission } from 'vizfootprint/selection';
import type { ChartDomain, AxisSide } from '../../primitives/scales.js';
import type { MarkDrawOptions } from '../markLayers/index.js';
import type { ChartWindow } from '../window/index.js';
import type { UndrawnRows } from '../../contract/marks/types.js';

export interface ScatterDatum extends HoverRows {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly category?: string;
  /**
   * THE COLOUR CELL AS THE ROW HOLDS IT, when the category is its spelling: `true` under the group `"true"`,
   * `7` under `"7"`. A legend press lands this value, as a bar press lands its band's cell
   * (`../primitives/slotValues.ts`, the one owner). Absent = the category IS the value.
   */
  readonly categoryValue?: unknown;
  /**
   * The SOURCE row this datum was derived from — the clause predicates in
   * `selection` evaluate against it (they name DATA fields; the datum's
   * x/y are already renamed). A datum without a row is never dimmed
   * (honest: no evidence, no dimming).
   */
  readonly row?: RenderRow;
}

export interface RegressionGeom {
  readonly slope: number;
  readonly intercept: number;
  readonly domain: readonly [number, number];
}

export interface VizScatterProps {
  /** Supplied measurements with fixed field bindings. Omit to use normal encoding controls. */
  readonly measurement?: import('../measurement.js').ChartMeasurement;
  /** The chart's accessible name — the prose plane's `altShort` lands here; absent = the chart names itself from its bindings. */
  readonly ariaLabel?: string;
  readonly viewId?: string;
  readonly data: readonly ScatterDatum[];
  /** Optional tap or keyboard picking on the currently drawn points. */
  readonly nearby?: NearbyInput;
  /** DATA fields the axes encode (also the brush emit field) — defaults, overridden by `encoding.x` / `encoding.y`. */
  readonly xField?: string;
  readonly yField?: string;
  /** Source row field for optional inline names. Crowded dots retain their accessible names. */
  readonly labelField?: string;
  /**
   * What a drag selects: `'x'` (the default) or `'y'`, one interval on that axis's field; or `'xy'`, a box,
   * landed as ONE `cell` on the two fields `[x, y]`, the act an agent's `select` with both fields lands.
   * Any other value is `'x'`.
   */
  readonly brushAxis?: 'x' | 'y' | 'xy';
  readonly xLabel?: string;
  readonly yLabel?: string;
  readonly colorOf?: (category: string | undefined) => string;
  /**
   * The DATA field the points' categories are values of — a default, overridden by `encoding.color`. It is
   * what a legend press selects on, and what a locate question for a category must name.
   */
  readonly colorField?: string;
  /**
   * THE LEGEND (`./legend`): one entry per colour group with its swatch, its name and its count of points,
   * `n of m` while a selection made elsewhere dims some. Default: drawn when the points hold two or more
   * groups and the chart draws its own axes (`axes` not given, or `true`); `true` draws it for one group
   * too, and inside a frame; `false` never.
   */
  readonly legend?: boolean;
  /** At most this many legend entries, the last of them "and N more" when the groups do not fit (Vega's `symbolLimit`). A whole number of at least 1; default 30. */
  readonly legendLimit?: number;
  /**
   * A press on a legend entry selects its group: the point a bar press makes on its band, on `colorField`,
   * through `onEmit`; a press on the selected entry clears it. Needs `onEmit` and a colour field. Default
   * `false`: the legend counts and takes no press.
   */
  readonly selectGroups?: boolean;
  /**
   * The clause-addressable crossfilter selection (RP-1) — REPLACES the old
   * flat `highlight` keep-predicate. Points whose source `row` fails the
   * non-self clauses are dimmed; the chart's OWN clause never dims it.
   * Build it with `selectionForView(state.selections, viewId, 'intersect', state.links, state.cleared)` — the graph decides which clauses reach this view (a `highlight` edge dims, a `none` edge never arrives) and a cleared source is remembered per its edge; the two-argument form applies every clause and ignores both.
   */
  readonly selection?: RenderSelection;
  /** The host's hover and the `hover` verb (`./hover`): a point whose row is hovered wears the outline; the pointer over a point says its row id. */
  readonly hover?: HoverPort;
  /** The host's locate port (`../contract/locate.ts`): asked where an x or y value, a range, a box or a point (by a row id in its `rowIds`) is on screen, the chart answers from its own scales. */
  readonly locate?: LocatePort;
  /** Read y values at drawn points, with the chart’s label and coordinates from this mount. */
  readonly screen?: MarkScreen;
  readonly regression?: RegressionGeom | null;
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
   * WINS over the field props below — see {@link boundField}: one binding,
   * named on the axis and emitted on a gesture alike.
   */
  readonly encoding?: ViewEncoding;
  readonly onEmit?: (emission: ChartEmission) => void;
  readonly onReencode?: (viewId: string, channel: string, field: string) => void;
  /**
   * Contract mode (the `reencodeRequest` verb): when set, an axis-label click
   * asks the HOST to re-encode this channel instead of opening the built-in
   * picker — the host owns the picker and the verb.
   */
  readonly onReencodeRequest?: (channel: string) => void;
  readonly width?: number;
  readonly height?: number;
  readonly className?: string;
  /**
   * THE FRAME'S SCALES (protocol 1.5): the domains to draw against instead of
   * this chart's own extent, both in the bound columns' own units, so a layer
   * of a frame sits on the shared scale. Absent = the chart's own extent, and
   * every mark is byte-identical to the chart before the prop existed. It
   * filters nothing: a point outside the domain is drawn outside it.
   */
  readonly domain?: ChartDomain;
  /**
   * Draw this chart's own axes (lines, ticks and the interactive axis labels).
   * Default `true`; `false` while the FRAME draws one merged guide for the
   * stack; `'y'` ONLY the y axis — this chart's y is its own scale on a frame
   * whose x is drawn once by the frame (`VizFrame`, the two-axis figure).
   */
  readonly axes?: boolean | 'y';
  /**
   * Which side the y axis stands on. Default `'left'`. `'right'`: the axis
   * line, its ticks (reading rightward) and its label stand on the right edge
   * and the chart keeps its y-axis room there instead (`padOnSide` — one
   * owner, read by `VizFrame` too), so the SECOND scale of a two-scale frame
   * has an edge of its own. The marks are placed exactly as on the left.
   */
  readonly axisSide?: AxisSide;
  /**
   * THE INK OF THIS SCALE — the hue a two-scale frame handed this layer
   * (`FrameLayerDraw.scaleHue`, `VizFrame` its one owner; a CSS variable
   * reference such as `var(--vzf-scale-right)`). This chart's OWN y axis — its
   * line, its ticks and its label — is drawn in it, and so are its dots WHEN
   * THEY ARE UNSPLIT: a chart coloured by category through `colorOf` keeps
   * those colours, because identity is never colour-alone and a scale may not
   * take a hue that already names something. Absent = the ink token and
   * `var(--vzf-brand)`, byte-identical to this chart before the prop existed.
   */
  readonly scaleHue?: string;
  /**
   * How the points are drawn when there are many (`./markLayers`): past
   * `WHOLE_DRAW_MARKS` points they are drawn in slices through the frame
   * scheduler, and the chart says how far it has come. Absent = the defaults.
   * The points are memoised on `data`, the bound fields and labels, the size,
   * `domain` and the colours `colorOf` answers, so hand the same `data` array
   * for the same data: a new array is a new picture, drawn again from its
   * first slice.
   */
  readonly draw?: MarkDrawOptions;
  /**
   * THE WINDOW: the range of x and / or y to show (`ViewInfo.window`, `./window`), on a number axis — a
   * scatter places numbers only, so a window of dates is said as not drawn. Marks outside it are clipped
   * at the plot's edge, never dropped: `data` stays whole. While one is drawn the chart says what it
   * shows (and when no mark falls inside), with a reset control when `onWindow` is given. Absent = the
   * whole range, byte-identical.
   */
  readonly window?: ChartWindow;
  /** Why a recorded window is not applied (`ViewInfo.windowNote`): said on screen beside the window's words. */
  readonly windowNote?: string;
  /**
   * Record a window: the whole window the chart should show next (`{}` = the whole range). The host lands it
   * (`navigate`). Given, the chart takes a person's zoom (`./window`, "Gestures": Ctrl or ⌘ with the wheel, a pinch,
   * a drag with Shift held, keys) and calls this ONCE per gesture, when it ends. A promise it returns
   * is awaited: the gesture's picture stays until it settles, and the chart says meanwhile that the window is not
   * recorded yet; then the record is drawn.
   */
  readonly onWindow?: (window: ChartWindow) => unknown;
  /**
   * WHY A CHART WITH NO POINT IS EMPTY: the count a marks door gave for the rows it drew nothing for
   * (`pointMarks(…).undrawn`). Read only while no point is drawn, to say "every row is filtered out" or the
   * door's own sentence instead of "no rows" (`../primitives/nothingDrawn.tsx`).
   */
  readonly undrawn?: UndrawnRows;
}
