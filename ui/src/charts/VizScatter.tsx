/**
 * `<VizScatter>` — a responsive SVG scatter (x × y, coloured by category) with a
 * one-axis brush (horizontal by default). It is a CONTROLLED component and a REFERENCE IMPLEMENTATION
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
 * `useAxisBrush` (the gesture machinery + completion
 * discipline) + `useBrightPredicate`/`dimClass` (self-excluded dim-not-hide) +
 * `AxisLabel`/`useReencodePicker` (the re-encode seam).
 */
import { useMarkWarnings } from './frameWarnings/markWarnings.js';
import { MarginNotes, noteRoom } from './frameWarnings/MarginNotes.js';
import { DOT_RADIUS, scatterLabels } from './scatterLabels/index.js';
import { drawYTarget, useFrameYFormat, withYTarget } from '../primitives/yTarget.js';
import type { ChartEmission } from 'vizfootprint/selection';
import type { ColumnView, ViewEncoding, FitView } from '../adapter/types.js';
import type { RenderRow, RenderSelection } from '../contract/types.js';
import { labelsFit, roundTicksThatFit, ticksThatFit, pointerValue, domainOr, scaleFor, placeable, roomyExtent, logTicks, logTickLabel, excludedNote, type OutsideAsk, declaredOn, padOnSide, type ChartDomain, type AxisSide, type LabelEdges, type RoundTick } from '../primitives/scales.js';
import { Axis, placeTicks } from '../primitives/Axis.js';
import { AxisLabel } from '../primitives/AxisLabel.js';
import { zeroGuideFor, zeroGuideRefusals } from '../primitives/zeroGuide.js';
import { BrushBand } from '../primitives/brushAxis.js';
import { useAxisBrush } from '../primitives/brush.js';
import { useBrightPredicate, dimClass } from '../primitives/useSelection.js';
import { useReencodePicker } from '../primitives/reencode.js';
import { boundField } from './binding.js';
import { EncodingPicker } from './EncodingPicker.js';
import { ChartRefusal } from './refusal/ChartRefusal.js';
import { plotRoomRefusal } from './refusal/plotRoom.js';
import { useViewRoom } from './refusal/viewRoom.js';
import { hoverAttrs, hoverClass, hoverWords, markHover, useHoverVoice, type HoverPort, type HoverRows } from './hover/index.js';

export interface ScatterDatum extends HoverRows {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly category?: string;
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
  /** DATA fields the axes encode (also the brush emit field) — defaults, overridden by `encoding.x` / `encoding.y`. */
  readonly xField?: string;
  readonly yField?: string;
  /** Source row field for optional inline names. Crowded dots retain their accessible names. */
  readonly labelField?: string;
  /** Axis used for interval gestures. Defaults to x. */
  readonly brushAxis?: 'x' | 'y';
  readonly xLabel?: string;
  readonly yLabel?: string;
  readonly colorOf?: (category: string | undefined) => string;
  /**
   * The clause-addressable crossfilter selection (RP-1) — REPLACES the old
   * flat `highlight` keep-predicate. Points whose source `row` fails the
   * non-self clauses are dimmed; the chart's OWN clause never dims it.
   * Build it with `selectionForView(state.selections, viewId, 'intersect', state.links, state.clearedSelections)` — the graph decides which clauses reach this view (a `highlight` edge dims, a `none` edge never arrives) and a cleared source is remembered per its edge; the two-argument form applies every clause and ignores both.
   */
  readonly selection?: RenderSelection;
  /** The host's hover and the `hover` verb (`./hover`): a point whose row is hovered wears the outline; the pointer over a point says its row id. */
  readonly hover?: HoverPort;
  readonly regression?: RegressionGeom | null;
  /** Columns offered by the encoding picker (from adapter state). */
  readonly columns?: readonly ColumnView[];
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
}

/**
 * THE MARGIN BOX this chart draws inside — and its ONE owner. EXPORTED so a
 * frame can put this chart's plot box exactly where every other layer's is
 * (`VizFrame`): the frame offsets each layer by its own pad, so an alignment
 * computed there can never drift from the box drawn here.
 */
