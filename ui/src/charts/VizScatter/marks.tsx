import { evenSlices, useSliceSelections, useSliceHovers, type MarkBuilder, useMarkDraw } from '../markLayers/index.js';
import type { VizScatterProps } from './types.js';
import type { useScatterScales } from './scales.js';
import type { ChartEmission } from 'vizfootprint/selection';
import { inForceOn } from '../../primitives/rangeInForce.js';
import { axisTitleOf } from '../axisTitle.js';
import { valueOnScale } from '../../primitives/brushKeys.js';
import { axisNumberFormat, drawYTarget } from '../../primitives/yTarget.js';
import { type PlaneAxis, usePlaneBrush } from '../../primitives/brush.js';
import {
  pointerValue, type RoundTick, logTicks, logTickLabel, type LabelEdges, ticksThatFit,
  roundTicksThatFit, scaleFor, labelsFit,
} from '../../primitives/scales.js';
import { useReencodePicker } from '../../primitives/reencode.js';
import { ticksOn } from '../../primitives/nothingDrawn.js';
import { zeroGuideFor } from '../../primitives/zeroGuide.js';
import { useMemo, useCallback, useRef } from 'react';
import { labelTexts, DOT_RADIUS, scatterLabels } from '../scatterLabels/index.js';
import { useHoverVoice, distinctIds, markHover, hoverWords, hoverClass, hoverAttrs } from '../hover/index.js';
import { useMarkScreen } from '../markScreen.js';
import { dimClass } from '../../primitives/useSelection.js';
import { plotRoomRefusal } from '../refusal/plotRoom.js';
import { type NearbyMark, useNearbyMarks } from '../nearby/index.js';

/** The slices a chart is drawn in when it is told nothing else. */
const DEFAULT_SLICES = evenSlices();
/** What a scatter's legend counts its groups in: one point, two points (`../share` · `countWords`). */
export const POINTS = { one: 'point', many: 'points' } as const;

/**
 * What a scatter's drag selects, the one reading of `brushAxis`: `'y'` and `'xy'` as given, anything else `'x'`.
 * The renderer doors read their hello's emission kinds from it (`contract/pointMark.tsx` · `pointEmissionKinds`).
 */
export function scatterBrushMode(brushAxis: unknown): 'x' | 'y' | 'xy' {
  return brushAxis === 'y' ? 'y' : brushAxis === 'xy' ? 'xy' : 'x';
}

export function useScatterMarks(props: VizScatterProps, layout: ReturnType<typeof useScatterScales>) {
  const {
    xField, yField, selection, x, xKind, xLabel, y, yKind, yLabel, columns, onEmit, xlo, xhi,
    width, frameFormat, ylo, yhi, pad, height, gestures, onReencodeRequest, painted, windowX,
    windowY, zeroAsks, drawable, groupOf, colorOf, keep, viewId, colorField, data, paints, left,
    right, top, bottom, markInk, linesAt, notes, sided, legendRoomAt, drawX, drawY, view, drawEnd,
  } = layout;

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
  return {
    svgRef, tickX, tickY, drawnMarks, cramped, draw, nearby, mode, voiced, inForce, labels,
    brushEdges, target, handlers, dropBrush, xTicks, edges, yTicks, zeroX, zeroY, plan, build,
    selections, hovers, preview, openPicker, pickerChannel, closePicker,
  } as const;
}
