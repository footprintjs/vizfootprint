/**
 * THE FRAME — several layers of marks over ONE margin box, ONE pair of scales
 * and ONE guide (R6). A view is an ordered stack of layers and the frame owns
 * the scales (Wickham: "scales are common across layers"); this component owns
 * the two things that makes true on screen:
 *
 *   1. ONE MARGIN BOX. Every layer's PLOT box is the same rectangle, so equal
 *      values land on equal pixels. The charts have different margins of their
 *      own (a line keeps 52px for its y ticks, a bar 38), so the frame takes
 *      the UNION of them as its own margin and then offsets each layer by ITS
 *      pad. The frame and each chart import their margins from chartPads.
 *   2. ONE GUIDE, OR TWO SIDES. Under `guide: 'merged'` every layer is drawn
 *      with `axes={false}` and the FRAME draws the axes once, from the frame's
 *      own domain. Under `'per-layer'` a single layer draws its own pair,
 *      inside the same box. Two or more layers under `'per-layer'` are THE
 *      TWO-AXIS FIGURE: the frame still draws the axes it was given (x, drawn
 *      once — one frame has one x), and each layer whose y is its OWN scale
 *      (`ownY`) draws only that y — the first on the LEFT edge, the second on
 *      the RIGHT (`axes: 'y'` + `axisSide`, `FrameLayerDraw`). A frame has two
 *      sides, so a third own y is refused upstream in words (`stackRefusal`
 *      in `contract/renderers.tsx`, law 1); this component draws what it is
 *      handed without knowing that happened, and hands a third the left edge
 *      rather than hiding it. A layer with no y of its own draws no axes — the
 *      frame's are its. WHICH MARKS may hold an edge is upstream's law too
 *      (law 2): a line or a point either side, a BAR the first one only — the
 *      classic bars-left, line-right figure — so the edge this component hands
 *      out in declaration order is the edge that law was written against.
 *   3. THE WORDS. Two scales on one frame are two claims, and the frame must
 *      say so: `words` — the renderer's sentence, one owner — is rendered in
 *      the frame's own CAPTION REGION (a strip inside the frame's height, below
 *      the plot, taken from the margin the way a slanted tick takes its room)
 *      and in the accessible label. A dual axis that says nothing is the lie.
 *   4. THE INK MATCHES THE SCALE. On that same two-scale frame the frame hands
 *      each own-y layer one of two HUES (`SIDE_HUES`, `FrameLayerDraw.scaleHue`)
 *      and the layer draws its own axis and its unsplit marks in it — so which
 *      marks belong to which edge is on the plot, not only in the words. The
 *      frame owns the hues for the same reason it owns the sides: only it knows
 *      there are two. A one-scale frame hands out none.
 *
 * The margin is still ONE union: a right axis adds its room on the right
 * (`padOnSide` — the chart's own pad mirrored, the same object the chart draws
 * by), and the caption adds its strip below, each ONLY when drawn — a frame
 * with neither is byte-identical to the frame before they existed.
 *
 * Layers supply their draw callback and any series key. The frame draws the
 * keys after the common plot and reads no rows. Its merged axis labels carry
 * text only because a re-encode action needs a specific layer.
 *
 * The stack is N svgs in one box rather than one svg with N groups: every
 * chart component owns its own `<svg>` (plus the encoding picker beside it),
 * and the alternative is six charts that can only be drawn inside a frame.
 * The pointer law that follows is in styles.css at `.vzf-frame-layer`.
 */
import { useChartDescription } from '../chartContext/useChartDescription.js';
import { referencePlot } from './frameReference.js';
import type { ReactNode } from 'react';
import { frameKeys } from './lineLegend/FrameKeys.js';
import { FrameLegendActions } from './lineSelection/controls.js';
import type { FrameSeriesKey } from './lineLegend/frameKey.js';
import { FrameWarnings, MarkWarningLayer } from './frameWarnings/WarningList.js';
import { ViewRoomLayer } from './refusal/viewRoom.js';
import { useMountedFrame } from './frameWarnings/markWarnings.js';
import type { WarningPlacement } from './frameWarnings/WarningNotes.js';
import { frameTarget, frameTargetFormat } from './frameTarget.js';
import { CAPTION_ROOM, scaleDetails, useCaptionRoom } from './frameCaption.js';
import { dateOrderLayout, DateOrderNotes, DateOrderRefusal, type DateOrderNote } from '../dateOrder/index.js';
import { fitTick, slantsLabels } from './tickFit.js';
import { LINE_PAD, BAR_PAD, POINT_PAD, HISTOGRAM_PAD, BOXPLOT_PAD } from './chartPads.js';
import { FrameYFormat } from '../primitives/yTarget.js';
import { AXIS_LABEL_CHAR_PX, clipToWidth, dayOf, ticks, domainOr, countSpan, scaleFor, logTicks, logTickLabel, roundTicksThatFit, ticksThatFit, TICK_SLANT_DROP, bandWidth, bandCentre, padOnSide, type ChartDomain, type ScaleKind, type AxisSide, type LabelEdges, type RoundTick } from '../primitives/scales.js';
import { Axis, placeTicks, type AxisTick } from '../primitives/Axis.js';
import { zeroGuideFor, zeroGuideNotes, type ZeroGuide } from '../primitives/zeroGuide.js';

/** The mark kinds a frame can draw: the 2D charts, and exactly those (a map, a network, a heatmap and a table each own their own frame). */
export type FrameChartKind = 'line' | 'bar' | 'point' | 'histogram' | 'boxplot';

