/**
 * `<VizLine>` — a responsive SVG series (mean of a numeric column per x
 * bucket, optionally split into coloured series) with a horizontal BRUSH.
 *
 * THREE KINDS OF X, AND THE KIND DECIDES THE CLAUSE (see `xKindOf`, the one
 * owner of "which x am I on"): a RUN OF DATES emits an interval of ISO dates,
 * a RUN OF NUMBERS emits an interval of NUMBERS, and a BAND emits the match
 * its slots speak. An interval addresses the axis it was drawn on or the
 * gesture is decoration.
 * Controlled like its siblings: the consumer passes the (already
 * crossfiltered) raw points and the chart renders them — its own line
 * recomputes under other views' selections because the CONSUMER recomputes
 * `data`, exactly the {@link VizBar} pattern.
 *
 * AGGREGATION (design call): the chart takes RAW points and draws the MEAN of
 * `value` per distinct `date` (per series). Raw multi-row-per-date data would
 * zigzag vertically (several y at one x) and a per-bucket SUM would conflate a
 * crossfilter's row-count effect with magnitude; the mean keeps y in data
 * units and lets the line's SHAPE change honestly under selections. The
 * bucket is the data's own date granularity — the chart never invents a
 * coarser bucketing.
 *
 * A RUN OVER NUMBERS EMITS NUMBERS — the numeric arm, and the defect that
 * bought it. On a consumer's page two line charts invited a drag over a
 * residue-number axis. The brush DREW, the gesture FIRED, and nothing
 * happened: 162 marks before the drag and 162 after, with the session's own
 * refusal ledger climbing once per drag (3 at boot, 4 after one). The cause
 * was HERE: this chart positioned every run through `epochOf` — date
 * semantics — and snapped each endpoint to the nearest distinct data DATE, so
 * a numeric axis was handed a clause of date-shaped STRINGS, which a numeric
 * column cannot answer.
 *
 * THE EARLIER RECORDED CAUSE WAS WRONG, twice: two briefs before this one said
 * the x was a BAND and the band brush was built on that reading. The band arm
 * below earns its place (it shipped law 13's door and the `declared-delivered`
 * conformance step) but it never addressed this, and it is recorded here
 * because a wrong recorded cause is worse than none — the next reader builds
 * on it. What a numbers axis was actually doing before this arm, measured over
 * residues 1…241 through `Date.parse`: 1–12 landed in the twelve months of
 * 2001, 13–31 were UNPARSEABLE and silently dropped (19 residues gone from the
 * picture), 32–68 became 2032–2068, 69–99 became 1969–1999 and 100–241 became
 * the years 0100–0241 — four blocks in the wrong order, so residue 107 was
 * drawn to the LEFT of residue 99. The line a reader was reading was not the
 * data's shape at all.
 *
 * Its three rules, each of them a test. THE BOUNDS ARE THE AXIS'S, NOT THE
 * MARKS': a numeric drag emits the span the pointer COVERED — the scale's
 * inverse of each end (`pointerValue`: the axis's own end where the pointer was
 * held at the plot's edge), never snapped to a mark and never rounded. The date arm
 * snaps because its rail is STRINGS (an invented ISO string can be a format
 * the column never uses, and lexicographic order then disagrees with
 * chronology); numbers have no such hazard — the interval predicate compares
 * numerically — and a declared `bounds` lets a reader drag where no mark sits,
 * where snapping would move the clause to a distant mark, or collapse both
 * ends onto ONE mark: a clause the reader did not make. ORDER IS THE AXIS'S:
 * the bounds come back ascending whichever way the pointer went. EMPTY IS AN
 * ANSWER: a span that covers no data value emits NOTHING and says so
 * (`valuesCovered` + `noValuesCoveredNote`, the band arm's own shape, its own
 * words). A TAP clears, exactly as on a run of dates — the brush primitive's
 * default arm, untouched: a band's tap selects a SLOT because a slot is a
 * tiled target a drag alone could barely reach, and a run has no tiles, so the
 * nearest-mark guess would be the very clause the bounds rule refuses.
 *
 * AND IT ROUND-TRIPS: the numeric interval comes back through the read door
 * and this chart outlines the points inside it (`selfSelectedInterval`, the
 * one owner — the histogram's own law for the same clause).
 *
 * BRUSH → EMISSION on a run of DATES (design call): dates are ISO-8601 STRINGS and the brush
 * emits `{ rawValue: [startISO, endISO], encoding: { kind: 'interval', field } }`
 * with bounds SNAPPED to the data's own date values (nearest distinct date per
 * endpoint) — the emitted strings are actual column values, so the string
 * interval predicate (src/data, lexicographic == chronological for ISO-8601)
 * compares formats that always agree. A sub-4px drag clears (null interval),
 * matching {@link VizScatter}. `src/selection/emission.ts`'s `ChartEmission` types the
 * interval tuple numerically (it predates date intervals); the ISO pair rides
 * the same rail via one documented cast — the src/data seam (`IntervalClause`)
 * types and evaluates `[string, string]` correctly.
 *
 * A ZERO GUIDE ON THE VALUE AXIS (`ChartDomain.zeroGuide.y`, law 12), when the
 * chart is told to draw one: a difference, a log ratio or a z-score over time
 * crosses zero and the SIGN is the reading. Its x takes none — a run of dates
 * has no zero a sign is read from and a band of categories has none at all —
 * which is the same channel the logarithm is honoured on here, for the same
 * reason.
 *
 * Axis labels open the {@link EncodingPicker}: x offers DATE-capable columns
 * AND category columns (a string or a boolean — the band arm below), y only
 * numeric ones — disabled-with-reason via {@link lineCompat}.
 *
 * A LINE ON A BAND (the same component, a second arm of {@link LinePoint}):
 * band versus run is a property of the x COLUMN, not of the mark. A point may
 * carry a `category` instead of a `date`, and when the chart is handed a band
 * order (`domain.categories`, the frame's fold) or its points carry categories,
 * its x IS a band: each point sits at its slot's CENTRE in the band's order
 * (`bandOrder` — a category the order did not name is appended, never
 * dropped), the segments between are connectors drawn in slot order, and they
 * claim nothing between slots, because on a band there is no between — a slot
 * with no point is a GAP, and the segments on either side stop at their own
 * points (a line does not invent a value for an empty slot). The axis is the
 * band's labels, fitted the way a bar chart fits its own (`fitTick`). Ticks,
 * padding and the logarithm are y's business only; a band has none of them.
 * The navigate window is a run's: a band has no between to window.
 *
 * A BAND IS A RANGE TOO (law 13) — the BAND BRUSH. Dragging across slots is a
 * meaningful gesture and this chart draws it, on a band exactly as on a run;
 * only the CLAUSE differs, because an interval has no meaning on a band (the
 * string interval predicate compares lexicographically, not in slot order). A
 * drag selects THE SLOTS WHOSE POINTS IT CROSSES — `slotsCovered`
 * (`../primitives/scales.ts`, the one owner of that question, which reads the
 * same `bandCentre` the points are drawn at) — and lands them as the MATCH a
 * band already speaks (`matchEmission`), which is the very clause `VizBar`'s
 * own drag over one band lands, so two charts over one band cannot mean two
 * different things. The order is the BAND'S (`bandOrder`), so a right-to-left
 * drag and a left-to-right one over the same slots are one selection. A drag
 * that crosses no point selects nothing and SAYS SO (`noSlotsCoveredNote`,
 * announced) rather than emitting an empty keep-list.
 *
 * A MARK A READER IS MEANT TO PRESS MUST BE REACHABLE — the sub-4px release (the
 * brush's TAP arm) SELECTS THE SLOT UNDER THE POINTER on a band (`tapSlot`),
 * landing the clause `VizBar`'s own click lands (`clickEmission` against this
 * view's live set). It used to release the match, which left a 5px slot
 * reachable by nothing but a drag; the release now lives where every other
 * chart puts it — click the selected slot AGAIN and it clears. No geometry
 * moved for it: a band line's hit surface is the svg-level brush, whose slots
 * TILE the plot, so the slot IS the target and two targets can never overlap.
 * What a narrow slot cannot promise is WHICH slot a press lands in, and that
 * the chart says out loud (`crowdedMarksNote`) instead of pretending.
 *
 * ITS POINTS ARE THREE DRAWINGS (`./markLayers`): all the points (each
 * series' path and its dots), memoised on the data, the encoding and the
 * plot's size; the view's own selection laid on the dots, decided again only
 * when the selection changes; and the hover laid on the dots and on each
 * series' path from an index of row ids. Past `WHOLE_DRAW_MARKS` points the
 * first drawing is done in slices through the frame scheduler, series by
 * series: each slice adds its dots and the stretch of path that reaches them,
 * and the chart says how far it has come until its last point is in.
 */
import { lineXMissing, lineSections } from './positions/line.js';
import { missingPosition } from './positions/missing.js';

