import { type RawLineProps, useLineRows } from '../observations/line.js';
import type { VizLineProps } from './types.js';
import type { JSX } from 'react';
import { useLineScales } from './scales.js';
import { useLineMarks } from './marks.js';
import { usePlotLocator, dateValue, findMark, namesRow, circleBox, topmostAt, circleHolds } from '../locate/index.js';
import { ticksOn, nothingDrawn, EmptyNote } from '../../primitives/nothingDrawn.js';
import { useChartDescription } from '../../chartContext/useChartDescription.js';
import { describeLineMarks } from '../line/description.js';
import { DateOrderRefusal, DateOrderNotes } from '../../dateOrder/index.js';
import { ChartRefusal } from '../refusal/ChartRefusal.js';
import { drawYTarget } from '../../primitives/yTarget.js';
import { instantBounds, type WindowShown, windowWordsNow, WindowClip, WindowKeys, WindowNote } from '../window/index.js';
import { excludedNote, noValueNote, undatedNote } from '../../primitives/scales.js';
import { drawingName, PathSlices, MarkSlices, DrawingNote } from '../markLayers/index.js';
import { Axis, placeTicks } from '../../primitives/Axis.js';
import { namedWithHover } from '../hover/index.js';
import { LineEndLabels } from '../lineEnds/labels.js';
import { LegendBand } from '../legend/index.js';
import { BrushOverlay } from '../../primitives/brush.js';
import { BrushBand } from '../../primitives/brushAxis.js';
import { measurementWords } from '../measurement.js';
import { AxisLabel } from '../../primitives/AxisLabel.js';
import { MarginNotes } from '../frameWarnings/MarginNotes.js';
import { EncodingPicker } from '../EncodingPicker.js';
import { boundField } from '../binding.js';