/** The margin a chart keeps around its plot. */
export interface FramePad {
  readonly l: number;
  readonly r: number;
  readonly t: number;
  readonly b: number;
}

/**
 * Each framed kind's own margin box, by its own constant — the charts are the
 * owners and this is only the index. A kind missing here cannot be framed,
 * which is the same list {@link FrameChartKind} names.
 */
export const FRAME_PADS: Readonly<Record<FrameChartKind, FramePad>> = Object.freeze({
  line: LINE_PAD,
  bar: BAR_PAD,
  point: POINT_PAD,
  histogram: HISTOGRAM_PAD,
  boxplot: BOXPLOT_PAD,
});

/** Is this a mark kind a frame can draw? The ONE owner of that question — the renderer's refusal reads it. */
export function isFrameChartKind(kind: string): kind is FrameChartKind {
  return Object.prototype.hasOwnProperty.call(FRAME_PADS, kind);
}

/**
 * THE FRAME'S OWN MARGIN: the union of the layers' margins, side by side. The
 * widest left margin wins, because a box narrower than any layer's own would
 * push that layer's ticks off its edge. An empty stack has no margin at all —
 * there is nothing to keep room for.
 */
export function framePad(kinds: readonly FrameChartKind[]): FramePad {
  return unionPads(kinds.map((kind) => FRAME_PADS[kind]));
}

/** The union of margins, side by side — `framePad`'s arithmetic over pads already placed on their sides. */
function unionPads(pads: readonly FramePad[]): FramePad {
  const side = (get: (pad: FramePad) => number): number => pads.reduce((most, pad) => Math.max(most, get(pad)), 0);
  return { l: side((p) => p.l), r: side((p) => p.r), t: side((p) => p.t), b: side((p) => p.b) };
}

export { CAPTION_ROOM };

/** The rectangle the marks are drawn in — the SAME rectangle for every layer, which is the whole promise. */
export interface FramePlotBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** The frame's plot box inside a `width × height` cell. Clamped, so a cell pushed narrower than its own margins draws an empty box rather than an inside-out one. */
export function framePlotBox(pad: FramePad, width: number, height: number): FramePlotBox {
  return { left: pad.l, top: pad.t, right: Math.max(pad.l, width - pad.r), bottom: Math.max(pad.t, height - pad.b) };
}

/**
 * Where one layer's chart is placed so that ITS plot box lands on the frame's:
 * offset back by its own pad, sized to the frame's plot plus that pad. The
 * chart is drawn at 1 user unit per pixel (its `viewBox` is its own size), so
 * nothing is scaled and no stroke or label is distorted.
 */
export function frameLayerBox(pad: FramePad, plot: FramePlotBox): { readonly left: number; readonly top: number; readonly width: number; readonly height: number } {
  return { left: plot.left - pad.l, top: plot.top - pad.t, width: plot.right - plot.left + pad.l + pad.r, height: plot.bottom - plot.top + pad.t + pad.b };
}

/** What a layer is handed to draw itself with: the size of ITS svg, the frame's scales, and whether it draws its own guide. */
export interface FrameLayerDraw {
  readonly width: number;
  readonly height: number;
  /** The frame's domain, in the units each chart's own `domain` prop reads (`../primitives/scales.ts`). */
  readonly domain: ChartDomain;
  /** `false` while the FRAME draws one merged guide for the whole stack; `'y'` when this layer draws ONLY its own y axis, on `axisSide`, and the frame draws x once. */
  readonly axes: boolean | 'y';
  /** Which edge this layer's own y axis stands on — set exactly when `axes` is `'y'`. */
  readonly axisSide?: AxisSide;
  /**
   * THE HUE THIS SCALE IS DRAWN IN — a CSS variable reference (`SIDE_HUES`) —
   * set exactly when this frame draws TWO y scales and this layer draws one of
   * them. Absent on every other frame, so a layer that is handed none draws in
   * the ink it always did.
   */
  readonly scaleHue?: string;
}

/** One layer of a frame: which mark it is (for the margin), whether its y is its own, and how to draw it. */
export interface VizFrameLayer {
  /** Names and swatches to show outside the shared plot. A custom line supplies legend={false} inside. */
  readonly seriesKey?: FrameSeriesKey;
  /** False for a layer that does not bind the declared y channel. */
  readonly bindsY?: boolean;
  readonly layerId: string;
  /** Which mark it is. One of the frame's own kinds ({@link FrameChartKind}) brings its margin and its y reading; any other mark names both (`pad`, `countY`). */
  readonly kind: string;
  /** Its margin box. Absent = its kind's ({@link FRAME_PADS}); a kind the frame does not know must give one, or the frame refuses it in words. */
  readonly pad?: FramePad;
  /** Its y is a count read from zero, so a guide over it takes the count's span. Absent = its kind's ({@link COUNT_KINDS}). */
  readonly countY?: boolean;
  /**
   * This layer's y is its OWN scale — bound by the layer and not the frame's
   * merged one. Read only under `guide: 'per-layer'` with two or more layers:
   * the first such layer takes the left edge, the second the right (law 1). A
   * BAR may only ever be the FIRST of them, and a histogram or a box plot
   * neither — a law about the MARKS, refused in words upstream (law 2); this
   * component reads the flag and counts, and knows nothing about which mark it
   * belongs to.
   * Absent = false: on such a frame the layer draws no axes of its own.
   */
  readonly ownY?: boolean;
  /** The field and optional unit actually plotted on this layer's y axis. */
  readonly yChannel?: { readonly field: string; readonly unit?: string };
  render(draw: FrameLayerDraw): JSX.Element;
}