import type { TitledColumn } from 'vizfootprint/def';
import { FrameLegendActions, useSeriesControls } from './lineSelection/controls.js';
import { forField } from './lineSelection/selection.js';
import type { LineSeriesPoint } from './lineSelection/identity.js';
import { LineEndLabels, lineEndLabels } from './lineEnds/labels.js';
import { markerPoints, type LineDotOptions } from './lineDots/markers.js';
import { LegendBand, layoutLegend } from './legend/index.js';
import { legendNames, lineColor, type LineLegend } from './lineLegend/series.js';
import { useMarkWarnings } from './frameWarnings/markWarnings.js';
import { MarginNotes, noteRoom } from './frameWarnings/MarginNotes.js';
import { drawYTarget, useFrameYFormat, withYTarget } from '../primitives/yTarget.js';
import { useCallback, useContext, useMemo, useRef } from 'react';
import { circleBox, circleHolds, dateValue, findMark, namesRow, topmostAt, usePlotLocator } from './locate/index.js';
import type { LocatePort, MarkScreen } from '../contract/locate.js';
import { useMarkScreen, markOutline } from './markScreen.js';
import { DrawingNote, MarkSlices, PathSlices, drawingName, evenSlices, pathPieces, useDrawEnd, useMarkDraw, useSliceHovers, useSliceSelections, type MarkBuilder, type MarkDrawOptions, type PathBuilder } from './markLayers/index.js';
import type { ChartEmission } from 'vizfootprint/selection';
import type { ColumnView, ViewEncoding, FitView } from '../adapter/types.js';
import type { RenderSelection } from '../contract/types.js';
import { extentFor, labelsFit, pointerValue, roundTicksThatFit, ticksThatFit, TICK_SLANT_DROP, epochOf, dayOf, dateOfEpoch, domainOr, scaleFor, placeable, roomyExtent, logTicks, logTickLabel, excludedNote, noValueNote, undatedNote, type OutsideAsk, declaredOn, bandOrder, bandWidth, bandCentre, slotsCovered, slotAt, noSlotsCoveredNote, valuesCovered, noValuesCoveredNote, crowdedMarksNote, padOnSide, type ChartDomain, type AxisSide, type RoundTick } from '../primitives/scales.js';
import { fitTick } from './tickFit.js';
import { Axis, placeTicks, type AxisTick } from '../primitives/Axis.js';
import { AxisLabel } from '../primitives/AxisLabel.js';
import { axisTitleOf } from './axisTitle.js';
import { zeroGuideFor, zeroGuideRefusals } from '../primitives/zeroGuide.js';
import { useHorizontalBrush, BrushOverlay } from '../primitives/brush.js';
import { BrushBand } from '../primitives/brushAxis.js';
import { WindowClip, WindowKeys, WindowNote, useWindowGestures, windowSpan, windowWordsNow, zoomable, type ChartWindow, type WindowShown } from './window/index.js';
import { EmptyNote, nothingDrawn, ticksOn } from '../primitives/nothingDrawn.js';
import { undrawnWords } from '../contract/marks/words.js';
import { useChartDescription } from '../chartContext/useChartDescription.js';
import type { UndrawnRows } from '../contract/marks/types.js';
import { inForceOn, finiteBound, positionTest, type InForce } from '../primitives/rangeInForce.js';
import { valueOnScale, type BrushKeyOptions } from '../primitives/brushKeys.js';
import { matchEmission, clickEmission } from '../primitives/pointSelect.js';
import { slotValues, slotPress, noSlotValuesNote, type SlotRow } from '../primitives/slotValues.js';
import { selfSelectedInterval } from '../contract/selection.js';
import { markClass, selectedSet } from '../primitives/useSelection.js';
import { announce } from '../primitives/announce.js';
import { useReencodePicker } from '../primitives/reencode.js';
import { boundField } from './binding.js';
import { EncodingPicker } from './EncodingPicker.js';
import { distinctIds, hoverAttrs, hoverClass, hoverWords, joinedHover, markHover, namedWithHover, useHoverVoice, wholeHover, type DrawnMarks, type HoverPort, type HoverRows, type MarkHover } from './hover/index.js';
import { lineCompat } from './lineCompat.js';
import { ChartRefusal } from './refusal/ChartRefusal.js';
import { plotRoomRefusal } from './refusal/plotRoom.js';
import { useViewRoom } from './refusal/viewRoom.js';
export { lineCompat } from './lineCompat.js';
import { lineDateOrder, dateOrderNote, dateOrderLayout, DateOrderNotes, DateOrderRefusal, type DateOrderReading } from '../dateOrder/index.js';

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
  /** Pick and highlight the original value of the bound colour field. */
  readonly selectSeries?: boolean;
  /** Source of pre-grouped series. Used for context only when encoding.color is absent. */
  readonly seriesField?: string;
  /** Show the names of plotted series beside their last drawn ends when space permits. */
  readonly endLabels?: boolean;
  /** Show only these series names in the legend, or hide the key entirely. */
  readonly legend?: LineLegend;
  /** The chart's accessible name — the prose plane's `altShort` lands here; absent = the chart names itself from its bindings. */
  readonly ariaLabel?: string;
  /** Authoritative folded reading, or false when the containing frame draws the note. Absent: original drawn date strings. */
  readonly dateOrder?: DateOrderReading | false;
  readonly viewId?: string;
  /** RAW points, already crossfiltered by the consumer — the chart aggregates (mean per date — or per category, on a band — per series). */
  readonly data: readonly LinePoint[];
  /** The DATA field the time axis encodes (also the brush emit field) — a default, overridden by `encoding.x`. */
  readonly dateField?: string;
  /** The DATA field the y axis encodes — a default, overridden by `encoding.y`. */
  readonly valueField?: string;
  readonly xLabel?: string;
  readonly yLabel?: string;
  /**
   * Display a dated x tick and point tooltip in the host's chosen time format.
   * Default: the UTC day of the moment the date names (`dayOf`), the same day in
   * every zone. Use compact labels that fit the chart width. The day in the
   * string it is handed is a UTC day: a formatter that renders in the reader's
   * own zone may show the day before or after (`2020-01-05T02:00:00Z` is
   * 4 January in Los Angeles).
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
   * The clause-addressable crossfilter selection (RP-1) — read for the view's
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
  /** Read means on drawn dots, named by their position and series from this mount. */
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
  /** Contract mode (RP-1 `reencodeRequest`): an axis click asks the HOST instead of opening the built-in picker. */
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
   * (`navigate`). Given, a run of NUMBERS takes a person's zoom on x (`./window`, "Gestures": Ctrl or ⌘ with the
   * wheel, a pinch, a drag with Shift held, keys) and calls this ONCE per gesture, when it ends; a
   * run of dates and a band take none. A promise it returns is awaited: the gesture's picture stays until it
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

/** The slices a chart is drawn in when it is told nothing else. */
const DEFAULT_SLICES = evenSlices();
/** What the view's own clause lays on a point, by its code (`MarkLook.selection`): nothing, the outline of a kept value, the outline of an excluded one (`markClass`). */
const OUTLINES = ['', ' vzf-selected', ' vzf-excluded'];
/** The hover of a series nobody hovers and nobody listens to: it says and shows nothing. */
const UNHOVERED = markHover(undefined);

/** A band point carries a category, a dated one a date — the discriminant is what the point was given, never a prop. */
function isBandPoint(p: LinePoint): p is BandLinePoint {
  return 'category' in p;
}

/** …and a point on a run of NUMBERS carries the number it sits at — the third arm of the same discriminant. */
function isNumericPoint(p: LinePoint): p is NumericLinePoint {
  return 'at' in p;
}

/** The x KEY a point is bucketed under: its category on a band, its number's own text on a numeric run, its ISO date on a run of dates. */
function keyOf(p: LinePoint): string {
  if (isBandPoint(p)) return p.category;
  return isNumericPoint(p) ? String(p.at) : p.date;
}

/**
 * ONE POINT AS THE SLOT OWNER READS IT — its key (the slot it is drawn under)
 * and the CELL its column holds there, handed to `slotValues`/`slotPress`
 * (`../primitives/slotValues.ts`, the one owner of what a slot's name stands
 * for). A dated point offers no cell because its ISO string IS its value; a
 * NUMERIC point handed to a band offers `at` — which is the whole first-party
 * shape of this defect, since `xKindOf` lets a band win over the points' own
 * quantity and `keyOf` then names that slot `String(p.at)`.
 */
function slotRowOf(p: LinePoint): SlotRow {
  if (isBandPoint(p)) return { name: p.category, cell: p.cell };
  return isNumericPoint(p) ? { name: String(p.at), cell: p.at } : { name: p.date };
}

/**
 * WHERE A POINT SITS ON A RUN, or null when this axis cannot place it: the
 * EPOCH of its date, or the number itself. One owner, asked by the navigate
 * window and by the run's geometry alike, so the two can never disagree about
 * which points exist — and the reason the two runs are ONE arm with two
 * readers rather than two geometries.
 */
export function runPositionOf(p: LinePoint): number | null {
  if (!isNumericPoint(p)) return epochOf(keyOf(p));
  return Number.isFinite(p.at) ? p.at : null;
}

/** WHICH X THIS CHART IS ON — three answers, one owner. */
type XKind = 'band' | 'numbers' | 'dates';

/**
 * THE ONE OWNER OF "WHAT KIND IS THIS AXIS" for this chart's own positioning,
 * and it reads only what the chart was HANDED — the band order a frame merged
 * (or a point carrying a category, through {@link bandOf}) and then the points
 * themselves. Never a prop: the x column's type is a fact the definition and
 * the fold already carry (`frameScaleOf`, `src/encoding/frame.ts`), and a prop
 * would be a second owner that could disagree with them (`ui/src/contract/README.md`
 * records that refusal by name).
 *
 * A BAND WINS, because a band is an order a frame declared and the points'
 * own quantity cannot outvote it — a number handed to a band becomes a slot
 * named by its number, exactly as a date does. Otherwise ONE numeric point
 * makes the axis numbers, which is `bandOf`'s own `some` discipline: a mixed
 * bag has to land on one axis, and the run that can place a number is the
 * only one that can place it honestly.
 */
function xKindOf(band: readonly string[] | undefined, data: readonly LinePoint[]): XKind {
  if (band !== undefined) return 'band';
  return data.some(isNumericPoint) ? 'numbers' : 'dates';
}

/**
 * One position along x: its key, and `at` — the EPOCH of a date (placed through
 * the linear scale) or the SLOT INDEX of a category (placed at `bandCentre`).
 * One number in both arms so that ordering, adjacency and placement read it the
 * same way and never ask which kind of x they are on.
 */
interface XPosition {
  readonly key: string;
  readonly at: number;
}

interface SeriesPoint extends XPosition {
  readonly section: number;
  readonly mean: number;
  readonly n: number;
  /** The rows this mean is taken over, one entry per row that listed its id (`./hover`); `n` counts them all. */
  readonly ids: readonly (string | undefined)[];
}

interface SeriesGeom {
  readonly name: string | undefined;
  /** Mean value per position this series has a bucket for, in position order. */
  readonly points: readonly SeriesPoint[];
}

/**
 * The band this chart stands on, or `undefined` for a run of dates: the frame's
 * order first, then every key the points carry that it does not name
 * (`bandOrder` — nothing is dropped, a dated point handed to a band becomes a
 * slot named by its date). A band exists when the frame handed one OR any
 * point carries a category; with neither, x is the run it always was.
 */
function bandOf(given: readonly string[] | undefined, data: readonly LinePoint[]): readonly string[] | undefined {
  if (given === undefined && !data.some(isBandPoint)) return undefined;
  return bandOrder(given, [...new Set(data.filter((p) => !lineXMissing(p)).map(keyOf))]);
}

/** A missing x ends one section. Equal x values share a mean only inside that section. */
const sectionKey = (section: number, key: string): string => JSON.stringify([section, key]);
interface Bucket { key: string; sum: number; n: number; ids: (string | undefined)[]; section: number }
function bucketise(data: readonly LinePoint[]): Map<string | undefined, Map<string, Bucket>> {
  const bySeries = new Map<string | undefined, Map<string, Bucket>>();
  const sections = lineSections();
  for (const p of data) {
    const section = sections(p);
    if (section === undefined) continue;
    let buckets = bySeries.get(p.series);
    if (!buckets) {
      buckets = new Map();
      bySeries.set(p.series, buckets);
    }
    const key = keyOf(p);
    const id = sectionKey(section, key);
    const b = buckets.get(id) ?? { key, sum: 0, n: 0, ids: [], section };
    buckets.set(id, b);
    // a value with no place (missing, or not a finite number) draws nothing and is no part of a mean (never
    // averaged in as 0 or NaN); it is counted by the chart (`valueWords`) and said in the doors' words. Its
    // position stays, with no mean where it holds no other value, so the line breaks there (d3's `line.defined`)
    if (!Number.isFinite(p.value)) continue;
    b.sum += p.value;
    b.n += 1;
    b.ids.push(...(p.rowIds ?? []));
  }
  return bySeries;
}

