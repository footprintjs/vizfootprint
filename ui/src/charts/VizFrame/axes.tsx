import {
  type FrameAxis, type FrameChartKind, type VizFrameLayer, type VizFrameProps,
  type FramePlotBox, isFrameChartKind,
} from './layout.js';
import {
  type ScaleKind, countSpan, domainOr, type LabelEdges, scaleFor, type RoundTick, ticks,
  ticksThatFit, logTicks, logTickLabel, roundTicksThatFit, bandWidth, TICK_SLANT_DROP,
  clipToWidth, AXIS_LABEL_CHAR_PX,
} from '../../primitives/scales.js';
import { type AxisTick, placeTicks, Axis } from '../../primitives/Axis.js';
import { dateTickLabel } from '../line/timeLabels.js';
import { namesTicks, slantsLabels, AXIS_LABEL_ROOM } from '../tickFit.js';
import { type ZeroGuide, zeroGuideFor, zeroGuideNotes } from '../../primitives/zeroGuide.js';
import type { JSX, ReactNode } from 'react';
import { useTextScale } from '../../theme/TextScale.js';
import { useMountedFrame } from '../frameWarnings/markWarnings.js';

/** How many steps a NUMBER axis of the merged guide asks for. A target: the round step nearest to it is taken (`roundTicksThatFit`), and fewer when the labels would touch. */
export const FRAME_TICK_TARGET = 4;
/** How many even steps a DATE axis takes (4 labels), and one fewer than the decades a logarithmic axis may show. */
const FRAME_TICK_STEPS = 3;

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
export function curveOf(axis: FrameAxis | undefined, declared: ScaleKind | undefined): ScaleKind | undefined {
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
export function drawnSpan(layers: readonly VizFrameLayer[], channel: 'x' | 'y'): DrawnSpan {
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
 *   - DATES: three even steps, read as UTC days or times, thinned the same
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
  if (scale === 'temporal') {
    const values = [...new Set(ticks(lo, hi, FRAME_TICK_STEPS).map(Math.round))];
    return placeTicks(ticksThatFit(said(values, dateTickLabel(values)), at, along, bounds), at);
  }
  const fitted = kind === 'log'
    ? ticksThatFit(said(logTicks(at.domain[0], at.domain[1], FRAME_TICK_STEPS + 1), logTickLabel), at, along, bounds)
    : roundTicksThatFit(lo, hi, FRAME_TICK_TARGET, at, along, bounds);
  return placeTicks(fitted, at);
}

/**
 * A tick at the centre of each band whose name is written, fitted to the bands the way a bar chart fits
 * its own (`slantsLabels`, `namesTicks` — one owner). The centre is `bandCentre` off `bandWidth`
 * (`../primitives/scales.ts`), the SAME slot geometry every mark on a band
 * places itself by — so a tick and a bar's slot and a line's point for one
 * category are one x by construction, never by three charts agreeing.
 */
function bandTicks(categories: readonly string[] | undefined, from: number, to: number, room: number, textScale: number): readonly AxisTick[] {
  const names = categories ?? [];
  const row = { band: bandWidth(from, to, names.length), from, room };
  return namesTicks(names, slantsLabels(names, row, textScale), row, textScale);
}

/**
 * The ticks of one axis: its BANDS when the shared channel is categorical, its
 * span otherwise. The bands are passed in rather than read off the domain,
 * because `ChartDomain.categories` is the X band order by definition — a
 * categorical Y is given none, and draws its line and no ticks rather than the
 * x's names down its side.
 */
function axisTicks(axis: FrameAxis, categories: readonly string[] | undefined, span: readonly [number, number] | undefined, drawn: DrawnSpan, from: number, to: number, room: number, textScale: number, kind: ScaleKind | undefined, along: 'width' | 'height', bounds?: LabelEdges): readonly AxisTick[] {
  return axis.scale === 'categorical' ? bandTicks(categories, from, to, room, textScale) : spanTicks(axis.scale, span, drawn, from, to, kind, along, bounds);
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
export function frameZeroes(frame: VizFrameProps, plot: FramePlotBox): { readonly x?: ZeroGuide; readonly y?: ZeroGuide } {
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
export function FrameGuide(props: { readonly frame: VizFrameProps; readonly plot: FramePlotBox; readonly width: number; readonly height: number; readonly floor: number; readonly zeroes: { readonly x?: ZeroGuide; readonly y?: ZeroGuide } }): JSX.Element {
  const textScale = useTextScale();
  const { frame, plot, floor, zeroes } = props;
  const domain = frame.domain ?? {};
  // a mounted frame holds these in its warning collection (`FrameWarnings` · `own`); static markup draws them here
  const zeroNotes = useMountedFrame() ? [] : zeroGuideNotes(zeroes.x, zeroes.y);
  const room = Math.max(0, floor - plot.bottom - TICK_SLANT_DROP - (frame.x?.label === undefined ? 0 : AXIS_LABEL_ROOM * textScale));
  // the drawing's two edges: a level x label stays between them, and a y label is squeezed into the room it has
  const bounds: LabelEdges = [0, props.width];
  // x runs left→right; y runs bottom→top (a value grows upwards), which is the only difference between them
  const xTicks = frame.x === undefined ? [] : axisTicks(frame.x, domain.categories, domain.x, drawnSpan(frame.layers, 'x'), plot.left, plot.right, room, textScale, curveOf(frame.x, domain.transform?.x), 'width', bounds);
  const yTicks = frame.y === undefined ? [] : axisTicks(frame.y, undefined, domain.y, drawnSpan(frame.layers, 'y'), plot.bottom, plot.top, 0, textScale, curveOf(frame.y, domain.transform?.y), 'height');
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

/** Is this layer's y a count read from zero: as it says, or as its kind is? */
function countsY(layer: VizFrameLayer): boolean {
  return layer.countY ?? (isFrameChartKind(layer.kind) && COUNT_KINDS.has(layer.kind));
}
