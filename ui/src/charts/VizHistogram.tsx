/**
 * `<VizHistogram>` — a responsive SVG histogram over HOST-COMPUTED buckets,
 * with a bucket-snapping interval brush. THE PROOF CHART for the primitives
 * tier: it is composed ONLY from the public pieces its five siblings already
 * ride (`../primitives`) — scales + date handling, `useHorizontalBrush` /
 * `BrushOverlay` (the gesture machinery + completion discipline),
 * `AxisLabel` / `useReencodePicker` / `defaultCompat` (the re-encode seam),
 * `keyActivates`, and the contract's `selfSelectedInterval` — no forked
 * internals anywhere.
 *
 * TRANSFORM OWNERSHIP (the load-bearing rule): the chart receives READY bins
 * (`{ x0, x1, count }`, numeric or ISO-date edges — `src/data`'s
 * `equalWidthBins`/`recountBins` is the canonical host helper) and NEVER
 * bins, counts, or re-buckets. Under a crossfilter the HOST recomputes the
 * counts against the same fixed edges (the VizBar recompute pattern) — the
 * edges must stay stable while this chart's own brush is live, or the
 * gesture would move its own target.
 *
 * GESTURES (all through the shared brush primitive — one pointer surface, no
 * competing click handlers):
 *   - drag across buckets → ONE interval emission from the first bucket's
 *     `x0` to the last one's `x1` — SNAPPED to bucket boundaries, so the
 *     filter names edges the host actually computed (the VizLine
 *     snap-to-data discipline); a drag over no bucket emits nothing (never
 *     fabricate);
 *   - click a single bar (the brush primitive's sub-4px tap arm) → that
 *     bucket's interval;
 *   - click the selected bucket AGAIN → the CLEARED interval (`rawValue:
 *     null`), releasing the filter — derived honestly from the fold's own
 *     clause (`selfSelectedInterval`), never from local state.
 * Buckets inside the view's own live interval wear the selection outline.
 * The emitted interval is THE BIN RULE AS A RANGE (`pressedRange` → the
 * library's `binRange`): `[x0, { exclusive: x1 }]`, and `[x0, x1]` when it
 * ends at the last bucket — d3-array's `bin` rule, so a press selects
 * exactly the rows the bars it covers count, and a row on a shared edge is
 * kept by the right-hand bucket alone. The left-out end is drawn hollow.
 *
 * The x axis label is the re-encode affordance (contract mode asks the HOST);
 * the built-in picker rides `defaultCompat`, so the x channel honestly
 * restricts to numeric/date columns. Counts have no axis and no picker —
 * they are the host's aggregate, not an encodable channel.
 *
 * DATE edges ride the same rail VizLine uses: ISO-8601 strings positioned by
 * epoch (`epochOf` — an unparseable edge's bucket is SKIPPED, never guessed)
 * and emitted through the one documented numeric-tuple cast.
 */
import { HISTOGRAM_PAD as PAD } from './chartPads.js';
import { completeBin } from './positions/aggregates.js';
import { noValueNote } from '../primitives/scales.js';
import { useChartDescription } from '../chartContext/useChartDescription.js';