/**
 * WHAT A FRAME DRAWS ABOVE EVERY LAYER: the frame's notes (`layeredRenderer`'s
 * `notes`). It spans the plot box exactly, keeps no margin, and counts in no
 * guide or margin decision, so a stack with an overlay draws its layers and
 * axes as the stack without one does. Its draw's `domain` holds the spans the
 * layers DRAW on (`drawnSpan`), so a value stands where a mark of that value
 * stands. Keep this decoration free of focusable controls. Pointer gestures
 * pass through it to the data layers.
 */
export interface VizFrameOverlay {
  readonly layerId: string;
  render(draw: FrameLayerDraw): JSX.Element;
}

/**
 * One axis of the merged guide: the SCALE KIND (which decides how a tick is
 * spelled) and the field name under it. The NUMBERS are not here — they ride
 * on `domain`, in the units the charts read, exactly as a layer gets them, so
 * the guide and the marks can never be folded from two different pairs.
 */
export interface FrameAxis {
  readonly scale: 'quantitative' | 'temporal' | 'categorical';
  /** Drawn under (or beside) the axis as plain text. Absent = no label. */
  readonly label?: string;
  /**
   * True when `label` carries a declared label or unit (`../charts/axisTitle.ts` · `axisTitleOf`): such a title
   * is cut to its axis, the way a chart's own declared title is (`AxisLabel`'s `room`), and kept whole in a
   * `<title>`. Absent = drawn as written.
   */
  readonly declared?: boolean;
  /**
   * The one column every layer draws on this axis. Given, the merged title carries it as a hook a host finds it by
   * (`[data-vzf="axis-title"][data-field="<field>"]`), where a pointer shows a look at the whole column. Absent =
   * the layers draw two columns there, or none (a count).
   */
  readonly field?: string;
}

export interface VizFrameProps {
  /** Stable address for the optional dashboard context. Layers keep their own view ids. */
  readonly viewId?: string;
  /** Date-order words in their own band, independent of the two-scale caption. */
  readonly dateOrderNotes?: readonly DateOrderNote[];
  /** The layers in DECLARATION order: first = bottom, and the order they are painted in. */
  readonly layers: readonly VizFrameLayer[];
  /** The frame's scales, as every layer receives them. */
  readonly domain?: ChartDomain;
  /** `'merged'` (default): the frame draws the axes once. `'per-layer'`: every layer draws its own, in the same box. */
  readonly guide?: 'merged' | 'per-layer';
  /** The merged x axis. Absent = no x guide is drawn (nothing was shared on x). */
  readonly x?: FrameAxis;
  /** The merged y axis. Absent = no y guide. */
  readonly y?: FrameAxis;
  /**
   * THE FRAME'S OWN WORDS — the sentence that says two scales are two claims
   * (`twoScalesSentence`, `contract/renderers.tsx`, its one owner). Rendered in
   * the caption strip beneath the plot and in the accessible label. Absent =
   * no strip, no words.
   */
  readonly words?: string;
  readonly width?: number;
  readonly height?: number;
  readonly className?: string;
  readonly ariaLabel?: string;
  /** Where the frame's one warning collection is shown: `'list'` above the plot (the default) or a `'badge'` overlaid in its corner. */
  readonly warningPlacement?: WarningPlacement;
  /** SVG guides in plot coordinates. Only shared spans are supplied. Use an independent screen address for each guide. */
  readonly guides?: (plot: Pick<FrameLayerDraw, 'width' | 'height' | 'domain'>) => ReactNode;
  /** Drawn above every layer, over the plot box: the frame's notes. Absent = nothing above the layers, the markup a frame always had. */
  readonly overlay?: VizFrameOverlay;
}

/** How many steps a NUMBER axis of the merged guide asks for. A target: the round step nearest to it is taken (`roundTicksThatFit`), and fewer when the labels would touch. */
const FRAME_TICK_TARGET = 4;
/** How many even steps a DATE axis takes (4 labels), and one fewer than the decades a logarithmic axis may show. */
const FRAME_TICK_STEPS = 3;
/** Pixels beneath the axis kept for the axis label, so a slanted tick is clipped instead of running into it. */
const AXIS_LABEL_ROOM = 24;

/**
 * THE CURVE ONE MERGED AXIS IS DRAWN ON, and the ONE place the frame decides
 * it: the transform the frame's own domain declares, but only where the axis is
 * QUANTITATIVE. A categorical axis is a list of bands and a temporal one is a
 * run of dates, and neither has a logarithm to take — the def door refuses a
 * log transform on a non-number column outright (law 11b), and here the key is
 * ignored for the same reason a chart ignores an axis it cannot scale.
 *
 * A STACK MIXING A LOGARITHMIC AND A LINEAR LAYER ON ONE SHARED CHANNEL CANNOT
 * HAPPEN, and this function is where that is ASSERTED rather than handled: the
 * transform rides on the frame's ONE `domain` object, which every layer
 * receives by that same reference ({@link FrameLayerDraw}), so there is nowhere
 * to put a second answer for the same channel. One resolution per channel is
 * the library's law (`ChannelResolution`); on this side it is a shape, so the
 * guide and every layer's marks are folded from the same pair AND the same
 * curve by construction.
 */
function curveOf(axis: FrameAxis | undefined, declared: ScaleKind | undefined): ScaleKind | undefined {
  return axis?.scale === 'quantitative' ? declared : undefined;
}

