/**
 * The horizontal BRUSH primitive — the drag→interval gesture machinery that
 * VizScatter, VizLine, and VizHistogram share, extracted verbatim so a
 * consumer-built chart is BORN CONFORMANT:
 *
 *   - the emission is the R3 interval shape `{ rawValue, encoding }` in DATA
 *     space (the chart's `snap` resolves pixels through its OWN scale — the
 *     hook never emits pixels and never builds a clause);
 *   - the completion discipline: a sub-4px release is a CLICK, not a drag —
 *     by default it emits the CLEARED interval (`rawValue: null`), releasing
 *     the filter (the scatter/line gesture); a chart with its own tap
 *     semantics (the histogram's click-a-bucket) passes `onTap`;
 *   - snap-to-data honesty: `snap` returning `null` means there is nothing
 *     real to snap to — the brush clears and NO emission fires (an interval
 *     is never fabricated);
 *   - A BAND IS A RANGE TOO (law 13): a scale whose span is not an interval
 *     passes `select` instead, and the chart maps the same clamped range to
 *     its own emission — `VizLine`'s band brush lands the MATCH a drag across
 *     slots means (`slotsCovered` + `matchEmission`, the two owners of which
 *     slots and which words). It shares the completion discipline byte for
 *     byte: `null` is the same nothing a `null` snap is;
 *   - ONE RULE FOR A POINTER BESIDE THE PLOT: it is held at the plot's edge,
 *     for every gesture. A drag that runs past the edge ends on the axis's own
 *     end, and a press or a tap in the margin is a press or a tap ON the edge.
 *     What a tap then means is the chart's (`onTap`): a histogram picks the
 *     bucket that stands at that edge and a line on bands the slot there; a
 *     scatter, and a line over a run of numbers or dates, clear. The rule is
 *     the same; a margin is not a second kind of place;
 *   - pointer capture, CSS-scale correction (viewBox units vs on-screen
 *     pixels), plot-bounds clamping, and the axis-label guard (a click on a
 *     `.vzf-axis-group` opens the encoding picker and must never start —
 *     or, on release, clear — a brush) all ride along;
 *   - A FINGER THAT SCROLLS THE PAGE IS THE PAGE'S. The handlers carry which
 *     way this chart reads a drag ({@link ChartDrag}), the stylesheet gives
 *     the page the rest (`touch-action`), and a pointer the browser cancels
 *     lands nothing: it selects nothing and clears nothing;
 *   - ONE DRAG IS ONE POINTER'S: while a finger draws, another one's press,
 *     move and release say nothing about the range (`./takeDrag.ts`).
 *
 *   - THE BAND IS THE RANGE IN FORCE. A chart that hands the brush `held` (the
 *     range its own clause holds, read onto its scale by `spanOnAxis`, or
 *     `null` for none) draws a drag only while it lasts: on release the
 *     emission lands and the chart draws what the record holds from then on,
 *     so an act from anywhere else (an agent, a restored session, a step back
 *     or forward, a clear) is drawn too, and a refused or snapped act shows
 *     the record's range, not the drag's. Without `held` the last drag stays
 *     drawn, as it always did;
 *   - THE KEYBOARD PATH (`keys`, `./brushKeys.tsx`): the range's ends as a
 *     multi-thumb slider, landed on Enter through the SAME completion a release
 *     runs, so a key and a drag over the same positions emit the same bytes for
 *     any drag long enough to count as one (a drag under 4 units is a tap; a
 *     narrower range by keys still lands as a range). An end the keys did not
 *     move keeps the bound the record holds (`held.bounds`), exactly.
 *
 * `<BrushOverlay>` renders the live drag rectangle with the shared
 * `.vzf-brush` styling hook (theme-token fill, both palettes).
 */
import { useMemo, useRef, useState } from 'react';
import type { JSX, PointerEvent as ReactPointerEvent } from 'react';
import { BrushBand, withinTap, type BandRange, type BrushAxis } from './brushAxis.js';
import { svgPoint } from './svgPoint.js';
import { useBrushKeys, type BrushKeyOptions, type KeyAxis, type KeptEnds } from './brushKeys.js';
import type { Continues, HeldRange } from './rangeInForce.js';
import type { ChartEmission } from 'vizfootprint/selection';
import { heldByAnother, startsDrag, takeDrag } from './takeDrag.js';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect.js';

