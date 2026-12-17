/**
 * `<VizScatter>` — a responsive SVG scatter (x × y, coloured by category) with a
 * brush on one axis (horizontal by default) or on both (a box). It is a CONTROLLED component and a REFERENCE IMPLEMENTATION
 * of the renderer contract (RP-1): dimming comes from the clause-addressable
 * `selection` — the chart folds every OTHER view's clause over each datum's
 * source `row` (dim under everyone's brush but my own; the self clause is
 * excluded by `keepPredicate`), never from a host-computed flat keep-predicate.
 * The regression overlay comes from `regression`. On brush it emits the R3
 * shape `{ rawValue, encoding }` in DATA space (never pixels) — the chart
 * NEVER builds a clause. On either axis it draws a ZERO GUIDE when it is told
 * to (`ChartDomain.zeroGuide`, law 12) — one line where a signed scale crosses
 * zero, so positive and negative read as two sides of an origin; a φ-against-ψ
 * plot is the figure that asked for it, and an axis with no zero on it is
 * refused in words rather than given a line at its edge.
 *
 * Each axis label is an interactive affordance: with `onReencodeRequest` it
 * ASKS THE HOST (the contract's `reencodeRequest` verb — the host owns the
 * picker); otherwise it opens the built-in {@link EncodingPicker} (the React
 * convenience layer).
 *
 * Composed from the chart primitives (`../primitives`): scales +
 * `usePlaneBrush` (the gesture machinery + completion
 * discipline) + `useBrightPredicate`/`dimClass` (self-excluded dim-not-hide) +
 * `AxisLabel`/`useReencodePicker` (the re-encode seam).
 *
 * COLOURED BY A GROUP, IT DRAWS THE LEGEND BAND (`./legend`) above its
 * plot: each group, its count of the points painted, and `n of m` under a
 * selection made elsewhere; with `selectGroups` an entry's press lands the act a
 * press on that category's bar lands, and the locate port finds the entry.
 *
 * ITS POINTS ARE THREE DRAWINGS (`./markLayers`): all the points, memoised on
 * the data, the encoding and the plot's size; the selection's dimming laid on
 * them, decided again only when the selection changes; and the hover laid on
 * them from an index of row ids. A hover or a selection change rebuilds no
 * point it does not change. Past `WHOLE_DRAW_MARKS` points the first drawing
 * is done in slices through the frame scheduler, and the chart says how far
 * it has come until its last point is in.
 */
import { POINT_PAD as PAD } from './chartPads.js';
import { missingPosition } from './positions/missing.js';

import type { TitledColumn } from 'vizfootprint/def';
import { useCallback, useMemo, useRef, type JSX } from 'react';
import { useNearbyMarks, type NearbyMark, type NearbyInput } from './nearby/index.js';
import { useMarkWarnings } from './frameWarnings/markWarnings.js';
import { MarginNotes, noteRoom } from './frameWarnings/MarginNotes.js';
import { DOT_RADIUS, labelTexts, scatterLabels } from './scatterLabels/index.js';
import { DrawingNote, MarkSlices, drawingName, evenSlices, useDrawEnd, useMarkDraw, useSliceSelections, useSliceHovers, type MarkBuilder, type MarkDrawOptions } from './markLayers/index.js';
import { axisNumberFormat, drawYTarget, useFrameYFormat, withYTarget } from '../primitives/yTarget.js';
import type { ChartEmission } from 'vizfootprint/selection';
import type { ColumnView, ViewEncoding, FitView } from '../adapter/types.js';
import type { RenderRow, RenderSelection } from '../contract/types.js';
import { selectedElsewhere } from '../contract/selection.js';
import { labelsFit, roundTicksThatFit, ticksThatFit, pointerValue, domainOr, scaleFor, placeable, roomyExtent, logTicks, logTickLabel, excludedNote, type OutsideAsk, declaredOn, padOnSide, type ChartDomain, type AxisSide, type LabelEdges, type RoundTick } from '../primitives/scales.js';
import { Axis, placeTicks } from '../primitives/Axis.js';
import { AxisLabel } from '../primitives/AxisLabel.js';
import { axisTitleOf } from './axisTitle.js';
import { zeroGuideFor, zeroGuideRefusals } from '../primitives/zeroGuide.js';
import { BrushBand, BrushBox } from '../primitives/brushAxis.js';
import { inForceOn } from '../primitives/rangeInForce.js';
import { usePlaneBrush, type PlaneAxis } from '../primitives/brush.js';
import { valueOnScale } from '../primitives/brushKeys.js';
import { useBrightPredicate, dimClass, inSet, selectedSet } from '../primitives/useSelection.js';
import { useReencodePicker } from '../primitives/reencode.js';
import { boundField } from './binding.js';
import { EncodingPicker } from './EncodingPicker.js';
import { ChartRefusal } from './refusal/ChartRefusal.js';
import { plotRoomRefusal } from './refusal/plotRoom.js';
import { useViewRoom } from './refusal/viewRoom.js';
import { distinctIds, hoverAttrs, hoverClass, hoverWords, markHover, useHoverVoice, type HoverPort, type HoverRows } from './hover/index.js';
import { circleBox, circleHolds, findMark, namesRow, topmostAt, usePlotLocator } from './locate/index.js';
import { LEGEND_ROW, LegendBand, countGroups, entryBox, entryName, entryRoom, entryText, layoutLegend, legendLimit, moreName, moreWords, sharedColours, type LegendItem } from './legend/index.js';
import { forField } from './lineSelection/selection.js';
import { clickEmission } from '../primitives/pointSelect.js';
import { slotName, slotPress } from '../primitives/slotValues.js';
import { announce } from '../primitives/announce.js';
import type { LocatePort, MarkScreen } from '../contract/locate.js';
import { useMarkScreen } from './markScreen.js';
import { WindowClip, WindowKeys, WindowNote, useWindowGestures, windowSpan, windowWordsNow, zoomable, type ChartWindow, type ShownChannel, type WindowShown } from './window/index.js';
import { EmptyNote, nothingDrawn, ticksOn } from '../primitives/nothingDrawn.js';
import { undrawnWords } from '../contract/marks/words.js';
import { useChartDescription } from '../chartContext/useChartDescription.js';
import type { UndrawnRows } from '../contract/marks/types.js';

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

/** The slices a chart is drawn in when it is told nothing else. */
const DEFAULT_SLICES = evenSlices();
/** What a scatter's legend counts its groups in: one point, two points (`../share` · `countWords`). */
const POINTS = { one: 'point', many: 'points' } as const;