import type { TitledColumn } from 'vizfootprint/def';
import { useMarkWarnings } from './frameWarnings/markWarnings.js';
import { MarginNotes, noteRoom } from './frameWarnings/MarginNotes.js';
import { drawYTarget, useFrameYFormat, withYTarget } from '../primitives/yTarget.js';
import { useMemo, type JSX } from 'react';
import type { ChartEmission } from 'vizfootprint/selection';
import type { ColumnView, ViewEncoding, FitView } from '../adapter/types.js';
import type { RenderSelection } from '../contract/types.js';
import { selfSelectedInterval } from '../contract/selection.js';
import { dateValue, findMark, namesRow, rectBox, usePlotLocator } from './locate/index.js';
import type { LocatePort, MarkScreen } from '../contract/locate.js';
import { observeRecord } from './recordRef.js';
import type { RecordRef } from '../compose/links/types.js';
import { useMarkScreen, markOutline } from './markScreen.js';
import { pointerValue, dateOfEpoch, domainOr, countSpan, linearScale, scaleFor, excludedNote, noBucketsCoveredNote, type OutsideAsk, type ChartDomain } from '../primitives/scales.js';
import { announce } from '../primitives/announce.js';
import { edgePos, edgeLabel, inEdgeOrder, isRangeInForce, pressedRange, toGeoms, type BinGeom, type HistogramBinDatum } from './histogramBins.js';
import { unitSign } from '../primitives/amount.js';
import { AxisLabel } from '../primitives/AxisLabel.js';
import { axisTitleOf } from './axisTitle.js';
import { edgeLabelsFit, edgeTicks } from './edgeTicks.js';
import { useHorizontalBrush, BrushOverlay } from '../primitives/brush.js';
import { BrushBand } from '../primitives/brushAxis.js';
import { valueAtThumb } from '../primitives/brushKeys.js';
import { EmptyNote, nothingDrawn } from '../primitives/nothingDrawn.js';
import type { UndrawnRows } from '../contract/marks/types.js';
import { inForceOn, finiteBound, endValue } from '../primitives/rangeInForce.js';
import { keyActivates } from '../primitives/pointSelect.js';
import { useReencodePicker } from '../primitives/reencode.js';
import { boundField } from './binding.js';
import { ShareMark, countWords, highlightedParts, shareCover, shareTip, totalText } from './share/index.js';
import { MIN_SELECTED_HEIGHT, SelectedBinOutline } from './selectedBin.js';
import { EncodingPicker } from './EncodingPicker.js';
import { hoverAttrs, hoverClass, hoverWords, markHover, useHoverVoice, type HoverPort } from './hover/index.js';
import { GroupKey, groupKeyLayout } from './groups/GroupKey.js';
import { ChartRefusal } from './refusal/ChartRefusal.js';
import { plotRoomRefusal } from './refusal/plotRoom.js';
import { useViewRoom } from './refusal/viewRoom.js';
import { OverlaidBins, overlayNotes } from './groups/OverlaidBins.js';
import { sharedBins } from './groups/steps.js';
import { groupedName } from './groups/groups.js';
import { overlaidBins, type GroupPlan } from './groups/plan.js';

export type { HistogramBinDatum } from './histogramBins.js';