/** The live drag rectangle, in viewBox units. */
export interface BrushGeometry {
  readonly x: number;
  readonly w: number;
  /** A key preview's end past the plot: the end (in data terms) that goes on past it. */
  readonly continues?: Continues;
  /** A key preview wholly past one end of the plot: drawn as the marker at that end. */
  readonly outside?: true;
}

export interface HorizontalBrushOptions {
  /** The plot's left pixel bound (viewBox units) — drags clamp into it. */
  readonly plotLeft: number;
  /** The plot's right pixel bound (viewBox units). */
  readonly plotRight: number;
  /** The svg's viewBox width in chart units. */
  readonly width: number;
  /** The DATA field the interval emission names. */
  readonly field: string;
  /**
   * Map a completed drag (clamped pixel `lo < hi`) to the emission's
   * DATA-space rawValue — the chart's own snap discipline (scale invert,
   * snap-to-date, snap-to-bucket-edges). Return `null` when there is nothing
   * to snap to: the brush clears and NO emission fires (never fabricate).
   */
  snap(loPx: number, hiPx: number): [number, number] | null;
  /**
   * THE SECOND COMPLETION ARM — what a completed drag selects on a scale whose
   * span is NOT an interval, and the whole of "a band is a range too" (law 13).
   * A band has no BETWEEN: a drag across its slots is a RUN of them, which is
   * the match language every band already speaks, so the chart maps the
   * clamped pixel range to its own emission through the primitives that own
   * those words (`slotsCovered` for which slots, `matchEmission` for the
   * clause — the hook still builds no clause and still never sees a pixel it
   * did not clamp itself).
   *
   * Given, it WINS over {@link HorizontalBrushOptions.snap}: one drag, one
   * answer. `null` means the drag selected nothing real — the brush clears and
   * NO emission fires, exactly as a `null` from `snap` does (never fabricate).
   * Absent, every byte of this hook's behaviour is the one it always had.
   */
  select?(loPx: number, hiPx: number): ChartEmission | null;
  /**
   * A sub-4px release (a click, not a drag). Default: emit the CLEARED
   * interval `{ rawValue: null }` — the scatter/line discipline. A chart
   * with its own tap gesture (the histogram's click-a-bucket) overrides it.
   */
  onTap?(px: number): void;
  /** An admitted mark may consume a completed tap before the ordinary x tap. */
  onMarkTap?(downTarget: EventTarget): boolean;
  onEmit?(emission: ChartEmission): void;
  /**
   * The range in force on this axis, in viewBox units (the chart's own clause read onto its scale, or
   * `null` for none). Given, `brush` is a drag or a key preview only, and the chart draws the record's
   * range itself; absent, the last drag stays drawn, as before. With `bounds` (the record's own two
   * bounds, low value first) the keys say those bounds and keep the one an act did not move.
   */
  readonly held?: HeldRange | null;
  /** The keyboard path (`./brushKeys.tsx`); absent, the brush draws no edges and `edges` is null. */
  readonly keys?: BrushKeyOptions;
}

/**
 * WHOSE A FINGER IS. The drags a chart reads, written on its `<svg>` (`data-vzf-drag`) for the stylesheet's
 * `touch-action`: `x` or `y` is a drag along that axis, `xy` a box, `pinch` two fingers and no drag. Every
 * other drag is the page's, so a page of charts scrolls under a thumb.
 */
export type ChartDrag = 'x' | 'y' | 'xy' | 'pinch';

/** The svg-level pointer handlers — spread them onto the chart's `<svg>`. */
export interface BrushHandlers {
  /** Which drags the chart reads ({@link ChartDrag}); absent where no drag can land (no `onEmit`). */
  readonly 'data-vzf-drag'?: ChartDrag;
  onPointerDown(ev: ReactPointerEvent<SVGSVGElement>): void;
  onPointerMove(ev: ReactPointerEvent<SVGSVGElement>): void;
  onPointerUp(ev: ReactPointerEvent<SVGSVGElement>): void;
  onPointerCancel(ev: ReactPointerEvent<SVGSVGElement>): void;
  /** The menu a press with Ctrl opens on a Mac takes that press: it is then no click. */
  onContextMenu(): void;
}

