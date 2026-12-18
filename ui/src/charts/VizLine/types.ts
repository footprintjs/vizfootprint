import type { LineSeriesPoint } from '../lineSelection/identity.js';
import type { HoverRows, HoverPort } from '../hover/index.js';
import type { LineDotOptions } from '../lineDots/markers.js';
import type { NearbyInput } from '../nearby/index.js';
import type { LineLegend } from '../lineLegend/series.js';
import type { DateOrderReading } from '../../dateOrder/index.js';
import type { ColumnView, FitView, ViewEncoding } from '../../adapter/types.js';
import type { TitledColumn } from 'vizfootprint/def';
import type { RenderSelection } from '../../contract/types.js';
import type { LocatePort, MarkScreen } from '../../contract/locate.js';
import type { ChartEmission } from 'vizfootprint/selection';
import type { ChartDomain, AxisSide } from '../../primitives/scales.js';
import type { MarkDrawOptions } from '../markLayers/index.js';
import type { ChartWindow } from '../window/index.js';
import type { UndrawnRows } from '../../contract/marks/types.js';

/** A point on a RUN of dates. */
export interface DatedLinePoint extends LineSeriesPoint, HoverRows {
  /** Original date text; positions use instants, recorded intervals compare the text. */
  readonly date: string;
  /** Original row cell when an adapter made the display string. Presence preserves unknown/non-string evidence; absent means date itself is the original string. */
  readonly cell?: unknown;
  readonly value: number;
}

/**
 * A point on a BAND: positioned at its category's slot centre. WHY a second arm
 * of one shape rather than a second component: band versus run is a property
 * of the x COLUMN, not of the mark — the same line, the same series, the same
 * mean per bucket and the same y; only WHERE a bucket sits differs.
 */
export interface BandLinePoint extends LineSeriesPoint, HoverRows {
  /** The category whose slot this point sits in (the band's label). */
  readonly category: string;
  /**
   * THE X CELL AS THE ROW HOLDS IT, when the label is not it — `true` under
   * the slot `"true"`, `63` under the slot `"63"`. A band's labels are
   * `String(cell)` all the way down, and a clause carries the COLUMN's own
   * value, so this is what the drag and the tap land (`../primitives/slotValues.ts`,
   * the one owner). Absent = the label IS the value, which is every band over
   * a string column and keeps that band byte-identical.
   */
  readonly cell?: unknown;
  readonly value: number;
}

/**
 * A point on a RUN OF NUMBERS: positioned at its own value on a linear axis.
 * WHY a third arm of one shape rather than a third component, and why `at`
 * rather than a second meaning for `date`: run-of-numbers versus run-of-dates
 * versus band is a property of the x COLUMN, and the honest way to carry that
 * is for the point to say which quantity it holds. A date that is really a
 * number cannot be told apart from a year (`Date.parse('107')` answers 0107
 * and `Date.parse('13')` answers nothing at all), so the two runs cannot share
 * one key.
 */
export interface NumericLinePoint extends LineSeriesPoint, HoverRows {
  /** Where this point sits on the axis — the x column's own number. */
  readonly at: number;
  readonly value: number;
}

/** One point of the line, on a date, on a number or in a category — discriminated on which it carries, never by a prop. */
export type LinePoint = DatedLinePoint | BandLinePoint | NumericLinePoint;

