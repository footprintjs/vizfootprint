import type { VizScatterProps } from './types.js';
import { type JSX, useMemo } from 'react';
import { useScatterScales } from './scales.js';
import { useScatterMarks, POINTS } from './marks.js';
import { selectedSet, inSet, dimClass } from '../../primitives/useSelection.js';
import { setAsDrawn } from '../../primitives/heldValues.js';
import { forField } from '../lineSelection/selection.js';
import { slotPress } from '../../primitives/slotValues.js';
import { announce } from '../../primitives/announce.js';
import { clickEmission } from '../../primitives/pointSelect.js';
import { type LegendItem, entryText, entryName, moreName, moreWords, entryBox, LegendBand } from '../legend/index.js';
import { axisTitleOf } from '../axisTitle.js';
import { usePlotLocator, findMark, namesRow, circleBox, topmostAt, circleHolds } from '../locate/index.js';
import { DOT_RADIUS } from '../scatterLabels/index.js';
import { useChartDescription } from '../../chartContext/useChartDescription.js';
import { ChartRefusal } from '../refusal/ChartRefusal.js';
import { type ShownChannel, type WindowShown, windowWordsNow, WindowClip, WindowKeys, WindowNote } from '../window/index.js';
import { excludedNote, placeable } from '../../primitives/scales.js';
import { nothingDrawn, EmptyNote } from '../../primitives/nothingDrawn.js';
import { drawingName, MarkSlices, DrawingNote } from '../markLayers/index.js';
import { Axis, placeTicks } from '../../primitives/Axis.js';
import { BrushBox, BrushBand } from '../../primitives/brushAxis.js';
import { measurementWords, measurementDetails } from '../measurement.js';
import { AxisLabel } from '../../primitives/AxisLabel.js';
import { MarginNotes } from '../frameWarnings/MarginNotes.js';
import { EncodingPicker } from '../EncodingPicker.js';
import { boundField } from '../binding.js';

export function VizScatter(props: VizScatterProps): JSX.Element {
  const layout = useScatterScales(props);
  const marks = useScatterMarks(props, layout);
  const {
    onEmit, colorField, selection, groupOf, drawable, legendOn, counts, inkOf, columns, left,
    right, top, bottom, x, xKind, xField, y, yKind, yField, data, width, height, legendLayout, pad,
    legendTop, yLabel, xLabel, viewId, windowX, windowY, hasOutside, painted, gestures, drawY,
    onReencode, onReencodeRequest, report, recordedX, recordedY, unheld, rowsUndrawn, zero,
    outside, stopped, sharedInk, drawX, yAxisX, regression, xTitle, yTitle, groups, sided, zoomed,
    fits, encoding,
  } = layout;
  const {
    svgRef, tickX, tickY, drawnMarks, cramped, draw, nearby, mode, voiced, inForce, labels,
    brushEdges, target, handlers, dropBrush, xTicks, edges, yTicks, zeroX, zeroY, plan, build,
    selections, hovers, preview, openPicker, pickerChannel, closePicker,
  } = marks;
  // A PRESS ON AN ENTRY is the act a press on that category's bar makes (`VizBar` · `emit`): the value the group
  // names (`slotPress`, the one owner; a group standing for `7` and `"7"` lands nothing and says why), read
  // against the view's own set on the colour field (`clickEmission`: the selected entry clears it)
  const press = props.selectGroups === true && onEmit !== undefined && colorField !== undefined;
  const ownSet = useMemo(() => selectedSet(undefined, colorField === undefined ? undefined : forField(selection, colorField)), [selection, colorField]);
  const slotRows = useMemo(() => groupOf.flatMap((name, at) => (name === undefined ? [] : [{ name, cell: drawable[at]!.categoryValue }])), [groupOf, drawable]);
  const drawnSet = useMemo(() => setAsDrawn(ownSet, slotRows), [ownSet, slotRows]);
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
      const member = inSet(g.group, drawnSet);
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
  useChartDescription(includeValues => ({
    viewId, kind: 'scatter', title: chartTitle, selection, hover: props.hover, columns, fieldLabels: props.fieldLabels,
    unavailable: cramped,
    channels: {
      x: { field: xField, label: xLabel, scale: xKind ?? 'linear', domain: tickX ? x.domain : undefined },
      y: { field: yField, label: yLabel, unit: props.measurement?.unit, scale: yKind ?? 'linear', domain: tickY ? y.domain : undefined },
      color: colorField === undefined ? undefined : { field: colorField, scale: 'band' },
    },
    // Clipping and partial draws leave the total of paintable points intact.
    // Neither permits reporting that total as the visible count.
    marks: draw.status === 'whole' && !windowX && !windowY && !hasOutside ? painted : undefined,
    partial: draw.status !== 'whole' ? true : undefined,
    omitted: data.length - painted,
    details: { ...measurementDetails(props.measurement, includeValues), ...nearby.details, draw: draw.status, zoomed: !!(windowX || windowY), brushAxis: mode, filtered: props.undrawn?.filtered },
    actions: [
      ...nearby.actions,
      ...(onEmit && painted ? ['brush'] : []),
      ...(press && legendOn ? ['select'] : []),
      ...(gestures.on ? ['zoom'] : []),
      ...(voiced && painted ? ['hover'] : []),
      ...(drawY && !props.measurement && (onReencode || onReencodeRequest) ? ['reencode'] : []),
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
        aria-label={chartTitle + measurementWords(props.measurement) + (empty?.name ?? ownCounts) + [...zero, ...outside, ...stopped, ...inForce.notes, ...sharedInk].map((note) => ` — ${note}`).join('') + drawingName(draw) + target.words + (windowWords === '' ? '' : ` — ${windowWords}`)}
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
        {drawX && <AxisLabel x={(pad.l + width - pad.r) / 2} y={height - 8} text={xLabel} channel="x" field={xField} onOpen={props.measurement ? undefined : openPicker} {...(xTitle.declared ? { room: width - pad.l - pad.r } : {})} />}
        {drawY && <AxisLabel x={props.axisSide === 'right' ? width - 14 : 14} y={height / 2} text={yLabel} channel="y" field={yField} anchor="middle" rotate={props.axisSide === 'right' ? 90 : -90} hue={props.scaleHue} onOpen={props.measurement ? undefined : openPicker} {...(yTitle.declared ? { room: height - pad.t - pad.b } : {})} />}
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