export interface HorizontalBrush {
  /** Attach to the chart's `<svg>` — the CSS-scale correction reads its box. */
  readonly svgRef: React.MutableRefObject<SVGSVGElement | null>;
  /** The live drag rectangle, or null while idle — feed it to {@link BrushOverlay}. */
  readonly brush: BrushGeometry | null;
  readonly handlers: BrushHandlers;
  /** The keyboard edges to draw inside the svg (after the marks), or null without `keys`. */
  readonly edges: JSX.Element | null;
  /** Drop a drag in progress: nothing lands (another gesture took the pointer, `../charts/window`). */
  drop(): void;
}

/** A snapped range as the R3 interval emission — or the same NOTHING a `null` snap has always meant. */
function intervalOf(rawValue: [number, number] | null, field: string): ChartEmission | null {
  return rawValue === null ? null : { rawValue, encoding: { kind: 'interval', field } };
}

export function useHorizontalBrush(options: HorizontalBrushOptions): HorizontalBrush {
  const { plotLeft, plotRight, width } = options;
  const { svgRef, handlers, range, edges, drop } = useAxisBrush({ ...options, axis: 'x', min: plotLeft, max: plotRight, extent: width });
  const brush = useMemo(() => range && {
    x: range.start, w: range.span,
    ...(range.continues === undefined ? {} : { continues: range.continues }),
    ...(range.outside === undefined ? {} : { outside: range.outside }),
  }, [range]);
  return { svgRef, handlers, brush, edges, drop };
}

type AxisBrushOptions = Omit<HorizontalBrushOptions, 'plotLeft' | 'plotRight' | 'width'> & {
  axis: BrushAxis; min: number; max: number; extent: number;
};

/** One measured axis of a brush: its plot bounds, the svg extent a pointer is rescaled by, and its keys. */
export interface PlaneAxis {
  readonly axis: BrushAxis;
  readonly min: number;
  readonly max: number;
  readonly extent: number;
  readonly held: HeldRange | null;
  readonly keys?: BrushKeyOptions;
}

export interface PlaneOptions {
  readonly axes: readonly PlaneAxis[];
  /** True when the chart draws the range in force itself (`held` given): a landed drag is then not kept. */
  readonly holding: boolean;
  /** A change here drops a drag in progress (the axis it measured is gone). */
  readonly reset: string;
  /** A completed drag or a landed key range, one clamped `[lo, hi]` per axis: the emission, or null for nothing. */
  complete(spans: readonly (readonly [number, number])[]): ChartEmission | null;
  /**
   * A release that moved under 4 units on some axis it measures: a click, or (on a box) a range with no
   * extent on one side, which d3-brush also reads as no selection.
   */
  tap(px: readonly number[], downTarget: EventTarget): void;
  /**
   * What clears the range in force: the act a tap on the plot lands. Given, Delete or Backspace on a thumb
   * lands it (`./brushKeys.tsx`); absent, the keys clear nothing.
   */
  clear?(): ChartEmission;
  onEmit?(emission: ChartEmission): void;
}

/** Landed spans as the ranges drawn for them. */
const bands = (spans: readonly (readonly [number, number])[]): BandRange[] => spans.map(([lo, hi]) => ({ start: lo, span: hi - lo }));

/**
 * One pointer sequence (and one keyboard path) over one or two axes, in the units of the SVG viewBox: one
 * axis is d3-brush's `brushX` / `brushY`, two are its `brush` (a box). `preview` is one range per axis.
 */