/** Mean per (series, position): each series' points in position order, only where it has a bucket. */
function seriesOf(data: readonly LinePoint[], positions: readonly XPosition[]): SeriesGeom[] {
  const byKey = new Map(positions.map(pos => [pos.key, pos]));
  return [...bucketise(data)].map(([name, buckets]) => ({
    name,
    points: [...buckets.values()].flatMap((b) => {
      const pos = byKey.get(b.key);
      return pos ? [{ ...pos, mean: b.n ? b.sum / b.n : Number.NaN, n: b.n, ids: b.ids, section: b.section }] : [];
    }).sort((a, b) => a.section - b.section || a.at - b.at),
  }));
}

/**
 * A RUN's geometry — dates or numbers, ONE arm: every distinct POSITIONABLE x
 * in the axis's own order, and the series over exactly those points. A value
 * the axis cannot place is skipped and never guessed (an unparseable date, a
 * number that is not finite) — which is the date arm's own law, now asked
 * through {@link runPositionOf} so a numeric run keeps it for free.
 */
function runGeometry(data: readonly LinePoint[]): { series: SeriesGeom[]; positions: XPosition[] } {
  const placed = data.filter((p) => runPositionOf(p) !== null);
  const ats = new Map<string, number>();
  for (const p of placed) ats.set(keyOf(p), runPositionOf(p)!);
  const positions = [...ats.entries()].map(([key, at]) => ({ key, at })).sort((a, b) => a.at - b.at);
  return { series: seriesOf(data, positions), positions };
}

/** A BAND's geometry: one position per slot, in the band's order, and the series over those slots. */
function bandGeometry(data: readonly LinePoint[], band: readonly string[]): { series: SeriesGeom[]; positions: XPosition[] } {
  const positions = band.map((key, at) => ({ key, at }));
  return { series: seriesOf(data, positions), positions };
}

/**
 * THE RUNS OF ONE SERIES' PATH. On a run of dates every consecutive pair
 * connects — the line joins the data dates it has, as it always did. On a band a
 * slot with no point is a GAP: the segments on either side stop at their own
 * points, because a line does not invent a value for an empty slot, and on a
 * band there is no between for a connector to claim. `adjacent` is that law,
 * spelled by the caller for the x it is on.
 */
function segmentsOf(points: readonly SeriesPoint[], adjacent: (a: SeriesPoint, b: SeriesPoint) => boolean): readonly (readonly SeriesPoint[])[] {
  const out: SeriesPoint[][] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (last !== undefined && adjacent(last[last.length - 1]!, p)) last.push(p);
    else out.push([p]);
  }
  return out;
}

/**
 * THE MARGIN BOX this chart draws inside — and its ONE owner. EXPORTED so a
 * frame can put this chart's plot box exactly where every other layer's is
 * (`VizFrame`): the frame offsets each layer by its own pad, so an alignment
 * computed there can never drift from the box drawn here.
 */