export function VizLine(props: RawLineProps): JSX.Element;
export function VizLine(props: VizLineProps): JSX.Element;
export function VizLine(inputProps: VizLineProps | RawLineProps): JSX.Element {
  const { props, aggregate, readingLabel, missingSeries } = useLineRows(inputProps);
  const layout = useLineScales(props, aggregate, missingSeries);
  const marks = useLineMarks(props, layout, readingLabel);
  const {
    top, bottom, band, dateField, painted, windowX, xKind, kind, x, y, yKind, valueField, placed,
    data, yLabel, xLabel, viewId, columns, banded, hasOutside, scoped, contributors, onEmit,
    gestures, drawY, onReencode, onReencodeRequest, dateWords, report, pad, width, frameFormat,
    recordedX, unheld, missing, unplaced, valuesUndrawn, height, zero, outside, stopped, crowded,
    dateLayout, margin, drawX, yAxisX, encoding, legend, names, xTitle, yTitle, groups, sided,
    fits, compat,
  } = layout;
  const {
    draw, everyLabel, svgRef, left, right, tickY, place, layer, noPlot, cramped, controls,
    keyActions, selection, colorField, nearby, dots, voiced, tickPositions, legendDescription,
    brushEdges, seriesField, inForce, handlers, dropBrush, xAxisTicks, yTicks, zeroY, lines, voice,
    plan, selections, hovers, labelPlot, showLegend, seriesColor, inlineActions, brush, openPicker,
    pickerChannel, closePicker,
  } = marks;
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
  const seriesGroups = noPlot || cramped !== undefined ? [] : placed.map((s, run) =>
    controls.group(s.name, layer[run]!.visible, keyActions));
  useChartDescription(includeValues => ({
    viewId, kind: 'line', unitlessY: aggregate === 'count', title: chartTitle, selection, hover: props.hover, columns, fieldLabels: props.fieldLabels,
    unavailable: noPlot ? 'No room for the date-order notes and plot' : cramped,
    channels: {
      x: {
        field: dateField, label: xLabel, scale: kind === 'dates' ? 'date' : banded ? 'band' : xKind ?? 'linear',
        domain: band ?? (ticksOn(painted, windowX ?? props.domain?.x, xKind) ? x.domain : undefined),
      },
      y: { field: valueField, label: yLabel, unit: props.measurement?.unit, scale: yKind ?? 'linear', domain: tickY ? y.domain : undefined },
      color: colorField === undefined ? undefined : { field: colorField, scale: 'band' },
    },
    ...describeLineMarks({
      nearby, measurement: props.measurement, includeValues, aggregate,
      painted, draw: draw.status, zoomed: !!windowX, hasOutside, dots,
      series: placed.length, data: inputProps.data.length, scoped: scoped.length + missingSeries, contributors, filtered: props.undrawn?.filtered,
      canEmit: !!onEmit, canZoom: gestures.on, canReencode: !!(drawY && !props.measurement && (onReencode || onReencodeRequest)),
      canSelect: !!(banded || keyActions?.size || seriesGroups.some(group => 'data-vzf-series' in group)),
      canHover: !!(voiced && painted && layer.some(run => run.visible)),
    }),
  }));
  if (noPlot) return <DateOrderRefusal words={[dateWords]} />;
  if (cramped !== undefined) return <>{report}<ChartRefusal sentence={cramped} /></>;

  const target = drawYTarget(props.domain?.yTarget, y.domain, y, pad.l, width - pad.r, 4, yKind, frameFormat);
  // WHAT A CHART WITH A WINDOW SAYS (`./window`, the core's words): the window drawn as it was given (a date as
  // written, time and all), or that it could not be drawn — a line draws no y window (its value axis keeps its
  // span), so one recorded on y is said, never hidden — whether any point falls inside, and the view's note
  // Preserve the exact recorded spelling until a new gesture moves it.
  const shownX = windowX && kind === 'dates'
    ? windowX === recordedX ? props.window!.x! : instantBounds(windowX)
    : windowX;
  const windowAt: WindowShown = {
    shown: shownX === undefined ? [] : [{ channel: 'x', lo: shownX[0], hi: shownX[1] }],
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
    given: inputProps.data.length,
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
        role={brushEdges !== null || (seriesField !== undefined && onEmit) || gestures.on || nearby.controls ? 'group' : 'img'}
        aria-label={chartTitle + measurementWords(props.measurement) + (empty?.name ?? ownCounts) + [...zero, ...outside, ...stopped, ...inForce.notes].map((note) => ` — ${note}`).join('') + drawingName(draw) + crowded + (dateWords ? ` — ${dateWords}` : '') + target.words + (windowWords === '' ? '' : ` — ${windowWords}`)}
        aria-busy={draw.status === 'drawing' ? true : undefined}
        {...gestures.over(nearby.over(handlers), dropBrush)}
        {...nearby.capture}
      >
        {dateWords && <DateOrderNotes layout={dateLayout} left={pad.l} top={margin.t} />}
        {/* axes frame — absent while the FRAME draws one merged guide for the stack; the x half absent
            while the frame draws x once and this chart draws only its own y (`axes: 'y'`) */}
        {/* the x axis (`Axis`): on a RUN, actual data dates with the edge labels turned inward so they never
            clip at the plot edges or collide; on a BAND, a tick at the centre of each slot whose name is written, all level
            while every label fits its slot and otherwise the row `namesMargin` chose (the markup `VizBar` draws). NO `labelBounds`:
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
        {placed.map((s, run) => {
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
        {drawX && <AxisLabel x={(pad.l + width - pad.r) / 2} y={height - 8} text={xLabel} channel="x" field={dateField} onOpen={props.measurement ? undefined : openPicker} {...(xTitle.declared ? { room: width - pad.l - pad.r } : {})} />}
        {drawY && <AxisLabel x={props.axisSide === 'right' ? width - 14 : 14} y={height / 2} text={yLabel} channel="y" field={valueField} anchor="middle" rotate={props.axisSide === 'right' ? 90 : -90} hue={props.scaleHue} onOpen={props.measurement ? undefined : openPicker} {...(yTitle.declared ? { room: bottom - top } : {})} />}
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
        compatible={compat}
        currentField={pickerChannel === null ? undefined : pickerChannel === 'x' ? dateField : boundField(encoding, pickerChannel, valueField)}
        onReencode={(v, c, f) => onReencode?.(v, c, f)}
        onClose={closePicker}
      />
    </>
  );
}