export const PAD = { l: 52, r: 18, t: 18, b: 44 };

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
  const xLabel = props.xLabel ?? xField;
  const yLabel = props.yLabel ?? yField;

  // the self-excluded crossfilter fold — recomputed only when the selection changes
  const keep = useBrightPredicate(selection);
  const voice = useHoverVoice(props.hover);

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
  const drawable = curved ? data.filter((d) => placeable(xKind, d.x) && placeable(yKind, d.y)) : data;
  const excluded = data.length - drawable.length;
  // the frame's domain when a frame gave one, this chart's own extent otherwise (../primitives/scales.ts)
  // the chart's own room at each end is a SHARE of the data's span (`roomyExtent`), which a LOGARITHMIC
  // axis takes none of; that helper is also log-aware about an empty `drawable`
  // THE MARGIN THIS INSTANCE DRAWS INSIDE: `PAD` with its y-axis room on the side the axis stands
  // on (`padOnSide`, the one owner of that swap). With no side asked it IS `PAD`, so nothing moves.
  const sided = padOnSide(PAD, props.axisSide);
  const [xlo, xhi] = domainOr(props.domain?.x, roomyExtent(drawable, (d) => d.x, xKind), xKind);
  const [ylo, yhi] = domainOr(props.domain?.y, withYTarget(roomyExtent(drawable, (d) => d.y, yKind), props.domain?.yTarget, yKind), yKind);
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
  const outsideAxes: OutsideAsk[] = [
    { channel: 'x', given: props.domain?.x, values: drawable.map((d) => d.x), ...(xKind === undefined ? {} : { kind: xKind }), ...(declaredOn(props.domain, 'x') ? {} : { undeclared: true as const }) },
    { channel: 'y', given: props.domain?.y, values: drawable.map((d) => d.y), ...(yKind === undefined ? {} : { kind: yKind }), ...(declaredOn(props.domain, 'y') ? {} : { undeclared: true as const }) },
  ];
  const notes = { excluded, zero: zeroNotes };
  const { excluded: unheld, zero, outside, groups, report, linesAt } = useMarkWarnings(outsideAxes, notes);
  // the top margin grows only when this chart draws more than one note line itself (`noteRoom`)
  const room = noteRoom(groups);
  const pad = room === 0 ? sided : { ...sided, t: sided.t + room };
  const x = scaleFor(xKind)(xlo, xhi, pad.l, width - pad.r);
  const y = scaleFor(yKind)(ylo, yhi, height - pad.b, pad.t);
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

  // Drag along the configured axis — the brush primitive's completion discipline (a sub-4px
  // release emits the CLEARED interval); snap = this chart's own scale invert
  // a drag records THE VALUE UNDER THE POINTER, as it is, and the axis's own end where the pointer was
  // held at an edge of the plot (`pointerValue`, the one owner of that rule)
  const axis = props.brushAxis ?? 'x';
  const vertical = axis === 'y';
  const { svgRef, range, handlers } = useAxisBrush({
    axis, min: vertical ? pad.t : pad.l, max: vertical ? height - pad.b : width - pad.r, extent: vertical ? height : width,
    field: vertical ? yField : xField,
    snap: (lo, hi) => vertical ? [pointerValue(y, hi), pointerValue(y, lo)] : [pointerValue(x, lo), pointerValue(x, hi)],
    onEmit,
  });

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
  const xTicks = xTicksOn(x, edges);
  const yTicks = yTicksOn(y);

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

  const labels = props.labelField === undefined ? undefined : scatterLabels(drawable, props.labelField, x, y,
    { left: pad.l, right: width - pad.r, top: pad.t, bottom: height - pad.b }, keep);
  // a size that leaves the plot too little room to draw readably, along either axis: refused in words naming what is missing (`./refusal/plotRoom.ts`, the one owner),
  // never drawn at no size, a negative one or mirrored, nor with its labels on each other. Its other warnings still go to the collection above it.
  const cramped = plotRoomRefusal('scatter plot', { width, height }, {
    // the margins at a size: the sided pad, its top grown by the notes' lines as above
    layoutAt: (at) => { const lines = linesAt(notes); return { plot: { width: at.width - sided.l - sided.r, height: at.height - sided.t - lines.room - sided.b }, entries: lines.entries }; },
    labelsFit: {
      ...(drawX ? { width: (length: number) => { const sx = scaleFor(xKind)(xlo, xhi, pad.l, pad.l + length); const at = [0, pad.l + length + pad.r] as const; return labelsFit(xTicksOn(sx, at), sx, 'width', at); } } : {}),
      ...(drawY ? { height: (length: number) => { const sy = scaleFor(yKind)(ylo, yhi, pad.t + length, pad.t); return labelsFit(yTicksOn(sy), sy, 'height'); } } : {}),
    },
  }, view);
  if (cramped !== undefined) return <>{report}<ChartRefusal sentence={cramped} /></>;

  return (
    <>
      <svg
        ref={svgRef}
        className={`vzf-chart vzf-scatter${props.className ? ' ' + props.className : ''}`}
        viewBox={`0 0 ${width} ${height}`}
        role={labels ? 'group' : 'img'}
        aria-label={(props.ariaLabel ?? `scatter of ${yLabel} against ${xLabel}`) + excludedNote(unheld) + [...zero, ...outside].map((note) => ` — ${note}`).join('') + target.words}
        {...handlers}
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
        {/* points — the placeable ones; see `drawable` above */}
        {drawable.map((d, i) => {
          const label = labels?.[i];
          const kept = label ? label.kept : keep && d.row ? keep(d.row) : true;
          const hovered = markHover(props.hover, d.rowIds);
          const said = hoverWords(hovered);
          const title = `${d.id}${d.category ? ' · ' + d.category : ''} · ${xLabel} ${d.x} · ${yLabel} ${d.y}${said === undefined ? '' : ' · ' + said}`;
          const name = label?.text === undefined ? undefined : label.text + ' · ' + title;
          return (
            <circle
              key={d.id}
              className={`vzf-dot${dimClass(kept)}${hoverClass(hovered)}`}
              {...hoverAttrs(hovered)}
              {...voice.pointer(hovered, d.id)}
              role={name === undefined ? undefined : 'img'}
              aria-label={name}
              cx={x(d.x)}
              cy={y(d.y)}
              r={DOT_RADIUS}
              fill={colorOf ? colorOf(d.category) : markInk}
            >
              <title>{name ?? title}</title>
            </circle>
          );
        })}
        {labels?.map(({ caption, text, kept }, i) => caption && (
          <text key={i} className={`vzf-point-label${dimClass(kept)}`}
            x={caption.x} y={caption.y} textLength={caption.width} lengthAdjust="spacingAndGlyphs"
            style={{ pointerEvents: 'none' }} aria-hidden="true">{text}</text>
        ))}
        {/* brush */}
        <BrushBand axis={axis} range={range} crossStart={vertical ? pad.l : pad.t}
          crossSpan={vertical ? width - pad.r - pad.l : height - pad.t - pad.b} />
        {/* interactive axis labels — the y label faces its edge: rotated to read upward on the left, downward on the right */}
        {drawX && <AxisLabel x={(pad.l + width - pad.r) / 2} y={height - 8} text={xLabel} channel="x" onOpen={openPicker} />}
        {drawY && <AxisLabel x={props.axisSide === 'right' ? width - 14 : 14} y={height / 2} text={yLabel} channel="y" anchor="middle" rotate={props.axisSide === 'right' ? 90 : -90} hue={props.scaleHue} onOpen={openPicker} />}
        {/* the notes no warning collection holds (static markup, or this chart used by itself), in ONE
            stack from the top margin down: what a logarithm could not place, a zero guide refused in words
            (never clamped to an edge), a value outside the span its axis was given. Never inside the plot
            or over an axis label; the accessible name above carries the same sentences. */}
        <MarginNotes groups={groups} x={sided.l} y={sided.t - 6} />
        {target.mark}
        {report}
      </svg>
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