export const PAD = { l: 52, r: 18, t: 18, b: 44 };
/** Extra bottom room when a band label has to slant (the plot gives it up) — `VizBar`'s law, so a band line and a bar slant alike. */
const SLANT_PAD = 40;
/** Bottom pixels kept for the axis label, beneath the ticks. */
const AXIS_LABEL_ROOM = 24;
/** The plot height a slant may never take the chart below. */
const MIN_PLOT = 40;
export function VizLine(props: VizLineProps): JSX.Element {
  // the layout this chart is drawn inside, if any: a refusal names the host's size (`./refusal/viewRoom.tsx`)
  const view = useViewRoom();
  const frameFormat = useFrameYFormat();
  const {
    viewId = 'line',
    data,
    colorOf,
    columns = [],
    fits,
    encoding = {},
    dateFields,
    onEmit,
    onReencode,
    onReencodeRequest,
    width = 520,
    height = 340,
  } = props;
  // ONE binding per channel — the session's when it named one, this chart's own
  // field prop otherwise; label, accessible name, tooltip and emit all use these.
  const dateField = boundField(encoding, 'x', props.dateField ?? 'date');
  const valueField = boundField(encoding, 'y', props.valueField ?? 'value');
  // a declared label and unit title the axis ("Mass (kg)"); with none, the field as always
  const xTitle = axisTitleOf(dateField, columns, props.xLabel, props.fieldLabels);
  const yTitle = axisTitleOf(valueField, columns, props.yLabel, props.fieldLabels);
  const xLabel = xTitle.text;
  const yLabel = yTitle.text;
  const formatDate = props.formatDate ?? dayOf;

  // WHICH X THIS CHART DRAWS — a band or a run — read off what it was handed (the frame's band order, or
  // points that carry a category) and never off a prop: the x column's type is a fact the definition and
  // the fold already carry, and a prop would be a second owner that could disagree with them.
  const givenBand = props.domain?.categories;
  const band = useMemo(() => bandOf(givenBand, data), [givenBand, data]);
  // …and WHICH x that makes this: a band, a run of numbers or a run of dates (`xKindOf`, the one owner
  // — every branch below reads this one answer and none of them re-derives it)
  const kind = useMemo(() => xKindOf(band, data), [band, data]);
  // WHAT THIS CHART'S SLOTS STAND FOR — its own rows as the one owner of that question reads them
  // (`slotRowOf` → `slotValues`/`slotPress`), folded once per data change and asked by BOTH band
  // gestures below, so a drag and a tap over one slot can never name two different values.
  const slotRows = useMemo(() => data.map(slotRowOf), [data]);
  const xDomain = props.xDomain;
  // the navigate window: keep only the points inside it — drawn extent follows the window, the data stays whole.
  // A TIME window, so a band (no between to window) keeps every point.
  // A DATE THIS AXIS CANNOT PLACE IS COUNTED AND SAID, never drawn as a guess: a dated point whose text names
  // no moment by the one reader of a date cell (`runPositionOf` → `epochOf`), such as `Jan 5 2020`. Counted
  // off every point the chart was given, window or not, so the picture never loses one quietly. A point whose
  // x cell is MISSING (`null` / `undefined`, handed beside its text as `cell`) is not a date it cannot read: it is
  // counted apart, in the doors' words, "no value to draw".
  const { undated, noValue } = useMemo(() => {
    const counts = { undated: 0, noValue: 0 };
    for (const p of data) {
      if (lineXMissing(p)) counts.noValue++;
      else if (band === undefined && kind === 'dates' && runPositionOf(p) === null) counts.undated++;
    }
    return counts;
  }, [data, band, kind]);
  // …and a point whose x IS placed but whose VALUE is missing or not a finite number draws nothing either: counted
  // off every point given, as the x's are, and said in ONE sentence in the doors' words with one noun ("rows")
  const valueWords = useMemo(() => {
    const counts = { filtered: 0, noValue: 0, notANumber: 0, outside: 0 };
    for (const p of data) {
      if (lineXMissing(p) || (band === undefined && kind === 'dates' && runPositionOf(p) === null)) continue;
      if (missingPosition(p.value)) counts.noValue++;
      else if (!Number.isFinite(p.value)) counts.notANumber++;
    }
    return undrawnWords(counts, { takes: 'number' });
  }, [data, band, kind]);
  const scoped = useMemo(() => {
    if (xDomain === undefined || band !== undefined) return data;
    // A BOUND IS READ IN THE AXIS'S OWN QUANTITY — an epoch on a run of dates, the number itself on a
    // run of numbers — and a bound this axis cannot read leaves that side OPEN, which is the date arm's
    // own law (an unparseable ISO string has always answered `null` here) rather than a guess.
    const bound = (b: string | number | null): number | null =>
      kind === 'numbers' ? (Number.isFinite(b) ? (b as number) : null) : b === null ? null : typeof b === 'number' ? b : epochOf(b);
    const lo = bound(xDomain[0]);
    const hi = bound(xDomain[1]);
    return data.filter((p) => {
      const at = runPositionOf(p);
      return lineXMissing(p) || (at !== null && (lo === null || at >= lo) && (hi === null || at <= hi));
    });
  }, [data, xDomain, band, kind]);
  const { series: everySeries, positions: everyPosition } = useMemo(() => (band === undefined ? runGeometry(scoped) : bandGeometry(scoped, band)), [scoped, band]);
  // WHICH CURVE THE X AXIS IS DRAWN ON. Only a run of NUMBERS can take a logarithm: a date has none and
  // a band has no scale at all, so `transform.x` is read for numbers and ignored for the other two —
  // the same law ChartDomain keeps for a channel a chart has no quantitative scale for.
  const xKind = band === undefined && kind === 'numbers' ? props.domain?.transform?.x : undefined;
  // a point whose x the transform cannot place has NO position: it is left out of the picture AND out of
  // the extent, and counted with the means a logarithmic y cannot place (`excludedNote`, below).
  // Guarded on a logarithm, so a linear x filters nothing and keeps the arrays it was given.
  // (EVERYTHING HERE THAT WALKS THE DATA IS KEPT PER DATA, `useMemo`: a hover or a selection change
  // re-renders this chart, and a walk of a million points on each would be the redraw the layers exist to avoid)
  const series = useMemo(() => (xKind === 'log' ? everySeries.map((s) => ({ ...s, points: s.points.filter((p) => placeable(xKind, p.at)) })) : everySeries), [everySeries, xKind]);
  const positions = useMemo(() => (xKind === 'log' ? everyPosition.filter((p) => placeable(xKind, p.at)) : everyPosition), [everyPosition, xKind]);
  const compat = useMemo(() => lineCompat(dateFields ?? [dateField]), [dateFields, dateField]);

  // THE MARGIN THIS INSTANCE DRAWS INSIDE: `PAD` with its y-axis room on the side the axis stands
  // on (`padOnSide`, the one owner of that swap). With no side asked it IS `PAD`, so nothing moves.
  const sided = padOnSide(PAD, props.axisSide);
  // ON A BAND, x is the slot geometry every mark on a band shares (`bandWidth`/`bandCentre`, ../primitives/scales.ts):
  // a bar's slot and this line's point for one category are ONE x by construction. `at` is the slot index there.
  // Only the side margins bound it, so it is known before the top margin is.
  const slot = band === undefined ? 0 : bandWidth(sided.l, width - sided.r, band.length);
  // MARKS CLOSER TOGETHER THAN A POINTER CAN SEPARATE, said out loud. A tap reaches every slot however
  // narrow it is (`tapSlot` below), but WHICH slot a press lands in is the slot's own width: at 185
  // residues in a 940px pane that is under 5px, and a press a few pixels off lands on a NEIGHBOUR. So the
  // chart confesses it (`crowdedMarksNote`, ../primitives/scales.ts — the one owner of the words and of
  // the WCAG floor they name), in its accessible name and in the picture, in the same register it says a
  // value is not drawn. A RUN takes none: its x is a continuum with no slots to crowd, and its own gesture
  // is the interval brush — so a dated line is byte-identical to the chart before this packet (`notesAt`, below).
  // WHICH CURVE THE VALUE AXIS IS DRAWN ON (the x's is `xKind`, above).
  const yKind = props.domain?.transform?.y;
  // a mean the transform cannot place has NO position: it is left out of the picture AND out of the
  // extent, and COUNTED (`excludedNote`).
  // GUARDED ON A LOGARITHM and not on the key's presence: `'linear'` is the axis this chart already drew
  // (`ChartDomain.transform`'s own law), so a def that declares it out loud must filter nothing — and the
  // sentence this count is said in names a logarithm, so nothing else may be counted into it.
  const placed = useMemo(() => (yKind === 'log' ? series.map((s) => ({ ...s, points: s.points.filter((p) => p.n === 0 || placeable(yKind, p.mean)) })) : series), [series, yKind]);
  const allMeans = useMemo(() => placed.flatMap((s) => s.points), [placed]);
  // counted off EVERY point the chart was given, so one a logarithmic x left out is in the count too
  const excluded = everySeries.reduce((n, s) => n + s.points.length, 0) - allMeans.length;
  // THE POINTS IT PAINTS: a placed mean that is a number at a position that is one. With none, no axis is
  // ticked over a span the chart made up (`ticksOn`), and the chart says why it is empty (`nothingDrawn`)
  // Multiple readings can supply one mean. Count its contributing rows in the same pass so
  // a description never calls the other readings missing.
  const { painted, contributors } = useMemo(() => {
    let painted = 0;
    let contributors = 0;
    for (const p of allMeans) {
      if (Number.isFinite(p.mean) && Number.isFinite(p.at)) {
        painted++;
        contributors += p.n;
      }
    }
    return { painted, contributors };
  }, [allMeans]);
  // the chart's own room at each end is a share of the data's span (`roomyExtent`), which a LOGARITHMIC
  // axis takes none of; that helper is also log-aware about a chart with nothing placeable
  const ownY = useMemo(() => roomyExtent(allMeans, (p) => p.mean, yKind), [allMeans, yKind]);
  const [vlo, vhi] = domainOr(props.domain?.y, withYTarget(ownY, props.domain?.yTarget, yKind), yKind);
  // THE NOTES THIS CHART MAY DRAW ITSELF, decided before its plot is laid out — by the data and the spans
  // it was given, never by a pixel — so the top margin can make room for them on the first render. A zero
  // guide asked for and refused (`zeroGuideRefusals`; the guide itself is placed below, once the scale exists)
  const zeroAsk = { channel: 'y', asked: props.domain?.zeroGuide?.y, domain: [vlo, vhi] as const, ...(yKind === undefined ? {} : { transform: yKind }) };
  const zeroNotes = zeroGuideRefusals(zeroAsk);
  // …and the words for a mean outside the extent the value axis was DECLARED on (`outsideNotes`, the one
  // owner) — counted off the means this chart PLACED, so one a logarithm already excluded is not said twice
  // …and for a position outside the span the x axis was given (a run of numbers or dates; a band has no span)
  // (the asks are kept while the data and the spans they are judged against are the same, so what stands
  // outside is counted once per data and not on every hover — `useMarkWarnings` keeps the count per ask)
  const [givenX0, givenX1] = props.domain?.x ?? [];
  const [givenY0, givenY1] = props.domain?.y ?? [];
  const declaredX = declaredOn(props.domain, 'x');
  const declaredY = declaredOn(props.domain, 'y');
  const outsideAxes = useMemo((): OutsideAsk[] => [
    ...(band === undefined
      ? [{ channel: 'x', given: givenX0 === undefined || givenX1 === undefined ? undefined : [givenX0, givenX1] as const, values: positions.map((p) => p.at), noun: ['position', 'positions'] as const, ...(declaredX ? {} : { undeclared: true as const }), ...(xKind === undefined ? {} : { kind: xKind }), ...(kind === 'numbers' ? {} : { format: dateOfEpoch }) }]
      : []),
    { channel: 'y', given: givenY0 === undefined || givenY1 === undefined ? undefined : [givenY0, givenY1], values: allMeans.map((p) => p.mean), ...(yKind === undefined ? {} : { kind: yKind }), ...(declaredY ? {} : { undeclared: true as const }) },
  ], [band, positions, allMeans, givenX0, givenX1, givenY0, givenY1, declaredX, declaredY, xKind, yKind, kind]);
  // a draw of this chart that stopped short says so with its other notes, and takes its line like them (`./markLayers`)
  const drawEnd = useDrawEnd();
  /** The notices at a slot width: on a band the crowded-marks sentence comes and goes with the slots' width. */
  const notesAt = (slotWidth: number) => ({ excluded, undated, noValue, ...(valueWords === undefined ? {} : { undrawn: valueWords }), zero: zeroNotes, crowded: band === undefined ? '' : crowdedMarksNote(slotWidth), draw: drawEnd.words === undefined ? [] : [drawEnd.words] });
  const { excluded: unheld, undated: unplaced, noValue: missing, undrawn: valuesUndrawn, zero, outside, hasOutside, crowded, draw: stopped, groups, report, linesAt } = useMarkWarnings(outsideAxes, notesAt(slot));
  // kind has already ruled out band/numeric points: read the original cell, never a converted Date string.
  const dateNote = useMemo(() => kind === 'dates' ? dateOrderNote(props.dateOrder ?? lineDateOrder(undefined, scoped.map(p => 'cell' in p ? p.cell : (p as DatedLinePoint).date))) : undefined, [kind, props.dateOrder, scoped, dateField]);
  const dateWords = dateNote?.full ?? '';
  const names = legendNames(series.map(s => s.name), props.legend);
  const axes = props.axes ?? true;
  // WHICH AXES THIS CHART DRAWS: both (`true`), neither (`false` — the frame's merged guide), or its y
  // alone (`'y'` — its own scale on a frame whose x is drawn once by the frame). Two flags, so the
  // x-side markup below reads one word and the y-side another.
  const drawX = axes === true;
  const drawY = axes !== false;
  // A BAND'S LABELS: one tick per slot at its centre, flat when it fits its slot and slanted (with the plot
  // giving up SLANT_PAD, never below MIN_PLOT) when any does not — `VizBar`'s own law, through the same
  // `fitTick`. No ticks, no tick room: with `axes={false}` the guide is the FRAME's, and giving up plot for
  // labels this chart is not drawing would move its baseline off every other layer's. A run keeps PAD.b
  // exactly, so nothing about a dated line moves.
  // (with no point painted, a band's labels are drawn only where the host gave the categories)
  const bandLabels = drawX && band !== undefined && (painted > 0 || givenBand !== undefined) ? band : [];
  /**
   * THIS CHART'S MARGINS AT A SIZE — one function, so the chart draws by it and the room check finds the
   * size that draws by it (`./refusal/plotRoom.ts`). `room` is its notes' lines (`noteRoom`) and `slotWidth`
   * its band's slots at that width. The top margin grows only when this chart draws more than one note line
   * itself; the legend's rows and the date-order band stand below the notes; the slant takes its room from
   * the bottom, never below MIN_PLOT.
   */
  const layoutAt = (w: number, h: number, room: number, slotWidth: number) => {
    const margin = room === 0 ? sided : { ...sided, t: sided.t + room };
    const legend = layoutLegend(names.map(name => name ?? 'all'), w - margin.l - margin.r);
    const dateLayout = dateOrderLayout(dateNote ? [dateNote] : [], w - margin.l - margin.r, h - margin.t - margin.b - legend.height - MIN_PLOT);
    const pad = dateLayout.height === 0 ? margin : { ...margin, t: margin.t + dateLayout.height };
    // Visible legend entries sit ABOVE the plot: the band's rows are laid out first and the plot starts
    // below them, so a legend of nine regions cannot sit on top of nine spiky lines (identity is never colour-alone).
    const top = pad.t + legend.height;
    const slanted = bandLabels.some((name) => fitTick(name, slotWidth, 0).rotate);
    const padB = slanted ? Math.min(pad.b + SLANT_PAD, Math.max(pad.b, h - top - MIN_PLOT)) : pad.b;
    return { margin, legend, dateLayout, pad, top, padB };
  };
  const { margin, legend, dateLayout, pad, top, padB } = layoutAt(width, height, noteRoom(groups), slot);
  // the frame's domain when a frame gave one, this chart's own extent otherwise (../primitives/scales.ts)
  const ownX = useMemo(() => extentFor(positions, (d) => d.at, 0, xKind), [positions, xKind]);
  // THE WINDOW, when one is given and this run can draw it (`./window`): it replaces the span x is drawn on
  const recordedX = band === undefined ? windowSpan(props.window?.x, kind === 'numbers' ? 'numbers' : 'dates', xKind) : undefined;
  // the whole range x draws with no window: what a person's zoom is kept inside
  const wholeX = domainOr(props.domain?.x, ownX, xKind);
  // A PERSON'S ZOOM (`./window`, "Gestures"), on a run of numbers: drawn while the gesture runs, recorded once when it
  // ends. A band has no window, and a run of dates takes no gesture yet (its bounds would have to be written as dates)
  const zoomed = band === undefined && kind === 'numbers' ? zoomable('x', xKind, wholeX, recordedX) : [];
  const gestures = useWindowGestures({ channels: zoomed, windowed: props.window?.x !== undefined || props.window?.y !== undefined, onWindow: props.onWindow });
  const windowX = gestures.span('x', recordedX);
  const [elo, ehi] = windowX ?? wholeX;
  // a run of numbers is placed on the curve the frame declared (`scaleFor`, the one owner of the
  // logarithmic clamp); dates and an undeclared x are linear, as they always were
  const x = scaleFor(xKind)(elo, ehi, pad.l, width - pad.r);
  // WHERE THE Y AXIS STANDS: the plot edge on its side. `Axis` reads away from the plot on either side
  // and wears the hue its scale was handed (`scaleHue`), or nothing at all when no hue was handed.
  const yAxisX = props.axisSide === 'right' ? width - pad.r : pad.l;
  const tickRoom = Math.max(0, padB - TICK_SLANT_DROP - AXIS_LABEL_ROOM);
  const bottom = height - padB;
  const y = scaleFor(yKind)(vlo, vhi, bottom, top);

  /**
   * A DRAG OVER A RUN OF NUMBERS: the span the pointer covered, in the axis's own quantity — the
   * inverted pixels themselves, never snapped to a mark and never rounded (the header's argument: a
   * snap or an outward round claims a value the reader did not drag over). `null` when the span covers
   * no data value at all, which is the brush primitive's own NOTHING — the brush clears, no emission
   * fires, and the reader is told out loud rather than meeting silence or a clause no row can answer.
   */
  const numericSpan = (loPx: number, hiPx: number): [number, number] | null => {
    // the value under each end, as it is; a pointer held at an edge of the plot is the axis's own end,
    // exactly (`pointerValue`): the edge pixel's inverse can miss it in the last bit, and with it the
    // highest point of a drag across everything
    const lo = pointerValue(x, loPx);
    const hi = pointerValue(x, hiPx);
    if (valuesCovered(positions.map((d) => d.at), lo, hi).length === 0) {
      announce(noValuesCoveredNote());
      return null;
    }
    return [lo, hi];
  };

  /** The distinct data date NEAREST an epoch (positions are chronological on a run, monotone in their argument). */
  const snapToDate = (epoch: number): XPosition | null => {
    if (positions.length === 0) return null;
    let best = positions[0]!;
    for (const d of positions) {
      if (Math.abs(d.at - epoch) < Math.abs(best.at - epoch)) best = d;
    }
    return best;
  };

  // THE VIEW'S OWN SET — read for the band's outlines and for the POLARITY a band drag keeps (`VizBar` ·
  // `endRun` passes the same `set.exclude`: a drag inside an exclude-set removes from it, it never flips).
  // With no `selection` it is the empty keep-set, so `markClass` returns '' and a run is untouched.
  const colorField = encoding.color ?? props.seriesField;
  const seriesField = props.selectSeries ? encoding.color : undefined;
  const controls = useSeriesControls(seriesField, data, props.selection, onEmit);
  // THE VOICE. The dots are not all drawn by every render (`./markLayers`), and a series' ids are listed
  // only when it has to say them, so the voice is told how to ask for a mark (`DrawnMarks`): a dot it
  // holds, or a series the pointer or the focus lands on. The answer is set below, once the points and
  // the draw are known.
  const drawnMark = useRef<DrawnMarks | undefined>(undefined);
  const voice = useHoverVoice(props.hover, (mark) => drawnMark.current?.(mark));
  const frameLegend = useContext(FrameLegendActions);
  const inlineActions = props.selectSeries && names.length > 0 ? controls.legendActions(names) : undefined;
  const keyActions = frameLegend ?? inlineActions;
  // (the clause is read once per selection, so what it outlines is decided once per selection too)
  const selection = props.selection;
  const xSelection = useMemo(() => (seriesField === undefined ? selection : forField(selection, dateField)), [seriesField, selection, dateField]);
  const set = useMemo(() => selectedSet(undefined, xSelection), [xSelection]);
  // …AND THE RUN'S OWN LIVE INTERVAL, which closes the numeric arm's round trip: the clause a numeric
  // drag emitted comes back through the read door and the points inside it wear the outline
  // (`selfSelectedInterval`, the ONE owner of "what interval does this view itself hold" — the very
  // function `VizHistogram` reads for the same clause). A run of DATES asks for none, which is what
  // keeps that arm byte-identical with or without the prop.
  const ownSpan = useMemo(() => (kind === 'numbers' && xSelection !== undefined ? selfSelectedInterval(xSelection) : null), [kind, xSelection]);
  /**
   * LAYER 2, THE SELECTION (`./markLayers`). The outline a point earns from the view's OWN clause: its slot
   * on a band, its place in the interval on a numeric run, nothing on a run of dates. One code a point
   * (`OUTLINES`), decided again only when the clause or the data changes; `null` when it outlines nothing.
   */
  const outlineOf = useMemo(() => {
    if (band !== undefined) return set.values.length === 0 ? null : (mark: number): number => OUTLINES.indexOf(markClass(allMeans[mark]!.key, set));
    if (ownSpan === null) return null;
    // the range's own test (`positionTest`, the library's one owner of "is this value in the range"): an open
    // side claims everything on it, an end left out claims nothing at its value, and a bound that is not this
    // axis's own quantity claims NOTHING — so a string interval landed by someone else outlines no numeric point
    const holds = positionTest(ownSpan);
    return (mark: number): number => (holds(allMeans[mark]!.at) ? 1 : 0);
  }, [band, set, ownSpan, allMeans]);
  // A BAND DRAG IS A RUN OF SLOTS, NOT AN INTERVAL (law 13): the slots whose POINTS the drag crossed
  // (`slotsCovered`, the one owner), named in the BAND's order, landed as the match `VizBar` lands over the
  // same band. No slot crossed ⇒ NOTHING, said out loud — never an empty keep-list, which matches nothing.
  const selectSlots = (names: readonly string[], loPx: number, hiPx: number): ChartEmission | null => {
    const covered = slotsCovered(pad.l, width - pad.r, names.length, loPx, hiPx);
    if (covered.length === 0) {
      announce(noSlotsCoveredNote());
      return null;
    }
    // …AND A SLOT IS A NAME FOR A VALUE, so the clause carries what the ROWS hold under those slots
    // and never the labels they are drawn with (`slotValues`, the one owner — a band over a column of
    // numbers selects `63`, not `"63"`). On a band of strings the names ARE the values and nothing
    // moves. Every covered slot skipped ⇒ NOTHING, said out loud in the owner's own words: the rows
    // name no value there, and an empty keep-list would match everything's opposite — nothing at all.
    const values = slotValues(covered.map((at) => names[at]!), slotRows);
    if (values.length === 0) {
      announce(noSlotValuesNote());
      return null;
    }
    return matchEmission(dateField, values, set.exclude);
  };

  // A TAP ON A BAND SELECTS ITS SLOT. It used to RELEASE the match, which left a 5px slot reachable by
  // nothing but a drag — the measured defect: 185 residues across a 940px pane, and a browser driver
  // refused to click one as unstable. So a tap now lands the slot the pointer is inside (`slotAt`, the one
  // owner of that question — `VizBar` · `bandAt` asks it for the same pixel, so a bar's slot and this
  // line's slot can never be two different slots), spelled as the clause the BAR's own click lands
  // (`clickEmission` against this view's live set, byte for byte) — so two charts over one band cannot
  // mean two different things on the same gesture, and an exclude-set keeps its polarity here exactly as
  // it does under the drag. THE RELEASE IS STILL REACHABLE, in the place every other chart puts it:
  // clicking the SELECTED slot again clears it (`clickEmission` → `togglePointEmission`, the
  // click-again-clears arm `VizBar`'s click and the histogram's click-a-bucket-again both ride).
  const tapSlot = (names: readonly string[], px: number): void => {
    const at = slotAt(pad.l, width - pad.r, names.length, px);
    // NO SLOT AT ALL — a band a frame declared with no categories and no point to name one. Nothing was
    // pressed and there is nothing to release, so nothing is emitted: the same NOTHING an uncovered drag
    // lands, and never a fabricated clause.
    if (at < 0) return;
    // WHAT THAT SLOT STANDS FOR is the drag's own question asked for one slot (`slotPress` — literally
    // `slotValues` over a one-name list, so a press and a drag cannot read one band two ways). A slot
    // the rows name no value for, and a slot naming SEVERAL (a point addresses one), land nothing and
    // say why — never a clause spelled from the label, which is the defect this whole arm exists for.
    const pressed = slotPress(names[at]!, slotRows);
    if ('note' in pressed) {
      announce(pressed.note);
      return;
    }
    onEmit?.(clickEmission(dateField, pressed.value, set));
  };

  // drag→interval on the run — the brush primitive's completion discipline (a
  // sub-4px release clears, on BOTH runs: a run has no tiled target for a tap
  // to land in, so the nearest-mark guess is the clause the reader did not
  // make). WHICH interval is the axis's: the span covered on a run of NUMBERS
  // (`numericSpan`), and on a run of dates snap-to-data = the nearest DISTINCT
  // data date per endpoint, so the emitted bounds are actual column values (or
  // nothing). One `snap` slot, the kind picks the arm.
  // THE RANGE IN FORCE on a run: the view's own interval on its x field (`inForceOn`, the one owner), placed
  // as the points are — a date by its epoch, a number as itself — and said as the ticks say it. Read at every
  // render, so an act from anywhere is drawn and a drag is drawn only while it lasts. A BAND holds a match, not
  // a range: its outlined slots are its reading, and a drag over it is drawn only while it lasts.
  const inForce: InForce = band !== undefined ? { notes: [] } : inForceOn(xSelection, { x: {
    scale: x, kind: xKind, field: dateField, label: xLabel,
    read: (b) => (kind === 'numbers' ? finiteBound(b) : typeof b === 'string' ? epochOf(b) : null),
    // a date the axis cannot read is said as it was recorded: a caller's date formatter is never handed a non-date,
    // and never the words the range adds to an end (the owner of range words adds those after the formatter's)
    format: (b) => (kind === 'dates' && typeof b === 'string' && epochOf(b) !== null ? formatDate(b) : String(b)),
  } }, (field) => axisTitleOf(field, columns, undefined, props.fieldLabels).text);
  // THE KEYBOARD PATH to the same act (`../primitives/brushKeys.tsx`), stepping as the drag lands: a hundredth
  // of the drawn axis on a run of numbers (its bounds are the axis's, never snapped), one DATE on a run of dates
  // (a drag snaps to the data's own dates), one SLOT on a band (a drag selects the slots it crosses)
  // Only where a gesture can land an act (`onEmit`). A thumb says what the ticks say: a number as written
  // (the run's ticks are its own values), a date by `formatDate`, a slot by its name. A bound is said only once
  // the chart's own reading (`inForceOn` above) placed it, so it is a finite number or a date string here.
  // A date thumb's bound is the data's own date as written (`bound`), so a key lands the record's type, never an epoch.
  const across = { label: xLabel, crossStart: top, crossSpan: height - top - pad.b };
  const keyAxis: BrushKeyOptions = band !== undefined
    ? { ...across, stops: Array.from({ length: band.length + 1 }, (_, at) => pad.l + at * slot), valueAt: (px) => { const at = Math.max(0, slotAt(pad.l, width - pad.r, band.length, px)); return { now: at, text: band[at] ?? '' }; } }
    : kind === 'numbers'
      ? { ...across, valueAt: valueOnScale(x, xKind), say: (b) => ({ now: b as number, text: String(b) }) }
      : { ...across, stops: positions.map((p) => x(p.at)), valueAt: (px) => { const near = snapToDate(x.invert(px)); return near === null ? { now: x.invert(px), text: '', bound: dateOfEpoch(Math.round(x.invert(px))) } : { now: near.at, text: formatDate(near.key), bound: near.key }; }, say: (b) => ({ now: epochOf(b as string)!, text: formatDate(b as string) }) };
  const { svgRef, brush, handlers, edges: brushEdges, drop: dropBrush } = useHorizontalBrush({
    held: inForce.held?.x ?? null,
    ...(onEmit === undefined ? {} : { keys: keyAxis }),
    onMarkTap: seriesField === undefined ? undefined : controls.tap,
    plotLeft: pad.l,
    plotRight: width - pad.r,
    width,
    field: dateField,
    snap: kind === 'numbers' ? numericSpan : (loPx, hiPx) => {
      const lo = snapToDate(x.invert(loPx));
      const hi = snapToDate(x.invert(hiPx));
      // no dated rows at all — nothing to snap to; never fabricate an interval
      if (lo === null || hi === null) return null;
      // ISO strings on the interval rail: src/selection/emission.ts's ChartEmission tuple is
      // typed numerically (predates date intervals); src/data's IntervalClause
      // types + evaluates [string, string] — the documented cast, nowhere else.
      return [lo.key, hi.key] as unknown as [number, number];
    },
    // the two BAND arms, absent on a run so a dated line is byte-identical to the chart before law 13: the
    // drag lands its slots, and the sub-4px release SELECTS THE SLOT UNDER THE POINTER (`tapSlot` — the
    // reachability law; the brush's default tap arm is the run's cleared interval, a clause this x cannot
    // hold at all)
    ...(band === undefined ? {} : { select: (loPx: number, hiPx: number) => selectSlots(band, loPx, hiPx), onTap: (px: number): void => tapSlot(band, px) }),
    onEmit,
  });

  gestures.place(svgRef, { left: pad.l, right: width - pad.r, top, bottom, width, height });

  const { pickerChannel, openPicker, closePicker } = useReencodePicker(onReencodeRequest);

  // ≤3 ticks on a RUN (either kind): first (start-anchored), last (end-anchored), and the middle
  // position ONLY when its label physically fits between the edge labels — data values land where they
  // land, so the middle can crowd an edge under uneven gaps. Date labels are ~10 mono chars ≈ 62
  // viewBox units, which a number's own text never exceeds, so the fit test is conservative for it.
  const TICK_LABEL_W = 62;
  const tickSpecs: { key: string; at: number; anchor: 'start' | 'middle' | 'end' }[] = [];
  // a window ticks the positions it shows (the marks outside it are clipped, so a tick there would stand off the plot)
  const tickPositions = windowX === undefined ? positions : positions.filter((p) => p.at >= windowX[0] && p.at <= windowX[1]);
  if (band === undefined && tickPositions.length > 0 && painted > 0) {
    const first = tickPositions[0]!;
    const last = tickPositions[tickPositions.length - 1]!;
    tickSpecs.push({ ...first, anchor: tickPositions.length === 1 ? 'middle' : 'start' });
    if (tickPositions.length > 2) {
      const mid = tickPositions[Math.round((tickPositions.length - 1) / 2)]!;
      const fits =
        x(mid.at) - TICK_LABEL_W / 2 > x(first.at) + TICK_LABEL_W + 8 &&
        x(mid.at) + TICK_LABEL_W / 2 < x(last.at) - TICK_LABEL_W - 8;
      if (fits) tickSpecs.push({ ...mid, anchor: 'middle' });
    }
    if (tickPositions.length > 1) tickSpecs.push({ ...last, anchor: 'end' });
  }
  /**
   * What a point is called in its tick and its tooltip: its day on a run of dates, and its own literal
   * text on a band or a run of numbers. `formatDate` is a DATE formatter and never sees a number — a
   * number spelled by a date formatter is a lie about what the axis holds.
   */
  const nameOf = (key: string): string => (kind === 'dates' ? formatDate(key) : key);
  // THE X TICKS, PLACED for the axis part: a run's ≤3 dates with their inward anchors, then a band's
  // one tick per slot, each fitted to its slot (`fitTick`: level and whole, or slanted and shortened
  // with the whole name kept for hover)
  const xAxisTicks: AxisTick[] = [
    ...tickSpecs.map((d): AxisTick => ({ position: x(d.at), label: nameOf(d.key), textAnchor: d.anchor })),
    ...bandLabels.map((name, i): AxisTick => {
      const position = bandCentre(pad.l, slot, i);
      const fit = fitTick(name, slot, tickRoom, position);
      return fit.rotate ? { position, label: fit.text, slanted: true, ...(fit.clipped ? { title: name } : {}) } : { position, label: name };
    }),
  ];
  // a LINEAR value axis is ticked at round values inside the span it drew (`roundTicks`), each labelled
  // to the step's precision; a LOGARITHMIC one at decades, read off the scale's own clamped domain
  // (the span the marks were actually placed on) rather than the raw pair
  // …and only labels that do not touch are drawn: a coarser round step, or the decades that fit
  const lineYTicks = (sy: typeof y): readonly RoundTick[] =>
    yKind === 'log' ? ticksThatFit(logTicks(sy.domain[0], sy.domain[1], 4).map((value) => ({ value, label: logTickLabel(value) })), sy, 'height') : roundTicksThatFit(vlo, vhi, 4, sy, 'height');
  // WITH NO POINT PAINTED the value axis is ticked only over a span the host gave (`ticksOn`)
  const tickY = ticksOn(painted, props.domain?.y, yKind);
  const yTicks = tickY ? lineYTicks(y) : [];

  // ZERO IS A PLACE ON THE AXIS (law 12), and on a line it is a place on the VALUE axis only: a difference,
  // a log ratio or a z-score over time crosses zero and the sign is the reading. Its x does not take one —
  // a run of dates has no zero a reader reads a sign from (an epoch's is 1970, an accident of the encoding)
  // and a band of categories has no zero at all — which is the same channel list `transform` already keeps
  // here, and the def door refuses a `zeroGuide` on a line's x by name (`drawsZeroGuide`).
  //
  // IT IS NOT GATED ON `drawY`, AND THE OLD RULE THAT GATED IT WAS WRONG — the argument is written out
  // once, at `VizScatter`'s own guide: `axes: false` is a DENSITY decision (no room for tick labels), not
  // "this chart has no axis", and a tick label needs room to be legible where a line at zero needs one
  // pixel. Who ELSE might draw it is decided where that is known — a frame drawing the merged guide does
  // not ASK its layers (`layerDomain`, `../contract/renderers.tsx`).
  const zeroY = zeroGuideFor({ ...zeroAsk, place: y });

  // The same colour is used by marks and their legend swatches.
  const seriesColor = (name: string | undefined): string => lineColor(name, colorOf, props.scaleHue);
  const showLegend = names.length > 0;
  const banded = band !== undefined;
  const seriesRuns = useMemo(() => {
    // the gap law (`segmentsOf`): on a run every consecutive pair connects; on a band only ADJACENT slots do
    const joined = (a: SeriesPoint, b: SeriesPoint) => a.section === b.section && (!banded || b.at === a.at + 1);
    return placed.map((s) => ({ ...s, runs: segmentsOf(s.points, joined) }));
  }, [placed, banded]);

  // ── THE POINTS, AS THREE DRAWINGS (`./markLayers`) ──
  // A mark is a POINT (a placed mean): the chart's points are counted series after series, and a series is
  // a run of the plan, so a slice never joins two series.
  const rule = props.draw?.slices ?? DEFAULT_SLICES;
  const plan = useMemo(() => rule.plan(placed.map((s) => s.points.length)), [rule, placed]);
  /** Where each series' first point stands among all the chart's points. */
  const bases = useMemo(() => {
    const firsts: number[] = [];
    let count = 0;
    for (const s of placed) {
      firsts.push(count);
      count += s.points.length;
    }
    return firsts;
  }, [placed]);
  // WHERE A POINT IS PUT: the two scales above, kept for as long as the spans and the plot's box are the same
  const [left, right] = [pad.l, width - pad.r];
  const place = useMemo(() => {
    const sx = scaleFor(xKind)(elo, ehi, left, right);
    return { x: (at: number): number => (banded ? bandCentre(left, slot, at) : sx(at)), y: scaleFor(yKind)(vlo, vhi, bottom, top) };
  }, [xKind, elo, ehi, left, right, banded, slot, yKind, vlo, vhi, bottom, top]);
  // the colour each series is drawn in, kept by VALUE: a `colorOf` made anew on every render that answers
  // the same colours is the same picture
  const asked = placed.map((s) => seriesColor(s.name));
  const strokeKey = asked.join('\u0000');
  const strokes = useMemo(() => asked, [strokeKey]);
  // LAYER 2, THE SELECTION: the view's own outline on each point (`outlineOf`, above)
  const selections = useSliceSelections(plan, outlineOf);
  // LAYER 3, THE HOVER: the points a hovered row id names, through the index of row ids …
  const rowIdsOf = useCallback((mark: number) => allMeans[mark]!.ids, [allMeans]);
  const rowsOf = useCallback((mark: number) => allMeans[mark]!.n, [allMeans]);
  const { hovers } = useSliceHovers(plan, props.hover, rowIdsOf, rowsOf);
  // … and each SERIES' hover, which is the sum of its hovered points' (`joinedHover`). What the series
  // holds as a whole is read once per data and only when it is first needed: its row count by the first
  // hover on it, and its ids (`wholeHover`: the costly list) only when it has to SAY them, to a pointer
  // or a focus on it. A series nobody hovers keeps the hover it had, so its paths are left alone.
  const voiced = props.hover?.say !== undefined;
  const wholeOf = useMemo(() => {
    const kept: (Pick<MarkHover, 'ids' | 'rows' | 'listed'> | undefined)[] = [];
    return (run: number): Pick<MarkHover, 'ids' | 'rows' | 'listed'> => (kept[run] ??= (() => {
      const { points } = placed[run]!;
      let listed = 0;
      let rows = 0;
      for (const p of points) {
        listed += p.ids.length;
        rows += p.n;
      }
      return wholeHover(() => points.flatMap((p) => p.ids), listed, rows);
    })());
  }, [placed]);
  const lines = useMemo(() => {
    const parts = placed.map((): MarkHover[] => []);
    for (const [slice, marks] of hovers) parts[plan.slices[slice]!.run]!.push(...marks.values());
    return parts.map((hovered, run) => (hovered.length > 0 ? joinedHover(wholeOf(run), hovered) : UNHOVERED));
  }, [hovers, plan, placed, wholeOf]);
  // a handler the voice gave out stays good across renders, so the marks keep theirs; they are made again
  // only when the port gains or loses its voice
  const speak = useRef(voice);
  speak.current = voice;
  // LAYER 1, ALL THE POINTS: each series' paths and dots, one spelling of each. They are the same functions
  // for as long as the data, the encoding and the plot's size are the same, and the layers keep everything
  // they built for as long (`MarkSlices`, `PathSlices`).
  const dots = props.dots;
  const screenMark = useMarkScreen(props.screen, svgRef, ['line', viewId, dateField, valueField, colorField, kind], data.length);
  const layer = useMemo(() => seriesRuns.map((s, run) => {
    const base = bases[run]!;
    const count = s.points.length;
    // where each of its runs starts, counted within the series
    const starts: number[] = [];
    let start = 0;
    for (const joined of s.runs) {
      starts.push(start);
      start += joined.length;
    }
    // which of its points carry a dot (`markerPoints`, the one owner): all, none, or the ends of each run
    const shown = markerPoints(dots, s.points, s.runs);
    const some = shown === s.points ? undefined : new Set(shown);
    const marked = (p: SeriesPoint): boolean => some === undefined || some.has(p);
    const seriesMark = JSON.stringify(['series', s.name ?? null]);
    const stroke = strokes[run]!;
    // each slice's stretches of path, spelled once: a hover changes a path's look, never its geometry
    const geometry = new Map<number, readonly string[]>();
    const paths: PathBuilder = (slice, line) => {
      const pieces = pathPieces(starts, count, slice.from - base, slice.to - base);
      let spelled = geometry.get(slice.from);
      if (spelled === undefined) {
        // a point with no place (a mean or a position that is not a finite number) breaks the path, d3's `line.defined`
        spelled = pieces.map((piece) => {
          let open = false;
          return s.points.slice(piece.from, piece.to).flatMap((p) => {
            if (!(Number.isFinite(p.at) && Number.isFinite(p.mean))) {
              open = false;
              return [];
            }
            const step = `${open ? 'L' : 'M'}${place.x(p.at)},${place.y(p.mean)}`;
            open = true;
            return [step];
          }).join(' ');
        });
        geometry.set(slice.from, spelled);
      }
      const lineSaid = hoverWords(line);
      return pieces.flatMap((piece, at) => spelled[at] === '' ? [] : [(
        <path
          key={piece.from}
          className={`vzf-line-path${hoverClass(line)}`}
          {...hoverAttrs(line)}
          {...speak.current.pointerAsked(seriesMark)}
          d={spelled[at]}
          stroke={stroke}
        >{lineSaid === undefined ? null : <title>{`${s.name ?? yLabel} · ${lineSaid}`}</title>}</path>
      )]);
    };
    const dot: MarkBuilder = (mark, look) => {
      const p = s.points[mark - base]!;
      // a point with no place is not drawn: a dot at a NaN position would be a mark the name says is not there
      if (!marked(p) || !(Number.isFinite(p.at) && Number.isFinite(p.mean))) return null;
      const hovered = look.hover ?? markHover(undefined, p.ids, p.n);
      const said = hoverWords(hovered);
      const cx = place.x(p.at);
      const cy = place.y(p.mean);
      const name = nameOf(p.key) + (s.name ? ' · ' + s.name : '');
      return (
        <circle key={sectionKey(p.section, p.key)}
          ref={cx >= left && cx <= right && cy >= top && cy <= bottom ? screenMark?.({
            address: [s.name, p.section, p.key], label: name, measure: p.mean,
            outline: markOutline(look.selection !== 0, look.selection === 2), rows: p.n,
          }) : undefined}
          className={`vzf-line-dot${OUTLINES[look.selection]!}${hoverClass(hovered)}`} {...hoverAttrs(hovered)} {...(voiced ? speak.current.pointer(hovered, JSON.stringify(['dot', s.name ?? null, sectionKey(p.section, p.key)])) : {})} cx={cx} cy={cy} r={3.5} fill={stroke}>
          <title>{`${name} · mean ${yLabel} ${Math.round(p.mean * 100) / 100} (${p.n} row${p.n === 1 ? '' : 's'})${said === undefined ? '' : ' · ' + said}`}</title>
        </circle>
      );
    };
    // whether the series draws anything at all: a path, or a dot
    return { paths, dot, marked, visible: s.runs.some((joined) => joined.length > 1) || (dots !== 'none' && count > 0) };
    // (`nameOf` is `kind` and `formatDate`)
  }), [seriesRuns, bases, dots, strokes, place, yLabel, kind, formatDate, voiced, screenMark, left, right, top, bottom]);
  /** A series' place by its name, and a dot's among its points by its key: read once per data, a series at a time, when the voice first asks. */
  const { runOf, dotAt } = useMemo(() => {
    let runs: Map<string | null, number> | undefined;
    const keys: (Map<string, number> | undefined)[] = [];
    const runOf = (name: string | null): number | undefined => (runs ??= new Map(placed.map((s, r) => [s.name ?? null, r]))).get(name);
    const dotAt = (name: string | null, key: string): { readonly run: number; readonly at: number } | undefined => {
      const run = runOf(name);
      if (run === undefined) return undefined;
      const at = (keys[run] ??= new Map(placed[run]!.points.map((p, i) => [sectionKey(p.section, p.key), i]))).get(key);
      return at === undefined ? undefined : { run, at };
    };
    return { runOf, dotAt };
  }, [placed]);
  const labelPlot = useMemo(() => ({ left, right, top, bottom }), [left, right, top, bottom]);
  const endLabels = props.endLabels;
  const everyLabel = useMemo(() => (endLabels ? lineEndLabels(seriesRuns, dots !== 'none', place.x, place.y, labelPlot) : undefined), [endLabels, seriesRuns, dots, place, labelPlot]);
  // a size that leaves the date-order band no plot beneath it draws no chart (`DateOrderRefusal`, below)
  const noPlot = dateLayout.height > 0 && bottom - top < MIN_PLOT;
  const legendDescription = Array.isArray(props.legend) && names.length ? `Series in legend: ${names.join(', ')}` : undefined;
  // a size that leaves the plot too little room to draw readably, along either axis: refused in words naming what is missing (`./refusal/plotRoom.ts`, the one owner),
  // never drawn at no size, a negative one or mirrored, nor with its labels on each other. Its other warnings still go to the collection above it.
  // The labels this chart draws along a run's x, on a plot `length` long: its first and last (its middle label
  // is drawn only where it fits), anchored inward at the two ends of the run. Asked of the run spanning the
  // plot, which is what the size decides; a declared axis wider than the run places them by the data, at any
  // size. A band's labels slant and shorten to their slots (`fitTick`) and crowded slots are drawn and said
  // (`crowdedMarksNote`), so a band asks only the length.
  const xLabelsFit = (length: number): boolean => {
    if (band !== undefined || positions.length < 2) return true;
    const ends = [positions[0]!, positions[positions.length - 1]!].map((p, i) => ({ value: i * length, label: nameOf(p.key) }));
    return labelsFit(ends, (v) => v, 'width', [0, length]);
  };
  const cramped = noPlot ? undefined : plotRoomRefusal('line chart', { width, height }, {
    // the margins at a size, by the one layout above, with the notices that size has
    layoutAt: (at) => {
      const slotWidth = band === undefined ? 0 : bandWidth(sided.l, at.width - sided.r, band.length);
      const lines = linesAt(notesAt(slotWidth));
      const laid = layoutAt(at.width, at.height, lines.room, slotWidth);
      return { plot: { width: at.width - laid.pad.l - laid.pad.r, height: at.height - laid.top - laid.padB }, entries: lines.entries };
    },
    labelsFit: {
      ...(drawX ? { width: xLabelsFit } : {}),
      ...(drawY ? { height: (length: number) => { const sy = scaleFor(yKind)(vlo, vhi, top + length, top); return labelsFit(lineYTicks(sy), sy, 'height'); } } : {}),
    },
  }, view);
  // THE DRAW: whole in one pass up to `WHOLE_DRAW_MARKS` points, in slices past it. A chart refused for
  // room draws no point, so it has no draw (`null`): a draw still running for its old size is cancelled.
  const draw = useMarkDraw(noPlot || cramped !== undefined ? null : plan, layer, drawEnd, { ...props.draw, scope: svgRef });
  drawnMark.current = (mark) => {
    // the chart's two names: `['series', name]` and `['dot', name, key]`
    const [what, name, key] = JSON.parse(mark) as readonly [string, string | null, string];
    if (what === 'series') {
      // a series says its ids only when it is asked (`pointerAsked`, `focusAsked`): they are listed here, the first time
      const run = runOf(name);
      // not a series of this data. One the draw has not reached is said all the same: its group is
      // there to take the focus from the first frame, as it always was
      if (run === undefined) return undefined;
      const { ids } = wholeOf(run);
      return ids.length === 0 ? undefined : ids;
    }
    const found = dotAt(name, key);
    // not a dot of this data, or a dot the draw has not reached
    if (found === undefined || bases[found.run]! + found.at >= draw.marks) return undefined;
    const p = placed[found.run]!.points[found.at]!;
    const ids = layer[found.run]!.marked(p) ? distinctIds(p.ids) : [];
    return ids.length === 0 ? undefined : ids;
  };
  // a series is named at its end once its end is drawn: the labels come with the last slice, never before it
  const labels = draw.status === 'whole' ? everyLabel : undefined;
  const endDescription = labels?.length ? `Named line series: ${labels.map(label => label.name).join(', ')}` : undefined;
  // WHERE IS IT ON SCREEN (`./locate`): the x (a band, a run of numbers or a run of dates) and the value
  // axis above, read only when the host asks. A point's box is its dot, or the vertex itself where no dot is drawn.
  usePlotLocator(props.locate, svgRef, () => ({
    plot: { left, right, top, bottom },
    yAxis: props.axisSide ?? 'left',
    // a placeholder span is no scale, so a value asked there has no place (the histogram's rule)
    ...(band !== undefined ? { x: { type: 'band' as const, categories: band, from: left, to: right, field: dateField } }
      : !ticksOn(painted, windowX ?? props.domain?.x, xKind) ? {}
      : kind === 'numbers' ? { x: { type: 'number' as const, scale: x, kind: xKind, field: dateField } }
      : { x: { type: 'number' as const, scale: x, read: dateValue, field: dateField } }),
    ...(tickY ? { y: { type: 'number' as const, scale: y, kind: yKind, field: valueField } } : {}),
    mark: (name) => {
      if (name.by !== 'row') return { missing: 'not-answered' };
      const points = placed.flatMap((s, run) => s.points.map((p) => ({ p, run })));
      return findMark(points, draw.marks, ({ p }) => namesRow(p.ids, name.id), ({ p, run }) => circleBox(place.x(p.at), place.y(p.mean), layer[run]!.marked(p) ? 3.5 : 0), () => data.some((p) => namesRow(p.rowIds, name.id)));
    },
    // dots overlap: a press lands on the last drawn dot that holds the point; where none does (a vertex with no dot), on the line itself
    onTop: (name, at) => {
      const dots = placed.flatMap((s, run) => s.points.map((p) => ({ p, run }))).slice(0, draw.marks).filter(({ p, run }) => layer[run]!.marked(p));
      const on = dots[topmostAt(dots, at, ({ p }, q) => circleHolds(place.x(p.at), place.y(p.mean), 3.5, q))];
      return on === undefined || namesRow(on.p.ids, (name as { readonly id: string }).id);
    },
  }));
  const chartTitle = props.ariaLabel ?? `${yLabel} over ${xLabel}`;
  // Reuse the actual controls. A hidden singleton has no mark to press and a
  // label shared by two distinct cells has no single value to select.
  const seriesGroups = noPlot || cramped !== undefined ? [] : seriesRuns.map((s, run) =>
    controls.group(s.name, layer[run]!.visible, keyActions));
  useChartDescription(() => ({
    viewId, kind: 'line', title: chartTitle, selection, hover: props.hover, columns, fieldLabels: props.fieldLabels,
    unavailable: noPlot ? 'No room for the date-order notes and plot' : cramped,
    channels: {
      x: {
        field: dateField, label: xLabel, scale: kind === 'dates' ? 'date' : banded ? 'band' : xKind ?? 'linear',
        domain: band ?? (ticksOn(painted, windowX ?? props.domain?.x, xKind) ? x.domain : undefined),
      },
      y: { field: valueField, label: yLabel, scale: yKind ?? 'linear', domain: tickY ? y.domain : undefined },
      color: colorField === undefined ? undefined : { field: colorField, scale: 'band' },
    },
    // Zoom clips vertices, and suppressing dots can hide a singleton. Neither
    // the vertex total nor the scheduled slice count is a visible count then.
    marks: draw.status === 'whole' && !windowX && !hasOutside && dots !== 'none' ? painted : undefined,
    partial: draw.status !== 'whole' ? true : undefined,
    omitted: scoped.length - contributors,
    details: {
      series: placed.length, aggregate: 'mean', dots: dots ?? 'all', draw: draw.status, zoomed: !!windowX,
      outsideScope: data.length - scoped.length, filtered: props.undrawn?.filtered,
    },
    actions: [
      ...(onEmit && painted ? ['brush'] : []),
      ...(onEmit && painted && (banded || keyActions?.size || seriesGroups.some(group => 'data-vzf-series' in group)) ? ['select'] : []),
      ...(gestures.on ? ['zoom'] : []),
      ...(voiced && painted && layer.some(run => run.visible) ? ['hover'] : []),
      ...(drawY && (onReencode || onReencodeRequest) ? ['reencode'] : []),
    ],
  }));
  if (noPlot) return <DateOrderRefusal words={[dateWords]} />;
  if (cramped !== undefined) return <>{report}<ChartRefusal sentence={cramped} /></>;

  const target = drawYTarget(props.domain?.yTarget, y.domain, y, pad.l, width - pad.r, 4, yKind, frameFormat);
  // WHAT A CHART WITH A WINDOW SAYS (`./window`, the core's words): the window drawn as it was given (a date as
  // written, time and all), or that it could not be drawn — a line draws no y window (its value axis keeps its
  // span), so one recorded on y is said, never hidden — whether any point falls inside, and the view's note
  const windowAt: WindowShown = {
    // a run of numbers says the span it draws (a person's zoom while it runs, else the record's); a date is said as it was written
    shown: windowX === undefined ? [] : [{ channel: 'x', lo: kind === 'numbers' ? windowX[0] : props.window!.x![0], hi: kind === 'numbers' ? windowX[1] : props.window!.x![1] }],
    undrawn: (['x', 'y'] as const).filter((c) => props.window?.[c] !== undefined && (c === 'y' || recordedX === undefined)),
    empty: windowX !== undefined && tickPositions.length === 0,
    ...(props.windowNote === undefined ? {} : { note: props.windowNote }),
  };
  const windowWords = windowWordsNow(windowAt, gestures.waiting);
  const onWindow = props.onWindow;
  // the chart's own counts, said in its name while it draws a point and in its one empty sentence when it draws none
  const ownCounts = excludedNote(unheld) + noValueNote(missing) + undatedNote(unplaced) + (valuesUndrawn === '' ? '' : ` — ${valuesUndrawn}`);
  // WHY IT IS EMPTY, when no point is painted: the host's count, or the chart's own counts
  const empty = nothingDrawn({
    drawn: painted,
    given: data.length,
    ...(props.undrawn === undefined ? {} : { undrawn: props.undrawn }),
    takes: 'number or date',
    said: [excludedNote(unheld), noValueNote(missing), undatedNote(unplaced), valuesUndrawn === '' ? '' : ` — ${valuesUndrawn}`],
  });

  return (
    <>
      <svg
        ref={svgRef}
        aria-description={[legendDescription, endDescription].filter(Boolean).join('. ') || undefined}
        className={`vzf-chart vzf-line${props.className ? ' ' + props.className : ''}`}
        viewBox={`0 0 ${width} ${height}`}
        // a root that holds controls (the series buttons, the brush's keys) is a group: an image's children are presentational
        role={brushEdges !== null || (seriesField !== undefined && onEmit) || gestures.on ? 'group' : 'img'}
        aria-label={chartTitle + (empty?.name ?? ownCounts) + [...zero, ...outside, ...stopped, ...inForce.notes].map((note) => ` — ${note}`).join('') + drawingName(draw) + crowded + (dateWords ? ` — ${dateWords}` : '') + target.words + (windowWords === '' ? '' : ` — ${windowWords}`)}
        aria-busy={draw.status === 'drawing' ? true : undefined}
        {...gestures.over(handlers, dropBrush)}
      >
        {dateWords && <DateOrderNotes layout={dateLayout} left={pad.l} top={margin.t} />}
        {/* axes frame — absent while the FRAME draws one merged guide for the stack; the x half absent
            while the frame draws x once and this chart draws only its own y (`axes: 'y'`) */}
        {/* the x axis (`Axis`): on a RUN, actual data dates with the edge labels turned inward so they never
            clip at the plot edges or collide; on a BAND, one tick per slot at its centre, level when its
            label fits the slot and slanted when it does not (the markup `VizBar` draws). NO `labelBounds`:
            the date labels are turned inward by their own anchors, and a band's level label is centred on
            its slot, which is how they were always drawn. */}
        {drawX && <Axis orient="bottom" ticks={xAxisTicks} at={bottom} range={[pad.l, width - pad.r]} />}
        {/* the value axis (`Axis`, the one part every chart's axis is drawn by), on the side it was given.
            It is drawn just before the zero guide, so the guide is painted over the axis as it always was;
            both come after the x ticks and before the series. The guide meets an x tick mark only when
            zero is the floor of the axis, where it lies on the axis line over the top of each mark. */}
        {drawY && <Axis orient={props.axisSide === 'right' ? 'right' : 'left'} ticks={placeTicks(yTicks, y)} at={yAxisX} range={[top, bottom]} labelBounds={[0, width]} hue={props.scaleHue} />}
        {/* the zero guide — furniture, edge to edge across the plot, under the series and over the axis;
            drawn by whoever draws this axis, so a layer under a merged guide draws none */}
        {zeroY !== undefined && 'at' in zeroY && <line className="vzf-zero" x1={pad.l} y1={zeroY.at} x2={width - pad.r} y2={zeroY.at} />}
        {/* each series, as far as the draw has come: its paths under its dots, the view's own outline and
            the hover laid on them (`./markLayers`) */}
        <WindowClip on={windowAt.shown.length > 0} left={pad.l} top={top} right={width - pad.r} bottom={bottom}>
        {seriesRuns.map((s, run) => {
          // the series' rows as it draws them, under the host's hover (`./hover`, the one rule)
          const line = lines[run]!;
          const { paths, dot } = layer[run]!;
          return (
            <g key={s.name ?? '__single__'} className="vzf-line-series" {...namedWithHover(seriesGroups[run]!, line)} {...voice.focusAsked(JSON.stringify(['series', s.name ?? null]))}>
              <PathSlices plan={plan} run={run} drawn={draw.slices} build={paths} hover={line} />
              <MarkSlices plan={plan} run={run} drawn={draw.slices} build={dot} selections={selections} hovers={hovers} />
            </g>
          );
        })}
        </WindowClip>
        {labels && <LineEndLabels labels={labels} plot={labelPlot} />}
        {showLegend && <LegendBand className="vzf-line-legend" label="Series" field={encoding.color} layout={legend.items} left={pad.l} top={pad.t}
          items={names.map((name) => ({ key: name ?? '__single__', text: name ?? 'all', ink: seriesColor(name), ...(name === undefined ? {} : { action: inlineActions?.get(name) }) }))} />}
        {/* the live drag rectangle — the SAME overlay on a run and on a band (law 13): what differs is the
            clause the release lands, never whether a reader can see the drag they are making */}
        {brush !== null ? <BrushOverlay brush={brush} y={top} height={height - top - pad.b} />
          // the range in force, or the marker at the end it lies wholly past
          : <BrushBand axis="x" range={inForce.x ?? inForce.held?.x ?? null} crossStart={top} crossSpan={height - top - pad.b} held />}
        {empty !== undefined && <EmptyNote text={empty.text} plot={{ left: pad.l, right: width - pad.r, top, bottom }} />}
        {brushEdges}
        {/* interactive axis labels — the re-encode affordance rides the guide, so the frame owns both or neither;
            the y label faces its edge: rotated to read upward on the left, downward on the right */}
        {drawX && <AxisLabel x={(pad.l + width - pad.r) / 2} y={height - 8} text={xLabel} channel="x" field={dateField} onOpen={openPicker} {...(xTitle.declared ? { room: width - pad.l - pad.r } : {})} />}
        {drawY && <AxisLabel x={props.axisSide === 'right' ? width - 14 : 14} y={height / 2} text={yLabel} channel="y" field={valueField} anchor="middle" rotate={props.axisSide === 'right' ? 90 : -90} hue={props.scaleHue} onOpen={openPicker} {...(yTitle.declared ? { room: bottom - top } : {})} />}
        {/* the notes no warning collection holds (static markup, or this chart used by itself), in ONE
            stack from the top margin down, above the date-order band and the legend: what a logarithm could
            not place, a zero guide refused in words (never a line clamped to an edge), a mean or position
            outside the span its axis was given, marks a pointer cannot separate. Never inside the plot or
            over an axis label; the accessible name above carries the same sentences. */}
        <MarginNotes groups={groups} x={sided.l} y={sided.t - 6} />
        {/* how far the draw has come, for as long as it draws: on the notes' first line, at the plot's other edge */}
        <DrawingNote draw={draw} x={width - sided.r} y={sided.t - 6} />
        {target.mark}
        {/* the window's keys, one tab stop over the plot, only where a person's zoom can be recorded */}
        {gestures.on && <WindowKeys channels={[{ channel: 'x', label: xLabel }]} words={windowWords} left={pad.l} top={top} right={width - pad.r} bottom={bottom} waiting={gestures.waiting} onKeyDown={gestures.onKeyDown} />}
        <WindowNote {...windowAt} right={width - pad.r} top={top} waiting={gestures.waiting} {...(onWindow === undefined ? {} : { onReset: gestures.reset })} />
        {report}
      </svg>
      <EncodingPicker
        open={pickerChannel !== null}
        viewId={viewId}
        channel={pickerChannel ?? 'x'}
        columns={columns}
        fits={fits}
        compatible={compat}
        currentField={pickerChannel === null ? undefined : pickerChannel === 'x' ? dateField : boundField(encoding, pickerChannel, valueField)}
        onReencode={(v, c, f) => onReencode?.(v, c, f)}
        onClose={closePicker}
      />
    </>
  );
}