/**
 * THE MARGIN BOX this chart draws inside — and its ONE owner. EXPORTED so a
 * frame can put this chart's plot box exactly where every other layer's is
 * (`VizFrame`): the frame offsets each layer by its own pad, so an alignment
 * computed there can never drift from the box drawn here.
 */
export { PAD };

/**
 * What a scatter's drag selects, the one reading of `brushAxis`: `'y'` and `'xy'` as given, anything else `'x'`.
 * The renderer doors read their hello's emission kinds from it (`contract/pointMark.tsx` · `pointEmissionKinds`).
 */
export function scatterBrushMode(brushAxis: unknown): 'x' | 'y' | 'xy' {
  return brushAxis === 'y' ? 'y' : brushAxis === 'xy' ? 'xy' : 'x';
}

export function VizScatter(props: VizScatterProps): JSX.Element {
  // the layout this chart is drawn inside, if any: a refusal names the host's size (`./refusal/viewRoom.tsx`)
  const view = useViewRoom();
  const frameFormat = useFrameYFormat();
  const {
    viewId = 'scatter',
    data,
    colorOf,
    selection,
    regression,
    columns = [],
    fits,
    encoding = {},
    onEmit,
    onReencode,
    onReencodeRequest,
    width = 520,
    height = 340,
  } = props;
  // ONE binding per channel — the session's when it named one, this chart's own
  // field prop otherwise; label, accessible name, tooltip and emit all use these.
  const xField = boundField(encoding, 'x', props.xField ?? 'x');
  const yField = boundField(encoding, 'y', props.yField ?? 'y');
  // a declared label and unit title the axis ("Mass (kg)"); with none, the field as always
  const xTitle = axisTitleOf(xField, columns, props.xLabel, props.fieldLabels);
  const yTitle = axisTitleOf(yField, columns, props.yLabel, props.fieldLabels);
  const xLabel = xTitle.text;
  const yLabel = yTitle.text;

  // the self-excluded crossfilter fold — recomputed only when the selection changes
  const keep = useBrightPredicate(selection);

  // which curve each axis is drawn on — `scaleFor` is the ONE owner of the answer (../primitives/scales.ts)
  const xKind = props.domain?.transform?.x;
  const yKind = props.domain?.transform?.y;
  // A VALUE THE TRANSFORM CANNOT PLACE HAS NO POSITION, so it is left out of the picture AND out of
  // the extent the axis is folded from (a 0 in a logarithmic column must not drag the low bound to a
  // value the axis cannot label) — and it is COUNTED, never silently dropped, the same law the
  // library's fold keeps with `ResolvedDomain.excluded`.
  // GUARDED ON A LOGARITHM and not on the key's presence: `'linear'` is the axis every chart already
  // drew (`ChartDomain.transform`'s own law), so a def that declares it out loud must filter nothing —
  // and the sentence this count is said in names a logarithm, so nothing else may be counted into it.
  const curved = xKind === 'log' || yKind === 'log';
  // EVERYTHING BELOW THAT WALKS THE DATA IS KEPT PER DATA (`useMemo`): a hover or a selection change
  // re-renders this chart, and a walk of a million points on each would be the redraw the layers exist to avoid.
  // WHAT THIS CHART PAINTS: a point each of whose coordinates its axis can place (`placeable`, the one rule).
  // Under a logarithm the rest leave `drawable`; on a linear axis a non-finite coordinate stays in it and paints
  // nothing, so whatever counts what is drawn (the legend) asks this same rule rather than a second check.
  const paints = useCallback((d: ScatterDatum): boolean => placeable(xKind, d.x) && placeable(yKind, d.y), [xKind, yKind]);
  const drawable = useMemo(() => (curved ? data.filter(paints) : data), [data, curved, paints]);
  // WHAT IT LEAVES UNPAINTED, counted apart in the doors' order: a coordinate with no value (`null` /
  // `undefined`), one that is not a finite number, and (under a logarithm) a finite one at or below zero —
  // only the last is what `excludedNote` says, so a missing cell is never said as a value a logarithm refused
  const unpaintedCounts = useMemo(() => {
    const counts = { noValue: 0, notANumber: 0, refused: 0 };
    for (const d of data) {
      if (paints(d)) continue;
      if (missingPosition(d.x) || missingPosition(d.y)) counts.noValue++;
      else if (!Number.isFinite(d.x) || !Number.isFinite(d.y)) counts.notANumber++;
      else counts.refused++;
    }
    return counts;
  }, [data, paints]);
  const excluded = unpaintedCounts.refused;
  // THE POINTS IT PAINTS, counted once per data: with none, no axis is ticked over a span the chart made up
  // (`ticksOn`), and the chart says why it is empty (`nothingDrawn`). On a linear axis a point with a
  // coordinate that is not a finite number stays in `drawable` and paints nothing, so it is counted here.
  const painted = useMemo(() => drawable.reduce((n, d) => n + (paints(d) ? 1 : 0), 0), [drawable, paints]);
  // the frame's domain when a frame gave one, this chart's own extent otherwise (../primitives/scales.ts)
  // the chart's own room at each end is a SHARE of the data's span (`roomyExtent`), which a LOGARITHMIC
  // axis takes none of; that helper is also log-aware about an empty `drawable`
  // THE MARGIN THIS INSTANCE DRAWS INSIDE: `PAD` with its y-axis room on the side the axis stands
  // on (`padOnSide`, the one owner of that swap). With no side asked it IS `PAD`, so nothing moves.
  const sided = padOnSide(PAD, props.axisSide);
  // …and it is the span of the points it PAINTS: a row it does not draw (a missing or NaN coordinate) sizes no
  // axis, so a null is never read as 0 and an undrawn row never stretches the ticks
  const paintedRows = useMemo(() => (painted === drawable.length ? drawable : drawable.filter(paints)), [drawable, paints, painted]);
  const ownX = useMemo(() => roomyExtent(paintedRows, (d) => d.x, xKind), [paintedRows, xKind]);
  const ownY = useMemo(() => roomyExtent(paintedRows, (d) => d.y, yKind), [paintedRows, yKind]);
  // THE WINDOW, when one is given and this axis can draw it (`./window`): it replaces the span the axis is drawn on
  const recordedX = windowSpan(props.window?.x, 'numbers', xKind);
  const recordedY = windowSpan(props.window?.y, 'numbers', yKind);
  // the whole range each axis draws with no window: what a person's zoom is kept inside
  const wholeX = domainOr(props.domain?.x, ownX, xKind);
  const wholeY = domainOr(props.domain?.y, withYTarget(ownY, props.domain?.yTarget, yKind), yKind);
  // A PERSON'S ZOOM (`./window`, "Gestures"): drawn while the gesture runs, recorded once when it ends
  const zoomed = [...zoomable('x', xKind, wholeX, recordedX), ...zoomable('y', yKind, wholeY, recordedY)];
  const gestures = useWindowGestures({ channels: zoomed, windowed: props.window?.x !== undefined || props.window?.y !== undefined, onWindow: props.onWindow });
  const windowX = gestures.span('x', recordedX);
  const windowY = gestures.span('y', recordedY);
  const [xlo, xhi] = windowX ?? wholeX;
  const [ylo, yhi] = windowY ?? wholeY;
  // THE NOTES THIS CHART MAY DRAW ITSELF, decided before its plot is laid out — by the data and the spans
  // it was given, never by a pixel — so the top margin can make room for them on the first render.
  // A zero guide asked for and refused (`zeroGuideRefusals`, the one owner of its words; the guide itself
  // is placed below, once the scale exists — see "ZERO IS A PLACE ON THE AXIS")
  const zeroAsks = {
    x: { channel: 'x', asked: props.domain?.zeroGuide?.x, domain: [xlo, xhi] as const, ...(xKind === undefined ? {} : { transform: xKind }) },
    y: { channel: 'y', asked: props.domain?.zeroGuide?.y, domain: [ylo, yhi] as const, ...(yKind === undefined ? {} : { transform: yKind }) },
  };
  const zeroNotes = zeroGuideRefusals(zeroAsks.x, zeroAsks.y);
  // …and the words for a value outside the span its axis was given: the sentence about declared bounds where the
  // chart was told they are declared (`declaredOn`), the one that blames nobody otherwise (`outsideNotes`, the one owner)
  // — counted off the marks this chart DREW, so a cell a logarithm already excluded is not said twice
  // (the asks are kept while the data and the spans they are judged against are the same, so the count of
  // what stands outside is taken once per data and not on every hover — `useMarkWarnings` keeps it per ask)
  const [givenX0, givenX1] = props.domain?.x ?? [];
  const [givenY0, givenY1] = props.domain?.y ?? [];
  const declaredX = declaredOn(props.domain, 'x');
  const declaredY = declaredOn(props.domain, 'y');
  const outsideAxes = useMemo((): OutsideAsk[] => [
    { channel: 'x', given: givenX0 === undefined || givenX1 === undefined ? undefined : [givenX0, givenX1], values: paintedRows.map((d) => d.x), ...(xKind === undefined ? {} : { kind: xKind }), ...(declaredX ? {} : { undeclared: true as const }) },
    { channel: 'y', given: givenY0 === undefined || givenY1 === undefined ? undefined : [givenY0, givenY1], values: paintedRows.map((d) => d.y), ...(yKind === undefined ? {} : { kind: yKind }), ...(declaredY ? {} : { undeclared: true as const }) },
  ], [paintedRows, givenX0, givenX1, givenY0, givenY1, xKind, yKind, declaredX, declaredY]);
  // a draw of this chart that stopped short says so with its other notes, and takes its line like them (`./markLayers`)
  const drawEnd = useDrawEnd();
  // the rows whose coordinate has no value or is not a number: ONE sentence, the doors' own, with one noun
  // ("rows"), said in the name whether or not a point is drawn
  const rowWords = undrawnWords({ filtered: 0, noValue: unpaintedCounts.noValue, notANumber: unpaintedCounts.notANumber, outside: 0 }, { takes: 'number' });
  const notes = { excluded, ...(rowWords === undefined ? {} : { undrawn: rowWords }), zero: zeroNotes, draw: drawEnd.words === undefined ? [] : [drawEnd.words] };
  const { excluded: unheld, undrawn: rowsUndrawn, zero, outside, hasOutside, draw: stopped, groups, report, linesAt } = useMarkWarnings(outsideAxes, notes);
  // the top margin grows only when this chart draws more than one note line itself (`noteRoom`)
  const room = noteRoom(groups);
  // THE LEGEND (`./legend`, the band the line's key is drawn with too): each colour group, its points, and under a selection made
  // elsewhere the part of them it keeps. Counted off the points this chart PAINTS (`paints`), once per data and
  // selection: a point with no source row cannot be judged, so its group's part is not known (`? of m`).
  const colorField = encoding['color'] ?? props.colorField;
  const limit = legendLimit(props.legendLimit);
  // a part is said only while a selection made ELSEWHERE reaches this chart: its own clause dims nothing
  const live = useMemo(() => selectedElsewhere(selection), [selection]);
  // each point's group, read ONCE per data: the colours, the counts and the press all read this list. Where any
  // point has a group, a point with none is in a group of its own, named as a bar names a missing cell
  // (`slotName`: "undefined", "null"), coloured, counted and pressed as one
  const groupOf = useMemo((): readonly (string | undefined)[] => {
    const read = drawable.map((d) => d.category);
    return read.every((group) => group === undefined) ? read : read.map((group, at) => group ?? slotName(drawable[at]!.categoryValue));
  }, [drawable]);
  const counts = useMemo(() => countGroups(
    groupOf.flatMap((group, at) => {
      const d = drawable[at]!;
      if (group === undefined || !paints(d)) return [];
      const row = d.row;
      return [{ group, kept: !live || keep === null || row === undefined ? undefined : keep(row) }];
    }),
    live, limit), [groupOf, drawable, paints, keep, live, limit]);
  const legendOn = counts.groups.length > 0 && (props.legend ?? ((props.axes ?? true) === true && counts.groups.length >= 2));
  // a group's swatch is the fill its points wear (`fillOf` below asks the same `colorOf`), the scale's ink when unsplit
  const inkOf = (group: string): string => (colorOf ? colorOf(group) : props.scaleHue ?? 'var(--vzf-brand)');
  // a colour two groups share is said, not hidden — drawn under the entries and said in the chart's name
  const sharedInk = legendOn ? sharedColours(counts.groups.map((g) => g.group), inkOf, counts.shown.length) : [];
  // the rows are laid out by each entry's LONGEST count (`entryRoom`), so a selection arriving moves no plot
  const roomTexts = [...counts.shown.map((g) => entryRoom(g.group, g.total)), ...(counts.more === undefined ? [] : [entryRoom(moreName(counts.more), counts.more.total)])];
  const legendAt = (w: number): ReturnType<typeof layoutLegend> => layoutLegend(legendOn ? roomTexts : [], w - sided.l - sided.r);
  const legendRoomAt = (w: number): number => (legendOn ? legendAt(w).height + sharedInk.length * LEGEND_ROW : 0);
  const legendLayout = legendAt(width);
  const legendTop = sided.t + room;
  const legendRoom = legendRoomAt(width);
  const pad = room === 0 && legendRoom === 0 ? sided : { ...sided, t: sided.t + room + legendRoom };
  // Axes, dots, captions and nearby picks share the same projection.
  const [left, right, top, bottom] = [pad.l, width - pad.r, pad.t, height - pad.b];
  const x = useMemo(() => scaleFor(xKind)(xlo, xhi, left, right), [xKind, xlo, xhi, left, right]);
  const y = useMemo(() => scaleFor(yKind)(ylo, yhi, bottom, top), [yKind, ylo, yhi, bottom, top]);
  const axes = props.axes ?? true;
  // WHICH AXES THIS CHART DRAWS: both (`true`), neither (`false` — the frame's merged guide), or its y
  // alone (`'y'` — its own scale on a frame whose x is drawn once by the frame). Two flags, so the
  // x-side markup below reads one word and the y-side another.
  const drawX = axes === true;
  const drawY = axes !== false;
  // WHERE THE Y AXIS STANDS: the plot edge on its side. `Axis` reads away from the plot on either side
  // and wears the hue its scale was handed (`scaleHue`), or nothing at all when no hue was handed.
  const yAxisX = props.axisSide === 'right' ? width - pad.r : pad.l;
  // what an UNSPLIT mark is filled with: the hue its scale was handed, the brand where there is none
  // (a chart coloured by category keeps `colorOf`'s answer — identity is never colour-alone)
  const markInk = props.scaleHue ?? 'var(--vzf-brand)';

  // WHAT A DRAG SELECTS (d3-brush's brushX / brushY / brush; Vega-Lite's interval `encodings`): one axis,
  // or both as a box. The brush primitive's completion discipline: a sub-4px release emits the CLEARED
  // selection; a drag records THE VALUE UNDER THE POINTER, as it is, and the axis's own end where the pointer
  // was held at an edge of the plot (`pointerValue`, the one owner of that rule)
  const mode = scatterBrushMode(props.brushAxis);
  // WHAT CLEARS IT: the brush's field (or both, for a box) with nothing selected — a tap's act, and a key's
  const cleared = (): ChartEmission => (mode === 'xy'
    ? { rawValue: null, encoding: { kind: 'cell', fields: [xField, yField] } }
    : { rawValue: null, encoding: { kind: 'interval', field: mode === 'y' ? yField : xField } });
  // THE RANGE IN FORCE: this view's own clause (`selection`, under its own address), read onto the scales it
  // draws (`inForceOn`, the one owner) — a band on x, a band on y, or a box for a cell on both fields. The
  // band is a reading of the record at every render, so an act from anywhere is drawn, and a drag is drawn
  // only while it lasts.
  const inForce = inForceOn(selection, {
    x: { scale: x, kind: xKind, field: xField, label: xLabel },
    y: { scale: y, kind: yKind, field: yField, label: yLabel },
  }, (field) => axisTitleOf(field, columns, undefined, props.fieldLabels).text);
  // THE KEYBOARD PATH to the same act (`../primitives/brushKeys.tsx`) — only where a gesture can land one
  // (`onEmit`): each brushed axis's two ends as a multi-thumb slider, named by its title, saying the bound
  // in force in the axis's own number format, stepping a hundredth of the drawn axis, landed on Enter
  // through the completion a release runs. A bound is said only once `inForceOn` placed it: a finite number.
  const keysOn = (field: string, label: string, scale: typeof x, kind: typeof xKind, format: (value: number) => string, crossStart: number, crossSpan: number) => (onEmit === undefined ? {} : {
    keys: { label, valueAt: valueOnScale(scale, kind, format), say: (b: unknown) => ({ now: b as number, text: format(b as number) }), crossStart, crossSpan },
  });
  const xFormat = axisNumberFormat([xlo, xhi], x, 5, 'width', xKind, [0, width]);
  const yFormat = frameFormat ?? axisNumberFormat([ylo, yhi], y, 5, 'height', yKind);
  const xAxis: PlaneAxis = {
    axis: 'x', min: pad.l, max: width - pad.r, extent: width, held: inForce.held?.x ?? null,
    ...keysOn(xField, xLabel, x, xKind, xFormat, pad.t, height - pad.t - pad.b),
  };
  const yAxis: PlaneAxis = {
    axis: 'y', min: pad.t, max: height - pad.b, extent: height, held: inForce.held?.y ?? null,
    ...keysOn(yField, yLabel, y, yKind, yFormat, pad.l, width - pad.r - pad.l),
  };
  // a span on y is drawn top-down: its larger svg position is its lower value
  const onX = ([lo, hi]: readonly [number, number]): [number, number] => [pointerValue(x, lo), pointerValue(x, hi)];
  const onY = ([lo, hi]: readonly [number, number]): [number, number] => [pointerValue(y, hi), pointerValue(y, lo)];
  const { svgRef, preview, handlers, edges: brushEdges, drop: dropBrush } = usePlaneBrush({
    axes: mode === 'x' ? [xAxis] : mode === 'y' ? [yAxis] : [xAxis, yAxis],
    holding: true,
    reset: mode,
    complete: ([first, second]): ChartEmission => mode === 'xy'
      // a box is ONE act on both fields — the cell an agent's `select` with `fields: [x, y]` lands
      ? { rawValue: [onX(first!), onY(second!)], encoding: { kind: 'cell', fields: [xField, yField] } }
      : { rawValue: mode === 'y' ? onY(first!) : onX(first!), encoding: { kind: 'interval', field: mode === 'y' ? yField : xField } },
    tap: (_, target) => { if (!nearby.onMarkTap(target)) onEmit?.(cleared()); },
    // Delete on a thumb clears the range in force with the act a tap lands (`../primitives/brushKeys.tsx`)
    clear: cleared,
    onEmit,
  });

  gestures.place(svgRef, { left: pad.l, right: width - pad.r, top: pad.t, bottom: height - pad.b, width, height });

  const { pickerChannel, openPicker, closePicker } = useReencodePicker(onReencodeRequest);

  // A LINEAR axis is ticked at ROUND values inside the span it drew (`roundTicks`): the multiples of
  // a round step, each labelled to that step's precision — the same rule whether the span is the
  // chart's own or a frame's. A LOGARITHMIC axis is ticked at decades (`logTicks`), read off the
  // scale's own clamped domain rather than the raw pair, because that is the span the marks were placed on.
  // …and only labels that do not touch are drawn: a linear axis takes a coarser round step
  // (`roundTicksThatFit`), a logarithmic one keeps the decades that fit (`ticksThatFit`). An x label
  // stays inside the drawing's two edges (`Axis`).
  const edges = [0, width] as const;
  const logTicksOf = (lo: number, hi: number): RoundTick[] => logTicks(lo, hi, 5).map((value) => ({ value, label: logTickLabel(value) }));
  // each axis's ticks on a given scale: the ones drawn here, and the room check's on a plot of another length
  const xTicksOn = (sx: typeof x, at: LabelEdges): readonly RoundTick[] => (xKind === 'log' ? ticksThatFit(logTicksOf(sx.domain[0], sx.domain[1]), sx, 'width', at) : roundTicksThatFit(xlo, xhi, 5, sx, 'width', at));
  const yTicksOn = (sy: typeof y): readonly RoundTick[] => (yKind === 'log' ? ticksThatFit(logTicksOf(sy.domain[0], sy.domain[1]), sy, 'height') : roundTicksThatFit(ylo, yhi, 5, sy, 'height'));
  // WITH NO POINT PAINTED, an axis is ticked only over the span the host gave (a window, a frame's domain):
  // the chart's own span is then a placeholder for the frame, not a scale (`ticksOn`)
  const tickX = ticksOn(painted, windowX ?? props.domain?.x, xKind);
  const tickY = ticksOn(painted, windowY ?? props.domain?.y, yKind);
  const xTicks = tickX ? xTicksOn(x, edges) : [];
  const yTicks = tickY ? yTicksOn(y) : [];

  // ZERO IS A PLACE ON THE AXIS (law 12): one line inside the plot where a signed scale crosses zero,
  // drawn whenever the chart was TOLD to — a Ramachandran plot's φ and ψ both ask for one.
  //
  // IT IS NOT GATED ON `drawX`/`drawY`, AND THE OLD RULE THAT GATED IT WAS WRONG. That rule read "a
  // layer that draws no axis draws no zero line for it either", which is tidy and which I ruled; what
  // it missed is what `axes: false` actually MEANS at this door. A host turns the axes off as a DENSITY
  // decision — no room for tick labels at 282×171 — not to say the chart has no axis. Measured on a real
  // page, the rule cost the reader the origin of a signed scale at exactly the size where the tick
  // labels were already unreadable: 181 dots, no ticks, no crosshair. A tick label needs room to be
  // legible; A LINE AT ZERO NEEDS ONE PIXEL. And on a signed scale that line is not chrome — a dot above
  // it and a dot below it mean categorically different things, so dropping it removes the ability to
  // read the SIGN, not some furniture.
  //
  // WHO ELSE MIGHT DRAW IT is therefore decided where that is known, and it is not here: a frame that
  // draws the merged guide does not ASK its layers (`layerDomain`, `../contract/renderers.tsx`), so the
  // stack still gets exactly one line. `zeroGuideFor` is the one owner of the verdict AND of the words
  // for an axis with no zero on it (`../primitives/zeroGuide.ts`) — this changes WHEN a guide is drawn,
  // never WHETHER it is honest.
  const zeroX = zeroGuideFor({ ...zeroAsks.x, place: x });
  const zeroY = zeroGuideFor({ ...zeroAsks.y, place: y });

  const target = drawYTarget(props.domain?.yTarget, y.domain, y, pad.l, width - pad.r, 5, yKind, frameFormat);

  // ── THE POINTS, AS THREE DRAWINGS (`./markLayers`) ──
  // What a point is called by a reader, when the chart names its points (`labelField`): the source value,
  // which no selection changes. Where each caption is put is the selection's business, below.
  const labelField = props.labelField;
  const names = useMemo(() => (labelField === undefined ? undefined : labelTexts(drawable, labelField)), [drawable, labelField]);
  // The colour each category is filled with, asked once per category and kept by VALUE: a `colorOf` made
  // anew on every render that answers the same colours is the same picture.
  const categories = useMemo(() => [...new Set(groupOf)], [groupOf]);
  const fills = colorOf ? categories.map((category) => colorOf(category)) : undefined;
  const fillKey = fills?.join('\u0000');
  const fillOf = useMemo(() => (fills === undefined ? undefined : new Map(categories.map((category, at) => [category, fills[at]!]))), [categories, fillKey]);
  // the rows each point stands for, and its distinct ids: what its hover is asked by and what it says
  const rowIdsOf = useCallback((mark: number) => drawable[mark]!.rowIds, [drawable]);
  const plan = useMemo(() => (props.draw?.slices ?? DEFAULT_SLICES).plan([drawable.length]), [props.draw?.slices, drawable.length]);
  // LAYER 2, THE SELECTION: which points it dims, decided again only when the selection or the data changes
  // (its one code: 1 = dimmed — the point's row fails another view's clause)
  const dimOf = useMemo(() => (keep === null ? null : (mark: number): number => { const row = drawable[mark]!.row; return row && !keep(row) ? 1 : 0; }), [keep, drawable]);
  const selections = useSliceSelections(plan, dimOf);
  // LAYER 3, THE HOVER: the points a hovered row id names, through the index of row ids
  const { hovers } = useSliceHovers(plan, props.hover, rowIdsOf);
  // THE VOICE. The points are not all drawn by every render, so the voice is told how to ask for one it
  // holds (`DrawnMarks`): the point of that id, once it is in the picture. `drawnMarks` is set below.
  const drawnMarks = useRef(0);
  const markOfId = useMemo(() => {
    let byId: Map<string, number> | undefined;
    return (id: string): number | undefined => (byId ??= new Map(drawable.map((d, at) => [d.id, at]))).get(id);
  }, [drawable]);
  const voice = useHoverVoice(props.hover, (id) => {
    const mark = markOfId(id);
    if (mark === undefined || mark >= drawnMarks.current) return undefined;
    // a point that names no row says nothing, so it is not a mark the voice can hold
    const ids = distinctIds(drawable[mark]!.rowIds ?? []);
    return ids.length === 0 ? undefined : ids;
  });
  // a handler the voice gave out stays good across renders, so the points keep theirs; they are made
  // again only when the port gains or loses its voice
  const speak = useRef(voice);
  speak.current = voice;
  const voiced = props.hover?.say !== undefined;
  // LAYER 1, ALL THE POINTS: one point in one look. It is the same function for as long as the data, the
  // encoding and the plot's size are the same, and `MarkSlices` keeps every point it built for as long.
  const screenMark = useMarkScreen(props.screen, svgRef, ['scatter', viewId, xField, yField, colorField, labelField], data.length);
  const pickable = props.nearby !== undefined;
  const build = useMemo<MarkBuilder>(() => {
    return (mark, look) => {
    const d = drawable[mark]!;
    // a point its axes cannot place is not drawn: a mark at a NaN position would be a mark the name says is not there
    if (!paints(d)) return null;
    const hovered = look.hover ?? markHover(undefined, d.rowIds);
    const said = hoverWords(hovered);
    // its own group, or the name a missing one is given (`groupOf`): the fill and the words its legend entry has
    const group = d.category ?? groupOf[mark];
    const title = `${d.id}${group ? ' · ' + group : ''} · ${xLabel} ${d.x} · ${yLabel} ${d.y}${said === undefined ? '' : ' · ' + said}`;
    const text = names?.[mark];
    const name = text === undefined ? undefined : text + ' · ' + title;
    const cx = x(d.x);
    const cy = y(d.y);
    return (
      <circle
        key={d.id}
        data-vzf-nearby={pickable ? d.id : undefined}
        ref={cx >= left && cx <= right && cy >= top && cy <= bottom ? screenMark?.({
          address: [d.id], label: [text, group, `${xLabel} ${d.x}`, `${yLabel} ${d.y}`].filter(Boolean).join(' · '),
          measure: d.y, outline: 'none', plain: true,
        }) : undefined}
        className={`vzf-dot${dimClass(look.selection === 0)}${hoverClass(hovered)}`}
        {...hoverAttrs(hovered)}
        {...speak.current.pointer(hovered, d.id)}
        role={name === undefined ? undefined : 'img'}
        aria-label={name}
        cx={cx}
        cy={cy}
        r={DOT_RADIUS}
        fill={fillOf ? fillOf.get(group) : markInk}
      >
        <title>{name ?? title}</title>
      </circle>
    );
    };
  }, [drawable, paints, groupOf, names, fillOf, markInk, xLabel, yLabel, x, y, left, right, top, bottom, voiced, screenMark, pickable]);
  // the captions of the named points, placed where they fit: bright points first, so the selection decides them
  const labels = useMemo(() => {
    if (labelField === undefined) return undefined;
    return scatterLabels(drawable, labelField, x, y, { left, right, top, bottom }, keep);
  }, [drawable, labelField, keep, x, y, left, right, top, bottom]);
  // a size that leaves the plot too little room to draw readably, along either axis: refused in words naming what is missing (`./refusal/plotRoom.ts`, the one owner),
  // never drawn at no size, a negative one or mirrored, nor with its labels on each other. Its other warnings still go to the collection above it.
  const cramped = plotRoomRefusal('scatter plot', { width, height }, {
    // the margins at a size: the sided pad, its top grown by the notes' lines as above
    layoutAt: (at) => { const lines = linesAt(notes); return { plot: { width: at.width - sided.l - sided.r, height: at.height - sided.t - lines.room - legendRoomAt(at.width) - sided.b }, entries: lines.entries }; },
    labelsFit: {
      ...(drawX ? { width: (length: number) => { const sx = scaleFor(xKind)(xlo, xhi, pad.l, pad.l + length); const at = [0, pad.l + length + pad.r] as const; return labelsFit(xTicksOn(sx, at), sx, 'width', at); } } : {}),
      ...(drawY ? { height: (length: number) => { const sy = scaleFor(yKind)(ylo, yhi, pad.t + length, pad.t); return labelsFit(yTicksOn(sy), sy, 'height'); } } : {}),
    },
  }, view);
  // THE DRAW: whole in one pass up to `WHOLE_DRAW_MARKS` points, in slices past it. A chart refused for
  // room draws no point, so it has no draw (`null`): a draw still running for its old size is cancelled.
  const draw = useMarkDraw(cramped === undefined ? plan : null, build, drawEnd, { ...props.draw, scope: svgRef });
  drawnMarks.current = draw.marks;
  const readNearby = useCallback(() => {
    const marks: NearbyMark[] = [];
    for (let i = 0; i < draw.marks; i++) {
      const d = drawable[i]!;
      if (paints(d)) marks.push({ id: d.id, rowIds: d.rowIds, x: x(d.x), y: y(d.y) });
    }
    return marks;
  }, [drawable, draw.marks, paints, x, y, viewId, xField, yField]);
  const nearby = useNearbyMarks(props.nearby, readNearby, { left, right, top, bottom, width, height }, dropBrush, { onEmit, selection, ready: draw.status === 'whole' && painted > 0 });
  // A PRESS ON AN ENTRY is the act a press on that category's bar makes (`VizBar` · `emit`): the value the group
  // names (`slotPress`, the one owner; a group standing for `7` and `"7"` lands nothing and says why), read
  // against the view's own set on the colour field (`clickEmission`: the selected entry clears it)
  const press = props.selectGroups === true && onEmit !== undefined && colorField !== undefined;
  const ownSet = useMemo(() => selectedSet(undefined, colorField === undefined ? undefined : forField(selection, colorField)), [selection, colorField]);
  const slotRows = useMemo(() => groupOf.flatMap((name, at) => (name === undefined ? [] : [{ name, cell: drawable[at]!.categoryValue }])), [groupOf, drawable]);
  const pickGroup = (group: string): void => {
    const pressed = slotPress(group, slotRows);
    if ('note' in pressed) {
      announce(pressed.note);
      return;
    }
    onEmit!(clickEmission(colorField!, pressed.value, ownSet));
  };
  const legendItems: LegendItem[] = !legendOn ? [] : [
    ...counts.shown.map((g): LegendItem => {
      const member = inSet(g.group, ownSet);
      const said = { key: `group ${g.group}`, text: entryText(g.group, g.share, g.total), ink: inkOf(g.group) };
      return press
        ? { ...said, action: { label: entryName(g, POINTS, true, member && ownSet.exclude), pressed: member && !ownSet.exclude, activate: () => pickGroup(g.group) } }
        : { ...said, name: entryName(g, POINTS, false) };
    }),
    ...(counts.more === undefined ? [] : [{ key: 'more', text: entryText(moreName(counts.more), counts.more.share, counts.more.total), name: moreWords(counts.more, POINTS) }]),
  ];
  const legendTitle = colorField === undefined ? 'groups' : `groups by ${axisTitleOf(colorField, columns, undefined, props.fieldLabels).text}`;
  const entryAt = new Map(counts.shown.map((g, i) => [g.group, i]));
  // WHERE IS IT ON SCREEN (`./locate`): the scales above, read only when the host asks
  usePlotLocator(props.locate, svgRef, () => ({
    plot: { left, right, top, bottom },
    yAxis: props.axisSide ?? 'left',
    // a placeholder span is no scale, so a value asked there has no place (the histogram's rule)
    ...(tickX ? { x: { type: 'number' as const, scale: x, kind: xKind, field: xField } } : {}),
    ...(tickY ? { y: { type: 'number' as const, scale: y, kind: yKind, field: yField } } : {}),
    mark: (name) => name.by !== 'row' ? { missing: 'not-answered' }
      : findMark(drawable, drawnMarks.current, (d) => namesRow(d.rowIds, name.id), (d) => circleBox(x(d.x), y(d.y), DOT_RADIUS), () => data.some((d) => namesRow(d.rowIds, name.id))),
    // dots overlap: a press lands on the last drawn dot that holds the point, and acts on the rows it names
    onTop: (name, at) => {
      const drawn = drawable.slice(0, drawnMarks.current);
      return namesRow(drawn[topmostAt(drawn, at, (d, p) => circleHolds(x(d.x), y(d.y), DOT_RADIUS, p))]?.rowIds, (name as { readonly id: string }).id);
    },
    // a group is where a press on its legend entry acts: an entry that takes a press, and only that (a group cut
    // into "and N more" has none; a group none of whose points is painted is not counted, so not drawn)
    ...(legendOn && press ? { legend: {
      field: colorField!,
      drawing: { left: 0, top: 0, right: width, bottom: height },
      entry: (category: string) => {
        const at = entryAt.get(category);
        if (at !== undefined) return entryBox(legendLayout.items[at]!, pad.l, legendTop);
        return groupOf.includes(category) || data.some((d) => d.category === category) ? { missing: 'not-drawn' as const } : { missing: 'no-mark' as const };
      },
    } } : {}),
  }));
  const chartTitle = props.ariaLabel ?? `scatter of ${yLabel} against ${xLabel}`;
  useChartDescription(() => ({
    viewId, kind: 'scatter', title: chartTitle, selection, hover: props.hover, columns, fieldLabels: props.fieldLabels,
    unavailable: cramped,
    channels: {
      x: { field: xField, label: xLabel, scale: xKind ?? 'linear', domain: tickX ? x.domain : undefined },
      y: { field: yField, label: yLabel, scale: yKind ?? 'linear', domain: tickY ? y.domain : undefined },
      color: colorField === undefined ? undefined : { field: colorField, scale: 'band' },
    },
    // Clipping and partial draws leave the total of paintable points intact.
    // Neither permits reporting that total as the visible count.
    marks: draw.status === 'whole' && !windowX && !windowY && !hasOutside ? painted : undefined,
    partial: draw.status !== 'whole' ? true : undefined,
    omitted: data.length - painted,
    details: { ...nearby.details, draw: draw.status, zoomed: !!(windowX || windowY), brushAxis: mode, filtered: props.undrawn?.filtered },
    actions: [
      ...nearby.actions,
      ...(onEmit && painted ? ['brush'] : []),
      ...(press && legendOn ? ['select'] : []),
      ...(gestures.on ? ['zoom'] : []),
      ...(voiced && painted ? ['hover'] : []),
      ...(drawY && (onReencode || onReencodeRequest) ? ['reencode'] : []),
    ],
  }));
  if (cramped !== undefined) return <>{report}<ChartRefusal sentence={cramped} /></>;
  // WHAT A CHART WITH A WINDOW SAYS (`./window`, the core's words): the windows drawn, the ones it could not draw,
  // whether any mark falls inside, and the view's note
  const shownWindows: ShownChannel[] = [
    ...(windowX === undefined ? [] : [{ channel: 'x' as const, lo: windowX[0], hi: windowX[1] }]),
    ...(windowY === undefined ? [] : [{ channel: 'y' as const, lo: windowY[0], hi: windowY[1] }]),
  ];
  const inWindow = (v: number, span: readonly [number, number] | undefined) => span === undefined || (v >= span[0] && v <= span[1]);
  const windowAt: WindowShown = {
    shown: shownWindows,
    undrawn: (['x', 'y'] as const).filter((c) => props.window?.[c] !== undefined && (c === 'x' ? recordedX : recordedY) === undefined),
    empty: shownWindows.length > 0 && !drawable.some((d) => inWindow(d.x, windowX) && inWindow(d.y, windowY)),
    ...(props.windowNote === undefined ? {} : { note: props.windowNote }),
  };
  const windowWords = windowWordsNow(windowAt, gestures.waiting);
  const onWindow = props.onWindow;
  // THE RANGE IN FORCE AS DRAWN: its band (or box), or, for a side wholly past the drawn axis, the marker at that end
  const shownX = inForce.x ?? inForce.held?.x;
  const shownY = inForce.y ?? inForce.held?.y;
  // the chart's own counts, said in its name while it draws a point and in its one empty sentence when it draws none
  const ownCounts = excludedNote(unheld) + (rowsUndrawn === '' ? '' : ` — ${rowsUndrawn}`);
  // WHY IT IS EMPTY, when no point is painted: the host's count, or the chart's own counts
  const empty = nothingDrawn({
    drawn: painted,
    given: data.length,
    ...(props.undrawn === undefined ? {} : { undrawn: props.undrawn }),
    takes: 'number',
    said: [excludedNote(unheld), rowsUndrawn === '' ? '' : ` — ${rowsUndrawn}`],
  });

  return (
    <>
      <svg
        ref={svgRef}
        className={`vzf-chart vzf-scatter${props.className ? ' ' + props.className : ''}`}
        viewBox={`0 0 ${width} ${height}`}
        // a root that holds controls (label buttons, the brush's keys) is a group: an image's children are presentational
        role={labels || brushEdges !== null || legendOn || gestures.on || nearby.controls ? 'group' : 'img'}
        aria-label={chartTitle + (empty?.name ?? ownCounts) + [...zero, ...outside, ...stopped, ...inForce.notes, ...sharedInk].map((note) => ` — ${note}`).join('') + drawingName(draw) + target.words + (windowWords === '' ? '' : ` — ${windowWords}`)}
        aria-busy={draw.status === 'drawing' ? true : undefined}
        {...gestures.over(nearby.over(handlers), dropBrush)}
        {...nearby.capture}
      >
        {/* the axes (`Axis`, the one part every chart's axis is drawn by) — absent while the FRAME draws
            one merged guide for the stack; the x one absent while the frame draws x once and this chart
            draws only its own y (`axes: 'y'`). The y one stands on the side it was given. */}
        {drawX && <Axis orient="bottom" ticks={placeTicks(xTicks, x)} at={height - pad.b} range={[pad.l, width - pad.r]} labelBounds={edges} />}
        {drawY && <Axis orient={props.axisSide === 'right' ? 'right' : 'left'} ticks={placeTicks(yTicks, y)} at={yAxisX} range={[pad.t, height - pad.b]} labelBounds={edges} hue={props.scaleHue} />}
        {/* the zero guides — furniture, UNDER the data and over the axis lines; each spans the plot box,
            so an x guide runs floor-to-ceiling and a y guide edge-to-edge. It draws no tick and no label:
            the labelled axes stay on the edges where they are readable (and where that consumer's own
            reference image puts them), and this is one line at the scale's zero. */}
        {zeroX !== undefined && 'at' in zeroX && <line className="vzf-zero" x1={zeroX.at} y1={pad.t} x2={zeroX.at} y2={height - pad.b} />}
        {zeroY !== undefined && 'at' in zeroY && <line className="vzf-zero" x1={pad.l} y1={zeroY.at} x2={width - pad.r} y2={zeroY.at} />}
        {/* regression overlay — drawn only where the transform can place both of its ends: a
            least-squares line is a LINEAR statement, and an end with no position would draw at NaN */}
        <WindowClip on={shownWindows.length > 0} left={pad.l} top={pad.t} right={width - pad.r} bottom={height - pad.b}>
        {regression && placeable(xKind, regression.domain[0]) && placeable(xKind, regression.domain[1])
          && placeable(yKind, regression.slope * regression.domain[0] + regression.intercept)
          && placeable(yKind, regression.slope * regression.domain[1] + regression.intercept) && (
          <line
            className="vzf-regline"
            x1={x(regression.domain[0])}
            y1={y(regression.slope * regression.domain[0] + regression.intercept)}
            x2={x(regression.domain[1])}
            y2={y(regression.slope * regression.domain[1] + regression.intercept)}
          />
        )}
        {/* points — the placeable ones (see `drawable` above), as far as the draw has come: all the points,
            with the selection's dimming and the hover laid on them (`./markLayers`) */}
        <MarkSlices plan={plan} drawn={draw.slices} build={build} selections={selections} hovers={hovers} />
        {/* a caption is drawn with its point, never ahead of it */}
        {labels?.map(({ caption, text, kept }, i) => caption && i < draw.marks && (
          <text key={i} className={`vzf-point-label${dimClass(kept)}`}
            x={caption.x} y={caption.y} textLength={caption.width} lengthAdjust="spacingAndGlyphs"
            style={{ pointerEvents: 'none' }} aria-hidden="true">{text}</text>
        ))}
        </WindowClip>
        {/* the brush: a drag while it lasts, else the range in force — a band on x, a band on y, or a box */}
        {preview !== null ? (mode === 'xy' ? <BrushBox x={preview[0]!} y={preview[1]!} />
          : <BrushBand axis={mode} range={preview[0]!} crossStart={mode === 'y' ? pad.l : pad.t} crossSpan={mode === 'y' ? width - pad.r - pad.l : height - pad.t - pad.b} />)
          : shownX !== undefined && shownY !== undefined ? <BrushBox x={shownX} y={shownY} held />
          : shownX !== undefined ? <BrushBand axis="x" range={shownX} crossStart={pad.t} crossSpan={height - pad.t - pad.b} held />
          : shownY !== undefined ? <BrushBand axis="y" range={shownY} crossStart={pad.l} crossSpan={width - pad.r - pad.l} held /> : null}
        {empty !== undefined && <EmptyNote text={empty.text} plot={{ left: pad.l, right: width - pad.r, top: pad.t, bottom: height - pad.b }} />}
        {brushEdges}
        {/* the legend, above the plot and below the notes: each group, its count, and its press where it takes one */}
        {legendOn && <LegendBand className="vzf-scatter-legend" label={legendTitle} field={colorField} items={legendItems} layout={legendLayout.items} left={pad.l} top={legendTop} notes={sharedInk} />}
        {/* interactive axis labels — the y label faces its edge: rotated to read upward on the left, downward on the right */}
        {drawX && <AxisLabel x={(pad.l + width - pad.r) / 2} y={height - 8} text={xLabel} channel="x" field={xField} onOpen={openPicker} {...(xTitle.declared ? { room: width - pad.l - pad.r } : {})} />}
        {drawY && <AxisLabel x={props.axisSide === 'right' ? width - 14 : 14} y={height / 2} text={yLabel} channel="y" field={yField} anchor="middle" rotate={props.axisSide === 'right' ? 90 : -90} hue={props.scaleHue} onOpen={openPicker} {...(yTitle.declared ? { room: height - pad.t - pad.b } : {})} />}
        {/* the notes no warning collection holds (static markup, or this chart used by itself), in ONE
            stack from the top margin down: what a logarithm could not place, a zero guide refused in words
            (never clamped to an edge), a value outside the span its axis was given. Never inside the plot
            or over an axis label; the accessible name above carries the same sentences. */}
        <MarginNotes groups={groups} x={sided.l} y={sided.t - 6} />
        {/* how far the draw has come, for as long as it draws: on the notes' first line, at the plot's other edge */}
        <DrawingNote draw={draw} x={width - sided.r} y={sided.t - 6} />
        {target.mark}
        {/* the window's keys, one tab stop over the plot, only where a person's zoom can be recorded */}
        {gestures.on && <WindowKeys channels={zoomed.map((c) => ({ channel: c.channel, label: c.channel === 'x' ? xLabel : yLabel }))} words={windowWords} left={pad.l} top={pad.t} right={width - pad.r} bottom={height - pad.b} waiting={gestures.waiting} onKeyDown={gestures.onKeyDown} />}
        <WindowNote {...windowAt} right={width - pad.r} top={pad.t} waiting={gestures.waiting} {...(onWindow === undefined ? {} : { onReset: gestures.reset })} />
        {report}
        {nearby.outlines}
        {nearby.controls}
      </svg>
      {nearby.status}
      <EncodingPicker
        open={pickerChannel !== null}
        viewId={viewId}
        channel={pickerChannel ?? 'x'}
        columns={columns}
        fits={fits}
        currentField={pickerChannel === null ? undefined : pickerChannel === 'x' ? xField : boundField(encoding, pickerChannel, yField)}
        onReencode={(v, c, f) => onReencode?.(v, c, f)}
        onClose={closePicker}
      />
    </>
  );
}