/** A frame's folded span, turned into the span its layers draw on. */
type DrawnSpan = (span: readonly [number, number], kind: ScaleKind | undefined) => [number, number];

/** The mark kinds whose y is a COUNT read from zero (`countSpan`). One owner: the contract's stack door reads it too. */
export const COUNT_KINDS: ReadonlySet<FrameChartKind> = new Set(['bar', 'histogram']);

/**
 * THE SPAN THE LAYERS OF THIS STACK DRAW ON, for one axis — which is the span
 * the guide must tick, or its ticks stand where no mark does.
 *
 * Every chart scales by `domainOr` (in order; a flat span widened by one each
 * side), except the y of a COUNT mark: a bar and a histogram bin are read from
 * zero, so they scale by `countSpan` (zero up to the ceiling, never a ceiling
 * below one). A stack that holds a count mark is read from zero, so its y
 * guide takes the count's span. Both rules have one owner in
 * `../primitives/scales.ts`, and the charts call the same functions.
 *
 * A STACK THAT MIXES a count mark with a line or a point that BIND one y: the
 * contract's stack door (`../contract/renderers.tsx`) hands every such layer
 * the count's span (`sharedYSpan`), so the marks agree with this guide, and
 * refuses in words the stacks no one span is right for (`countMixRefusal`). A
 * host that builds this component's layers by hand owes them the same: hand
 * each layer that reads the frame's y the span `countSpan` gives.
 *
 * A count that binds NO y keeps its own ceiling, so beside a layer that reads
 * the frame's y this guide would be right for neither. The contract's stack
 * door refuses that stack (`countOffAxisRefusal`); a host that builds this
 * component's layers by hand must not hand it one.
 */
function drawnSpan(layers: readonly VizFrameLayer[], channel: 'x' | 'y'): DrawnSpan {
  const counts = channel === 'y' && layers.some(countsY);
  // the curve goes with the span: a flat span on a logarithmic axis is widened by a decade, by the scale
  return (span, kind) => (counts ? countSpan(span, span) : domainOr(span, span, kind));
}

/**
 * THE TICKS OF A SPAN, chosen by the rules the charts' own axes use, so the
 * guide of a stack and the axis of a chart drawn alone read the same data the
 * same way:
 *
 *   - NUMBERS: round values inside the span, as many (up to
 *     {@link FRAME_TICK_TARGET} steps) as have room, each written to the step's
 *     precision (`roundTicksThatFit`). They used to be three even cuts rounded
 *     to a tenth: a span of 0 … 20 read "0 6.7 13.3 20".
 *   - A LOGARITHMIC axis: its decades, thinned to those that have room
 *     (`ticksThatFit`).
 *   - DATES: three even steps, each read back as its day, thinned the same
 *     way. (Ticks at round days and months are a date axis's job, not yet done.)
 *
 * A span that is not two finite numbers is not a span — no ticks, rather than
 * an axis of NaN. `along` and `bounds` say which way the axis runs and, for a
 * horizontal one, where the drawing ends, so labels are judged where they are
 * drawn.
 *
 * The logarithmic ticks are read off the scale's OWN clamped domain
 * (`scaleFor`, which is the one owner of that clamp) rather than the raw pair,
 * so the guide labels the span the layers' marks were actually placed on.
 */
function spanTicks(scale: FrameAxis['scale'], span: readonly [number, number] | undefined, drawn: DrawnSpan, from: number, to: number, kind: ScaleKind | undefined, along: 'width' | 'height', bounds?: LabelEdges): readonly AxisTick[] {
  if (span === undefined || !Number.isFinite(span[0]) || !Number.isFinite(span[1])) return [];
  // THE SPAN THE LAYERS DRAW ON (`drawnSpan`). The guide used to tick the raw pair, so on a constant
  // column its tick stood at the plot's edge while the mark stood in the middle.
  const [lo, hi] = drawn(span, kind);
  const at = scaleFor(kind)(lo, hi, from, to);
  const said = (values: readonly number[], label: (value: number) => string): RoundTick[] => values.map((value) => ({ value, label: label(value) }));
  const fitted =
    scale === 'temporal'
      ? ticksThatFit(said(ticks(lo, hi, FRAME_TICK_STEPS), (value) => dayOf(new Date(value).toISOString())), at, along, bounds)
      : kind === 'log'
        ? ticksThatFit(said(logTicks(at.domain[0], at.domain[1], FRAME_TICK_STEPS + 1), logTickLabel), at, along, bounds)
        : roundTicksThatFit(lo, hi, FRAME_TICK_TARGET, at, along, bounds);
  return placeTicks(fitted, at);
}

/**
 * One tick per band, at its centre, fitted to the bands the way a bar chart fits
 * its own (`slantsLabels`, `fitTick` — one owner). The centre is `bandCentre` off `bandWidth`
 * (`../primitives/scales.ts`), the SAME slot geometry every mark on a band
 * places itself by — so a tick and a bar's slot and a line's point for one
 * category are one x by construction, never by three charts agreeing.
 */
function bandTicks(categories: readonly string[] | undefined, from: number, to: number, room: number): readonly AxisTick[] {
  const names = categories ?? [];
  const band = bandWidth(from, to, names.length);
  const slanted = slantsLabels(names, band);
  return names.map((name, i) => {
    const position = bandCentre(from, band, i);
    const fit = fitTick(name, slanted, room, position);
    // a LEVEL label is always the whole label: `fitTick` shortens only what it slants
    return fit.rotate ? { position, label: fit.text, slanted: true, ...(fit.clipped ? { title: name } : {}) } : { position, label: name };
  });
}