export function usePlaneBrush({ axes, holding, reset, complete, tap, clear, onEmit }: PlaneOptions) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  /**
   * The press in progress: whose it is (`heldByAnother`), whether it draws (`startsDrag`; with Ctrl it is a click or
   * nothing), and the range that stood drawn before it (`before`), which a press that lands nothing puts back.
   */
  const dragRef = useRef<{ pointer: number; start: readonly number[]; target: EventTarget; draws: boolean; before: readonly BandRange[] | null } | null>(null);
  const [live, setLive] = useState<readonly BandRange[] | null>(null);
  useIsomorphicLayoutEffect(() => {
    dragRef.current = null;
    setLive(null);
  }, [reset]);

  /**
   * The range the keys leave in force, drawn from here on (no `held`). They may act while a drag is under way,
   * and then this is also what that drag puts back if it lands nothing, never the range they replaced.
   */
  const keep = (range: readonly BandRange[] | null): void => {
    if (holding) return;
    setLive(range);
    if (dragRef.current !== null) dragRef.current = { ...dragRef.current, before: range };
  };
  /** Land a range by keys: the emission, or false when the completion makes nothing of it (the preview then stays). */
  const land = (spans: readonly (readonly [number, number])[], kept: KeptEnds): boolean => {
    const completed = complete(spans);
    if (completed === null) return false;
    const emission = keepBounds(completed, axes, kept);
    // without `held` the landed range stays drawn, as a landed drag always did
    keep(bands(spans));
    onEmit?.(emission);
    return true;
  };
  const keyAxes: readonly KeyAxis[] | null = axes.every((a) => a.keys !== undefined)
    // the edges stand on the range in force; without `held`, on the range drawn (the last landed drag)
    ? axes.map((a, at) => ({ ...a.keys!, axis: a.axis, min: a.min, max: a.max, held: holding ? a.held : live?.[at] ?? null }))
    : null;
  const keys = useBrushKeys(keyAxes, land, clear === undefined ? undefined : () => {
    // without `held` the landed range is the one drawn, so a clear takes it away, as a tap does
    keep(null);
    onEmit?.(clear());
  });

  const pxFromEvent = (ev: ReactPointerEvent<SVGSVGElement>): readonly number[] | null => {
    // Read one transform for both axes, afresh at each end of a gesture.
    const point = svgPoint(ev);
    if (axes.some(({ axis }) => !Number.isFinite(point[axis]))) return null;
    return axes.map(({ axis, min, max }) => Math.max(min, Math.min(max, point[axis])));
  };

  const onPointerDown = (ev: ReactPointerEvent<SVGSVGElement>): void => {
    if (ev.button || heldByAnother(svgRef.current, dragRef.current?.pointer, ev)) return;
    // the axis labels live inside this svg — a click there opens the encoding
    // picker and must NOT start (or, on release, clear) a brush
    const target = ev.target as Element;
    if (typeof target.closest === 'function' && target.closest('.vzf-axis-group')) return;
    const draws = startsDrag(ev);
    if (draws && onEmit !== undefined) takeDrag(ev);
    const px = pxFromEvent(ev);
    if (!px) return drop();
    dragRef.current = { pointer: ev.pointerId, start: px, target: ev.target, draws, before: dragRef.current === null ? live : dragRef.current.before };
    svgRef.current?.setPointerCapture?.(ev.pointerId);
    keys.drop();
    if (draws) setLive(px.map((start) => ({ start, span: 0 })));
  };
  const onPointerMove = (ev: ReactPointerEvent<SVGSVGElement>): void => {
    const drag = dragRef.current;
    if (drag === null || drag.pointer !== ev.pointerId || !drag.draws) return;
    const px = pxFromEvent(ev);
    if (!px) return drop();
    setLive(px.map((p, at) => ({ start: Math.min(drag.start[at]!, p), span: Math.abs(p - drag.start[at]!) })));
  };
  const onPointerUp = (ev: ReactPointerEvent<SVGSVGElement>): void => {
    const drag = dragRef.current;
    if (drag === null || drag.pointer !== ev.pointerId) return;
    const px = pxFromEvent(ev);
    if (!px) return drop();
    const still = px.map((p, at) => withinTap(drag.start[at]!, p));
    // a press that draws nothing and moved is no click either: the range that stood is in force still
    if (!drag.draws && still.includes(false)) return drop();
    dragRef.current = null;
    if (still.includes(true)) {
      // a click, not a drag (on a box: no extent on one side) — the completion discipline's tap arm
      setLive(null);
      tap(px, drag.target);
      return;
    }
    const spans = px.map((p, at): readonly [number, number] => [Math.min(drag.start[at]!, p), Math.max(drag.start[at]!, p)]);
    const emission = complete(spans);
    // nothing to snap to, or no slot covered — never fabricate a selection; and a chart that draws the
    // range in force draws the record from here on, not the drag
    setLive(emission === null || holding ? null : bands(spans));
    if (emission !== null) onEmit?.(emission);
  };
  // A DRAG THAT IS TAKEN AWAY LANDS NOTHING: a second finger made it a pinch, or the browser cancelled the
  // pointer (it scrolls the page, a call came in). It is no release, so it selects nothing and clears
  // nothing, and a range this hook keeps drawn (no `held`) is drawn again: it is still in force.
  const drop = (): void => {
    const drag = dragRef.current;
    if (drag === null) return;
    dragRef.current = null;
    setLive(drag.before);
  };
  const onPointerCancel = (ev: ReactPointerEvent<SVGSVGElement>): void => {
    if (dragRef.current?.pointer === ev.pointerId) drop();
  };
  // a finger that rests before it draws opens the same event on some phones, so only a press that draws nothing ends here
  const onContextMenu = (): void => {
    if (dragRef.current?.draws === false) drop();
  };

  return {
    svgRef,
    preview: keys.preview ?? live,
    edges: keys.edges,
    handlers: {
      ...(onEmit === undefined ? {} : { 'data-vzf-drag': axes.length === 2 ? 'xy' as const : axes[0]!.axis }),
      onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onContextMenu,
    },
    drop,
  };
}