export interface VizLineProps extends LineDotOptions {
  /** Supplied measurements with fixed field bindings. Omit to use normal encoding controls. */
  readonly measurement?: import('../measurement.js').ChartMeasurement;
  /** Pick neighbors of a drawn dot. Series selection, when active, owns the tap instead. */
  readonly nearby?: NearbyInput;
  /** Pick and highlight the original value of the bound colour field. */
  readonly selectSeries?: boolean;
  /** Source of pre-grouped series. Used for context only when encoding.color is absent. */
  readonly seriesField?: string;
  /** Show the names of plotted series beside their last drawn ends when space permits. */
  readonly endLabels?: boolean;
  /** Show only these series names in the legend, or hide the key entirely. */
  readonly legend?: LineLegend;
  /** The chart's accessible name — the chart text layer's `altShort` lands here; absent = the chart names itself from its bindings. */
  readonly ariaLabel?: string;
  /** Authoritative folded reading, or false when the containing frame draws the note. Absent: original drawn date strings. */
  readonly dateOrder?: DateOrderReading | false;
  readonly viewId?: string;
  /** Filtered points. Raw rows use the mean per x and series. A supplied measurement requires one value per x and series. */
  readonly data: readonly LinePoint[];
  /** The DATA field the time axis encodes (also the brush emit field) — a default, overridden by `encoding.x`. */
  readonly dateField?: string;
  /** The DATA field the y axis encodes — a default, overridden by `encoding.y`. */
  readonly valueField?: string;
  readonly xLabel?: string;
  readonly yLabel?: string;
  /**
   * Display a dated x tick and point tooltip in the host's chosen time format.
   * By default a time axis uses UTC dates or times at the visible precision.
   * A point shows its original timestamp including the zone, or UTC for
   * timestamps without a zone. Use compact labels that fit the chart width.
   * Formatting never changes positions, date identities or brush emissions;
   * category/band labels keep their literal names. It is handed a date as the
   * data or the record holds it, and nothing else: where the range in force
   * says the moment a date with no time is compared as, that moment follows
   * the formatter's words (`31 May 00:00 UTC`), added by the library.
   */
  readonly formatDate?: (iso: string) => string;
  readonly colorOf?: (series: string | undefined) => string;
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
  /**
   * The clause-addressable crossfilter selection — read for the view's
   * OWN live clause, in the one form the x it stands on can draw:
   *
   *   - on a BAND, which slots its match/point holds, outlined on their points
   *     (`selectedSet`/`markClass`, `VizBar`'s own two);
   *   - on a RUN OF NUMBERS, which points its own INTERVAL contains
   *     (`selfSelectedInterval`, the one owner — the histogram's own law for
   *     the same clause).
   *
   * Either way it closes the brush's round trip: the clause a drag emits comes
   * back through the read door and the chart draws it over the SAME range it
   * selected.
   *
   * A RUN OF DATES reads nothing from it and is byte-identical with or without
   * the prop. Not because a date interval is unreadable — it is the same
   * clause one type along — but because that arm is PINNED byte-identical
   * (`VizLine.test.tsx`, the date-arm identity test): giving it the outline is
   * a change to a picture nothing asked to change. Recorded as owed, not as
   * law.
   */
  readonly selection?: RenderSelection;
  /** The host's hover and the `hover` verb (`./hover`): a point any of whose rows is hovered wears the outline, and a series' path is widened when any of its rows is; the pointer over a point says its rows, over a path (or focus on a series) the series' rows. */
  readonly hover?: HoverPort;
  /** The host's locate port (`../contract/locate.ts`): asked where an x or y value, a range, a box or a point (by a row id it is taken over) is on screen, the chart answers from its own scales. */
  readonly locate?: LocatePort;
  /** Read the values on drawn dots, named by position and series from this mount. */
  readonly screen?: MarkScreen;
  /**
   * Columns the x picker may treat as date-capable even when their REPORTED
   * type is not `'date'` (providers type ISO-8601 strings as `'string'` —
   * schema alone cannot see the values). Defaults to `[dateField]`: the one
   * column this chart can vouch for, because it is rendering its values as
   * dates right now.
   */
  readonly dateFields?: readonly string[];
  readonly onEmit?: (emission: ChartEmission) => void;
  readonly onReencode?: (viewId: string, channel: string, field: string) => void;
  /** Contract mode (`reencodeRequest`): an axis click asks the HOST instead of opening the built-in picker. */
  readonly onReencodeRequest?: (channel: string) => void;
  readonly width?: number;
  readonly height?: number;
  readonly className?: string;
  /**
   * Layer 4 `navigate`: the time window to SHOW, `[lo, hi]` as ISO dates or
   * epochs (either side null = open). Points outside are not drawn; nothing is
   * filtered — a viewport is not a data claim. Absent = the data's own extent.
   */
  readonly xDomain?: readonly [string | number | null, string | number | null];
  /**
   * THE FRAME'S SCALES (protocol 1.5): the domains to draw against instead of
   * this chart's own extent, so a layer of a frame sits on the shared scale —
   * `x` in EPOCH MILLISECONDS (this chart positions dates on a linear scale),
   * `y` in the value column's own units. Absent = the chart's own extent, and
   * every mark is byte-identical to the chart before the prop existed.
   *
   * NOT a viewport and NOT a filter: unlike {@link VizLineProps.xDomain} it
   * drops no point — a domain says what the axis MEANS, and the points outside
   * it are simply drawn outside it.
   *
   * `transform` (protocol 1.6) is honoured on y, and on x when the x is a run
   * of NUMBERS. A date has no logarithm and a band has no scale, so there
   * `transform.x` is ignored. A value a logarithm cannot place (zero or below)
   * has no position, so its point is not drawn and is counted in the chart's
   * accessible name and in the picture.
   *
   * `categories` — the frame's BAND ORDER — makes this chart's x a band (the
   * same field `VizBar` reads through `bandOrder`): every point sits at its
   * slot's centre in that order, and a bar's slot and this line's point for one
   * category are ONE x (`bandCentre`, the one slot geometry). A run's `x` is not
   * read on a band, and a band's `categories` is not read on a run.
   */
  readonly domain?: ChartDomain;
  /**
   * Draw this chart's own axes (lines, ticks and the interactive axis labels).
   * Default `true`. `false` while the FRAME draws one merged guide for the
   * whole stack — including the re-encode affordance, which is the axis label.
   * `'y'`: ONLY the y axis — this chart's y is its own scale on a frame whose
   * x is the frame's, drawn once by the frame (`VizFrame`, the two-axis
   * figure); the x axis, its ticks and its label are the frame's to draw.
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
   * reference such as `var(--vzf-scale-left)`). This chart's OWN y axis — its
   * line, its ticks and its label — is drawn in it, and so are its marks WHEN
   * THEY ARE UNSPLIT: a chart split into series by `colorOf` keeps its series
   * colours, because identity is never colour-alone and a scale may not take a
   * hue that already names something. Absent = the ink token and
   * `var(--vzf-brand)`, byte-identical to this chart before the prop existed.
   */
  readonly scaleHue?: string;
  /**
   * How the points are drawn when there are many (`./markLayers`): past
   * `WHOLE_DRAW_MARKS` points they are drawn in slices through the frame
   * scheduler, and the chart says how far it has come. Absent = the defaults.
   * The points are memoised on `data`, the bound fields and labels, the size,
   * `domain`, `dots`, `formatDate` and the colours `colorOf` answers, so hand
   * the same `data` array and the same `formatDate` function for the same
   * picture: a new one is a new picture, drawn again from its first slice.
   */
  readonly draw?: MarkDrawOptions;
  /**
   * THE WINDOW: the range of x to show on a run of numbers or dates (`ViewInfo.window`, `./window`). The
   * lines and dots outside it are clipped at the plot's edge, never dropped, and the value axis keeps its
   * span (a window on y is said as not drawn). While one is drawn the chart says what it shows (and when
   * no point falls inside), with a reset control when `onWindow` is given. A band has no window. Absent =
   * the whole range, byte-identical. (`xDomain` above is older: it DROPS the points outside it.)
   */
  readonly window?: ChartWindow;
  /** Why a recorded window is not applied (`ViewInfo.windowNote`): said on screen beside the window's words. */
  readonly windowNote?: string;
  /**
   * Record a window: the whole window the chart should show next (`{}` = the whole range). The host lands it
   * (`navigate`). Numbers, dates and timestamps support zoom on x using the wheel,
   * pinch, Shift drag and keys. Date and timestamp windows record UTC ISO bounds.
   * Calendar dates need two distinct days. Bands cannot zoom. The picture stays until a returned promise
   * settles, and the chart says meanwhile that the window is not recorded yet; then the record is drawn.
   */
  readonly onWindow?: (window: ChartWindow) => unknown;
  /**
   * WHY A CHART WITH NO POINT IS EMPTY: the count a marks door gave for the rows it drew nothing for
   * (`lineMarks(…).undrawn`). Read only while no point is drawn, to say "every row is filtered out" or the
   * door's own sentence instead of "no rows" (`../primitives/nothingDrawn.tsx`).
   */
  readonly undrawn?: UndrawnRows;
}