/**
 * The ticks of one axis: its BANDS when the shared channel is categorical, its
 * span otherwise. The bands are passed in rather than read off the domain,
 * because `ChartDomain.categories` is the X band order by definition — a
 * categorical Y is given none, and draws its line and no ticks rather than the
 * x's names down its side.
 */
function axisTicks(axis: FrameAxis, categories: readonly string[] | undefined, span: readonly [number, number] | undefined, drawn: DrawnSpan, from: number, to: number, room: number, kind: ScaleKind | undefined, along: 'width' | 'height', bounds?: LabelEdges): readonly AxisTick[] {
  return axis.scale === 'categorical' ? bandTicks(categories, from, to, room) : spanTicks(axis.scale, span, drawn, from, to, kind, along, bounds);
}

/**
 * ZERO ON THE MERGED GUIDE — the pixel where one axis of the frame's OWN scale
 * crosses zero, or the words for an axis with no zero on it, or nothing where
 * none was asked for ({@link zeroGuideFor}, the one owner for every chart).
 *
 * WHO DRAWS IT IS ALREADY DECIDED, by the frame's existing law and not a second
 * one: `guide: 'merged'` means ONE axis for the stack, drawn by the frame, and
 * the zero guide is that axis's own furniture — so the frame draws it exactly
 * where it draws the axis, and a `per-layer` channel is the LAYERS' to draw
 * (each gated on its own `axes` prop). A frame never unions two answers for one
 * channel, because the transform, the span and this key all ride on the ONE
 * `domain` object every layer receives by the same reference.
 *
 * Only a QUANTITATIVE axis with a real span can carry one: a band of categories
 * has no zero and a run of dates has no zero a sign is read from. A MARK that
 * draws no zero guide at all is refused upstream in words, where every other
 * frame refusal lives (`contract/renderers.tsx` · `stackRefusal`, law 12).
 */
function frameZero(axis: FrameAxis | undefined, span: readonly [number, number] | undefined, drawn: DrawnSpan, asked: boolean | undefined, from: number, to: number, channel: string, kind: ScaleKind | undefined): ZeroGuide | undefined {
  if (axis === undefined || axis.scale !== 'quantitative' || span === undefined || !Number.isFinite(span[0]) || !Number.isFinite(span[1])) return undefined;
  // `scaleFor` is the one owner of the logarithmic clamp, so building the placer is safe even for a
  // span a logarithm cannot take — and `zeroGuideFor` refuses a log axis before it ever asks for 0
  // on the span the layers draw on (`drawnSpan`), as `spanTicks` takes it
  const [lo, hi] = drawn(span, kind);
  return zeroGuideFor({ channel, asked, domain: [lo, hi], ...(kind === undefined ? {} : { transform: kind }), place: scaleFor(kind)(lo, hi, from, to) });
}

/** Both axes' zero guides, decided once: the frame draws them and its accessible label says what it could not draw. */
function frameZeroes(frame: VizFrameProps, plot: FramePlotBox): { readonly x?: ZeroGuide; readonly y?: ZeroGuide } {
  const domain = frame.domain ?? {};
  const x = frameZero(frame.x, domain.x, drawnSpan(frame.layers, 'x'), domain.zeroGuide?.x, plot.left, plot.right, 'x', curveOf(frame.x, domain.transform?.x));
  const y = frameZero(frame.y, domain.y, drawnSpan(frame.layers, 'y'), domain.zeroGuide?.y, plot.bottom, plot.top, 'y', curveOf(frame.y, domain.transform?.y));
  return { ...(x === undefined ? {} : { x }), ...(y === undefined ? {} : { y }) };
}

/**
 * The merged guide: one axis line and one set of ticks per axis the frame was
 * given, drawn in the frame's own margin. `floor` is where that margin ENDS —
 * the frame's bottom, or the top of the caption strip when the frame has words
 * — so the x label and a slanted tick's room are measured against the margin
 * and never run into the caption.
 */
