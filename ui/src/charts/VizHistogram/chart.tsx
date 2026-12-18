import type { VizHistogramProps } from './types.js';
import type { JSX } from 'react';
import { useHistogramLayout } from './layout.js';
import { type BinGeom, isRangeInForce, edgeLabel, edgePos, pressedRange } from '../histogramBins.js';
import { dateOfEpoch, noBucketsCoveredNote, pointerValue, linearScale, scaleFor, excludedNote, noValueNote } from '../../primitives/scales.js';
import { inForceOn } from '../../primitives/rangeInForce.js';
import { axisTitleOf } from '../axisTitle.js';
import { useHorizontalBrush, BrushOverlay } from '../../primitives/brush.js';
import { valueAtThumb } from '../../primitives/brushKeys.js';
import { HISTOGRAM_PAD as PAD } from '../chartPads.js';
import { announce } from '../../primitives/announce.js';
import { useReencodePicker } from '../../primitives/reencode.js';
import { useHoverVoice, markHover, hoverWords, hoverClass, hoverAttrs } from '../hover/index.js';
import { edgeTicks, edgeLabelsFit } from '../edgeTicks.js';
import { drawYTarget } from '../../primitives/yTarget.js';
import { usePlotLocator, dateValue, namesRow, findMark, rectBox } from '../locate/index.js';
import { useMarkScreen, markOutline } from '../markScreen.js';
import { plotRoomRefusal } from '../refusal/plotRoom.js';
import { useChartDescription } from '../../chartContext/useChartDescription.js';
import { ChartRefusal } from '../refusal/ChartRefusal.js';
import { nothingDrawn, EmptyNote } from '../../primitives/nothingDrawn.js';
import { groupedName } from '../groups/groups.js';
import { OverlaidBins } from '../groups/OverlaidBins.js';
import { countWords, ShareMark, shareCover, totalText, shareTip } from '../share/index.js';
import { observeRecord } from '../recordRef.js';
import { MIN_SELECTED_HEIGHT, SelectedBinOutline } from '../selectedBin.js';
import { unitSign } from '../../primitives/amount.js';
import { keyActivates } from '../../primitives/pointSelect.js';
import { BrushBand } from '../../primitives/brushAxis.js';
import { measurementWords, measurementDetails } from '../measurement.js';
import { AxisLabel } from '../../primitives/AxisLabel.js';
import { MarginNotes } from '../frameWarnings/MarginNotes.js';
import { GroupKey } from '../groups/GroupKey.js';
import { EncodingPicker } from '../EncodingPicker.js';
import { boundField } from '../binding.js';

export function VizHistogram(props: VizHistogramProps): JSX.Element {
  const layout = useHistogramLayout(props);
  const {
    pressOf, own, onEmit, clearedEmission, field, dated, selection, x, xKind, label, placeBound,
    columns, spans, top, plot, width, onReencodeRequest, max, y, frameFormat, plotBottom,
    groupRead, geoms, countHeight, given, viewId, countLabel, input, overlay, height, linesAt,
    notes, topAt, axes, d0, d1, view, hasOutside, onReencode, report, unheld, missing, named,
    isSelected, pressClears, hl, title, groups, key, keyTop, fits, encoding,
  } = layout;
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
  useChartDescription(includeValues => ({
    viewId, kind: 'histogram', title: chartTitle, selection, hover: props.hover, columns, fieldLabels: props.fieldLabels,
    unavailable: cramped,
    channels: {
      x: {
        field, label, unit: props.measurement?.unit, scale: dated ? 'date' : xKind ?? 'linear',
        domain: spans.length || props.domain?.x ? x.domain : undefined,
      },
      y: { label: countLabel, scale: 'linear', domain: spans.length || props.domain?.y ? [0, max] : undefined },
      group: groupRead && { field: groupRead.field, scale: 'band', domain: groupRead.names },
    },
    marks: hasOutside ? undefined : geoms.length,
    omitted: input.length - geoms.length,
    details: { ...measurementDetails(props.measurement, includeValues), bins: spans.length, aggregate: 'count', filtered: props.undrawn?.filtered },
    actions: [
      ...(onEmit && geoms.length ? ['brush', 'select'] : []),
      ...(props.hover?.say && geoms.length ? ['hover'] : []),
      ...(axes && !props.measurement && (onReencode || onReencodeRequest) ? ['reencode'] : []),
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
        aria-label={chartTitle + measurementWords(props.measurement) + (empty?.name ?? '') + (groupRead === undefined ? '' : groupedName(groupRead)) + (empty === undefined ? excludedNote(unheld) + noValueNote(missing) : '') + [...named, ...inForce.notes].map((note) => ` — ${note}`).join('') + target.words}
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
        {axes && <AxisLabel x={(PAD.l + width - PAD.r) / 2} y={height - 8} text={label} channel="x" field={field} onOpen={props.measurement ? undefined : openPicker} {...(title.declared ? { room: width - PAD.l - PAD.r } : {})} />}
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