export interface VizHistogramProps {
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

/**
 * THE MARGIN BOX this chart draws inside — and its ONE owner. EXPORTED so a
 * frame can put this chart's plot box exactly where every other layer's is
 * (`VizFrame`): the frame offsets each layer by its own pad, so an alignment
 * computed there can never drift from the box drawn here.
 */
export { PAD };

export function VizHistogram(props: VizHistogramProps): JSX.Element {
  // the layout this chart is drawn inside, if any: a refusal names the host's size (`./refusal/viewRoom.tsx`)
  const view = useViewRoom();
  const frameFormat = useFrameYFormat();
  const {
    viewId = 'histogram',
    data: input,
    countLabel = 'rows',
    selection,
    columns = [],
    fits,
    encoding = {},
    onEmit,
    onReencode,
    onReencodeRequest,
    width = 420,
    height = 340,
  } = props;
  // ONE binding for the x channel — the session's when it named one, this chart's
  // own `field` otherwise; label, accessible name and emit all use it.
  const field = boundField(encoding, 'x', props.field ?? 'value');
  // a declared label and unit title the axis ("Mass (kg)"); with none, the field as always
  const title = axisTitleOf(field, columns, props.label, props.fieldLabels);
  const label = title.text;

  // WHICH CURVE THE BIN AXIS IS DRAWN ON. Only x: this chart's y is a COUNT read as a length from a
  // baseline, and on a logarithmic axis a bar four times as long is not four times the value (the
  // def door's law 11c, `zeroAnchorsChannel`) — so `transform.y` is ignored. Log-spaced bins on x
  // are exactly the legitimate case that law leaves open.
  const given = useMemo(() => input.filter(completeBin), [input]);
  const noValue = input.length - given.length;
  const xKind = props.domain?.transform?.x;
  // GROUPED (`groupField`): the groups in the order the frame gave (`domain.groups`), else sorted, and the bins
  // drawn — one per group and pair of edges — with the rest said, or the chart refused when the groups'
  // edges differ (`./groups/plan.ts`, the one owner the adapter's words read too). Ungrouped, the bins as given.
  const placed = useMemo((): { readonly geoms: readonly BinGeom[]; readonly excluded: number; readonly overlay?: GroupPlan<BinGeom> } => {
    if (props.groupField === undefined) return toGeoms(given, xKind);
    const { plan, excluded } = overlaidBins(props.groupField, given, props.domain?.groups, xKind);
    return { geoms: plan.marks, excluded, overlay: plan };
  }, [given, xKind, props.groupField, props.domain?.groups]);
  const { geoms, excluded, overlay } = placed;
  const groupRead = overlay?.read;
  // THE BUCKETS a reader presses and the axis spans: one per pair of edges, IN EDGE ORDER, whatever order the
  // host gave them in (which bucket is last decides whether a press keeps its top edge, `pressedRange`).
  // Ungrouped they are the bins as given, sorted; grouped, the distinct edges of every group's bins (`./groups/steps.ts`)
  const spans = groupRead === undefined ? inEdgeOrder(geoms) : sharedBins(geoms);
  // the frame's domain when a frame gave one, the buckets' own span otherwise (../primitives/scales.ts).
  // No bins at all under a LOGARITHMIC axis falls back to [0, 0] rather than the ordinary [0, 1]: every
  // surviving `geom`'s edges are already positive (`toGeoms` filtered them), so [0, 1] here could only
  // ever be this empty placeholder — and handed to `logDomain` as a real span, its `1` would be read as
  // a genuine positive high bound instead of "nothing was placeable at all" (see `extentFor`'s doc).
  const [d0, d1] = domainOr(
    props.domain?.x,
    spans.length > 0 ? [spans[0]!.p0, spans[spans.length - 1]!.p1] : xKind === 'log' ? [0, 0] : [0, 1],
    xKind,
  );
  const x = scaleFor(xKind)(d0, d1, PAD.l, width - PAD.r);
  const axes = props.axes ?? true;

  // the frame's ceiling when a frame gave one (never below 1, so a bin always has height), this chart's own
  // maximum otherwise. Through `countSpan` (zero up to the ceiling, never below one; `domainOr` inside it holds the guard): a ceiling that is
  // not a finite number is not a ceiling, and scaling by it would draw every bin at nothing.
  const max = countSpan(props.domain?.y, withYTarget([0, Math.max(...geoms.map((g) => g.count))], props.domain?.yTarget, 'count'))[1];
  // …and the words for a bin outside the span it was GIVEN (`outsideNotes`, the one owner): on x a bin
  // that starts before the span or ends after it, on y a bin taller than the ceiling. Each is drawn at
  // its true place, which is past the plot's edge, so the count is what says it is there.
  const dated = geoms.length > 0 && typeof geoms[0]!.x0 === 'string';
  const outsideAxes: OutsideAsk[] = [
    { channel: 'x', given: props.domain?.x, values: geoms.map((g) => [g.p0, g.p1] as const), noun: ['bin', 'bins'], undeclared: true, ...(xKind === undefined ? {} : { kind: xKind }), ...(dated ? { format: dateOfEpoch } : {}) },
    { channel: 'y', given: props.domain?.y, values: geoms.map((g) => g.count), count: true, noun: ['bin', 'bins'], undeclared: true },
  ];
  const groupNotes = overlay === undefined ? [] : overlayNotes(overlay, given);
  const notes = { excluded, noValue, ...(groupNotes.length === 0 ? {} : { groups: groupNotes }) };
  const { excluded: unheld, noValue: missing, outside, hasOutside, grouped, groups, report, linesAt } = useMarkWarnings(outsideAxes, notes);
  // the top margin grows only when this chart draws more than one note line itself (`noteRoom`), decided
  // before the plot is laid out, so the first render is already right; a grouped chart standing alone
  // draws its key below its notes (a frame draws it beside the plot)
  const keyAt = (w: number) => (groupRead !== undefined && props.groupKey !== false ? groupKeyLayout(groupRead, w - PAD.l - PAD.r, 'outline') : undefined);
  /** The plot's top at a width: the notes' room, then the key's rows (a function, so the room check reads the same layout). */
  const topAt = (w: number, room: number): number => { const k = keyAt(w); return k === undefined ? PAD.t + room : PAD.t + room + k.height; };
  const key = keyAt(width);
  const keyTop = PAD.t + noteRoom(groups);
  const top = topAt(width, noteRoom(groups));
  const plot = height - top - PAD.b;
  const plotBottom = height - PAD.b;
  const countHeight = linearScale(0, max, 0, plot);
  const y = (count: number) => plotBottom - countHeight(count);
  // THE HIGHLIGHTED PART of each bin, by the one rule every chart reads it with (`./share`): what the
  // host sent on the bin, its total, and the pixels between its edges, which is the room its label has
  // (overlaid outlines draw no highlighted part: `overlayNotes` says so when a host sent one)
  const hl = highlightedParts(groupRead === undefined ? geoms.map((g) => ({ sent: g.highlightCount, total: g.count, slot: x(g.p1) - x(g.p0) })) : [], ['bin', 'bins'], countLabel);
  // said in the chart's name, not drawn: the note line is the tallest bin's label line (`./share` · `unknownInName`)
  const named = [...outside, ...hl.inName, ...grouped];

  // the view's OWN live interval, from the addressable fold — the outline and
  // the click-again-clear comparison both ride it (never local state)
  const own = selection ? selfSelectedInterval(selection) : null;
  // a bound is placed as every chart places one: an ISO date by its epoch, a number only when it is finite
  // (`finiteBound`), so a clause that cannot be placed outlines no bin
  const placeBound = (bound: unknown): number | null => (typeof bound === 'string' ? edgePos(bound) : finiteBound(bound));
  // an end that leaves its value out is placed at its value (`endValue`): the outline covers the bins inside the range
  const ownLo = own ? placeBound(endValue(own[0])) : null;
  const ownHi = own ? placeBound(endValue(own[1])) : null;
  const isSelected = (g: BinGeom): boolean => ownLo !== null && ownHi !== null && g.p0 >= ownLo && g.p1 <= ownHi;

  const clearedEmission = (): ChartEmission => ({ rawValue: null, encoding: { kind: 'interval', field } });
  // a press on bucket `at` lands the bin rule as a range (`pressedRange`): `[x0, { exclusive: x1 }]`, the last
  // bucket `[x0, x1]` — so the rows it selects are the rows the bar counts
  // (every bucket a press reaches is one of `spans`: the bars drawn ungrouped, the shared buckets grouped, the tap's hit)
  const pressOf = (g: BinGeom): readonly [unknown, unknown] => pressedRange(spans, spans.indexOf(g));
  // THE ONE TEST of what a press on a bucket does: it clears when the range it lands is the range in force.
  // The words ("click to clear") and `aria-pressed` say this; the outline (`isSelected`) is where the bar is drawn
  const pressClears = (g: BinGeom): boolean => isRangeInForce(own, pressOf(g));
  const emitBin = (g: BinGeom): void => {
    const pressed = pressOf(g);
    if (isRangeInForce(own, pressed)) {
      // clicking the selected bucket again CLEARS the interval — releasing the filter
      onEmit?.(clearedEmission());
      return;
    }
    // date edges and a left-out end on the interval rail: src/selection/emission.ts's ChartEmission tuple is
    // typed numerically (predates date intervals); src/data's IntervalClause
    // types + evaluates both — the same documented cast VizLine carries.
    onEmit?.({ rawValue: pressed as unknown as [number, number], encoding: { kind: 'interval', field } });
  };

  // THE RANGE IN FORCE, drawn from the view's own clause at every render (`inForceOn`, the one owner): an
  // act from anywhere is drawn, a cleared or stepped-back one is not, and a drag is drawn only while it lasts.
  // A BUCKET EDGE AS THE AXIS SAYS IT (`edgeLabel`, the ticks' words), kept only where it reads back as the
  // edge itself; a finer edge is said in full, so two neighbouring edges never read alike. On a date axis a
  // bound recorded as an epoch number is said as a date (`dateOfEpoch`, the words a thumb between edges says),
  // never as the number.
  const edgeWords = (edge: number | string): string => {
    if (typeof edge === 'string') return edgeLabel(edge);
    if (dated) return dateOfEpoch(edge);
    const words = edgeLabel(edge);
    return Number(words) === edge ? words : String(edge);
  };
  // A bucket edge is placed as the outline above places it (`placeBound`) and said as the ticks say it (`edgeWords`).
  const inForce = inForceOn(selection, { x: { scale: x, kind: xKind, field, label, read: placeBound, format: (b) => (typeof b === 'number' || typeof b === 'string' ? edgeWords(b) : String(b)) } }, (other) => axisTitleOf(other, columns, undefined, props.fieldLabels).text);

  // ONE gesture surface — the shared brush primitive; its sub-4px tap arm IS
  // the bar click (no competing per-bar click handlers, no double emissions)
  // THE KEYBOARD PATH to the same act (`../primitives/brushKeys.tsx`): one step is one BUCKET EDGE, because a
  // drag snaps to the edges (`snap` below) and a smaller step would preview a range the record would not hold
  const bucketEdges = spans.length === 0 ? [] : [...spans.map((g) => g.x0), spans[spans.length - 1]!.x1];
  const stops = spans.length === 0 ? [] : [...spans.map((g) => x(g.p0)), x(spans[spans.length - 1]!.p1)];
  const { svgRef, brush, handlers, edges: brushEdges } = useHorizontalBrush({
    held: inForce.held?.x ?? null,
    // only where a gesture can land an act (`onEmit`)
    ...(onEmit === undefined ? {} : { keys: {
      label,
      stops,
      // a thumb rests on a bucket edge and says that edge; between edges (never reached by a key), the value there
      valueAt: (px: number) => {
        const at = stops.findIndex((stop) => Math.abs(stop - px) < 1e-6);
        // at an edge, the edge as its bin holds it: a key lands the record's own type
        if (at >= 0) return { now: edgePos(bucketEdges[at]!)!, text: edgeWords(bucketEdges[at]!), bound: bucketEdges[at]! };
        // past the plot (an end of a range in force past the drawn axis), the scale's own inverse, never the axis's end
        const now = valueAtThumb(x, px);
        return { now, text: dated ? dateOfEpoch(now) : String(now), ...(dated ? { bound: dateOfEpoch(Math.round(now)) } : {}) };
      },
      // a bound is said only once the chart's own reading (`inForceOn` above) placed it: an edge position exists
      say: (bound: unknown) => ({ now: edgePos(bound as number | string)!, text: edgeWords(bound as number | string) }),
      crossStart: top,
      crossSpan: plot,
    } }),
    plotLeft: PAD.l,
    plotRight: width - PAD.r,
    width,
    field,
    snap: (loPx, hiPx) => {
      // an end on a bucket edge (where every key rests) is that edge exactly, decided from the edges, never
      // from a pixel read back through the scale, whose last digit can put the end inside the next bucket
      const valueAt = (px: number): number => {
        const at = stops.findIndex((stop) => Math.abs(stop - px) < 1e-6);
        return at >= 0 ? edgePos(bucketEdges[at]!)! : x.invert(px);
      };
      const lo = valueAt(loPx);
      const hi = valueAt(hiPx);
      const covered = spans.flatMap((g, i) => (g.p1 > lo && g.p0 < hi ? [i] : []));
      // a range over no bucket has nothing to snap to — never fabricate; the reader is told, as the line tells it
      if (covered.length === 0) {
        announce(noBucketsCoveredNote());
        return null;
      }
      // one interval spanning the covered buckets, snapped to their edges by the bin rule
      return pressedRange(spans, covered[0]!, covered[covered.length - 1]!) as unknown as [number, number];
    },
    onTap: (px) => {
      // the value under the pointer, and the axis's own end where the pointer was held at the plot's edge
      // (`pointerValue`): the edge pixel's inverse can fall past the last bucket's end in its last digit,
      // and a tap in the right margin then cleared the selection where it should pick the last bucket
      const v = pointerValue(x, px);
      const hit = spans.find((g, i) => v >= g.p0 && (v < g.p1 || (i === spans.length - 1 && v <= g.p1)));
      if (!hit) {
        // a click beside every bucket — clear, the scatter/line tap discipline
        onEmit?.(clearedEmission());
        return;
      }
      emitBin(hit);
    },
    onEmit,
  });

  const { pickerChannel, openPicker, closePicker } = useReencodePicker(onReencodeRequest);
  const voice = useHoverVoice(props.hover);

  // edge ticks, thinned by the pixels actually available (`./edgeTicks.ts`, shared with the heatmap)
  const edges = edgeTicks(spans, x, width - PAD.l - PAD.r);

  const target = drawYTarget(props.domain?.yTarget, [0, max], y, PAD.l, width - PAD.r, 4, undefined, frameFormat);
  // WHERE IS IT ON SCREEN (`./locate`): the bin axis and the count axis above, read only when the host asks.
  // A bin's box is the bar it is drawn as; an overlaid group's outlines answer no bin.
  usePlotLocator(props.locate, svgRef, () => ({
    plot: { left: PAD.l, right: width - PAD.r, top, bottom: plotBottom },
    // with no bins and no domain a frame declared, the chart draws nothing on either scale (no edge ticks, no bar):
    // the fallback span it sizes itself by is not a scale, so a value asked there has no place
    ...(spans.length > 0 || props.domain?.x !== undefined ? { x: { type: 'number', scale: x, kind: xKind, read: dateValue, field } } : {}),
    ...(spans.length > 0 || props.domain?.y !== undefined ? { y: { type: 'number', scale: linearScale(0, max, plotBottom, top) } } : {}),
    mark: (name) => {
      if (name.by === 'category' || name.by === 'cell' || groupRead !== undefined) return { missing: 'not-answered' };
      const matches = (g: { readonly x0: number | string; readonly rowIds?: readonly (string | undefined)[] }): boolean => (name.by === 'bin' ? g.x0 === name.x0 : namesRow(g.rowIds, name.id));
      return findMark(geoms, geoms.length, matches, (g) => rectBox(x(g.p0) + 1, y(g.count), Math.max(1, x(g.p1) - x(g.p0) - 2), countHeight(g.count)), () => given.some(matches));
    },
  }));
  const screenMark = useMarkScreen(props.screen, svgRef, ['histogram', viewId, field, countLabel], input.length,
    groupRead === undefined ? undefined : 'unsupported');
  // groups a reader could not tell apart, or bins that do not share their edges: refused in words, never
  // truncated, merged or overlapped
  const refusal = overlay?.refused;
  // a size that leaves the plot too little room to draw readably, along either axis: refused in words naming what is missing (`./refusal/plotRoom.ts`, the one owner),
  // never drawn at no size, a negative one or mirrored, nor with its labels on each other. Its other warnings still go to the collection above it.
  const cramped = refusal ?? plotRoomRefusal('histogram', { width, height }, {
    layoutAt: (at) => { const lines = linesAt(notes); return { plot: { width: at.width - PAD.l - PAD.r, height: at.height - topAt(at.width, lines.room) - PAD.b }, entries: lines.entries }; },
    // the edge labels as this chart thins them, on a plot that long (none while the frame draws the guide)
    ...(axes ? { labelsFit: { width: (length: number) => { const at = scaleFor(xKind)(d0, d1, 0, length); return edgeLabelsFit(spans, edgeTicks(spans, at, length), at); } } } : {}),
  }, view);
  const chartTitle = props.ariaLabel ?? `histogram of ${label}`;
  useChartDescription(() => ({
    viewId, kind: 'histogram', title: chartTitle, selection, hover: props.hover, columns, fieldLabels: props.fieldLabels,
    unavailable: cramped,
    channels: {
      x: {
        field, label, scale: dated ? 'date' : xKind ?? 'linear',
        domain: spans.length || props.domain?.x ? x.domain : undefined,
      },
      y: { label: countLabel, scale: 'linear', domain: spans.length || props.domain?.y ? [0, max] : undefined },
      group: groupRead && { field: groupRead.field, scale: 'band', domain: groupRead.names },
    },
    marks: hasOutside ? undefined : geoms.length,
    omitted: input.length - geoms.length,
    details: { bins: spans.length, aggregate: 'count', filtered: props.undrawn?.filtered },
    actions: [
      ...(onEmit && geoms.length ? ['brush', 'select'] : []),
      ...(props.hover?.say && geoms.length ? ['hover'] : []),
      ...(axes && (onReencode || onReencodeRequest) ? ['reencode'] : []),
    ],
  }));
  if (refusal !== undefined) return <ChartRefusal sentence={refusal} />;
  if (cramped !== undefined) return <>{report}<ChartRefusal sentence={cramped} /></>;
  // WHY IT IS EMPTY, when no bin is placed: the host's count, or what a logarithm left out (already in the name).
  // Its x is ticked at bin edges only, so with no bin it draws no tick, whatever span it was given.
  const empty = nothingDrawn({ drawn: geoms.length, given: input.length, ...(props.undrawn === undefined ? {} : { undrawn: props.undrawn }), said: [excludedNote(unheld), noValueNote(missing)] });

  return (
    <>
      <svg
        ref={svgRef}
        className={`vzf-chart vzf-histogram${props.className ? ' ' + props.className : ''}`}
        viewBox={`0 0 ${width} ${height}`}
        role="group"
        aria-label={chartTitle + (empty?.name ?? '') + (groupRead === undefined ? '' : groupedName(groupRead)) + (empty === undefined ? excludedNote(unheld) + noValueNote(missing) : '') + [...named, ...inForce.notes].map((note) => ` — ${note}`).join('') + target.words}
        {...handlers}
      >
        {/* baseline */}
        {axes && <line className="vzf-axis" x1={PAD.l} y1={plotBottom} x2={width - PAD.r} y2={plotBottom} />}
        {/* buckets: a full-height HIT area (keyboard + tooltip) + the count bar */}
        {groupRead !== undefined ? (
          <OverlaidBins read={groupRead} bins={spans} geoms={geoms} x={x} y={y} top={top} plot={plot} plotBottom={plotBottom} label={label} countLabel={countLabel}
            isSelected={isSelected} pressClears={pressClears} hover={props.hover} voice={voice} colorOf={props.colorOf} onPress={emitBin} />
        ) : geoms.map((g, i) => {
          const px0 = x(g.p0);
          const px1 = x(g.p1);
          const barY = y(g.count);
          const h = countHeight(g.count);
          const visible = g.count >= 0 && g.count <= max && g.p0 >= d0 && g.p1 <= d1;
          const sel = isSelected(g);
          const clears = pressClears(g);
          const range = `${edgeLabel(g.x0)}–${edgeLabel(g.x1)}`;
          const { share, label: shareLabel } = hl.parts[i]!;
          // the bin's rows under the host's hover (`./hover`, the one rule): the outline, the words, and its voice
          const hovered = markHover(props.hover, g.rowIds, g.count);
          const hoverSaid = hoverWords(hovered);
          const said = countWords(share, g.count, countLabel);
          return (
            <g key={`${g.x0}`} {...voice.both(hovered, `${g.x0}`)}>
              {/* the highlighted part, UNDER the bar: the bar then wears no fill and keeps its selection outline on top */}
              <ShareMark share={share} x={px0 + 1} y={barY} width={Math.max(1, px1 - px0 - 2)} height={h} colour="var(--vzf-brand)" partColour={props.highlightColor} />
              {observeRecord({
                preview: visible && g.count > 0 ? props.recordRef?.(g) : undefined,
                value: g.count, band: true, draw: ref =>
                  <rect ref={ref}
                    className={`vzf-histbar${sel ? ' vzf-selected' : ''}${hoverClass(hovered)}`}
                    {...hoverAttrs(hovered)}
                    x={px0 + 1}
                    y={barY}
                    width={Math.max(1, px1 - px0 - 2)}
                    height={h}
                    fill="var(--vzf-brand)"
                    {...shareCover(share)}
                    aria-hidden="true"
                  />
              }, props.recordRef && JSON.stringify([g.x0, g.x1]))}
              {/* a selected bar too short to carry its stroke (a bin counting nothing draws none) wears the least-height outline */}
              {sel && h < MIN_SELECTED_HEIGHT && <SelectedBinOutline x0={px0} x1={px1} top={barY} baseline={plotBottom} />}
              {g.count > 0 && (
                <text className="vzf-barval" x={(px0 + px1) / 2} y={barY - 5} textAnchor="middle" aria-hidden="true">
                  {shareLabel ?? `${totalText(g.count)}${unitSign(countLabel)}`}
                </text>
              )}
              {/* the full-height transparent HIT area rides on top: hover
                  tooltips + keyboard focus for the whole bucket, empty or not
                  (pointer gestures still bubble to the svg's brush surface) */}
              <rect
                className="vzf-hist-hit"
                ref={visible ? screenMark?.({
                  address: [g.x0, g.x1], label: range + shareTip(share), measure: g.count, outline: markOutline(sel),
                  numericBin: typeof g.x0 === 'number' && typeof g.x1 === 'number' ? [g.x0, g.x1] : undefined,
                }) : undefined}
                x={px0}
                y={top}
                width={Math.max(1, px1 - px0)}
                height={plot}
                role="button"
                tabIndex={0}
                aria-pressed={clears}
                aria-label={`${label} ${range} (${said})${hoverSaid === undefined ? '' : ` — ${hoverSaid}`}`}
                data-bucket={`${g.x0}`}
                onKeyDown={keyActivates(() => emitBin(g))}
              >
                <title>{`${range} · ${said}${hoverSaid === undefined ? '' : ` · ${hoverSaid}`} · click to ${clears ? 'clear' : 'select'}`}</title>
              </rect>
            </g>
          );
        })}
        {/* bucket-edge ticks — the brush snaps to exactly these values (absent while the FRAME draws the guide) */}
        {axes && edges.map((e, i) => (
          <g key={`e${i}`}>
            <line className="vzf-axis" x1={x(e.pos)} y1={plotBottom} x2={x(e.pos)} y2={plotBottom + 4} />
            <text className="vzf-tick" x={x(e.pos)} y={plotBottom + 16} textAnchor="middle">
              {e.label}
            </text>
          </g>
        ))}
        {/* the brush: a drag while it lasts, else the range in force */}
        {brush !== null ? <BrushOverlay brush={brush} y={top} height={plot} /> : <BrushBand axis="x" range={inForce.x ?? inForce.held?.x ?? null} crossStart={top} crossSpan={plot} held />}
        {empty !== undefined && <EmptyNote text={empty.text} plot={{ left: PAD.l, right: width - PAD.r, top, bottom: plotBottom }} />}
        {brushEdges}
        {/* the interactive x axis label — the re-encode affordance */}
        {axes && <AxisLabel x={(PAD.l + width - PAD.r) / 2} y={height - 8} text={label} channel="x" field={field} onOpen={openPicker} {...(title.declared ? { room: width - PAD.l - PAD.r } : {})} />}
        {/* the notes no warning collection holds (static markup, or this chart used by itself): one stack
            in the top margin, never inside the plot or over an axis label. The accessible name carries the same. */}
        <MarginNotes groups={groups} x={PAD.l} y={PAD.t - 6} />
        {key === undefined ? null : <GroupKey read={groupRead!} layout={key} left={PAD.l} top={keyTop} swatch="outline" colorOf={props.colorOf} />}
        {target.mark}
        {report}
      </svg>
      <EncodingPicker
        open={pickerChannel !== null}
        viewId={viewId}
        channel={pickerChannel ?? 'x'}
        columns={columns}
        fits={fits}
        currentField={pickerChannel === null ? undefined : boundField(encoding, pickerChannel, field)}
        onReencode={(v, c, f) => onReencode?.(v, c, f)}
        onClose={closePicker}
      />
    </>
  );
}