function FrameGuide(props: { readonly frame: VizFrameProps; readonly plot: FramePlotBox; readonly width: number; readonly height: number; readonly floor: number; readonly zeroes: { readonly x?: ZeroGuide; readonly y?: ZeroGuide } }): JSX.Element {
  const { frame, plot, floor, zeroes } = props;
  const domain = frame.domain ?? {};
  // a mounted frame holds these in its warning collection (`FrameWarnings` · `own`); static markup draws them here
  const zeroNotes = useMountedFrame() ? [] : zeroGuideNotes(zeroes.x, zeroes.y);
  const room = Math.max(0, floor - plot.bottom - TICK_SLANT_DROP - (frame.x?.label === undefined ? 0 : AXIS_LABEL_ROOM));
  // the drawing's two edges: a level x label stays between them, and a y label is squeezed into the room it has
  const bounds: LabelEdges = [0, props.width];
  // x runs left→right; y runs bottom→top (a value grows upwards), which is the only difference between them
  const xTicks = frame.x === undefined ? [] : axisTicks(frame.x, domain.categories, domain.x, drawnSpan(frame.layers, 'x'), plot.left, plot.right, room, curveOf(frame.x, domain.transform?.x), 'width', bounds);
  const yTicks = frame.y === undefined ? [] : axisTicks(frame.y, undefined, domain.y, drawnSpan(frame.layers, 'y'), plot.bottom, plot.top, 0, curveOf(frame.y, domain.transform?.y), 'height');
  return (
    <svg className="vzf-chart vzf-frame-guide" viewBox={`0 0 ${props.width} ${props.height}`} aria-hidden="true">
      {/* the two axes (`Axis`, the one part every chart's axis is drawn by), under the zero guides */}
      {frame.x !== undefined && <Axis orient="bottom" ticks={xTicks} at={plot.bottom} range={[plot.left, plot.right]} labelBounds={bounds} />}
      {frame.y !== undefined && <Axis orient="left" ticks={yTicks} at={plot.left} range={[plot.top, plot.bottom]} labelBounds={bounds} />}
      {/* the zero guides of the axes the FRAME draws — furniture inside the plot, no tick and no label */}
      {zeroes.x !== undefined && 'at' in zeroes.x && <line className="vzf-zero" x1={zeroes.x.at} y1={plot.top} x2={zeroes.x.at} y2={plot.bottom} />}
      {zeroes.y !== undefined && 'at' in zeroes.y && <line className="vzf-zero" x1={plot.left} y1={zeroes.y.at} x2={plot.right} y2={zeroes.y.at} />}
      {/* …and the words for one it was asked for and has no place for; this svg is aria-hidden, so the
          frame's own accessible label carries the same sentence for a reader who cannot see it */}
      {zeroNotes.map((note, i) => (
        <text key={`zn${i}`} className="vzf-zero-note" x={plot.left} y={plot.top - 6 + i * 11} textAnchor="start">
          {note}
        </text>
      ))}
      {frame.x?.label === undefined ? null : (
        <text className="vzf-tick vzf-frame-axislabel" x={(plot.left + plot.right) / 2} y={floor - 8} textAnchor="middle" data-vzf="axis-title" data-field={frame.x.field}>
          {axisWords(frame.x.label, frame.x.declared, plot.right - plot.left)}
        </text>
      )}
      {frame.y?.label === undefined ? null : (
        <text className="vzf-tick vzf-frame-axislabel" x={14} y={(plot.top + plot.bottom) / 2} textAnchor="middle" transform={`rotate(-90 14 ${String((plot.top + plot.bottom) / 2)})`} data-vzf="axis-title" data-field={frame.y.field}>
          {axisWords(frame.y.label, frame.y.declared, plot.bottom - plot.top)}
        </text>
      )}
    </svg>
  );
}

/** A merged axis's words: a declared title cut to the axis's `room` with the whole in a `<title>` (the `AxisLabel` rule), anything else as written. */
function axisWords(label: string, declared: boolean | undefined, room: number): ReactNode {
  if (declared !== true) return label;
  const cut = clipToWidth(label, room, AXIS_LABEL_CHAR_PX);
  return cut.clipped ? (
    <>
      <title>{label}</title>
      {cut.text}
    </>
  ) : label;
}

/** What the frame decided for one layer's guide: none (the frame's), its own pair (a single layer), or its own y on one edge — and, on a two-scale frame, the hue that y is drawn in (the two-axis figure). */
type LayerGuide = { readonly axes: false } | { readonly axes: true } | { readonly axes: 'y'; readonly axisSide: AxisSide; readonly scaleHue?: string };

/** The two edges, in the order own-y layers take them: the first on the left, the second on the right. A third goes round again to the left — visible, never hidden (it is refused upstream, in words). */
const SIDES: readonly AxisSide[] = ['left', 'right'];

/** The hue each edge's scale is drawn in — the frame's to hand out, the layer's only to draw with; the values are in `styles.css` beside the other tokens, for both grounds. */
const SIDE_HUES: Readonly<Record<AxisSide, string>> = Object.freeze({ left: 'var(--vzf-scale-left)', right: 'var(--vzf-scale-right)' });

/**
 * DOES THIS FRAME DRAW TWO Y SCALES — the one question the hues hang on, and
 * the only place it is asked. TWO layers whose y is their own, and the frame's
 * own WORDS to say so: the sentence is what decides that two axes are two
 * SCALES rather than one scale drawn on both edges (`twoScalesSentence`'s
 * owner, `contract/renderers.tsx` · `frameWords`, says nothing for a shared y
 * — heights across it ARE comparable), so the hue rides with the words and is
 * never the cue on its own. A third own y would have no third hue, so a frame
 * drawing three hands out none rather than repeating one.
 */
function twoScaleInk(layers: readonly VizFrameLayer[], words: string | undefined): boolean {
  return words !== undefined && layers.filter((layer) => layer.ownY === true).length === SIDES.length;
}

/**
 * WHO DRAWS WHICH AXIS, per layer, in declaration order — the ONE place this
 * component decides it. Merged: nobody but the frame. Per-layer on a single
 * layer: that layer, both axes (unchanged from before sides existed). Per-layer
 * on two or more: the frame draws what it was given (x, once), and each own-y
 * layer draws only its y, on the next free edge — in that edge's hue when this
 * is the two-scale figure (`twoScaleInk`), and in the ink otherwise.
 */
function layerGuides(layers: readonly VizFrameLayer[], guide: 'merged' | 'per-layer', words: string | undefined): readonly LayerGuide[] {
  if (guide === 'merged') return layers.map(() => ({ axes: false }));
  if (layers.length === 1) return [{ axes: true }];
  const hued = twoScaleInk(layers, words);
  let taken = 0;
  return layers.map((layer) => {
    if (layer.ownY !== true) return { axes: false };
    const axisSide = SIDES[taken++ % SIDES.length]!;
    // the key is ABSENT where there is no hue, so what an unhued layer is handed is what it was always handed
    return { axes: 'y', axisSide, ...(hued ? { scaleHue: SIDE_HUES[axisSide] } : {}) };
  });
}

