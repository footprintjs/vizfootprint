import { LINE_PAD, BAR_PAD, POINT_PAD, HISTOGRAM_PAD, BOXPLOT_PAD } from '../chartPads.js';
import type { ChartDomain, AxisSide } from '../../primitives/scales.js';
import type { FrameSeriesKey } from '../lineLegend/frameKey.js';
import type { JSX, ReactNode } from 'react';
import type { DateOrderNote } from '../../dateOrder/index.js';
import type { WarningPlacement } from '../frameWarnings/WarningNotes.js';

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
export function unionPads(pads: readonly FramePad[]): FramePad {
  const side = (get: (pad: FramePad) => number): number => pads.reduce((most, pad) => Math.max(most, get(pad)), 0);
  return { l: side((p) => p.l), r: side((p) => p.r), t: side((p) => p.t), b: side((p) => p.b) };
}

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