/**
 * An end the keys did not move keeps the bound the record holds, exactly — never the plot's edge it is
 * drawn at, nor a value read back through the scale; an end moved but still past the plot lands the value
 * its thumb said (the completion reads only the plot, so it would cut it to the axis's end). The range
 * sides of an interval and of a cell are in value order, low first, one per axis in the brush's axis order;
 * any other emission holds no range.
 */
function keepBounds(emission: ChartEmission, axes: readonly PlaneAxis[], kept: KeptEnds): ChartEmission {
  const side = (value: unknown, at: number): unknown => {
    if (!Array.isArray(value)) return value;
    const bounds = axes[at]!.held?.bounds;
    const end = (k: 0 | 1): unknown => {
      const landed = kept[at]![k];
      if (typeof landed === 'object') return landed.value;
      return landed && bounds !== undefined ? bounds[k] : value[k];
    };
    return [end(0), end(1)];
  };
  if (emission.encoding.kind === 'interval') return { ...emission, rawValue: side(emission.rawValue, 0) } as ChartEmission;
  if (emission.encoding.kind === 'cell' && Array.isArray(emission.rawValue)) return { ...emission, rawValue: emission.rawValue.map(side) } as ChartEmission;
  return emission;
}

/** One pointer sequence measures one axis, in the units of its SVG viewBox. */
export function useAxisBrush({ axis, min, max, extent, field, snap, select, onTap, onMarkTap, onEmit, held, keys }: AxisBrushOptions) {
  const { svgRef, preview, edges, handlers, drop } = usePlaneBrush({
    axes: [{ axis, min, max, extent, held: held ?? null, ...(keys === undefined ? {} : { keys }) }],
    holding: held !== undefined,
    reset: axis,
    // ONE completion, two arms: the interval this hook has always snapped, or — on a scale whose span is
    // not an interval — whatever the chart's own `select` makes of the same clamped range (law 13)
    complete: ([span]) => { const [lo, hi] = span!; return select === undefined ? intervalOf(snap(lo, hi), field) : select(lo, hi); },
    tap: ([px], target) => {
      if (onMarkTap?.(target)) return;
      if (onTap) onTap(px!);
      else onEmit?.({ rawValue: null, encoding: { kind: 'interval', field } });
    },
    // the interval arm clears as its tap does; a band (`select`) holds no range a key could clear
    ...(select === undefined ? { clear: (): ChartEmission => ({ rawValue: null, encoding: { kind: 'interval', field } }) } : {}),
    onEmit,
  });
  return { svgRef, range: preview === null ? null : preview[0]!, handlers, edges, drop };
}

export interface BrushOverlayProps {
  readonly brush: BrushGeometry | null;
  /** The plot's top edge (viewBox units). */
  readonly y: number;
  /** The plot's height (viewBox units). */
  readonly height: number;
}

/** The live drag rectangle — the shared `.vzf-brush` styling hook. */
export function BrushOverlay(props: BrushOverlayProps): JSX.Element | null {
  const { brush, y, height } = props;
  return <BrushBand axis="x" range={brush && { start: brush.x, span: brush.w, ...(brush.continues === undefined ? {} : { continues: brush.continues }), ...(brush.outside === undefined ? {} : { outside: brush.outside }) }} crossStart={y} crossSpan={height} />;
}