/** The overlay's draw: the plot box, and the frame's domain with the spans the layers draw on (no target: a reference belongs to one layer's scale). */
function overlayDraw(frame: VizFrameProps, layers: readonly VizFrameLayer[], plot: FramePlotBox): FrameLayerDraw {
  const { yTarget: _target, ...domain } = frame.domain ?? {};
  const drawn = (axis: 'x' | 'y'): Partial<ChartDomain> => {
    const span = domain[axis];
    return span === undefined ? {} : { [axis]: drawnSpan(layers, axis)(span, domain.transform?.[axis]) };
  };
  return { width: plot.right - plot.left, height: plot.bottom - plot.top, domain: { ...domain, ...drawn('x'), ...drawn('y') }, axes: false };
}

/** A layer's own margin: the one it gives, or its kind's — or none, for a kind the frame does not know that gave none. */
function padOf(layer: VizFrameLayer): FramePad | undefined {
  return layer.pad ?? (isFrameChartKind(layer.kind) ? FRAME_PADS[layer.kind] : undefined);
}

/** Is this layer's y a count read from zero: as it says, or as its kind is? */
function countsY(layer: VizFrameLayer): boolean {
  return layer.countY ?? (isFrameChartKind(layer.kind) && COUNT_KINDS.has(layer.kind));
}

/** A layer's margin as it will draw it: its pad, mirrored when its own y stands on the right (`padOnSide` — the chart reads the same). Every layer has one by now (`VizFrame` refuses one without). */
function layerPad(layer: VizFrameLayer, decided: LayerGuide): FramePad {
  return padOnSide(padOf(layer)!, decided.axes === 'y' ? decided.axisSide : undefined);
}

/**
 * WHERE THE FRAME'S PLOT STANDS at a size: the margin union of its layers, the caption strip and the
 * date-order notes, then the plot box inside them. One function, so the frame draws by it and a layer's
 * room check finds the frame size that gives it room by it (`./refusal/viewRoom.tsx`).
 */
function frameLayout(props: VizFrameProps, guides: readonly LayerGuide[], width: number, height: number, captionRoom: number) {
  const { layers, words } = props;
  // THE MARGIN UNION, with a right pad only when a right axis is drawn and a caption strip only when
  // there are words — so a frame with neither keeps the plot rectangle it always had
  const union = unionPads(layers.map((layer, i) => layerPad(layer, guides[i]!)));
  // the caption strip is BELOW the margin: the guide's floor is its top, so the x label and slant room stay above it
  const floor = words === undefined ? height : height - captionRoom;
  const captionPad = words === undefined ? union : { ...union, b: union.b + captionRoom };
  const dateLayout = dateOrderLayout(props.dateOrderNotes ?? [], width - union.l - union.r, height - captionPad.t - captionPad.b - 40);
  const pad = dateLayout.height === 0 ? captionPad : { ...captionPad, t: captionPad.t + dateLayout.height };
  return { union, floor, dateLayout, plot: framePlotBox(pad, width, height) };
}

/**
 * The stack. One box, the guide (when it is the frame's — merged, or the x of
 * a two-axis frame), then every layer in declaration order — later layers
 * paint over earlier ones, which is the paint order the def declared — and the
 * caption strip beneath when the frame has words.
 */
export function VizFrame(props: VizFrameProps): JSX.Element {
  // mounted, the frame's own zero-guide sentences are entries of its warning collection, not words in its name
  const collected = useMountedFrame();
  const { layers, width = 520, height = 340, guide = 'merged', words } = props;
  // a mark this frame knows no margin for cannot be placed on the frame's plot box: said, never guessed
  const unplaced = layers.find((layer) => padOf(layer) === undefined);
  const domainFor = frameTarget(props.domain, layers, guide);
  const guides = layerGuides(layers, guide, words);
  const caption = useCaptionRoom(words, width, height);
  const layout = unplaced || typeof domainFor === 'string' ? undefined : frameLayout(props, guides, width, height, caption.room);
  const dateRefusal = layout && layout.dateLayout.height > 0 && layout.plot.bottom - layout.plot.top < 40;
  useChartDescription(() => {
    const axis = (side: 'x' | 'y') => {
      const spec = props[side];
      if (!spec || guide === 'per-layer' && layers.length === 1) return undefined;
      const span = props.domain?.[side];
      const curve = curveOf(spec, props.domain?.transform?.[side]);
      return {
        field: spec.field, label: spec.label, scale: curve ?? spec.scale,
        domain: spec.scale === 'categorical' ? props.domain?.categories
          : span?.every(Number.isFinite) ? scaleFor(curve)(...drawnSpan(layers, side)(span, curve), 0, 1).domain : undefined,
      };
    };
    return {
      viewId: props.viewId ?? 'frame', kind: 'frame', title: props.ariaLabel,
      unavailable: unplaced ? 'Unknown layer margin' : typeof domainFor === 'string' ? domainFor : dateRefusal ? 'No room for the date-order notes and plot' : undefined,
      channels: { x: axis('x'), y: axis('y') },
      details: { layers: layers.length, guide, ...(guide === 'per-layer' && scaleDetails(layers, words)) },
    };
  });
  if (unplaced !== undefined) return <p className="vzf-chart-refusal" role="status">{`layer "${unplaced.layerId}" is a ${unplaced.kind}, a mark this frame keeps no margin for — give the layer its pad.`}</p>;
  if (typeof domainFor === 'string') return <p className="vzf-chart-refusal" role="status">{domainFor}</p>;
  const dateWords = props.dateOrderNotes ?? [];
  const { union, floor, dateLayout, plot } = layout!;
  // the frame's own guide is drawn whenever it has one to draw: merged, or a two-or-more-layer stack whose x it draws once
  const frameGuide = guide === 'merged' || layers.length > 1;
  // the zero guides of the axes THIS frame draws (law 12) — decided once, drawn in the guide and said in
  // the label; a frame drawing no guide has no axis of its own, so it has no zero of its own either
  const zeroes = frameGuide ? frameZeroes(props, plot) : {};
  const formatY = frameGuide && props.y?.scale === 'quantitative'
    ? frameTargetFormat(props.domain, FRAME_TICK_TARGET, plot, curveOf(props.y, props.domain?.transform?.y), drawnSpan(layers, 'y')) : undefined;
  const name = props.ariaLabel ?? `${String(layers.length)} layers on one frame`;
  if (dateRefusal) return <DateOrderRefusal words={dateWords.map(note => note.full)} />;
  return (
    <FrameWarnings layers={props.overlay === undefined ? layers : [...layers, props.overlay]} width={width} height={height} className={props.className} placement={props.warningPlacement}
      plot={plot} own={collected ? zeroGuideNotes(zeroes.x, zeroes.y) : []}
      afterPlot={frameKeys(layers, guides.map(g => 'scaleHue' in g ? g.scaleHue : undefined))}
      label={(words === undefined ? name : `${name} — ${words}`) + (collected ? [] : zeroGuideNotes(zeroes.x, zeroes.y)).map((note) => ` — ${note}`).join('') + dateWords.map(note => ` — ${note.full}`).join('')}>
      {frameGuide ? <FrameGuide frame={props} plot={plot} width={width} height={height} floor={floor} zeroes={zeroes} /> : null}
      <FrameYFormat.Provider value={formatY}>{layers.map((layer, i) => {
        const decided = guides[i]!;
        const box = frameLayerBox(layerPad(layer, decided), plot);
        return (
          // the BOTTOM layer keeps the pointer over its whole box (nothing is beneath it to reach), and every
          // layer above it takes the pointer only where it drew a mark — so a click on blank canvas lands on
          // the marks below instead of being swallowed by whichever layer is on top (styles.css).
          <div
            key={layer.layerId}
            className={`vzf-frame-layer ${i === 0 ? 'vzf-frame-base' : 'vzf-frame-over'}`}
            data-layer={layer.layerId}
            style={{ position: 'absolute', left: box.left, top: box.top, width: box.width, height: box.height }}
          >
            <MarkWarningLayer layer={layer.layerId}>
              <FrameLegendActions.Provider value={layer.seriesKey?.actions}>
                {/* the layer's box at any frame size, by the frame's own layout: so a layer refused for its size names the frame's */}
                <ViewRoomLayer size={{ width, height }} chartAt={(view) => { const at = frameLayerBox(layerPad(layer, decided), frameLayout(props, guides, view.width, view.height, caption.room).plot); return { width: at.width, height: at.height }; }}>
                  {layer.render({ width: box.width, height: box.height, domain: domainFor(layer), ...decided })}
                </ViewRoomLayer>
              </FrameLegendActions.Provider>
            </MarkWarningLayer>
          </div>
        );
      })}</FrameYFormat.Provider>
      {props.guides && (
        <svg className="vzf-frame-references" width={plot.right - plot.left} height={plot.bottom - plot.top}
          style={{ position: 'absolute', left: plot.left, top: plot.top, pointerEvents: 'none', overflow: 'visible' }}>
          {props.guides(referencePlot(props, overlayDraw(props, layers, plot)))}
        </svg>
      )}
      {props.overlay === undefined ? null : (
        // Only data layers get vzf-frame-over, which makes their marks interactive.
        <div className="vzf-frame-layer vzf-frame-overlay" data-layer={props.overlay.layerId} style={{ position: 'absolute', left: plot.left, top: plot.top, width: plot.right - plot.left, height: plot.bottom - plot.top, pointerEvents: 'none' }}>
          <MarkWarningLayer layer={props.overlay.layerId}>{props.overlay.render(overlayDraw(props, layers, plot))}</MarkWarningLayer>
        </div>
      )}
      {dateLayout.height > 0 && <svg aria-hidden="true" viewBox={`0 0 ${width} ${height}`} style={{ position: 'absolute', inset: 0, width, height, pointerEvents: 'none' }}><DateOrderNotes layout={dateLayout} left={plot.left} top={union.t} /></svg>}
      {words === undefined ? null : (
        // the caption strip: inside the frame's height, beneath the x axis label, spanning the plot — the
        // words a sighted reader meets; the accessible label above carries the same sentence
        <p className="vzf-frame-caption vzf-chart-caption" role="note" tabIndex={caption.scrolls ? 0 : undefined}
          style={{ position: 'absolute', left: plot.left, width: plot.right - plot.left, bottom: 0, height: caption.room, margin: 0, overflow: 'auto', lineHeight: 1.35, whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
          <span ref={caption.ref} style={{ display: 'block' }}>{words}</span>
        </p>
      )}
    </FrameWarnings>
  );
}
